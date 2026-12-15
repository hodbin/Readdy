import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { colors, spacing } from '@/components/theme';
import { ALL_TEXTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { deleteWord, listWords, type SavedWord } from '@/db/savedWords';

function sourceName(word: SavedWord, manualLabel: string): string {
  if (word.sourceTextId) {
    return ALL_TEXTS.find((text) => text.id === word.sourceTextId)?.title ?? word.sourceTextId;
  }
  return word.sourceLabel ?? manualLabel;
}

export default function WordsScreen() {
  const { t, i18n } = useTranslation();
  const db = useDb();
  const [words, setWords] = useState<SavedWord[]>([]);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      setWords(await listWords(db));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [db]);

  // Reload whenever the tab comes into view, e.g. after saving in the reader.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const confirmDelete = (word: SavedWord) => {
    Alert.alert(t('words.deleteTitle'), t('words.deleteMessage', { word: word.surface }), [
      { text: t('words.cancel'), style: 'cancel' },
      {
        text: t('words.delete'),
        style: 'destructive',
        onPress: async () => {
          await deleteWord(db, word.id);
          await reload();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={words}
        keyExtractor={(word) => String(word.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          words.length > 0 ? (
            <Text style={styles.total}>{t('words.total', { n: words.length })}</Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Text style={styles.empty}>{failed ? t('words.loadFailed') : t('words.empty')}</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.word}>{item.surface}</Text>
              <Pressable onPress={() => confirmDelete(item)} hitSlop={12}>
                <Text style={styles.delete}>{t('words.delete')}</Text>
              </Pressable>
            </View>
            <HighlightedSentence
              sentence={item.sentence}
              spans={item.spans}
              style={styles.sentence}
            />
            {item.note && <Text style={styles.note}>{item.note}</Text>}
            <Text style={styles.meta}>
              {sourceName(item, t('words.sourceManual'))} ·{' '}
              {new Date(item.createdAt).toLocaleDateString(i18n.language)}
            </Text>
          </View>
        )}
      />
      <Link href="/add-word" asChild>
        <Pressable style={styles.addButton} android_ripple={{ color: colors.selected }}>
          <Text style={styles.addButtonText}>+ {t('words.add')}</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: spacing.md, paddingBottom: 96 },
  total: { fontSize: 13, color: colors.muted, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  word: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.text },
  delete: { fontSize: 14, color: colors.danger },
  sentence: { marginTop: spacing.xs, fontSize: 16, lineHeight: 24, color: colors.text },
  note: { marginTop: spacing.xs, fontSize: 15, color: colors.primary },
  meta: { marginTop: spacing.sm, fontSize: 12, color: colors.muted },
  empty: {
    textAlign: 'center',
    color: colors.muted,
    marginTop: spacing.lg,
    lineHeight: 22,
    paddingHorizontal: spacing.md,
  },
  addButton: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    elevation: 3,
  },
  addButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
});
