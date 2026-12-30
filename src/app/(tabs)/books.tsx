import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { ProgressLine } from '@/components/ProgressLine';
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
      data={visibleBooks(SHOW_DRAFTS)}
      keyExtractor={(book) => book.id}
      extraData={readIds}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>{t('books.empty')}</Text>}
      renderItem={({ item }) => {
        const chapters = chaptersOf(item, SHOW_DRAFTS);
        const read = chapters.filter((chapter) => readIds.has(chapter.id)).length;
        return (
          <Link href={{ pathname: '/book/[id]', params: { id: item.id } }} asChild>
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <BookCover title={item.title} author={item.author} image={item.cover} width={76} />
              <View style={styles.body}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.author}>
                  {item.author} · {item.year}
                </Text>
                <Text style={styles.meta}>
                  {item.level} · {t('texts.chapters', { n: chapters.length })}
                </Text>
                {read > 0 && (
                  <View style={styles.progress}>
                    <ProgressLine fraction={read / chapters.length} />
                    <Text style={styles.meta}>
                      {read === chapters.length
                        ? t('books.finished')
                        : t('home.bookProgress', { read, all: chapters.length })}
                    </Text>
                  </View>
                )}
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
      gap: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    body: { flex: 1, justifyContent: 'center' },
    title: { fontFamily: readingFont, fontSize: 19, lineHeight: 25, color: colors.text },
    author: { marginTop: 2, fontSize: 14, color: colors.text },
    meta: { marginTop: spacing.xs, fontSize: 13, color: colors.muted },
    progress: { marginTop: spacing.sm },
    empty: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
  });
