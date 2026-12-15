import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { listWords, saveWord, type SavedWord } from '@/db/savedWords';
import {
  chunkTokens,
  isInsideRun,
  nearestRect,
  wordAtFraction,
  wordRange,
  type Rect,
} from '@/reader/layout';
import { buildSelection } from '@/reader/selection';
import { normalize, tokenize, type Token } from '@/reader/tokenize';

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
const NOTHING_PICKED: ReadonlySet<number> = new Set();

/** An in-progress press-and-slide selection. */
interface Drag {
  paragraph: number;
  sentence: number;
  anchor: number;
}

/**
 * Word positions to mark as saved in one sentence: the exact places that were
 * saved, plus any other occurrence of a saved single word.
 */
function savedWordIndexes(saved: SavedWord[], sentence: string, tokens: Token[]): Set<number> {
  const singleWords = new Set(
    saved.filter((entry) => !entry.normalized.includes(' ')).map((entry) => entry.normalized),
  );
  const here = saved.filter((entry) => entry.sentence === sentence);
  const result = new Set<number>();
  for (const token of tokens) {
    if (!token.isWord) continue;
    const savedHere = here.some((entry) =>
      entry.spans.some(([start, end]) => token.start >= start && token.end <= end),
    );
    if (savedHere || singleWords.has(normalize(token.text))) result.add(token.wordIndex);
  }
  return result;
}

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const text = findText(id, SHOW_DRAFTS);

  const [picked, setPicked] = useState<Picked | null>(null);
  const [saved, setSaved] = useState<SavedWord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const tokens = useMemo(
    () => text?.paragraphs.map((paragraph) => paragraph.map(tokenize)) ?? [],
    [text],
  );

  // Each paragraph as a flat list of chunks, remembering their sentence.
  const paragraphChunks = useMemo(
    () =>
      tokens.map((sentences) =>
        sentences.flatMap((sentenceTokens, sentence) =>
          chunkTokens(sentenceTokens).map((chunk) => ({ ...chunk, sentence })),
        ),
      ),
    [tokens],
  );

  const savedIndexes = useMemo(
    () =>
      text?.paragraphs.map((paragraph, p) =>
        paragraph.map((sentence, s) => savedWordIndexes(saved, sentence, tokens[p][s])),
      ) ?? [],
    [saved, text, tokens],
  );

  // Reload on focus so words added elsewhere are marked too.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listWords(db)
        .then((words) => {
          if (!cancelled) setSaved(words);
        })
        .catch(() => {
          // Marking saved words is a convenience; reading still works without it.
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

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
      if (!sameSentence) return { paragraph, sentence, wordIndexes: [wordIndex] };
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
  const pickedSentence = picked ? text.paragraphs[picked.paragraph][picked.sentence] : null;
  const selection =
    picked && pickedSentence
      ? buildSelection(
          pickedSentence,
          tokens[picked.paragraph][picked.sentence],
          picked.wordIndexes,
        )
      : null;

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
      <Stack.Screen options={{ title: text.title }} />
      <ScrollView contentContainerStyle={styles.scroll} scrollEnabled={!dragging}>
        <View
          ref={contentRef}
          collapsable={false}
          style={styles.content}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
        >
          <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
          <Text style={styles.title}>{text.title}</Text>
          {paragraphChunks.map((chunks, p) => (
            <View
              key={p}
              style={styles.paragraph}
              onLayout={(event) => {
                const { x, y } = event.nativeEvent.layout;
                paragraphOffsets.current[p] = { x, y };
              }}
            >
              {chunks.map((chunk, c) => {
                const s = chunk.sentence;
                const pickedHere =
                  picked?.paragraph === p && picked.sentence === s ? pickedSet : NOTHING_PICKED;
                return (
                  <Text
                    key={c}
                    style={styles.chunk}
                    onLayout={(event) => {
                      (chunkRects.current[p] ??= [])[c] = event.nativeEvent.layout;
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
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {selection ? (
          <>
            <Text style={styles.barWord} numberOfLines={2}>
              {selection.surface}
            </Text>
            <Text style={styles.barHint}>{t('reader.phraseHint')}</Text>
            <View style={styles.barButtons}>
              <Pressable
                style={[styles.button, styles.buttonSecondary]}
                onPress={() => setPicked(null)}
              >
                <Text style={styles.buttonSecondaryText}>{t('reader.cancel')}</Text>
              </Pressable>
              <Pressable style={[styles.button, styles.buttonPrimary]} onPress={onSave}>
                <Text style={styles.buttonPrimaryText}>{t('reader.save')}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <Text style={notice ? styles.notice : styles.barHint}>{notice ?? t('reader.hint')}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.muted },
  scroll: { flexGrow: 1 },
  content: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.lg * 2 },
  level: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  paragraph: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md },
  chunk: { fontSize: 19, lineHeight: 32, color: colors.text },
  picked: { backgroundColor: colors.selected },
  saved: { color: colors.savedText, fontWeight: '700' },
  bar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  barWord: { fontSize: 20, fontWeight: '700', color: colors.text },
  barHint: { fontSize: 14, color: colors.muted, marginTop: 2 },
  notice: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 2 },
  barButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  button: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonPrimaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
  buttonSecondary: { borderWidth: 1, borderColor: colors.border },
  buttonSecondaryText: { color: colors.text, fontSize: 16 },
});
