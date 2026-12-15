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
import { chunkTokens, nearestRect, wordRange, type Rect } from '@/reader/layout';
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
  const ignorePress = useRef(false);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  /** Page position of the text container, measured when a drag starts. */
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

  const onWordPress = (paragraph: number, sentence: number, wordIndex: number) => {
    // Lifting the finger after a hold also counts as a press; ignore that one.
    if (ignorePress.current) return;
    setNotice(null);
    setPicked((current) => {
      const sameSentence =
        current && current.paragraph === paragraph && current.sentence === sentence;
      if (!sameSentence) return { paragraph, sentence, wordIndexes: [wordIndex] };
      const wordIndexes = current.wordIndexes.includes(wordIndex)
        ? current.wordIndexes.filter((index) => index !== wordIndex)
        : [...current.wordIndexes, wordIndex];
      return wordIndexes.length > 0 ? { ...current, wordIndexes } : null;
    });
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  // Press and hold a word, then slide to select the words up to the finger.
  // Long presses are timed here rather than with Text.onLongPress so that the
  // same finger can go on to drag.
  const onTouchStart = (event: GestureResponderEvent) => {
    clearHold();
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const start = { x: touch.pageX, y: touch.pageY };
    holdStart.current = start;
    contentRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      contentOrigin.current = { x: pageX, y: pageY };
    });
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      const x = start.x - contentOrigin.current.x;
      const y = start.y - contentOrigin.current.y;
      for (let p = 0; p < paragraphChunks.length; p++) {
        const offset = paragraphOffsets.current[p];
        const rects = chunkRects.current[p];
        if (!offset || !rects) continue;
        const hit = rects.findIndex(
          (rect) =>
            rect &&
            x - offset.x >= rect.x &&
            x - offset.x <= rect.x + rect.width &&
            y - offset.y >= rect.y &&
            y - offset.y <= rect.y + rect.height,
        );
        const chunk = hit >= 0 ? paragraphChunks[p][hit] : undefined;
        if (!chunk || chunk.firstWord < 0) continue;
        drag.current = { paragraph: p, sentence: chunk.sentence, anchor: chunk.firstWord };
        setNotice(null);
        setPicked({ paragraph: p, sentence: chunk.sentence, wordIndexes: [chunk.firstWord] });
        setDragging(true); // stops the page scrolling under the finger
        return;
      }
    }, HOLD_MS);
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const current = drag.current;
    if (!current) {
      // Moving before the hold time is a scroll, not a selection.
      const moved =
        Math.abs(touch.pageX - holdStart.current.x) + Math.abs(touch.pageY - holdStart.current.y);
      if (moved > HOLD_SLOP) clearHold();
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

  const endDrag = () => {
    clearHold();
    if (!drag.current) return;
    drag.current = null;
    ignorePress.current = true;
    setTimeout(() => {
      ignorePress.current = false;
    }, 300);
    setDragging(false);
  };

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
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={!dragging}>
        <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
        <Text style={styles.title}>{text.title}</Text>
        <View
          ref={contentRef}
          collapsable={false}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={endDrag}
          onTouchCancel={endDrag}
        >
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
                const isPickedSentence = picked?.paragraph === p && picked.sentence === s;
                return (
                  <Text
                    key={c}
                    style={styles.chunk}
                    onLayout={(event) => {
                      (chunkRects.current[p] ??= [])[c] = event.nativeEvent.layout;
                    }}
                  >
                    {chunk.pieces.map((piece, index) => {
                      if (piece.wordIndex < 0) return piece.text;
                      const isPicked =
                        isPickedSentence && picked.wordIndexes.includes(piece.wordIndex);
                      return (
                        <Text
                          key={index}
                          onPress={() => onWordPress(p, s, piece.wordIndex)}
                          suppressHighlighting
                          style={[
                            savedIndexes[p][s].has(piece.wordIndex) && styles.saved,
                            isPicked && styles.picked,
                          ]}
                        >
                          {piece.text}
                        </Text>
                      );
                    })}
                    {c < chunks.length - 1 ? ' ' : ''}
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
  content: { padding: spacing.lg, paddingBottom: spacing.lg * 2 },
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
