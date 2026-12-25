import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View, ScrollView } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { BookCover } from '@/components/BookCover';
import { SHOW_DRAFTS, findText, visibleTextsByLevel } from '@/content';
import { findBook, visibleBooks } from '@/content/books';
import { suggest, type Profile } from '@/content/profile';
import {
  NO_FILTER,
  READ_STATES,
  percentRead,
  readStateOf,
  readingMinutes,
  shelve,
  toContinue,
  type ReadState,
  type ShelfFilter,
} from '@/content/shelf';
import { LEVELS, wordCount, type ReadingText } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import {
  deleteOwnText,
  listOwnTexts,
  ownTextId,
  parseOwnTextId,
  type OwnTextSummary,
} from '@/db/ownTexts';
import { getProfile } from '@/db/profileStore';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { getShelfFilter, keepShelfFilter } from '@/db/shelfStore';
import { deletePageImages } from '@/device/pageImages';
import {
  deleteScannedPage,
  listScannedPages,
  pageExcerpt,
  type ScannedPage,
} from '@/db/scannedPages';
import { countWordsByText } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';

export default function TextsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [savedCounts, setSavedCounts] = useState<Record<string, number>>({});
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [tab, setTab] = useState<'texts' | 'own' | 'pages'>('texts');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [toDelete, setToDelete] = useState<ScannedPage | null>(null);
  const [ownTexts, setOwnTexts] = useState<OwnTextSummary[]>([]);
  const [ownToDelete, setOwnToDelete] = useState<OwnTextSummary | null>(null);
  const [places, setPlaces] = useState<Record<string, ReadingPlace>>({});
  const [filter, setFilter] = useState<ShelfFilter>(getShelfFilter);
  const [profile, setProfile] = useState<Profile | null>(getProfile);
  // Nothing is shown before the first read: the rows to go on with would
  // push the list down a moment later.
  const [ready, setReady] = useState(false);
  const changeFilter = (next: ShelfFilter) => {
    setFilter(next);
    keepShelfFilter(next);
  };

  // Refresh whenever the tab comes back into view, e.g. after reading a text.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        countWordsByText(db),
        listReadTextIds(db),
        listScannedPages(db),
        listOwnTexts(db),
        listReadingPlaces(db),
      ])
        .then(([counts, read, scanned, own, where]) => {
          if (cancelled) return;
          // The questions may have been answered again in the settings meanwhile.
          setProfile(getProfile());
          setFilter(getShelfFilter());
          setPlaces(where);
          setReady(true);
          setSavedCounts(counts);
          setReadIds(read);
          setPages(scanned);
          setOwnTexts(own);
        })
        .catch(() => {
          // The list is still usable without these extras.
          if (!cancelled) setReady(true);
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );
  const stateOf = useCallback(
    (text: ReadingText): ReadState => readStateOf(readIds.has(text.id), places[text.id]?.fraction),
    [readIds, places],
  );
  // One list, B1 first; the level stands in each row.
  const shelf = useMemo(
    () =>
      visibleTextsByLevel(SHOW_DRAFTS).flatMap((group) =>
        shelve(group.texts, filter, (text) => text.level, stateOf),
      ),
    [filter, stateOf],
  );
  // The texts opened last and not marked read, the user's own among them.
  const goOn = useMemo(() => {
    const titleOf = (id: string): { title: string; note: string } | null => {
      const own = parseOwnTextId(id);
      if (own !== null) {
        const text = ownTexts.find((other) => other.id === own);
        return text ? { title: text.title, note: t('texts.ownText') } : null;
      }
      const text = findText(id, SHOW_DRAFTS);
      // A chapter is named with its book.
      return text
        ? { title: text.title, note: findBook(text.book)?.title ?? text.level ?? '' }
        : null;
    };
    return toContinue(
      places,
      (id) => readIds.has(id),
      (id) => titleOf(id) !== null,
    ).map((id) => ({ id, ...titleOf(id)!, percent: percentRead(places[id].fraction) }));
  }, [places, readIds, ownTexts, t]);

  // What to read next by the user's own answers, without what stands under "Devam et".
  const suggested = useMemo(
    () =>
      profile
        ? suggest(
            visibleTextsByLevel(SHOW_DRAFTS).flatMap((group) => group.texts),
            profile,
            (text) => stateOf(text) === 'unread',
          )
        : [],
    [profile, stateOf],
  );

  const onConfirmDelete = () => {
    const page = toDelete;
    setToDelete(null);
    if (!page) return;
    deleteScannedPage(db, page.id)
      .then(() => setPages((all) => all.filter((other) => other.id !== page.id)))
      .catch(() => {
        // The page stays in the list.
      });
  };

  const onConfirmDeleteOwn = () => {
    const text = ownToDelete;
    setOwnToDelete(null);
    if (!text) return;
    deleteOwnText(db, text.id)
      .then((folder) => {
        if (folder) deletePageImages(folder);
        setOwnTexts((all) => all.filter((other) => other.id !== text.id));
      })
      .catch(() => {
        // The text stays in the list.
      });
  };

  const tabLabels = {
    texts: t('texts.tabTexts'),
    own: t('texts.tabOwn'),
    pages: t('texts.tabPages'),
  };
  const tabCounts = { texts: 0, own: ownTexts.length, pages: pages.length };

  const tabs = (
    <View style={styles.tabs}>
      {(['texts', 'own', 'pages'] as const).map((key) => (
        <Pressable
          key={key}
          style={[styles.chip, tab === key && styles.chipActive]}
          onPress={() => setTab(key)}
        >
          <Text style={[styles.chipText, tab === key && styles.chipTextActive]}>
            {tabLabels[key]}
            {tabCounts[key] > 0 ? ` · ${tabCounts[key]}` : ''}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  if (!ready) return <View />;

  const filtered = filter.level !== null || filter.state !== null;
  const books = visibleBooks(SHOW_DRAFTS);
  const shelfHeader = (
    <>
      {tabs}
      {goOn.length > 0 && (
        <View>
          <Text style={styles.section}>{t('texts.continue')}</Text>
          {goOn.map((item) => (
            <Link
              key={item.id}
              href={{ pathname: '/reader/[id]', params: { id: item.id } }}
              asChild
            >
              <Pressable style={styles.card} android_ripple={{ color: colors.border }}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.meta}>
                  {item.note} · {t('texts.percent', { n: item.percent })}
                </Text>
                <View style={styles.progress}>
                  <View style={[styles.progressDone, { width: `${item.percent}%` }]} />
                </View>
              </Pressable>
            </Link>
          ))}
        </View>
      )}
      {suggested.length > 0 && (
        <View>
          <Text style={styles.section}>{t('texts.suggested')}</Text>
          {suggested.map((text) => (
            <Link
              key={text.id}
              href={{ pathname: '/reader/[id]', params: { id: text.id } }}
              asChild
            >
              <Pressable style={styles.card} android_ripple={{ color: colors.border }}>
                <Text style={styles.title} numberOfLines={1}>
                  {text.title}
                </Text>
                <Text style={styles.meta}>
                  {text.level} ·{' '}
                  {text.topic ? t(`texts.topic.${text.topic}`) : t('texts.genre.story')} ·{' '}
                  {t('texts.minutes', { n: readingMinutes(wordCount(text)) })}
                </Text>
              </Pressable>
            </Link>
          ))}
        </View>
      )}
      {books.length > 0 && (
        <View>
          <Text style={styles.section}>{t('texts.books')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bookRow}>
            {books.map((book) => (
              <Link
                key={book.id}
                href={{ pathname: '/book/[id]', params: { id: book.id } }}
                asChild
              >
                <Pressable style={styles.book}>
                  <BookCover
                    title={book.title}
                    author={book.author}
                    image={book.cover}
                    width={104}
                  />
                  <Text style={styles.meta}>{book.level}</Text>
                </Pressable>
              </Link>
            ))}
          </ScrollView>
        </View>
      )}
      <View style={[styles.filters, styles.filtersFirst]}>
        {([null, ...LEVELS] as const).map((level) => (
          <Pressable
            key={level ?? 'all'}
            hitSlop={6}
            onPress={() => changeFilter({ ...filter, level })}
          >
            <Text style={[styles.filter, filter.level === level && styles.filterOn]}>
              {level ?? t('texts.allLevels')}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.filters}>
        {READ_STATES.map((state) => (
          <Pressable
            key={state}
            hitSlop={6}
            // A second tap takes the choice back.
            onPress={() =>
              changeFilter({ ...filter, state: filter.state === state ? null : state })
            }
          >
            <Text style={[styles.filter, filter.state === state && styles.filterOn]}>
              {t(`texts.state.${state}`)}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );

  if (tab === 'own') {
    return (
      <>
        <FlatList
          data={ownTexts}
          keyExtractor={(text) => String(text.id)}
          extraData={[savedCounts, readIds]}
          contentContainerStyle={styles.list}
          ListHeaderComponent={tabs}
          ListEmptyComponent={<Text style={styles.empty}>{t('texts.ownEmpty')}</Text>}
          ListFooterComponent={
            <Link href="/import" asChild>
              <Pressable style={styles.add}>
                <Text style={styles.addLabel}>{t('texts.addOwn')}</Text>
              </Pressable>
            </Link>
          }
          renderItem={({ item }) => {
            const textId = ownTextId(item.id);
            return (
              <View style={styles.pageRow}>
                <Link href={{ pathname: '/reader/[id]', params: { id: textId } }} asChild>
                  <Pressable style={styles.pageBody} android_ripple={{ color: colors.border }}>
                    <Text style={styles.title} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.meta}>
                      {t('texts.wordCount', { n: item.wordCount })}
                      {item.explained ? ` · ${t('texts.explained')}` : ''}
                      {savedCounts[textId]
                        ? ` · ${t('texts.savedCount', { n: savedCounts[textId] })}`
                        : ''}
                      {readIds.has(textId) && <Text style={styles.read}> · {t('texts.read')}</Text>}
                    </Text>
                  </Pressable>
                </Link>
                <Pressable
                  style={styles.trash}
                  hitSlop={8}
                  accessibilityLabel={t('texts.deleteOwn')}
                  onPress={() => setOwnToDelete(item)}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.muted} />
                </Pressable>
              </View>
            );
          }}
        />
        <ConfirmDialog
          visible={ownToDelete !== null}
          title={t('texts.deleteOwnTitle')}
          message={t('texts.deleteOwnMessage')}
          confirmLabel={t('texts.delete')}
          cancelLabel={t('texts.cancel')}
          destructive
          onConfirm={onConfirmDeleteOwn}
          onCancel={() => setOwnToDelete(null)}
        />
      </>
    );
  }

  if (tab === 'pages') {
    return (
      <>
        <FlatList
          data={pages}
          keyExtractor={(page) => String(page.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={tabs}
          ListEmptyComponent={<Text style={styles.empty}>{t('texts.pagesEmpty')}</Text>}
          ListFooterComponent={
            <Link href="/capture" asChild>
              <Pressable style={styles.add}>
                <Text style={styles.addLabel}>{t('texts.addPage')}</Text>
              </Pressable>
            </Link>
          }
          renderItem={({ item }) => (
            <View style={styles.pageRow}>
              <Link href={{ pathname: '/capture', params: { page: String(item.id) } }} asChild>
                <Pressable style={styles.pageBody} android_ripple={{ color: colors.border }}>
                  <Text style={styles.excerpt} numberOfLines={2}>
                    {pageExcerpt(item.page)}
                  </Text>
                  <Text style={styles.meta}>
                    {item.label || t('texts.pageNoLabel')} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('tr-TR')}
                  </Text>
                </Pressable>
              </Link>
              <Pressable
                style={styles.trash}
                hitSlop={8}
                accessibilityLabel={t('texts.deletePage')}
                onPress={() => setToDelete(item)}
              >
                <Ionicons name="trash-outline" size={20} color={colors.muted} />
              </Pressable>
            </View>
          )}
        />
        <ConfirmDialog
          visible={toDelete !== null}
          title={t('texts.deletePageTitle')}
          message={t('texts.deletePageMessage')}
          confirmLabel={t('texts.delete')}
          cancelLabel={t('texts.cancel')}
          destructive
          onConfirm={onConfirmDelete}
          onCancel={() => setToDelete(null)}
        />
      </>
    );
  }

  return (
    <FlatList
      ListHeaderComponent={shelfHeader}
      data={shelf}
      keyExtractor={(text) => text.id}
      extraData={[savedCounts, readIds, places]}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        filtered ? (
          <View>
            <Text style={styles.empty}>{t('texts.noneInFilter')}</Text>
            <Pressable hitSlop={8} onPress={() => changeFilter(NO_FILTER)}>
              <Text style={styles.clear}>{t('texts.clearFilter')}</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.empty}>{t('texts.empty')}</Text>
        )
      }
      renderItem={({ item }) => {
        const state = stateOf(item);
        return (
          <Link href={{ pathname: '/reader/[id]', params: { id: item.id } }} asChild>
            <Pressable style={styles.card} android_ripple={{ color: colors.border }}>
              <View style={styles.cardHeader}>
                <Text style={[styles.title, state === 'read' && styles.titleRead]}>
                  {item.title}
                </Text>
              </View>
              <Text style={styles.meta}>
                {item.level} ·{' '}
                {item.topic ? t(`texts.topic.${item.topic}`) : t('texts.genre.story')} ·{' '}
                {t('texts.minutes', { n: readingMinutes(wordCount(item)) })}
                {savedCounts[item.id]
                  ? ` · ${t('texts.savedCount', { n: savedCounts[item.id] })}`
                  : ''}
                {state === 'read' && <Text style={styles.read}> · {t('texts.read')}</Text>}
                {state === 'started' &&
                  ` · ${t('texts.percent', { n: percentRead(places[item.id]?.fraction ?? 0) })}`}
              </Text>
            </Pressable>
          </Link>
        );
      }}
    />
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.md },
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
    pageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pageBody: { flex: 1, paddingVertical: spacing.md },
    excerpt: { fontFamily: readingFont, fontSize: 17, lineHeight: 24, color: colors.text },
    trash: { padding: spacing.sm },
    add: {
      marginTop: spacing.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      alignItems: 'center',
      paddingVertical: 14,
    },
    addLabel: { color: colors.text, fontSize: 16 },
    bookRow: { marginTop: spacing.md },
    book: { marginRight: spacing.md, gap: spacing.xs, alignItems: 'center' },
    section: {
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
      textTransform: 'uppercase',
      marginTop: spacing.lg,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
    },
    card: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { flex: 1, fontFamily: readingFont, fontSize: 19, lineHeight: 26, color: colors.text },
    read: { color: colors.text },
    titleRead: { color: colors.muted },
    filters: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: spacing.lg,
      rowGap: spacing.sm,
      marginTop: spacing.md,
    },
    filtersFirst: { marginTop: spacing.lg },
    filter: { fontSize: 14, color: colors.muted },
    filterOn: { color: colors.text, fontWeight: '700', textDecorationLine: 'underline' },
    progress: {
      height: 2,
      marginTop: spacing.sm,
      backgroundColor: colors.border,
    },
    progressDone: { height: 2, backgroundColor: colors.text },
    clear: {
      textAlign: 'center',
      color: colors.text,
      textDecorationLine: 'underline',
      marginTop: spacing.md,
    },
    meta: { marginTop: 2, fontSize: 13, color: colors.muted },
    empty: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
  });
