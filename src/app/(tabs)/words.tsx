import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { HighlightedSentence } from '@/components/HighlightedSentence';
import { spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { WordSheet } from '@/components/WordSheet';
import { ALL_TEXTS, findText, SHOW_DRAFTS } from '@/content';
import { titleOfChapter } from '@/content/chapters';
import { meaningOf } from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import { parseOwnTextId } from '@/db/ownTexts';
import { listWordProgress, resetWordProgress, setWordSuspended } from '@/db/reviewCards';
import { deleteWord, deleteWords, listWords, updateNote, type SavedWord } from '@/db/savedWords';
import type { WordProgress } from '@/review/stats';
import { filterWords, sourceFilters } from '@/words/filters';
import { searchWords } from '@/words/search';

function textTitle(textId: string): string | undefined {
  return ALL_TEXTS.find((text) => text.id === textId)?.title ?? titleOfChapter(textId);
}

/** Filter key for words answered wrong more than once. */
const DIFFICULT = 'difficult';

function sourceName(word: SavedWord, manualLabel: string): string {
  if (word.sourceTextId)
    return textTitle(word.sourceTextId) ?? word.sourceLabel ?? word.sourceTextId;
  return word.sourceLabel ?? manualLabel;
}

export default function WordsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t, i18n } = useTranslation();
  const db = useDb();
  const router = useRouter();
  const [words, setWords] = useState<SavedWord[]>([]);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<Map<number, WordProgress>>(new Map());

  const reload = useCallback(async () => {
    try {
      // Both are read before either is shown: the list is laid out once.
      const [allWords, allProgress] = [await listWords(db), await listWordProgress(db)];
      setWords(allWords);
      setProgress(allProgress);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [db]);

  // The tab is built when the app starts, so that it is ready when opened.
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  // Reload whenever the tab comes into view, e.g. after saving in the reader.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const [filterKey, setFilterKey] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SavedWord | null>(null);

  const difficult = useMemo(
    () => words.filter((word) => progress.get(word.id)?.difficult),
    [words, progress],
  );
  const filters = useMemo(
    () => [
      ...(difficult.length > 0
        ? [{ key: DIFFICULT, label: t('words.filterDifficult'), count: difficult.length }]
        : []),
      ...sourceFilters(words, textTitle),
    ],
    [words, difficult, t],
  );
  // If the last word of the chosen filter is gone, fall back to everything.
  const activeKey = filters.some((filter) => filter.key === filterKey) ? filterKey : null;
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () => searchWords(activeKey === DIFFICULT ? difficult : filterWords(words, activeKey), query),
    [words, difficult, activeKey, query],
  );
  const [toReset, setToReset] = useState<SavedWord | null>(null);

  const [opened, setOpened] = useState<SavedWord | null>(null);
  // An in-app text that is visible, or one of the user's own.
  const openedTextId =
    opened?.sourceTextId &&
    (parseOwnTextId(opened.sourceTextId) !== null ||
      findText(opened.sourceTextId, SHOW_DRAFTS) ||
      titleOfChapter(opened.sourceTextId) !== undefined)
      ? opened.sourceTextId
      : null;

  const onToggleSuspended = async () => {
    const word = opened;
    setOpened(null);
    if (!word) return;
    try {
      await setWordSuspended(db, word.id, progress.get(word.id)?.status !== 'suspended');
    } finally {
      await reload();
    }
  };

  const onConfirmReset = async () => {
    const word = toReset;
    setToReset(null);
    if (!word) return;
    try {
      await resetWordProgress(db, word.id);
    } finally {
      await reload();
    }
  };

  const statusLine = (word: SavedWord) => {
    const state = progress.get(word.id);
    if (!state) return '';
    const label = t(`words.status.${state.status}`);
    if (state.nextDue === null) return ` · ${label}`;
    const date = new Date(state.nextDue).toLocaleDateString(i18n.language, {
      day: 'numeric',
      month: 'short',
    });
    return ` · ${label}, ${t('words.nextDue', { date })}`;
  };

  const onSaveNote = async (note: string) => {
    const word = opened;
    setOpened(null);
    if (!word) return;
    try {
      await updateNote(db, word.id, note);
    } finally {
      await reload();
    }
  };

  // Multi-select: a long press on a card starts it, taps then toggle cards.
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number> | null>(null);
  const [confirmMany, setConfirmMany] = useState(false);
  const selecting = selectedIds !== null;
  // Only cards that are on screen count, so a filter change cannot hide a
  // selected card that would then be deleted unseen.
  const selectedShown = useMemo(
    () => (selectedIds ? shown.filter((word) => selectedIds.has(word.id)) : []),
    [selectedIds, shown],
  );
  const allSelected = shown.length > 0 && selectedShown.length === shown.length;

  const toggleSelected = (id: number) => {
    setSelectedIds((current) => {
      const next = new Set(current ?? []);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  // The Android back button leaves selection mode instead of the screen.
  useEffect(() => {
    if (!selecting) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedIds(null);
      return true;
    });
    return () => subscription.remove();
  }, [selecting]);

  const onConfirmDelete = async () => {
    const word = toDelete;
    setToDelete(null);
    if (!word) return;
    try {
      await deleteWord(db, word.id);
    } finally {
      await reload();
    }
  };

  const onConfirmDeleteMany = async () => {
    const ids = selectedShown.map((word) => word.id);
    setConfirmMany(false);
    setSelectedIds(null);
    try {
      await deleteWords(db, ids);
    } finally {
      await reload();
    }
  };

  return (
    <View style={styles.screen}>
      {words.length > 0 && (
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder={t('words.search')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      )}
      {!selecting && (
        <View style={styles.addRow}>
          <Link href="/capture" asChild>
            <Pressable style={styles.addInRow} android_ripple={{ color: colors.selected }}>
              <Ionicons name="camera-outline" size={18} color={colors.text} />
              <Text style={styles.addButtonText}>{t('words.addByCamera')}</Text>
            </Pressable>
          </Link>
          <Link href="/add-word" asChild>
            <Pressable style={styles.addInRow} android_ripple={{ color: colors.selected }}>
              <Ionicons name="add" size={18} color={colors.text} />
              <Text style={styles.addButtonText}>{t('words.add')}</Text>
            </Pressable>
          </Link>
        </View>
      )}
      {(filters.length > 1 || difficult.length > 0) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
        >
          {[{ key: null, label: t('words.filterAll'), count: words.length }, ...filters].map(
            (filter) => {
              const active = filter.key === activeKey;
              return (
                <Pressable
                  key={filter.key ?? 'all'}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setFilterKey(filter.key)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {filter.label ?? t('words.filterNoSource')} · {filter.count}
                  </Text>
                </Pressable>
              );
            },
          )}
        </ScrollView>
      )}
      {selecting && (
        <View style={styles.selectionBar}>
          <Text style={styles.selectionCount}>
            {t('words.selected', { n: selectedShown.length })}
          </Text>
          <Pressable
            hitSlop={8}
            onPress={() =>
              setSelectedIds(allSelected ? new Set() : new Set(shown.map((word) => word.id)))
            }
          >
            <Text style={styles.selectionAction}>
              {t(allSelected ? 'words.selectNone' : 'words.selectAll')}
            </Text>
          </Pressable>
          <Pressable hitSlop={8} onPress={() => setSelectedIds(null)}>
            <Text style={styles.selectionAction}>{t('words.cancel')}</Text>
          </Pressable>
        </View>
      )}
      <FlatList
        data={shown}
        extraData={selectedIds}
        style={styles.listView}
        keyExtractor={(word) => String(word.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          words.length > 0 ? (
            <Text style={styles.total}>{t('words.total', { n: shown.length })}</Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {failed
              ? t('words.loadFailed')
              : words.length > 0
                ? t('words.noMatch')
                : t('words.empty')}
          </Text>
        }
        renderItem={({ item }) => {
          const isSelected = selectedIds?.has(item.id) ?? false;
          return (
            <Pressable
              style={[styles.card, isSelected && styles.cardSelected]}
              onLongPress={() => toggleSelected(item.id)}
              onPress={() => (selecting ? toggleSelected(item.id) : setOpened(item))}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.word}>{item.surface}</Text>
              </View>
              <HighlightedSentence
                sentence={item.sentence}
                spans={item.spans}
                style={styles.sentence}
              />
              {meaningOf(item) && <Text style={styles.note}>{meaningOf(item)}</Text>}
              <Text style={styles.meta}>
                {sourceName(
                  item,
                  t(item.sourceType === 'camera' ? 'words.sourceCamera' : 'words.sourceManual'),
                )}{' '}
                · {new Date(item.createdAt).toLocaleDateString(i18n.language)}
                {statusLine(item)}
              </Text>
            </Pressable>
          );
        }}
      />
      {opened && (
        <WordSheet
          key={opened.id}
          word={opened}
          onOpenText={
            openedTextId
              ? () => {
                  const target = opened;
                  setOpened(null);
                  router.push({
                    pathname: '/reader/[id]',
                    params: { id: openedTextId, entry: String(target.id) },
                  });
                }
              : undefined
          }
          onSaveNote={onSaveNote}
          onClose={() => setOpened(null)}
          onDelete={() => {
            setToDelete(opened);
            setOpened(null);
          }}
          suspended={progress.get(opened.id)?.status === 'suspended'}
          onToggleSuspended={() => void onToggleSuspended()}
          onReset={
            progress.get(opened.id)?.status === 'new'
              ? undefined
              : () => {
                  setToReset(opened);
                  setOpened(null);
                }
          }
        />
      )}
      <ConfirmDialog
        visible={toReset !== null}
        title={t('wordSheet.resetTitle')}
        message={t('wordSheet.resetMessage')}
        confirmLabel={t('wordSheet.resetConfirm')}
        cancelLabel={t('words.cancel')}
        onConfirm={() => void onConfirmReset()}
        onCancel={() => setToReset(null)}
      />
      <ConfirmDialog
        visible={toDelete !== null}
        title={t('words.deleteTitle')}
        message={toDelete ? t('words.deleteMessage', { word: toDelete.surface }) : undefined}
        confirmLabel={t('words.delete')}
        cancelLabel={t('words.cancel')}
        destructive
        onConfirm={onConfirmDelete}
        onCancel={() => setToDelete(null)}
      />
      <ConfirmDialog
        visible={confirmMany}
        title={t('words.deleteManyTitle', { n: selectedShown.length })}
        message={t('words.deleteManyMessage')}
        confirmLabel={t('words.delete')}
        cancelLabel={t('words.cancel')}
        destructive
        onConfirm={onConfirmDeleteMany}
        onCancel={() => setConfirmMany(false)}
      />
      {selecting && (
        <View style={styles.bottomBar}>
          <Pressable
            style={[styles.bottomDelete, selectedShown.length === 0 && styles.off]}
            disabled={selectedShown.length === 0}
            onPress={() => setConfirmMany(true)}
          >
            <Text style={styles.bottomDeleteText}>
              {t('words.deleteSelected', { n: selectedShown.length })}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1 },
    search: {
      flexShrink: 0,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
      backgroundColor: colors.inset,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 15,
      color: colors.text,
    },
    // flexShrink 0: otherwise the row is squeezed when the selection bar appears.
    filters: {
      flexGrow: 0,
      flexShrink: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    filtersContent: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    chipActive: { backgroundColor: colors.text, borderColor: colors.text },
    chipText: { fontSize: 13, color: colors.text },
    chipTextActive: { color: colors.background, fontWeight: '600' },
    listView: { flex: 1 },
    list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
    total: { fontSize: 12, color: colors.muted, marginTop: spacing.xs },
    card: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    cardSelected: {
      backgroundColor: colors.selectedCard,
      marginHorizontal: -spacing.lg,
      paddingHorizontal: spacing.lg,
    },
    selectionBar: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.selectedCard,
    },
    selectionCount: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
    selectionAction: { fontSize: 14, color: colors.text, textDecorationLine: 'underline' },
    off: { opacity: 0.5 },
    cardHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    word: { flex: 1, fontFamily: readingFont, fontSize: 19, fontWeight: '700', color: colors.text },
    sentence: {
      marginTop: spacing.xs,
      fontFamily: readingFont,
      fontSize: 16,
      lineHeight: 24,
      color: colors.text,
    },
    note: { marginTop: spacing.xs, fontSize: 15, fontStyle: 'italic', color: colors.text },
    meta: { marginTop: spacing.sm, fontSize: 12, color: colors.muted },
    empty: {
      textAlign: 'center',
      color: colors.muted,
      marginTop: spacing.lg,
      lineHeight: 22,
      paddingHorizontal: spacing.md,
    },
    addRow: {
      flexShrink: 0,
      flexDirection: 'row',
      gap: spacing.sm,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
    },
    addInRow: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },
    addButtonText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    bottomBar: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingHorizontal: spacing.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    bottomDelete: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.sm },
    bottomDeleteText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
  });
