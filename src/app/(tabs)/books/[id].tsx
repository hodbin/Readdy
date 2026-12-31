import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { Button } from '@/components/Button';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS } from '@/content';
import { chaptersOf, findBook } from '@/content/books';
import { percentRead, readingMinutes, readStateOf } from '@/content/shelf';
import { useDb } from '@/db/DbProvider';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { listReadTextIds } from '@/db/textProgress';
import { deleteChapters, hasChapter, loadChapter } from '@/device/bookFiles';
import { PRESS_DELAY } from '@/components/pressDelay';

/** One book: its cover and its chapters, each opened in the reader. */
export default function BookScreen() {
  const { styles, colors } = useThemed(makeStyles);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { id } = useLocalSearchParams<{ id: string }>();
  const book = findBook(id);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [places, setPlaces] = useState<Record<string, ReadingPlace>>({});
  // While the chapters are being fetched: how many are on the phone.
  const [progress, setProgress] = useState<{ done: number; all: number } | null>(null);
  const [failed, setFailed] = useState(0);
  // Only to draw the list again after the kept chapters were removed.
  const [, setRemoved] = useState(0);

  const navigation = useNavigation();
  // The header is the tab's: while a book is open it has the way back.
  useFocusEffect(
    useCallback(() => {
      const tabs = navigation.getParent();
      tabs?.setOptions({
        headerLeft: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('books.back')}
            style={styles.back}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
        ),
        headerTitleContainerStyle: { marginLeft: 0 },
      });
      return () =>
        tabs?.setOptions({
          headerLeft: undefined,
          headerTitleContainerStyle: { marginLeft: spacing.lg },
        });
    }, [navigation, t, styles, colors]),
  );
  // A press on the tab leads to the list of books, from wherever it comes.
  useEffect(() => {
    const tabs = navigation.getParent();
    return tabs?.addListener('tabPress' as never, () => {
      (navigation as unknown as { popToTop: () => void }).popToTop();
    });
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([listReadTextIds(db), listReadingPlaces(db)])
        .then(([read, kept]) => {
          if (cancelled) return;
          setReadIds(read);
          setPlaces(kept);
        })
        .catch(() => {
          // The chapters are listed without their state.
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  if (!book) {
    return (
      <View style={styles.screen}>
        <Text style={styles.note}>{t('book.missing')}</Text>
      </View>
    );
  }
  const chapters = chaptersOf(book, SHOW_DRAFTS);
  // A whole book is told in hours: "4 sa 9 dk".
  const duration = (minutes: number) =>
    minutes < 60
      ? t('texts.minutes', { n: minutes })
      : minutes % 60 === 0
        ? t('book.hours', { h: minutes / 60 })
        : t('book.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 });
  const words = chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  const kept = chapters.filter((chapter) => hasChapter(chapter.id)).length;

  // One after another: a phone on a slow line should not fetch a whole book at once.
  const download = async () => {
    const missing = chapters.filter((chapter) => !hasChapter(chapter.id));
    let failed = 0;
    setFailed(0);
    setProgress({ done: kept, all: chapters.length });
    for (const chapter of missing) {
      if (await loadChapter(chapter.id)) {
        setProgress((now) => now && { ...now, done: now.done + 1 });
      } else failed += 1;
    }
    setProgress(null);
    setFailed(failed);
  };
  const remove = () => {
    deleteChapters(chapters.map((chapter) => chapter.id));
    setFailed(0);
    setRemoved((n) => n + 1);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingLeft: spacing.lg + insets.left,
          paddingRight: spacing.lg + insets.right,
        },
      ]}
    >
      <View style={styles.head}>
        <BookCover title={book.title} author={book.author} image={book.cover} width={120} />
        <View style={styles.about}>
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.author}>{book.author}</Text>
          <Text style={styles.meta}>
            {book.year} · {book.level} · {duration(readingMinutes(words))}
          </Text>
          <Text style={styles.note}>{t('book.original')}</Text>
        </View>
      </View>
      <View style={styles.keep}>
        {progress ? (
          <Text style={styles.meta}>{t('book.downloading', progress)}</Text>
        ) : kept === chapters.length ? (
          <>
            <Text style={styles.meta}>{t('book.downloaded')}</Text>
            <TextLink label={t('book.remove')} onPress={remove} />
          </>
        ) : (
          <>
            <Text style={[styles.meta, styles.keepNote]}>
              {failed > 0 ? t('book.downloadFailed', { n: failed }) : t('book.online')}
            </Text>
            <Button compact kind="secondary" label={t('book.download')} onPress={download} />
          </>
        )}
      </View>
      <SectionLabel rule style={styles.section}>
        {t('book.chapters')}
      </SectionLabel>
      {chapters.map((chapter, index) => {
        const state = readStateOf(readIds.has(chapter.id), places[chapter.id]?.fraction);
        return (
          <Link
            key={chapter.id}
            href={{ pathname: '/reader/[id]', params: { id: chapter.id } }}
            asChild
          >
            <Pressable
              style={styles.row}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <Text style={styles.number}>{index + 1}</Text>
              <View style={styles.rowText}>
                <Text style={[styles.chapter, state === 'read' && styles.done]}>
                  {chapter.title}
                </Text>
                <Text style={styles.meta}>
                  {t('texts.minutes', { n: readingMinutes(chapter.words) })}
                  {hasChapter(chapter.id) && ` · ${t('book.kept')}`}
                  {state === 'read' && ` · ${t('texts.state.read')}`}
                  {state === 'started' &&
                    ` · ${t('texts.percent', { n: percentRead(places[chapter.id].fraction) })}`}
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
    back: {
      width: 44,
      height: 44,
      marginLeft: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingTop: spacing.lg },
    head: { flexDirection: 'row', gap: spacing.md },
    about: { flex: 1, gap: spacing.xs },
    title: { fontFamily: readingFont, fontSize: 22, lineHeight: 28, color: colors.text },
    author: { fontSize: 16, color: colors.text },
    meta: { fontSize: 13, color: colors.muted },
    note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: spacing.sm },
    keep: { alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.lg },
    keepNote: { lineHeight: 19 },
    section: { marginTop: spacing.xl },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    number: { width: 20, fontSize: 15, color: colors.muted, textAlign: 'right' },
    rowText: { flex: 1, gap: 2 },
    chapter: { fontFamily: readingFont, fontSize: 18, color: colors.text },
    done: { color: colors.muted },
  });
