import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurTargetView } from 'expo-blur';
import { Link, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { GILT, coverTone } from '@/components/coverTones';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS, findText, isVisible, visibleTextsByLevel } from '@/content';
import { chaptersOf, findBook, visibleBooks } from '@/content/books';
import { findChapter } from '@/content/chapters';
import { pickBook } from '@/content/home';
import { SUGGEST_COUNT, suggest } from '@/content/profile';
import { percentRead, readStateOf, readingMinutes, toContinue } from '@/content/shelf';
import { wordCount } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import {
  listOwnBooks,
  listOwnTexts,
  ownTextId,
  parseOwnTextId,
  type OwnBookSummary,
  type OwnTextSummary,
} from '@/db/ownTexts';
import { getCoverTones, keepCoverTones } from '@/db/coverToneStore';
import { readCoverPixels } from '@/device/coverPixels';
import { ownCoverUri } from '@/device/ownCovers';
import { coverPalette } from '@/import/coverPalette';
import { getProfile } from '@/db/profileStore';
import { listReadingPlaces, type ReadingPlace } from '@/db/readingPositions';
import { getActivity } from '@/db/reviewCards';
import { countWords } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';
import { dateLocale } from '@/i18n/locale';
import { useDueCount } from '@/review/dueStore';
import {
  endOfStudyWeek,
  startOfStudyWeek,
  summariseWeek,
  type WeekSummary,
} from '@/review/summary';
import { isDarkHex, mixHex } from '@/components/mix';
import { PRESS_DELAY } from '@/components/pressDelay';

/** A book of the app or of the user's own, as the home tab shows it. */
interface ShelfBook {
  id: string;
  /** The row of a book of the user's own; null for the app's. */
  own: number | null;
  title: string;
  author: string;
  level: string;
  image?: ImageSourcePropType;
  tones?: readonly string[];
  /** The file of an own book's cover picture, if it has one. */
  coverFile?: string | null;
  chapters: string[];
}

interface Loaded {
  places: Record<string, ReadingPlace>;
  readIds: ReadonlySet<string>;
  ownTexts: OwnTextSummary[];
  ownBooks: OwnBookSummary[];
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
  const insets = useSafeAreaInsets();
  const under = useRef<ComponentRef<typeof View>>(null);
  // Nothing is shown before the first read: the parts would jump into place.
  const [data, setData] = useState<Loaded | null>(null);
  // Counts the cover pictures whose colours were worked out in this run.
  const [, setWorked] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const start = startOfStudyWeek(Date.now());
      Promise.all([
        listReadingPlaces(db),
        listReadTextIds(db),
        listOwnTexts(db),
        listOwnBooks(db),
        getActivity(db, start, endOfStudyWeek(start)),
        countWords(db),
      ])
        .then(([places, readIds, ownTexts, ownBooks, activity, words]) => {
          if (cancelled) return;
          const week = summariseWeek(start, activity.answers, activity.addedAt, activity.readAt);
          setData({ places, readIds, ownTexts, ownBooks, week, words });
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

  // The app's books and the user's own in one shape. An own book has no
  // level, so it is offered only once it is begun (`pickBook`); its chapters
  // are its texts in the order they were brought in.
  const book = useMemo(() => {
    if (!data) return null;
    const books: ShelfBook[] = visibleBooks(SHOW_DRAFTS).map((one) => ({
      id: one.id,
      own: null,
      title: one.title,
      author: one.author,
      level: one.level,
      image: one.cover,
      tones: one.tones,
      chapters: chaptersOf(one, SHOW_DRAFTS).map((chapter) => chapter.id),
    }));
    for (const own of data.ownBooks) {
      const tone = coverTone(own.id);
      books.push({
        id: `own-book-${own.id}`,
        own: own.id,
        title: own.title,
        author: own.author ?? '',
        level: '',
        image: own.cover ? { uri: ownCoverUri(own.cover) } : undefined,
        // A cover picture's colours are worked out once and kept (see below).
        tones: own.cover ? undefined : [tone, GILT],
        coverFile: own.cover,
        chapters: data.ownTexts
          .filter((text) => text.bookId === own.id)
          .sort((one, other) => one.id - other.id)
          .map((text) => ownTextId(text.id)),
      });
    }
    return pickBook(
      books,
      profile?.level ?? null,
      (id) => data.readIds.has(id),
      (id) => data.places[id]?.updatedAt,
    );
  }, [data, profile]);

  // The colours of an own book's cover picture, worked out the first time
  // the book is shown here (the owner, 2027-01-02).
  const coverFile = book?.book.coverFile ?? null;
  useEffect(() => {
    if (coverFile === null || getCoverTones(coverFile) !== undefined) return;
    let cancelled = false;
    readCoverPixels(coverFile)
      .then((pixels) => {
        keepCoverTones(coverFile, pixels ? coverPalette(pixels) : null);
        if (!cancelled) setWorked((count) => count + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [coverFile]);

  // The light behind the boxes takes the colours of the book's cover (the
  // owner, 2027-01-01); without a book, the look's own.
  const tones = coverFile ? (getCoverTones(coverFile) ?? undefined) : book?.book.tones;
  const glow = useMemo(() => {
    const share = isDarkHex(colors.background) ? 0.34 : 0.5;
    const [a, b] =
      tones && tones.length > 1
        ? [mixHex(colors.background, tones[0], share), mixHex(colors.background, tones[1], share)]
        : [colors.glowA, colors.glowB];
    return {
      backgroundImage: [
        `radial-gradient(ellipse 130% 55% at 10% 5%, ${a} 0%, ${a}00 70%)`,
        `radial-gradient(ellipse 110% 50% at 100% 50%, ${b} 0%, ${b}00 70%)`,
        `radial-gradient(ellipse 120% 50% at 15% 100%, ${colors.glowC} 0%, ${colors.glowC}00 75%)`,
      ].join(', '),
    };
  }, [colors, tones]);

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
  const nextOwn = book?.next ? parseOwnTextId(book.next) : null;
  const nextTitle = !book?.next
    ? undefined
    : nextOwn !== null
      ? data.ownTexts.find((text) => text.id === nextOwn)?.title
      : findChapter(book.next)?.title;
  const bookHref: Href = !book
    ? '/books'
    : book.book.own !== null
      ? { pathname: '/books/own/[id]', params: { id: String(book.book.own) } }
      : { pathname: '/books/[id]', params: { id: book.book.id } };

  const bookBegun = book ? book.read > 0 || book.openedAt !== null : false;
  const openBook = () => {
    if (!book) return;
    if (bookBegun && book.next) {
      router.push({ pathname: '/reader/[id]', params: { id: book.next } });
    } else {
      router.push(bookHref);
    }
  };

  return (
    // The light lies on a plain view: a scroll view may not draw it on Android.
    // The bar with the day is glass over it, status bar included, and the
    // boxes scroll under it (the owner, 2027-01-01).
    <View style={styles.scene}>
      <BlurTargetView ref={under} style={styles.scene}>
        {/* On a plain view of its own: the blur's target did not draw it on the phone. */}
        <View style={[styles.light, glow]} />
        <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top }]}>
          <View style={styles.bar}>
            <Text style={styles.day} accessibilityRole="header">
              {new Date().toLocaleDateString(dateLocale(), {
                day: 'numeric',
                month: 'long',
                weekday: 'long',
              })}
            </Text>
            <Pressable
              style={styles.gear}
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel={t('words.settings')}
            >
              <Ionicons name="settings-outline" size={22} color={colors.text} />
            </Pressable>
          </View>
          {book && (
            <View style={styles.box}>
              <Link href={bookHref} asChild>
                <Pressable
                  style={styles.book}
                  unstable_pressDelay={PRESS_DELAY}
                  android_ripple={{ color: colors.border }}
                >
                  <BookCover
                    title={book.book.title}
                    author={book.book.author}
                    image={book.book.image}
                    width={64}
                    tone={book.book.own ?? undefined}
                  />
                  <View style={styles.body}>
                    <SectionLabel style={styles.label}>
                      {t(bookBegun ? 'home.bookGoOn' : 'home.book')}
                    </SectionLabel>
                    <Text style={styles.title}>{book.book.title}</Text>
                    {book.book.author !== '' && (
                      <Text style={styles.author}>{book.book.author}</Text>
                    )}
                    <Text style={styles.meta}>
                      {book.book.level !== '' && `${book.book.level} · `}
                      {book.read > 0
                        ? t('home.bookProgress', {
                            read: book.read,
                            all: book.book.chapters.length,
                          })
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
              <View style={styles.foot}>
                <TextLink label={t('home.allBooks')} onPress={() => router.navigate('/books')} />
                <Button
                  compact
                  label={t(bookBegun ? 'home.continue' : 'home.openBook')}
                  onPress={openBook}
                />
              </View>
            </View>
          )}

          {last && (
            // The box is a view of its own: a link's child lost the box on the phone.
            <View style={styles.box}>
              <Link href={{ pathname: '/reader/[id]', params: { id: last.id } }} asChild>
                <Pressable
                  style={styles.line}
                  unstable_pressDelay={PRESS_DELAY}
                  android_ripple={{ color: colors.border }}
                >
                  <View style={styles.sign}>
                    <Ionicons name="book-outline" size={20} color={colors.text} />
                  </View>
                  <View style={styles.body}>
                    <SectionLabel style={styles.label}>{t('home.lastText')}</SectionLabel>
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
                    onPress={() =>
                      router.push({ pathname: '/reader/[id]', params: { id: last.id } })
                    }
                  />
                </Pressable>
              </Link>
            </View>
          )}

          <View style={[styles.box, styles.line]}>
            <View style={styles.sign}>
              <Ionicons
                name={due > 0 || data.words === 0 ? 'layers-outline' : 'checkmark'}
                size={20}
                color={colors.text}
              />
            </View>
            <View style={styles.body}>
              <SectionLabel style={styles.label}>{t('home.today')}</SectionLabel>
              {due > 0 ? (
                <>
                  <Text style={styles.title}>{t('home.dueCount', { n: due })}</Text>
                  <Text style={styles.meta}>{t('home.dueWaiting')}</Text>
                </>
              ) : data.words > 0 ? (
                <Text style={styles.title}>{t('home.nothingDue')}</Text>
              ) : (
                <Text style={styles.quiet}>{t('home.noWords')}</Text>
              )}
            </View>
            {due > 0 ? (
              <Button
                compact
                kind="secondary"
                label={t('home.startReview')}
                onPress={() => router.navigate('/review')}
              />
            ) : (
              data.words > 0 && (
                <TextLink label={t('home.practice')} onPress={() => router.navigate('/review')} />
              )
            )}
          </View>

          {suggested.length > 0 && (
            <View style={styles.box}>
              <View style={styles.line}>
                <View style={styles.sign}>
                  <Ionicons name="sparkles-outline" size={20} color={colors.text} />
                </View>
                <SectionLabel style={[styles.label, styles.body]}>{t('home.forYou')}</SectionLabel>
                <TextLink label={t('home.allTexts')} onPress={() => router.navigate('/texts')} />
              </View>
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
                    <View style={styles.body}>
                      <Text style={styles.rowTitle}>{text.title}</Text>
                      <Text style={styles.meta}>
                        {text.level} ·{' '}
                        {text.topic ? t(`texts.topic.${text.topic}`) : t('texts.genre.story')} ·{' '}
                        {t('texts.minutes', { n: readingMinutes(wordCount(text)) })}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                </Link>
              ))}
            </View>
          )}

          <View style={styles.box}>
            <View style={styles.line}>
              <View style={styles.sign}>
                <Ionicons name="stats-chart-outline" size={20} color={colors.text} />
              </View>
              <SectionLabel style={[styles.label, styles.body]}>{t('home.week')}</SectionLabel>
              <TextLink label={t('home.summary')} onPress={() => router.push('/summary')} />
            </View>
            <View style={styles.numbers}>
              {numbers.map(([value, label]) => (
                <View key={label} style={styles.number}>
                  <Text style={styles.value}>{value}</Text>
                  <Text style={styles.numberLabel}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
          {/* The header's gear is out of a thumb's reach (the owner, 2027-01-01). */}
          <View style={styles.last}>
            <TextLink label={t('settings.title')} onPress={() => router.push('/settings')} />
          </View>
        </ScrollView>
      </BlurTargetView>
      {/* Only the status bar's room stays, as glass; the day scrolls away with the page. */}
      <Glass target={under} style={[styles.status, { height: insets.top }]} />
    </View>
  );
}

/** The height of the bar with the day, under the status bar. */
const BAR = 56;

// Every part is a box of its own, so that none reads as a line under the book
// (the owner chose this from drawn proposals, 2027-01-01). The boxes are frosted
// glass over a soft light: behind them is nothing but that light, so they need
// no blur, only to be half seen through.
const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    scene: { flex: 1, backgroundColor: colors.background },
    light: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
    status: { position: 'absolute', top: 0, left: 0, right: 0 },
    bar: { height: BAR, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xs },
    day: { flex: 1, fontFamily: readingFont, fontSize: 20, fontWeight: '600', color: colors.text },
    gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    screen: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xl },
    box: {
      marginTop: spacing.sm + 2,
      padding: spacing.md - 2,
      borderWidth: 1,
      borderColor: colors.glassEdge,
      borderRadius: radius.lg,
      backgroundColor: colors.glass,
      overflow: 'hidden',
    },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4 },
    sign: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.glassEdge,
    },
    body: { flex: 1 },
    label: { marginTop: 0, marginBottom: 2, fontSize: 11 },
    foot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm + 2,
      paddingTop: spacing.sm + 2,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    title: {
      fontFamily: readingFont,
      fontSize: 17,
      lineHeight: 23,
      fontWeight: '700',
      color: colors.text,
    },
    rowTitle: { fontFamily: readingFont, fontSize: 17, lineHeight: 23, color: colors.text },
    author: { marginTop: 1, fontSize: 13, color: colors.text },
    meta: { marginTop: 1, fontSize: 13, lineHeight: 18, color: colors.muted },
    quiet: { fontSize: 14, lineHeight: 20, color: colors.muted },
    book: { flexDirection: 'row', gap: spacing.md - 2 },
    numbers: { flexDirection: 'row', paddingTop: spacing.md - 4 },
    number: { flex: 1 },
    value: { fontFamily: readingFont, fontSize: 22, fontWeight: '700', color: colors.text },
    numberLabel: { marginTop: 2, fontSize: 12, color: colors.muted },
    last: { alignItems: 'center', marginTop: spacing.sm },
  });
