import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { Button } from '@/components/Button';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS, findText, isVisible, visibleTextsByLevel } from '@/content';
import { chaptersOf, findBook, visibleBooks } from '@/content/books';
import { findChapter } from '@/content/chapters';
import { pickBook } from '@/content/home';
import { SUGGEST_COUNT, suggest } from '@/content/profile';
import { percentRead, readStateOf, readingMinutes, toContinue } from '@/content/shelf';
import { wordCount } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import { listOwnTexts, parseOwnTextId, type OwnTextSummary } from '@/db/ownTexts';
import { getProfile } from '@/db/profileStore';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { getActivity } from '@/db/reviewCards';
import { countWords } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';
import { useDueCount } from '@/review/dueStore';
import {
  endOfStudyWeek,
  startOfStudyWeek,
  summariseWeek,
  type WeekSummary,
} from '@/review/summary';
import { PRESS_DELAY } from '@/components/pressDelay';

interface Loaded {
  places: Record<string, ReadingPlace>;
  readIds: ReadonlySet<string>;
  ownTexts: OwnTextSummary[];
  week: WeekSummary;
  words: number;
}

/**
 * Where the app opens: what to go on with, today's review, something to read
 * next, a book and the week in four numbers. Every part leads to its tab.
 */
export default function HomeScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const router = useRouter();
  const due = useDueCount();
  // Nothing is shown before the first read: the parts would jump into place.
  const [data, setData] = useState<Loaded | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const start = startOfStudyWeek(Date.now());
      Promise.all([
        listReadingPlaces(db),
        listReadTextIds(db),
        listOwnTexts(db),
        getActivity(db, start, endOfStudyWeek(start)),
        countWords(db),
      ])
        .then(([places, readIds, ownTexts, activity, words]) => {
          if (cancelled) return;
          const week = summariseWeek(start, activity.answers, activity.addedAt, activity.readAt);
          setData({ places, readIds, ownTexts, week, words });
        })
        .catch(() => {
          // The screen stays empty; the other tabs still work.
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const profile = useMemo(() => (data ? getProfile() : null), [data]);

  // The text opened last and not marked read, the user's own or a chapter among them.
  const last = useMemo(() => {
    if (!data) return null;
    const titleOf = (id: string): { title: string; note: string } | null => {
      const own = parseOwnTextId(id);
      if (own !== null) {
        const text = data.ownTexts.find((other) => other.id === own);
        return text ? { title: text.title, note: t('texts.ownText') } : null;
      }
      const chapter = findChapter(id);
      if (chapter) {
        return isVisible(chapter, SHOW_DRAFTS)
          ? { title: chapter.title, note: findBook(chapter.book)?.title ?? chapter.level }
          : null;
      }
      const text = findText(id, SHOW_DRAFTS);
      return text ? { title: text.title, note: text.level ?? '' } : null;
    };
    const [id] = toContinue(
      data.places,
      (textId) => data.readIds.has(textId),
      (textId) => titleOf(textId) !== null,
      1,
    );
    return id ? { id, ...titleOf(id)!, percent: percentRead(data.places[id].fraction) } : null;
  }, [data, t]);

  // Texts not begun: by the user's answers, else simply the first ones.
  const suggested = useMemo(() => {
    if (!data) return [];
    const texts = visibleTextsByLevel(SHOW_DRAFTS).flatMap((group) => group.texts);
    const unread = (text: (typeof texts)[number]) =>
      readStateOf(data.readIds.has(text.id), data.places[text.id]?.fraction) === 'unread';
    const mine = profile ? suggest(texts, profile, unread) : [];
    return mine.length > 0 ? mine : texts.filter(unread).slice(0, SUGGEST_COUNT);
  }, [data, profile]);

  const book = useMemo(() => {
    if (!data) return null;
    const books = visibleBooks(SHOW_DRAFTS).map((one) => ({
      ...one,
      chapters: chaptersOf(one, SHOW_DRAFTS).map((chapter) => chapter.id),
    }));
    return pickBook(
      books,
      profile?.level ?? null,
      (id) => data.readIds.has(id),
      (id) => data.places[id]?.updatedAt,
    );
  }, [data, profile]);

  if (!data) return <View />;

  const { week } = data;
  const numbers: [string | number, string][] = [
    [week.answers, t('home.answers')],
    [
      week.answers > 0 ? `%${Math.round((week.correct / week.answers) * 100)}` : '–',
      t('home.correct'),
    ],
    [`${week.activeDays}/7`, t('home.days')],
    [week.wordsAdded, t('home.wordsAdded')],
  ];
  const nextTitle = book?.next ? findChapter(book.next)?.title : undefined;

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {book && (
        <>
          <SectionLabel rule style={styles.first}>
            {t(book.read > 0 || book.openedAt !== null ? 'home.bookGoOn' : 'home.book')}
          </SectionLabel>
          <Link href={{ pathname: '/books/[id]', params: { id: book.book.id } }} asChild>
            <Pressable
              style={styles.book}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <BookCover
                title={book.book.title}
                author={book.book.author}
                image={book.book.cover}
                width={76}
              />
              <View style={styles.bookBody}>
                <Text style={styles.title}>{book.book.title}</Text>
                <Text style={styles.author}>{book.book.author}</Text>
                <Text style={styles.meta}>
                  {book.book.level} ·{' '}
                  {book.read > 0
                    ? t('home.bookProgress', { read: book.read, all: book.book.chapters.length })
                    : t('texts.chapters', { n: book.book.chapters.length })}
                </Text>
                {book.read > 0 && nextTitle && (
                  <Text style={styles.meta} numberOfLines={1}>
                    {t('home.nextChapter', { title: nextTitle })}
                  </Text>
                )}
              </View>
            </Pressable>
          </Link>
          <TextLink label={t('home.allBooks')} onPress={() => router.navigate('/books')} />
        </>
      )}

      {last && (
        <>
          <SectionLabel rule style={book ? undefined : styles.first}>
            {t('home.lastText')}
          </SectionLabel>
          <Link href={{ pathname: '/reader/[id]', params: { id: last.id } }} asChild>
            <Pressable
              style={styles.block}
              unstable_pressDelay={PRESS_DELAY}
              android_ripple={{ color: colors.border }}
            >
              <View style={styles.blockBody}>
                <Text style={styles.title} numberOfLines={2}>
                  {last.title}
                </Text>
                {(last.note || last.percent > 0) && (
                  <Text style={styles.meta}>
                    {[last.note, last.percent > 0 ? t('home.read', { n: last.percent }) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                )}
              </View>
              <Button
                compact
                kind="secondary"
                label={t('home.continue')}
                onPress={() => router.push({ pathname: '/reader/[id]', params: { id: last.id } })}
              />
            </Pressable>
          </Link>
        </>
      )}

      <SectionLabel rule style={last || book ? undefined : styles.first}>
        {t('home.today')}
      </SectionLabel>
      {due > 0 ? (
        <>
          <Text style={styles.line}>{t('home.due', { n: due })}</Text>
          <Button
            label={t('home.startReview')}
            style={styles.action}
            onPress={() => router.navigate('/review')}
          />
        </>
      ) : (
        <>
          <Text style={styles.quiet}>{t(data.words > 0 ? 'home.nothingDue' : 'home.noWords')}</Text>
          {data.words > 0 && (
            <TextLink label={t('home.practice')} onPress={() => router.navigate('/review')} />
          )}
        </>
      )}

      {suggested.length > 0 && (
        <>
          <SectionLabel rule>{t('home.forYou')}</SectionLabel>
          {suggested.map((text) => (
            <Link
              key={text.id}
              href={{ pathname: '/reader/[id]', params: { id: text.id } }}
              asChild
            >
              <Pressable
                style={styles.row}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.border }}
              >
                <Text style={styles.title}>{text.title}</Text>
                <Text style={styles.meta}>
                  {text.level} ·{' '}
                  {text.topic ? t(`texts.topic.${text.topic}`) : t('texts.genre.story')} ·{' '}
                  {t('texts.minutes', { n: readingMinutes(wordCount(text)) })}
                </Text>
              </Pressable>
            </Link>
          ))}
          <TextLink label={t('home.allTexts')} onPress={() => router.navigate('/texts')} />
        </>
      )}

      <SectionLabel rule>{t('home.week')}</SectionLabel>
      <View style={styles.numbers}>
        {numbers.map(([value, label]) => (
          <View key={label} style={styles.number}>
            <Text style={styles.value}>{value}</Text>
            <Text style={styles.numberLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <TextLink label={t('home.summary')} onPress={() => router.push('/summary')} />
      {/* The header's gear is out of a thumb's reach (the owner, 2027-01-01). */}
      <TextLink label={t('settings.title')} onPress={() => router.push('/settings')} />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
    first: { marginTop: spacing.md },
    block: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    blockBody: { flex: 1 },
    row: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    title: { fontFamily: readingFont, fontSize: 19, lineHeight: 26, color: colors.text },
    author: { marginTop: 2, fontSize: 14, color: colors.text },
    meta: { marginTop: 2, fontSize: 13, color: colors.muted },
    line: { marginTop: spacing.sm, fontSize: 16, color: colors.text },
    quiet: { marginTop: spacing.sm, fontSize: 15, lineHeight: 21, color: colors.muted },
    action: { marginTop: spacing.md },
    book: { flexDirection: 'row', gap: spacing.lg, paddingVertical: spacing.md },
    bookBody: { flex: 1, justifyContent: 'center' },
    numbers: { flexDirection: 'row', paddingTop: spacing.md },
    number: { flex: 1 },
    value: { fontFamily: readingFont, fontSize: 22, fontWeight: '700', color: colors.text },
    numberLabel: { marginTop: 2, fontSize: 12, color: colors.muted },
  });
