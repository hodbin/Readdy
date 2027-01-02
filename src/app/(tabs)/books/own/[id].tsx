import { useTabBarRoom } from '@/components/tabBarRoom';
import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { PRESS_DELAY } from '@/components/pressDelay';
import { SectionLabel } from '@/components/SectionLabel';
import { useTabBack } from '@/components/tabBack';
import { readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { percentRead, readingMinutes, readStateOf } from '@/content/shelf';
import { useDb } from '@/db/DbProvider';
import { getOwnBook, ownTextId, type OwnTextSummary } from '@/db/ownTexts';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { listReadTextIds } from '@/db/textProgress';
import { ownCoverUri } from '@/device/ownCovers';

interface Shown {
  title: string;
  author: string | null;
  cover: string | null;
  chapters: OwnTextSummary[];
  readIds: ReadonlySet<string>;
  places: Record<string, ReadingPlace>;
}

/** A book the user brought in: its chapters, each opened in the reader. */
export default function OwnBookScreen() {
  const { styles, colors } = useThemed(makeStyles);
  const { t } = useTranslation();
  const room = useTabBarRoom();
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined while it is read, null when there is no such book.
  const [shown, setShown] = useState<Shown | null | undefined>();
  useTabBack(t('books.back'));

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([getOwnBook(db, Number(id)), listReadTextIds(db), listReadingPlaces(db)])
        .then(([book, readIds, places]) => {
          if (!cancelled) setShown(book ? { ...book, readIds, places } : null);
        })
        .catch(() => {
          if (!cancelled) setShown(null);
        });
      return () => {
        cancelled = true;
      };
    }, [db, id]),
  );

  if (shown === undefined) return <View style={styles.screen} />;
  if (shown === null) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={styles.meta}>{t('book.missing')}</Text>
      </View>
    );
  }

  const words = shown.chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0);
  const read = shown.chapters.filter((chapter) => shown.readIds.has(ownTextId(chapter.id))).length;
  const minutes = readingMinutes(words);
  const duration =
    minutes < 60
      ? t('texts.minutes', { n: minutes })
      : minutes % 60 === 0
        ? t('book.hours', { h: minutes / 60 })
        : t('book.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingLeft: spacing.lg + insets.left,
          paddingRight: spacing.lg + insets.right,
          paddingBottom: spacing.xl + room,
        },
      ]}
    >
      <View style={styles.head}>
        <BookCover
          title={shown.title}
          author={shown.author ?? ''}
          image={shown.cover ? { uri: ownCoverUri(shown.cover) } : undefined}
          width={120}
          tone={Number(id)}
        />
        <View style={styles.about}>
          <Text style={styles.title}>{shown.title}</Text>
          {shown.author && <Text style={styles.author}>{shown.author}</Text>}
          <Text style={styles.meta}>
            {t('books.chaptersRead', { read, all: shown.chapters.length })} · {duration}
          </Text>
          <Text style={styles.note}>{t('ownBook.note')}</Text>
        </View>
      </View>
      <SectionLabel rule style={styles.section}>
        {t('book.chapters')}
      </SectionLabel>
      {shown.chapters.map((chapter, index) => {
        const textId = ownTextId(chapter.id);
        const state = readStateOf(shown.readIds.has(textId), shown.places[textId]?.fraction);
        return (
          <Link
            key={chapter.id}
            href={{ pathname: '/reader/[id]', params: { id: textId } }}
            asChild
          >
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <Text style={styles.number}>{index + 1}</Text>
              <View style={styles.rowText}>
                <Text style={[styles.chapter, state === 'read' && styles.done]} numberOfLines={2}>
                  {chapter.title}
                </Text>
                <Text style={styles.meta}>
                  {t('texts.minutes', { n: readingMinutes(chapter.wordCount) })}
                  {state === 'read' && ` · ${t('texts.state.read')}`}
                  {state === 'started' &&
                    ` · ${t('texts.percent', { n: percentRead(shown.places[textId].fraction) })}`}
                </Text>
              </View>
            </Pressable>
          </Link>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    // No colour of its own: the tab's light lies behind it.
    screen: { flex: 1 },
    missing: { padding: spacing.lg },
    content: { paddingTop: spacing.lg, paddingBottom: spacing.xl },
    head: { flexDirection: 'row', gap: spacing.md },
    about: { flex: 1, gap: spacing.xs },
    title: { fontFamily: readingFont, fontSize: 22, lineHeight: 28, color: colors.text },
    author: { fontSize: 16, color: colors.text },
    meta: { fontSize: 13, color: colors.muted },
    note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: spacing.sm },
    section: { marginTop: spacing.xl },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    number: { width: 24, fontSize: 15, color: colors.muted, textAlign: 'right' },
    rowText: { flex: 1, gap: 2 },
    chapter: { fontFamily: readingFont, fontSize: 18, color: colors.text },
    done: { color: colors.muted },
  });
