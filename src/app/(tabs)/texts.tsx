import Ionicons from '@expo/vector-icons/Ionicons';
import { useTabBarRoom } from '@/components/tabBarRoom';
import { Link, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Image, Pressable, StyleSheet, Text, View, type FlatList } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { useHidingBar } from '@/components/hidingBar';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { ProgressLine } from '@/components/ProgressLine';
import {
  radius,
  readingFont,
  spacing,
  useTheme,
  useThemed,
  type Palette,
} from '@/components/theme';
import { SHOW_DRAFTS, visibleTextsByLevel } from '@/content';
import { suggest, type Profile } from '@/content/profile';
import { topicPicture } from '@/content/topicPictures';
import { naturePicture } from '../../../content/nature';
import { winterPicture } from '../../../content/winter';
import { BRAND_TOPICS } from '../../../content/brand';
import { museumPicture } from '../../../content/museum';
import {
  NO_FILTER,
  READ_STATES,
  percentRead,
  readStateOf,
  readingMinutes,
  shelve,
  suggestedFirst,
  type ReadState,
  type ShelfFilter,
} from '@/content/shelf';
import { LEVELS, wordCount, type ReadingText } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import {
  deleteOwnBook,
  deleteOwnText,
  listOwnBooks,
  listOwnTexts,
  ownTextId,
  type OwnBookSummary,
  type OwnTextSummary,
} from '@/db/ownTexts';
import { getProfile } from '@/db/profileStore';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { getShelfFilter, keepShelfFilter } from '@/db/shelfStore';
import { deleteOwnCover } from '@/device/ownCovers';
import { deletePageImages } from '@/device/pageImages';
import {
  deleteScannedPage,
  listScannedPages,
  pageExcerpt,
  type ScannedPage,
} from '@/db/scannedPages';
import { countWordsByText } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';
import { PRESS_DELAY } from '@/components/pressDelay';
import { dateLocale } from '@/i18n/locale';

export default function TextsScreen() {
  const room = useTabBarRoom();
  const { colors, styles } = useThemed(makeStyles);
  const { design } = useTheme();
  const { t } = useTranslation();
  const db = useDb();
  const [savedCounts, setSavedCounts] = useState<Record<string, number>>({});
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [tab, setTab] = useState<'texts' | 'mine'>('texts');
  /** True while the row of reading states is open under the levels. */
  const [statesOpen, setStatesOpen] = useState(false);
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [toDelete, setToDelete] = useState<ScannedPage | null>(null);
  const [ownTexts, setOwnTexts] = useState<OwnTextSummary[]>([]);
  const [ownToDelete, setOwnToDelete] = useState<OwnTextSummary | null>(null);
  const [ownBooks, setOwnBooks] = useState<OwnBookSummary[]>([]);
  const [bookToDelete, setBookToDelete] = useState<OwnBookSummary | null>(null);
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
        listOwnBooks(db),
      ])
        .then(([counts, read, scanned, own, where, books]) => {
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
          setOwnBooks(books);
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

  // The suggestions stand first in the list, marked, not in a block of their own.
  const listed = useMemo(() => suggestedFirst(shelf, suggested), [shelf, suggested]);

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

  const onConfirmDeleteBook = () => {
    const book = bookToDelete;
    setBookToDelete(null);
    if (!book) return;
    deleteOwnBook(db, book.id)
      .then(({ folders, cover }) => {
        folders.forEach(deletePageImages);
        deleteOwnCover(cover);
        setOwnBooks((all) => all.filter((other) => other.id !== book.id));
        setOwnTexts((all) => all.filter((other) => other.bookId !== book.id));
      })
      .catch(() => {
        // The book stays in the list.
      });
  };

  const tabLabels = {
    texts: t('texts.tabTexts'),
    mine: t('texts.tabMine'),
  };
  const bar = useHidingBar(false);
  const list = useRef<FlatList<ReadingText>>(null);
  const navigation = useNavigation();
  const resetBar = bar.reset;
  // A press on the tab leads to its first screen: the texts, from the start.
  useEffect(
    () =>
      navigation.addListener('tabPress' as never, () => {
        setTab('texts');
        resetBar();
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }),
    [navigation, resetBar],
  );

  const tabs = (
    <View style={styles.tabs}>
      {(['texts', 'mine'] as const).map((key) => (
        <Chip
          key={key}
          label={tabLabels[key]}
          selected={tab === key}
          onPress={() => {
            // The other list starts at its top, with the bar in sight.
            bar.reset();
            setTab(key);
          }}
        />
      ))}
    </View>
  );

  if (!ready) return <View />;

  const filtered = filter.level !== null || filter.state !== null;
  const dialogs = (
    <>
      <ConfirmDialog
        visible={bookToDelete !== null}
        title={t('ownBook.deleteTitle')}
        message={t('ownBook.deleteMessage')}
        confirmLabel={t('texts.delete')}
        cancelLabel={t('texts.cancel')}
        destructive
        onConfirm={onConfirmDeleteBook}
        onCancel={() => setBookToDelete(null)}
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

  // The reading states stay in sight while one of them is chosen.
  const showStates = statesOpen || filter.state !== null;
  const filterRows = (
    <>
      <View style={styles.filterBar}>
        <View style={styles.filters}>
          {([null, ...LEVELS] as const).map((level) => (
            <Chip
              key={level ?? 'all'}
              plain
              label={level ?? t('texts.allLevels')}
              selected={filter.level === level}
              onPress={() => changeFilter({ ...filter, level })}
            />
          ))}
        </View>
        <Pressable
          style={styles.filterCell}
          onPress={() => setStatesOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel={t('texts.moreFilters')}
          accessibilityState={{ expanded: showStates }}
        >
          <Ionicons
            name={filter.state !== null ? 'funnel' : 'funnel-outline'}
            size={18}
            color={showStates ? colors.text : colors.muted}
          />
        </Pressable>
      </View>
      {showStates && (
        <View style={[styles.filters, styles.states]}>
          {READ_STATES.map((state) => (
            <Chip
              key={state}
              plain
              label={t(`texts.state.${state}`)}
              selected={filter.state === state}
              // A second tap takes the choice back.
              onPress={() =>
                changeFilter({ ...filter, state: filter.state === state ? null : state })
              }
            />
          ))}
        </View>
      )}
    </>
  );

  // Lies over the list and moves with it (see `useHidingBar`).
  const top = (
    <Animated.View
      style={[styles.bar, { transform: [{ translateY: bar.translateY }] }]}
      onLayout={bar.onLayout}
    >
      {tabs}
      {tab === 'texts' && filterRows}
    </Animated.View>
  );
  const listPadding = [styles.list, { paddingTop: bar.height, paddingBottom: spacing.lg + room }];

  // The chapters of a book stand under their book, not in the list.
  const loose = ownTexts.filter((one) => one.bookId === null);
  if (tab === 'mine') {
    return (
      <View style={styles.screen}>
        {top}
        <Animated.ScrollView
          contentContainerStyle={listPadding}
          onScroll={bar.onScroll}
          scrollEventThrottle={16}
        >
          <SectionLabel rule>{t('texts.ownHeading')}</SectionLabel>
          {loose.length + ownBooks.length === 0 && (
            <Text style={styles.empty}>{t('texts.ownEmpty')}</Text>
          )}
          {ownBooks.map((book) => (
            <View key={`book-${book.id}`} style={styles.pageRow}>
              <Link href={{ pathname: '/books/own/[id]', params: { id: String(book.id) } }} asChild>
                <Pressable
                  style={styles.pageBody}
                  onLongPress={() => setBookToDelete(book)}
                  accessibilityHint={t('texts.holdToDelete')}
                  unstable_pressDelay={PRESS_DELAY}
                  android_ripple={{ color: colors.border }}
                >
                  <Text style={styles.title} numberOfLines={2}>
                    {book.title}
                  </Text>
                  <Text style={styles.meta}>
                    {t('ownBook.row', {
                      chapters: book.chapters,
                      read: ownTexts.filter(
                        (one) => one.bookId === book.id && readIds.has(ownTextId(one.id)),
                      ).length,
                    })}
                  </Text>
                </Pressable>
              </Link>
            </View>
          ))}
          {loose.map((item) => {
            const textId = ownTextId(item.id);
            return (
              <View key={item.id} style={styles.pageRow}>
                <Link href={{ pathname: '/reader/[id]', params: { id: textId } }} asChild>
                  <Pressable
                    style={styles.pageBody}
                    onLongPress={() => setOwnToDelete(item)}
                    accessibilityHint={t('texts.holdToDelete')}
                    unstable_pressDelay={PRESS_DELAY}
                    android_ripple={{ color: colors.border }}
                  >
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
              </View>
            );
          })}
          <Link href="/import" asChild>
            <Button kind="secondary" label={t('texts.addOwn')} style={styles.add} />
          </Link>
          <SectionLabel rule style={styles.sectionNext}>
            {t('texts.pagesHeading')}
          </SectionLabel>
          {pages.length === 0 && <Text style={styles.empty}>{t('texts.pagesEmpty')}</Text>}
          {pages.map((item) => (
            <View key={item.id} style={styles.pageRow}>
              <Link href={{ pathname: '/capture', params: { page: String(item.id) } }} asChild>
                <Pressable
                  style={styles.pageBody}
                  onLongPress={() => setToDelete(item)}
                  accessibilityHint={t('texts.holdToDelete')}
                  unstable_pressDelay={PRESS_DELAY}
                  android_ripple={{ color: colors.border }}
                >
                  <Text style={styles.excerpt} numberOfLines={2}>
                    {pageExcerpt(item.page)}
                  </Text>
                  <Text style={styles.meta}>
                    {item.label || t('texts.pageNoLabel')} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString(dateLocale())}{' '}
                    {new Date(item.createdAt).toLocaleTimeString(dateLocale(), {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </Pressable>
              </Link>
            </View>
          ))}
          <Link href="/capture" asChild>
            <Button kind="secondary" label={t('texts.addPage')} style={styles.add} />
          </Link>
          <Text style={styles.note}>
            {ownTexts.length + pages.length > 0 ? `${t('texts.holdToDelete')} ` : ''}
            {t('texts.onPhoneOnly')}
          </Text>
        </Animated.ScrollView>
        {dialogs}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {top}
      <Animated.FlatList
        ref={list}
        onScroll={bar.onScroll}
        scrollEventThrottle={16}
        data={listed}
        keyExtractor={(text) => text.id}
        extraData={[savedCounts, readIds, places, suggested]}
        contentContainerStyle={listPadding}
        ListEmptyComponent={
          filtered ? (
            <EmptyState title={t('texts.noneInFilter')} text={t('texts.noneInFilterText')}>
              <TextLink label={t('texts.clearFilter')} onPress={() => changeFilter(NO_FILTER)} />
            </EmptyState>
          ) : (
            <EmptyState title={t('texts.empty')} />
          )
        }
        renderItem={({ item }) => {
          const state = stateOf(item);
          return (
            <Link href={{ pathname: '/reader/[id]', params: { id: item.id } }} asChild>
              <Pressable
                style={styles.card}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.border }}
              >
                <Image
                  source={
                    design === 'museum'
                      ? museumPicture(item.topic ?? 'story', item.id)
                      : design === 'brand'
                        ? BRAND_TOPICS[item.topic ?? 'story']
                        : design === 'nature'
                          ? naturePicture(item.topic ?? 'story', item.id)
                          : design === 'winter'
                            ? winterPicture(item.topic ?? 'story', item.id)
                            : topicPicture(item.topic ?? 'story', item.id)
                  }
                  style={[
                    styles.picture,
                    design === 'museum' && styles.arch,
                    design === 'brand' && styles.square,
                  ]}
                />
                <View style={styles.cardBody}>
                  <View style={styles.cardHeader}>
                    <Text style={[styles.title, state === 'read' && styles.titleRead]}>
                      {item.title}
                    </Text>
                  </View>
                  <Text style={styles.meta}>
                    {suggested.includes(item) && (
                      <Text style={styles.forYou}>{t('texts.forYou')} · </Text>
                    )}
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
                  {state === 'started' && (
                    <ProgressLine fraction={places[item.id]?.fraction ?? 0} />
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            </Link>
          );
        }}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, overflow: 'hidden' },
    bar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.background,
    },
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    pageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pageBody: { flex: 1, paddingVertical: spacing.md },
    excerpt: { fontFamily: readingFont, fontSize: 17, lineHeight: 24, color: colors.text },
    note: { marginTop: spacing.xl, fontSize: 13, lineHeight: 19, color: colors.muted },
    tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, paddingTop: spacing.sm },
    add: { marginTop: spacing.lg },
    sectionNext: { marginTop: spacing.xl },
    filterBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    states: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    forYou: { color: colors.text },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - 2,
      paddingVertical: spacing.sm + 3,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    picture: { width: 52, height: 68, borderRadius: radius.sm },
    // The brand design: a square photograph with sharp corners.
    square: { width: 60, height: 60, borderRadius: 0 },
    // The museum design: a painting under an arch.
    arch: { borderTopLeftRadius: 26, borderTopRightRadius: 26 },
    cardBody: { flex: 1 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { flex: 1, fontFamily: readingFont, fontSize: 19, lineHeight: 26, color: colors.text },
    read: { color: colors.text },
    titleRead: { color: colors.muted },
    filters: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    filterCell: {
      minHeight: 44,
      minWidth: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    meta: { marginTop: 2, fontSize: 13, color: colors.muted },
    empty: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
  });
