import { Link, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { EmptyState } from '@/components/EmptyState';
import { readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS } from '@/content';
import { chaptersOf, visibleBooks } from '@/content/books';
import { useDb } from '@/db/DbProvider';
import { listReadTextIds } from '@/db/textProgress';
import { PRESS_DELAY } from '@/components/pressDelay';

/** The books, each with how far the user has read it. */
export default function BooksScreen() {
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

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listReadTextIds(db)
        .then((read) => {
          if (!cancelled) setReadIds(read);
        })
        .catch(() => {
          if (!cancelled) setReadIds(new Set());
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  if (!readIds) return <View />;

  return (
    <FlatList
      ref={list}
      data={visibleBooks(SHOW_DRAFTS)}
      keyExtractor={(book) => book.id}
      extraData={readIds}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<EmptyState title={t('books.empty')} />}
      renderItem={({ item }) => {
        const chapters = chaptersOf(item, SHOW_DRAFTS);
        const read = chapters.filter((chapter) => readIds.has(chapter.id)).length;
        return (
          <Link href={{ pathname: '/books/[id]', params: { id: item.id } }} asChild>
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <BookCover title={item.title} author={item.author} image={item.cover} width={64} />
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

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    row: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    body: { flex: 1, justifyContent: 'center' },
    title: { fontFamily: readingFont, fontSize: 19, lineHeight: 25, color: colors.text },
    author: { marginTop: 2, fontSize: 14, color: colors.text },
    meta: { marginTop: spacing.xs, fontSize: 13, color: colors.muted },
  });
