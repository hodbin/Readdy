import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpeakButton } from '@/components/SpeakButton';
import { spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { deleteWord, listWords, saveWord, type SavedWord } from '@/db/savedWords';
import { getSetting, setSetting } from '@/db/settings';
import { isTextRead, setTextRead } from '@/db/textProgress';
import {
  DEFAULT_FONT_SIZE,
  FONT_SIZE_SETTING,
  lineHeightFor,
  parseFontSize,
  stepFontSize,
} from '@/reader/fontSize';
import {
  chunkTokens,
  isInsideRun,
  nearestRect,
  wordAtFraction,
  wordRange,
  type Rect,
  justifyMargins,
  SLACK_PER_CHUNK,
} from '@/reader/layout';
import { entryAtWord, findEntry, savedWordIndexes, wordIndexesOfEntry } from '@/reader/saved';
import { buildSelection } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

/** Words picked so far; they always belong to a single sentence. */
interface Picked {
  paragraph: number;
  sentence: number;
  wordIndexes: number[];
}

const NOTICE_MS = 2500;
/** How long a finger must rest on a word before sliding selects. */
const HOLD_MS = 350;
/** Movement, in pixels, that turns a touch into a scroll before then. */
const HOLD_SLOP = 10;
interface Justified {
  /** Font size and screen width the margins were worked out for. */
  key: string;
  /** Extra right margin of each chunk, per paragraph; undefined: not justified. */
  margins: (number[] | undefined)[];
}
const NOT_JUSTIFIED: Justified = { key: '', margins: [] };
const MAX_JUSTIFY_RETRIES = 2;
const JUSTIFY_QUIET_MS = 50;
const JUSTIFY_MAX_WAIT_MS = 300;
const FADE_IN_MS = 160;
/** Width of a space in the reading font, as a share of the font size (serif fonts: about a quarter). */
const SPACE_WIDTH_IN_FONT_SIZES = 0.25;
const NOTHING_PICKED: ReadonlySet<number> = new Set();

/** An in-progress press-and-slide selection. */
interface Drag {
  paragraph: number;
  sentence: number;
  anchor: number;
}

export default function ReaderScreen() {
  const { styles } = useThemed(makeStyles);
  // `entry` is the id of a saved word to scroll to and select on opening.
  const { id, entry: entryParam } = useLocalSearchParams<{ id: string; entry?: string }>();
  const { t } = useTranslation();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const text = findText(id, SHOW_DRAFTS);

  const [picked, setPicked] = useState<Picked | null>(null);
  const [saved, setSaved] = useState<SavedWord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const [isRead, setIsRead] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusedEntry = useRef(false);

  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = useRef({ x: 0, y: 0 });
  /** True while the current touch can still turn out to be a short tap. */
  const touchIsTap = useRef(false);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  /** Page position of the page content, measured when a touch starts. */
  const contentOrigin = useRef({ x: 0, y: 0 });
  const paragraphOffsets = useRef<{ x: number; y: number }[]>([]);
  /** Measured boxes of each chunk, per paragraph, relative to the paragraph. */
  const chunkRects = useRef<(Rect | undefined)[][]>([]);

  // Justified lines: extra margins per chunk, worked out from the measured
  // layout. They belong to one font size and screen width; after a change the
  // text is laid out without them first and then measured again.
  const { width: windowWidth } = useWindowDimensions();
  const layoutKey = `${fontSize}:${windowWidth}`;
  const [justified, setJustified] = useState<Justified>(NOT_JUSTIFIED);
  const pageSet = justified.key === layoutKey;
  const margins = pageSet ? justified.margins : NOT_JUSTIFIED.margins;
  // While the lines are being set again (first open, rotation, font size) the
  // page is hidden, then fades in: the words are never seen jumping about.
  const [pageOpacity] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => {
    if (!pageSet) return;
    pageOpacity.setValue(0);
    const fade = Animated.timing(pageOpacity, {
      toValue: 1,
      duration: FADE_IN_MS,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [pageSet, pageOpacity]);
  const paragraphWidths = useRef<number[]>([]);
  /** What the latest justify run worked with; `tries` counts lines that still overflowed. */
  const justifyState = useRef({
    layoutKey,
    fontSize,
    counts: [] as number[],
    current: NOT_JUSTIFIED,
    tries: [] as number[],
  });
  const justifyPending = useRef(new Set<number>());
  const justifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justifyFirstEvent = useRef<number | null>(null);

  const runJustify = useCallback(() => {
    justifyTimer.current = null;
    justifyFirstEvent.current = null;
    const state = justifyState.current;
    const pending = [...justifyPending.current];
    justifyPending.current.clear();
    const fresh = state.current.key !== state.layoutKey;
    if (fresh) state.tries = [];
    const current = fresh ? [] : state.current.margins;
    const next = [...current];
    let changed = fresh;
    const again: number[] = [];
    for (const p of pending) {
      const width = paragraphWidths.current[p];
      const tries = state.tries[p] ?? 0;
      if (!width || !state.counts[p] || tries > MAX_JUSTIFY_RETRIES) continue;
      const result = justifyMargins(
        chunkRects.current[p] ?? [],
        state.counts[p],
        width,
        state.fontSize,
        SLACK_PER_CHUNK * 3 ** tries,
      );
      if (result === null) continue;
      let value: number[] | undefined;
      if (result === 'reflow') {
        // The line breaks are not the natural ones. Without margins that is a
        // layout still on its way; with them a line overflowed: lay the
        // paragraph out plainly and try again with more room.
        if (current[p] === undefined) continue;
        state.tries[p] = tries + 1;
        again.push(p);
      } else {
        value = result;
      }
      const old = current[p];
      const same =
        old === value ||
        (old !== undefined &&
          value !== undefined &&
          old.length === value.length &&
          old.every((margin, i) => Math.abs(margin - value[i]) < 0.2));
      if (same) continue;
      next[p] = value;
      changed = true;
    }
    if (changed) {
      state.current = { key: state.layoutKey, margins: next };
      setJustified(state.current);
    }
    if (again.length > 0) {
      for (const p of again) justifyPending.current.add(p);
      justifyTimer.current ??= setTimeout(runJustify, 120);
    }
  }, []);

  const scheduleJustify = useCallback(
    (p: number) => {
      if (p === 0) return; // the title is not justified
      justifyPending.current.add(p);
      // Layout events arrive in bursts: wait until they stop, so the whole
      // page is justified in one step, but never longer than JUSTIFY_MAX_WAIT_MS.
      const now = Date.now();
      justifyFirstEvent.current ??= now;
      if (justifyTimer.current) clearTimeout(justifyTimer.current);
      const left = justifyFirstEvent.current + JUSTIFY_MAX_WAIT_MS - now;
      justifyTimer.current = setTimeout(runJustify, Math.max(0, Math.min(JUSTIFY_QUIET_MS, left)));
    },
    [runJustify],
  );

  // The title is block 0, so its words can be saved like any other; the
  // paragraphs follow. "paragraph" indexes below refer to these blocks.
  const blocks = useMemo(() => (text ? [[text.title], ...text.paragraphs] : []), [text]);

  const tokens = useMemo(() => blocks.map((block) => block.map(tokenize)), [blocks]);

  // After the font size or the screen width changes, measure every paragraph again.
  useEffect(() => {
    for (let p = 1; p < blocks.length; p++) scheduleJustify(p);
  }, [layoutKey, blocks, scheduleJustify]);
  useEffect(
    () => () => {
      if (justifyTimer.current) clearTimeout(justifyTimer.current);
      justifyTimer.current = null;
    },
    [],
  );

  // Each block as a flat list of chunks, remembering their sentence.
  const paragraphChunks = useMemo(
    () =>
      tokens.map((sentences) =>
        sentences.flatMap((sentenceTokens, sentence) =>
          chunkTokens(sentenceTokens).map((chunk) => ({ ...chunk, sentence })),
        ),
      ),
    [tokens],
  );

  useEffect(() => {
    justifyState.current = {
      ...justifyState.current,
      layoutKey,
      fontSize,
      counts: paragraphChunks.map((chunks) => chunks.length),
    };
  }, [layoutKey, fontSize, paragraphChunks]);

  const savedIndexes = useMemo(
    () =>
      blocks.map((block, p) =>
        block.map((sentence, s) => savedWordIndexes(saved, sentence, tokens[p][s])),
      ),
    [saved, blocks, tokens],
  );

  // When opened from a saved word, select that entry and scroll to it once.
  const focusOnEntry = (words: SavedWord[]) => {
    if (focusedEntry.current || !entryParam) return;
    focusedEntry.current = true;
    const entry = words.find((word) => String(word.id) === entryParam);
    if (!entry) return;
    for (let p = 0; p < blocks.length; p++) {
      const s = blocks[p].indexOf(entry.sentence);
      if (s < 0) continue;
      const wordIndexes = wordIndexesOfEntry(entry, tokens[p][s]);
      if (wordIndexes.length === 0) return;
      setPicked({ paragraph: p, sentence: s, wordIndexes });
      // The layout is measured asynchronously; retry briefly until it is known.
      let attempts = 0;
      const scroll = () => {
        const offset = paragraphOffsets.current[p];
        const chunk = paragraphChunks[p].findIndex(
          (candidate) => candidate.sentence === s && candidate.firstWord >= 0,
        );
        const rect = chunkRects.current[p]?.[chunk];
        if (offset && rect) {
          scrollRef.current?.scrollTo({ y: Math.max(offset.y + rect.y - 96, 0), animated: true });
        } else if (attempts++ < 15) {
          setTimeout(scroll, 100);
        }
      };
      setTimeout(scroll, 100);
      return;
    }
  };

  // Reload on focus so words added elsewhere are marked too.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listWords(db)
        .then((words) => {
          if (cancelled) return;
          setSaved(words);
          focusOnEntry(words);
        })
        .catch(() => {
          // Marking saved words is a convenience; reading still works without it.
        });
      return () => {
        cancelled = true;
      };
      // focusOnEntry only acts once, on the first load.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db]),
  );

  const textId = text?.id;
  useEffect(() => {
    let cancelled = false;
    getSetting(db, FONT_SIZE_SETTING)
      .then((stored) => {
        if (!cancelled) setFontSize(parseFontSize(stored));
      })
      .catch(() => {});
    if (textId) {
      isTextRead(db, textId)
        .then((read) => {
          if (!cancelled) setIsRead(read);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [db, textId]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );

  const showNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };

  if (!text) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t('texts.notFound')}</Text>
      </View>
    );
  }

  /** Finds the word at a point of the screen, if there is one. */
  const wordAt = (pageX: number, pageY: number): Drag | null => {
    const x = pageX - contentOrigin.current.x;
    const y = pageY - contentOrigin.current.y;
    for (let p = 0; p < paragraphChunks.length; p++) {
      const offset = paragraphOffsets.current[p];
      const rects = chunkRects.current[p];
      if (!offset || !rects) continue;
      const localX = x - offset.x;
      const localY = y - offset.y;
      const hit = rects.findIndex(
        (rect) =>
          rect &&
          localX >= rect.x &&
          localX <= rect.x + rect.width &&
          localY >= rect.y &&
          localY <= rect.y + rect.height,
      );
      const rect = rects[hit];
      if (!rect) continue;
      const chunk = paragraphChunks[p][hit];
      const wordIndex = wordAtFraction(chunk, (localX - rect.x) / rect.width);
      return wordIndex < 0 ? null : { paragraph: p, sentence: chunk.sentence, anchor: wordIndex };
    }
    return null;
  };

  const measureContent = (then?: () => void) => {
    contentRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      contentOrigin.current = { x: pageX, y: pageY };
      then?.();
    });
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  // A short tap on a word adds it to (or removes it from) the selection; a tap
  // anywhere else clears the selection.
  const onTap = (pageX: number, pageY: number) => {
    const word = wordAt(pageX, pageY);
    setNotice(null);
    setPicked((current) => {
      if (!word) return null;
      const { paragraph, sentence, anchor: wordIndex } = word;
      const sameSentence =
        current && current.paragraph === paragraph && current.sentence === sentence;
      if (!sameSentence) {
        // Tapping a word saved from this sentence selects the whole saved
        // entry, so that a phrase can be removed in one go.
        const sentenceTokens = tokens[paragraph][sentence];
        const entry = entryAtWord(saved, blocks[paragraph][sentence], sentenceTokens, wordIndex);
        return {
          paragraph,
          sentence,
          wordIndexes: entry ? wordIndexesOfEntry(entry, sentenceTokens) : [wordIndex],
        };
      }
      const wordIndexes = current.wordIndexes.includes(wordIndex)
        ? current.wordIndexes.filter((index) => index !== wordIndex)
        : [...current.wordIndexes, wordIndex];
      return wordIndexes.length > 0 ? { ...current, wordIndexes } : null;
    });
  };

  // All touches on the page are handled here rather than with Text.onPress, so
  // that one finger can tap, hold, and then slide. Holding a word selects it;
  // sliding on from there extends the selection within the sentence.
  const onTouchStart = (event: GestureResponderEvent) => {
    clearHold();
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const start = { x: touch.pageX, y: touch.pageY };
    holdStart.current = start;
    touchIsTap.current = true;
    measureContent();
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      touchIsTap.current = false;
      const word = wordAt(start.x, start.y);
      if (!word) return;
      drag.current = word;
      setNotice(null);
      setPicked({
        paragraph: word.paragraph,
        sentence: word.sentence,
        wordIndexes: [word.anchor],
      });
      setDragging(true); // stops the page scrolling under the finger
    }, HOLD_MS);
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const current = drag.current;
    if (!current) {
      // Moving before the hold time is a scroll, not a selection.
      const moved =
        Math.abs(touch.pageX - holdStart.current.x) + Math.abs(touch.pageY - holdStart.current.y);
      if (moved > HOLD_SLOP) {
        touchIsTap.current = false;
        clearHold();
      }
      return;
    }
    const offset = paragraphOffsets.current[current.paragraph] ?? { x: 0, y: 0 };
    const x = touch.pageX - contentOrigin.current.x - offset.x;
    const y = touch.pageY - contentOrigin.current.y - offset.y;

    // Only chunks of the sentence the drag started in can be reached.
    const chunks = paragraphChunks[current.paragraph];
    const rects = (chunkRects.current[current.paragraph] ?? []).map((rect, index) =>
      chunks[index]?.sentence === current.sentence && chunks[index].firstWord >= 0
        ? rect
        : undefined,
    );
    const hit = nearestRect(rects, x, y);
    if (hit < 0) return;
    const wordIndexes = wordRange(current.anchor, chunks[hit]);
    setPicked((previous) =>
      previous &&
      previous.wordIndexes.length === wordIndexes.length &&
      previous.wordIndexes[0] === wordIndexes[0]
        ? previous
        : { paragraph: current.paragraph, sentence: current.sentence, wordIndexes },
    );
  };

  const onTouchEnd = () => {
    clearHold();
    if (drag.current) {
      // The selection stays; lifting the finger only ends the slide.
      drag.current = null;
      setDragging(false);
    } else if (touchIsTap.current) {
      const { x, y } = holdStart.current;
      measureContent(() => onTap(x, y));
    }
    touchIsTap.current = false;
  };

  // The system took the touch away, usually because the page started scrolling.
  const onTouchCancel = () => {
    clearHold();
    touchIsTap.current = false;
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
  };

  const pickedSet = new Set(picked?.wordIndexes ?? []);
  const pickedSentence = picked ? blocks[picked.paragraph][picked.sentence] : null;
  const selection =
    picked && pickedSentence
      ? buildSelection(
          pickedSentence,
          tokens[picked.paragraph][picked.sentence],
          picked.wordIndexes,
        )
      : null;

  const savedEntry =
    selection && pickedSentence
      ? findEntry(saved, pickedSentence, selection.normalized)
      : undefined;

  const onDelete = async () => {
    if (!savedEntry) return;
    try {
      await deleteWord(db, savedEntry.id);
      setSaved((current) => current.filter((entry) => entry.id !== savedEntry.id));
      setPicked(null);
      showNotice(t('reader.deleted', { word: savedEntry.surface }));
    } catch {
      showNotice(t('reader.deleteFailed'));
    }
  };

  const changeFontSize = (direction: 1 | -1) => {
    const next = stepFontSize(fontSize, direction);
    setFontSize(next);
    setSetting(db, FONT_SIZE_SETTING, String(next)).catch(() => {});
  };

  const toggleRead = () => {
    const next = !isRead;
    setIsRead(next);
    setTextRead(db, text.id, next).catch(() => setIsRead(!next));
  };

  const onSave = async () => {
    if (!selection || !pickedSentence) return;
    try {
      const result = await saveWord(db, {
        ...selection,
        sentence: pickedSentence,
        sourceType: 'text',
        sourceTextId: text.id,
      });
      setPicked(null);
      showNotice(
        t(result.created ? 'reader.saved' : 'reader.alreadySaved', { word: selection.surface }),
      );
      if (result.created) setSaved((current) => [result.word, ...current]);
    } catch {
      showNotice(t('reader.saveFailed'));
    }
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: text.title,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <Pressable
                hitSlop={8}
                onPress={() => changeFontSize(-1)}
                accessibilityLabel={t('reader.smallerText')}
              >
                <Text style={styles.headerButtonSmall}>A</Text>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() => changeFontSize(1)}
                accessibilityLabel={t('reader.largerText')}
              >
                <Text style={styles.headerButtonLarge}>A</Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} scrollEnabled={!dragging}>
        <Animated.View
          ref={contentRef}
          collapsable={false}
          style={[
            styles.content,
            {
              opacity: pageSet ? pageOpacity : 0,
              paddingLeft: spacing.md + insets.left,
              // Each line ends with the space after its last word.
              paddingRight: Math.max(
                0,
                spacing.md + insets.right - fontSize * SPACE_WIDTH_IN_FONT_SIZES,
              ),
            },
          ]}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
        >
          <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
          {paragraphChunks.map((chunks, p) => (
            <View
              key={p}
              style={p === 0 ? styles.titleBlock : styles.paragraph}
              onLayout={(event) => {
                const { x, y, width } = event.nativeEvent.layout;
                paragraphOffsets.current[p] = { x, y };
                paragraphWidths.current[p] = width;
                scheduleJustify(p);
              }}
            >
              {chunks.map((chunk, c) => {
                const s = chunk.sentence;
                const pickedHere =
                  picked?.paragraph === p && picked.sentence === s ? pickedSet : NOTHING_PICKED;
                const gap = margins[p]?.[c] ?? 0;
                return (
                  <Fragment key={c}>
                    <Text
                      style={
                        p === 0
                          ? styles.titleChunk
                          : [styles.chunk, { fontSize, lineHeight: lineHeightFor(fontSize) }]
                      }
                      onLayout={(event) => {
                        (chunkRects.current[p] ??= [])[c] = event.nativeEvent.layout;
                        scheduleJustify(p);
                      }}
                    >
                      {chunk.pieces.map((piece, index) => {
                        if (piece.wordIndex < 0) {
                          // Punctuation between two selected words joins the highlight.
                          return isInsideRun(pickedHere, piece.after) ? (
                            <Text key={index} style={styles.picked}>
                              {piece.text}
                            </Text>
                          ) : (
                            piece.text
                          );
                        }
                        return (
                          <Text
                            key={index}
                            style={[
                              savedIndexes[p][s].has(piece.wordIndex) && styles.saved,
                              pickedHere.has(piece.wordIndex) && styles.picked,
                            ]}
                          >
                            {piece.text}
                          </Text>
                        );
                      })}
                      {c < chunks.length - 1 && (
                        <Text style={isInsideRun(pickedHere, chunk.endsAfter) && styles.picked}>
                          {' '}
                        </Text>
                      )}
                    </Text>
                    {gap > 0 && (
                      // The extra space of a justified line; part of the
                      // highlight when the words on both sides are selected.
                      <View
                        style={[
                          { width: gap },
                          isInsideRun(pickedHere, chunk.endsAfter) && styles.picked,
                        ]}
                      />
                    )}
                  </Fragment>
                );
              })}
            </View>
          ))}
        </Animated.View>
        <Pressable
          style={[styles.readButton, isRead && styles.readButtonDone]}
          onPress={toggleRead}
        >
          <Text style={[styles.readButtonText, isRead && styles.readButtonTextDone]}>
            {t(isRead ? 'reader.read' : 'reader.markRead')}
          </Text>
        </Pressable>
      </ScrollView>

      <View
        style={[
          styles.bar,
          {
            paddingBottom: Math.max(insets.bottom, spacing.md),
            paddingLeft: spacing.md + insets.left,
            paddingRight: spacing.md + insets.right,
          },
        ]}
      >
        {selection ? (
          <>
            <View style={styles.barWordRow}>
              <Text style={[styles.barWord, styles.barWordText]} numberOfLines={2}>
                {selection.surface}
              </Text>
              <SpeakButton text={selection.surface} />
            </View>
            <Text style={styles.barHint}>
              {t(savedEntry ? 'reader.savedHint' : 'reader.phraseHint')}
            </Text>
            <View style={styles.barButtons}>
              <Pressable
                style={[styles.button, styles.buttonSecondary]}
                onPress={() => setPicked(null)}
              >
                <Text style={styles.buttonSecondaryText}>{t('reader.cancel')}</Text>
              </Pressable>
              {savedEntry ? (
                <Pressable style={[styles.button, styles.buttonDanger]} onPress={onDelete}>
                  <Text style={styles.buttonPrimaryText}>{t('reader.delete')}</Text>
                </Pressable>
              ) : (
                <Pressable style={[styles.button, styles.buttonPrimary]} onPress={onSave}>
                  <Text style={styles.buttonPrimaryText}>{t('reader.save')}</Text>
                </Pressable>
              )}
            </View>
          </>
        ) : (
          <Text style={notice ? styles.notice : styles.barHint}>{notice ?? t('reader.hint')}</Text>
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    muted: { color: colors.muted },
    scroll: { flexGrow: 1 },
    headerButtons: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.md,
      paddingHorizontal: spacing.sm,
    },
    headerButtonSmall: { fontSize: 15, fontWeight: '700', color: colors.text },
    headerButtonLarge: { fontSize: 22, fontWeight: '700', color: colors.text },
    readButton: {
      marginHorizontal: spacing.md,
      marginBottom: spacing.lg,
      alignItems: 'center',
      paddingVertical: 13,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    readButtonDone: { borderColor: colors.text },
    readButtonText: { fontSize: 15, color: colors.text },
    readButtonTextDone: { color: colors.text, fontWeight: '600' },
    content: {
      flexGrow: 1,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
    },
    level: {
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
      textTransform: 'uppercase',
    },
    titleBlock: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginTop: spacing.sm,
      marginBottom: spacing.lg,
    },
    titleChunk: {
      fontFamily: readingFont,
      fontSize: 28,
      lineHeight: 38,
      fontWeight: '700',
      color: colors.text,
    },
    paragraph: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md + 2 },
    chunk: { fontFamily: readingFont, fontSize: 19, lineHeight: 32, color: colors.text },
    picked: { backgroundColor: colors.selected },
    saved: { color: colors.savedText, textDecorationLine: 'underline' },
    bar: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
      paddingTop: spacing.md,
    },
    barWordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    barWordText: { flex: 1 },
    barWord: { fontFamily: readingFont, fontSize: 21, fontWeight: '700', color: colors.text },
    barHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
    notice: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 2 },
    barButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    button: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: radius.md },
    buttonPrimary: { backgroundColor: colors.primary },
    buttonDanger: { backgroundColor: colors.danger },
    buttonPrimaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
    buttonSecondary: { borderWidth: 1, borderColor: colors.border },
    buttonSecondaryText: { color: colors.text, fontSize: 16 },
  });
