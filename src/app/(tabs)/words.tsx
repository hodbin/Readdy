import { useTabBarRoom } from '@/components/tabBarRoom';
import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { HighlightedSentence } from '@/components/HighlightedSentence';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Chip } from '@/components/Chip';
import { Field } from '@/components/Field';
import { useHidingBar } from '@/components/hidingBar';
import { TextLink } from '@/components/TextLink';
import { boxLook, spacing, useThemed, type Palette, readingFont } from '@/components/theme';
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
import { PRESS_DELAY } from '@/components/pressDelay';
import { dateLocale } from '@/i18n/locale';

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
  const { t } = useTranslation();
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
    if (state.nextDue === null || state.status === 'suspended') return ` · ${label}`;
    const date = new Date(state.nextDue).toLocaleDateString(dateLocale(), {
      day: 'numeric',
      month: 'short',
    });
    return ` · ${t('words.nextDue', { date })}`;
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

  // The top part stays while something is being picked or searched for.
  const bar = useHidingBar(selecting || query !== '');
  const room = useTabBarRoom();

  return (
    <View style={styles.screen}>
      <Animated.View
        style={[styles.bar, { transform: [{ translateY: bar.translateY }] }]}
        onLayout={bar.onLayout}
      >
        {words.length > 0 && (
          <Field
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder={t('words.search')}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        )}
        {
          <View style={styles.addRow}>
            <Link href="/capture" asChild>
              <Pressable
                style={styles.addInRow}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.selected }}
              >
                <Ionicons name="camera-outline" size={16} color={colors.text} />
                <Text style={styles.addButtonText}>{t('words.addByCamera')}</Text>
              </Pressable>
            </Link>
            <Link href="/add-word" asChild>
              <Pressable
                style={styles.addInRow}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.selected }}
              >
                <Ionicons name="add" size={16} color={colors.text} />
                <Text style={styles.addButtonText}>{t('words.add')}</Text>
              </Pressable>
            </Link>
          </View>
        }
        {(filters.length > 1 || difficult.length > 0) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filters}
            contentContainerStyle={styles.filtersContent}
          >
            {[{ key: null, label: t('words.filterAll'), count: words.length }, ...filters].map(
              (filter) => {
                return (
                  <Chip
                    key={filter.key ?? 'all'}
                    label={`${filter.label ?? t('words.filterNoSource')} · ${filter.count}`}
                    selected={filter.key === activeKey}
                    onPress={() => setFilterKey(filter.key)}
                  />
                );
              },
            )}
          </ScrollView>
        )}
      </Animated.View>
      <Animated.FlatList
        data={shown}
        extraData={selectedIds}
        style={styles.listView}
        keyExtractor={(word) => String(word.id)}
        contentContainerStyle={[
          styles.list,
          { paddingTop: bar.height + spacing.sm, paddingBottom: spacing.lg + room },
        ]}
        onScroll={bar.onScroll}
        scrollEventThrottle={16}
        ListHeaderComponent={
          words.length > 0 ? (
            <Text style={styles.total}>{t('words.total', { n: shown.length })}</Text>
          ) : undefined
        }
        ListEmptyComponent={
          failed ? (
            <EmptyState title={t('words.loadFailed')} />
          ) : words.length > 0 ? (
            <EmptyState title={t('words.noMatch')}>
              {query !== '' && (
                <TextLink label={t('words.clearSearch')} onPress={() => setQuery('')} />
              )}
            </EmptyState>
          ) : (
            <EmptyState title={t('words.emptyTitle')} text={t('words.empty')} />
          )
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
                numberOfLines={2}
              />
              {meaningOf(item) && (
                <Text style={styles.note} numberOfLines={2}>
                  {meaningOf(item)}
                </Text>
              )}
              <Text style={styles.meta} numberOfLines={1}>
                {shortTitle(
                  sourceName(
                    item,
                    t(item.sourceType === 'camera' ? 'words.sourceCamera' : 'words.sourceManual'),
                  ),
                )}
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
        <View style={[styles.bottomBar, { marginBottom: room }]}>
          <Text style={styles.selectionCount}>
            {t('words.selected', { n: selectedShown.length })}
          </Text>
          <TextLink
            label={t(allSelected ? 'words.selectNone' : 'words.selectAll')}
            onPress={() =>
              setSelectedIds(allSelected ? new Set() : new Set(shown.map((word) => word.id)))
            }
          />
          <TextLink label={t('words.cancel')} onPress={() => setSelectedIds(null)} />
          <Button
            compact
            kind="dangerQuiet"
            label={t('words.deleteSelected', { n: selectedShown.length })}
            disabled={selectedShown.length === 0}
            onPress={() => setConfirmMany(true)}
          />
        </View>
      )}
    </View>
  );
}

/** A long title of the user's own text, cut so that the row's status still fits. */
const shortTitle = (title: string) =>
  title.length > 30 ? `${title.slice(0, 28).trimEnd()}…` : title;

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, overflow: 'hidden' },
    // Lies over the list and slides away while the user reads on.
    bar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
      backgroundColor: colors.background,
    },
    // flexShrink 0: otherwise the row is squeezed when the selection bar appears.
    filters: {
      flexGrow: 0,
      flexShrink: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    search: { flexShrink: 0, marginHorizontal: spacing.lg, marginBottom: spacing.xs },
    filtersContent: { paddingHorizontal: spacing.lg, gap: spacing.sm },
    listView: { flex: 1 },
    list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
    total: { fontSize: 12, color: colors.muted, marginTop: spacing.xs },
    // Every word is a box of its own, like the parts of the home tab.
    card: {
      marginTop: spacing.sm + 2,
      paddingVertical: 12,
      paddingHorizontal: spacing.md - 2,
      ...boxLook(colors),
    },
    cardSelected: { backgroundColor: colors.selectedCard },
    selectionCount: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
    off: { opacity: 0.5 },
    cardHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    word: { flex: 1, fontFamily: readingFont, fontSize: 18, fontWeight: '700', color: colors.text },
    sentence: {
      marginTop: spacing.xs,
      fontFamily: readingFont,
      fontSize: 16,
      lineHeight: 24,
      color: colors.text,
    },
    note: { marginTop: 2, fontSize: 15, lineHeight: 21, color: colors.muted },
    meta: { marginTop: spacing.xs, fontSize: 12, color: colors.muted },
    addRow: {
      flexShrink: 0,
      flexDirection: 'row',
      gap: spacing.lg,
      marginHorizontal: spacing.lg,
    },
    addInRow: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    addButtonText: { color: colors.text, fontSize: 13 },
    bottomBar: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
  });
