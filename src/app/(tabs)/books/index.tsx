import { useTabBarRoom } from '@/components/tabBarRoom';
import { Link, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { EmptyState } from '@/components/EmptyState';
import { SectionLabel } from '@/components/SectionLabel';
import { readingFont, spacing, useTheme, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS } from '@/content';
import { chaptersOf, visibleBooks } from '@/content/books';
import { useDb } from '@/db/DbProvider';
import { listOwnBooks, listOwnTexts, ownTextId, type OwnBookSummary } from '@/db/ownTexts';
import { listReadTextIds } from '@/db/textProgress';
import { ownCoverUri } from '@/device/ownCovers';
import { PRESS_DELAY } from '@/components/pressDelay';

/** The books, each with how far the user has read it. */
export default function BooksScreen() {
  const room = useTabBarRoom();
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [readIds, setReadIds] = useState<ReadonlySet<string> | null>(null);

  const list = useRef<FlatList>(null);
  const navigation = useNavigation();
  // A press on the tab shows the list from its start.
  useEffect(() => {
    const tabs = navigation.getParent();
    return tabs?.addListener('tabPress' as never, () => {
      list.current?.scrollToOffset({ offset: 0, animated: false });
    });
  }, [navigation]);

  /** The user's own books, each with how many of its chapters are read. */
  const [own, setOwn] = useState<(OwnBookSummary & { read: number })[]>([]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([listReadTextIds(db), listOwnBooks(db), listOwnTexts(db)])
        .then(([read, books, texts]) => {
          if (cancelled) return;
          const done: Record<number, number> = {};
          for (const one of texts) {
            if (one.bookId !== null && read.has(ownTextId(one.id))) {
              done[one.bookId] = (done[one.bookId] ?? 0) + 1;
            }
          }
          setOwn(books.map((book) => ({ ...book, read: done[book.id] ?? 0 })));
          setReadIds(read);
        })
        .catch(() => {
          if (!cancelled) setReadIds(new Set());
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  // A design with covers of its own shows them three in a row.
  const museum = useTheme().design !== 'classic';
  /** The list's width, for the size of a ticket. */
  const [width, setWidth] = useState(0);

  if (!readIds) return <View />;

  // The user's own books come first, under a label of their own.
  const ownRows =
    own.length === 0 ? undefined : (
      <>
        <SectionLabel rule style={styles.label}>
          {t('books.mine')}
        </SectionLabel>
        {own.map((book) => (
          <Link
            key={book.id}
            href={{ pathname: '/books/own/[id]', params: { id: String(book.id) } }}
            asChild
          >
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <BookCover
                title={book.title}
                author={book.author ?? ''}
                image={book.cover ? { uri: ownCoverUri(book.cover) } : undefined}
                width={64}
                tone={book.id}
              />
              <View style={styles.body}>
                <Text style={styles.title} numberOfLines={2}>
                  {book.title}
                </Text>
                {book.author && <Text style={styles.author}>{book.author}</Text>}
                <Text style={styles.meta}>
                  {book.read === 0
                    ? t('texts.chapters', { n: book.chapters })
                    : book.read === book.chapters
                      ? t('books.finished')
                      : t('books.chaptersRead', { read: book.read, all: book.chapters })}
                </Text>
              </View>
            </Pressable>
          </Link>
        ))}
        <SectionLabel rule style={styles.label}>
          {t('books.app')}
        </SectionLabel>
      </>
    );

  return (
    <FlatList
      ref={list}
      data={visibleBooks(SHOW_DRAFTS)}
      keyExtractor={(book) => book.id}
      extraData={readIds}
      ListHeaderComponent={ownRows}
      contentContainerStyle={[styles.list, { paddingBottom: spacing.lg + room }]}
      ListEmptyComponent={<EmptyState title={t('books.empty')} />}
      // The museum design: the books are tickets, three in a row.
      key={museum ? 'tickets' : 'rows'}
      numColumns={museum ? 3 : 1}
      columnWrapperStyle={museum ? styles.tickets : undefined}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      renderItem={({ item }) => {
        const chapters = chaptersOf(item, SHOW_DRAFTS);
        const read = chapters.filter((chapter) => readIds.has(chapter.id)).length;
        if (museum) {
          if (width === 0) return null;
          return (
            <Link href={{ pathname: '/books/[id]', params: { id: item.id } }} asChild>
              <Pressable style={styles.ticket} accessibilityRole="button">
                <BookCover
                  title={item.title}
                  author={item.author}
                  image={item.cover}
                  width={Math.floor((width - 2 * spacing.lg - 2 * TICKET_GAP) / 3)}
                  book={item.id}
                  year={item.year}
                />
                <Text style={styles.ticketMeta} numberOfLines={1}>
                  {item.level} ·{' '}
                  {read === chapters.length ? t('books.finished') : `${read} / ${chapters.length}`}
                </Text>
              </Pressable>
            </Link>
          );
        }
        return (
          <Link href={{ pathname: '/books/[id]', params: { id: item.id } }} asChild>
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <BookCover
                title={item.title}
                author={item.author}
                image={item.cover}
                width={64}
                book={item.id}
              />
              <View style={styles.body}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.author}>
                  {item.author} · {item.year}
                </Text>
                <Text style={styles.meta}>
                  {item.level} ·{' '}
                  {read === 0
                    ? t('texts.chapters', { n: chapters.length })
                    : read === chapters.length
                      ? t('books.finished')
                      : t('books.chaptersRead', { read, all: chapters.length })}
                </Text>
              </View>
            </Pressable>
          </Link>
        );
      }}
    />
  );
}

/** The room between two tickets of a row. */
const TICKET_GAP = 10;

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    label: { marginTop: spacing.md },
    row: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    tickets: { gap: TICKET_GAP, marginTop: spacing.md },
    ticket: { alignItems: 'center' },
    ticketMeta: { marginTop: 6, fontSize: 12, color: colors.muted },
    body: { flex: 1, justifyContent: 'center' },
    title: { fontFamily: readingFont, fontSize: 19, lineHeight: 25, color: colors.text },
    author: { marginTop: 2, fontSize: 14, color: colors.text },
    meta: { marginTop: spacing.xs, fontSize: 13, color: colors.muted },
  });
