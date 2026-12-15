import { useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { listWordsForText, saveWord, type SavedWord } from '@/db/savedWords';
import { buildSelection } from '@/reader/selection';
import { tokenize, type Token } from '@/reader/tokenize';

/** Words picked so far; they always belong to a single sentence. */
interface Picked {
  paragraph: number;
  sentence: number;
  wordIndexes: number[];
}

const NOTICE_MS = 2500;

/** For each sentence, the word positions that are already saved. */
function savedWordIndexes(saved: SavedWord[], sentence: string, tokens: Token[]): Set<number> {
  const result = new Set<number>();
  for (const entry of saved) {
    if (entry.sentence !== sentence) continue;
    for (const token of tokens) {
      if (!token.isWord) continue;
      if (entry.spans.some(([start, end]) => token.start >= start && token.end <= end)) {
        result.add(token.wordIndex);
      }
    }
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

  const tokens = useMemo(
    () => text?.paragraphs.map((paragraph) => paragraph.map(tokenize)) ?? [],
    [text],
  );

  const textId = text?.id;
  useEffect(() => {
    if (!textId) return;
    let cancelled = false;
    listWordsForText(db, textId)
      .then((words) => {
        if (!cancelled) setSaved(words);
      })
      .catch(() => {
        // Marking saved words is a convenience; reading still works without it.
      });
    return () => {
      cancelled = true;
    };
  }, [db, textId]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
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
      if (result.created) setSaved((current) => [...current, result.word]);
    } catch {
      showNotice(t('reader.saveFailed'));
    }
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: text.title }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
        <Text style={styles.title}>{text.title}</Text>
        {text.paragraphs.map((paragraph, p) => (
          <Text key={p} style={styles.paragraph}>
            {paragraph.map((sentence, s) => {
              const isPickedSentence = picked?.paragraph === p && picked.sentence === s;
              const savedIndexes = savedWordIndexes(saved, sentence, tokens[p][s]);
              return (
                <Text key={s}>
                  {tokens[p][s].map((token, index) => {
                    if (!token.isWord) return token.text;
                    const isPicked =
                      isPickedSentence && picked.wordIndexes.includes(token.wordIndex);
                    return (
                      <Text
                        key={index}
                        onPress={() => onWordPress(p, s, token.wordIndex)}
                        suppressHighlighting
                        style={
                          isPicked
                            ? styles.picked
                            : savedIndexes.has(token.wordIndex)
                              ? styles.saved
                              : undefined
                        }
                      >
                        {token.text}
                      </Text>
                    );
                  })}
                  {s < paragraph.length - 1 ? ' ' : ''}
                </Text>
              );
            })}
          </Text>
        ))}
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
  paragraph: { fontSize: 19, lineHeight: 32, color: colors.text, marginBottom: spacing.md },
  picked: { backgroundColor: colors.selected },
  saved: { backgroundColor: colors.saved },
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
