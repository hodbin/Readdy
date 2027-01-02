import Ionicons from '@expo/vector-icons/Ionicons';
import { useTabBarRoom } from '@/components/tabBarRoom';
import { BlurTargetView } from 'expo-blur';
import { Link, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { Button } from '@/components/Button';
import { useDisplayFont } from '@/components/displayFont';
import { Glass } from '@/components/Glass';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import {
  boxLook,
  brandPanel,
  museumHero,
  readingFont,
  spacing,
  useTheme,
  useThemed,
  type Palette,
} from '@/components/theme';
import { BRAND_COVERS } from '../../../content/brand';
import { caps } from '@/i18n/caps';
import { MUSEUM_HERO } from '../../../content/museum';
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
import { ownCoverUri } from '@/device/ownCovers';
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
  const { design, mono, forest, scene } = useTheme();
  const room = useTabBarRoom();
  const museum = design === 'museum';
  const { t } = useTranslation();
  const db = useDb();
  const router = useRouter();
  const due = useDueCount();
  const insets = useSafeAreaInsets();
  const under = useRef<ComponentRef<typeof View>>(null);
  const display = useDisplayFont();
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
      chapters: chaptersOf(one, SHOW_DRAFTS).map((chapter) => chapter.id),
    }));
    for (const own of data.ownBooks) {
      books.push({
        id: `own-book-${own.id}`,
        own: own.id,
        title: own.title,
        author: own.author ?? '',
        level: '',
        image: own.cover ? { uri: ownCoverUri(own.cover) } : undefined,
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
  const brandPhoto =
    design === 'brand' && book && book.book.own === null ? BRAND_COVERS[book.book.id] : undefined;
  const openBook = () => {
    if (!book) return;
    if (bookBegun && book.next) {
      router.push({ pathname: '/reader/[id]', params: { id: book.next } });
    } else {
      router.push(bookHref);
    }
  };

  return (
    // The status bar's room is glass, and the boxes scroll under it.
    <View style={[styles.scene, forest && styles.clear]}>
      <BlurTargetView ref={under} style={[styles.scene, forest && styles.clear]}>
        <ScrollView
          contentContainerStyle={[
            styles.screen,
            { paddingTop: insets.top, paddingBottom: spacing.xl + room },
          ]}
        >
          {museum && (
            // The museum design: a painting at the head of the page, which
            // darkens behind the day and ends in the page's colour.
            <View style={styles.hero}>
              <Image source={MUSEUM_HERO} style={styles.heroPicture} resizeMode="cover" />
              <View
                style={[
                  styles.heroPicture,
                  {
                    backgroundImage: `linear-gradient(${museumHero.shade}, ${museumHero.shadeLow} 45%, ${colors.background}00 72%, ${colors.background})`,
                  },
                ]}
              />
            </View>
          )}
          <View style={[styles.bar, museum && styles.barOnHero, forest && styles.barOnForest]}>
            <View style={styles.body}>
              <Text
                style={[styles.brand, museum && styles.brandOnHero, scene && { color: scene.ink }]}
              >
                READDY
              </Text>
              <Text
                style={[
                  styles.day,
                  { fontFamily: display },
                  museum && styles.onHero,
                  scene && { color: scene.ink },
                ]}
                numberOfLines={museum ? 2 : 1}
                accessibilityRole="header"
              >
                {museum
                  ? // The museum design: the day large, in two lines over the painting.
                    `${new Date().toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long' })}\n${new Date().toLocaleDateString(dateLocale(), { weekday: 'long' })}`
                  : new Date().toLocaleDateString(dateLocale(), {
                      day: 'numeric',
                      month: 'long',
                      weekday: 'long',
                    })}
              </Text>
            </View>
            <Pressable
              style={styles.gear}
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel={t('words.settings')}
            >
              <Ionicons
                name="settings-outline"
                size={22}
                color={museum ? museumHero.ink : (scene?.ink ?? colors.text)}
              />
            </Pressable>
          </View>
          {book && brandPhoto !== undefined && (
            // The brand design: the book's name on a beige panel beside its photograph.
            <View style={[styles.box, styles.split]}>
              <Pressable style={styles.splitText} onPress={openBook} accessibilityRole="button">
                <Text style={styles.splitLabel}>
                  {caps(t(bookBegun ? 'home.bookGoOn' : 'home.book'))}
                </Text>
                <Text style={[styles.splitTitle, { fontFamily: display }]} numberOfLines={3}>
                  {book.book.title.replace(/ and Other (Tales|Stories)$/, '').toUpperCase()}
                </Text>
                <Text style={styles.splitAuthor} numberOfLines={1}>
                  {book.book.author}
                </Text>
                <Text style={styles.splitMeta}>
                  {book.read > 0
                    ? t('home.bookProgress', { read: book.read, all: book.book.chapters.length })
                    : t('texts.chapters', { n: book.book.chapters.length })}
                </Text>
                <View style={styles.splitFoot}>
                  <Button
                    compact
                    label={t(bookBegun ? 'home.continue' : 'home.openBook')}
                    onPress={openBook}
                  />
                </View>
              </Pressable>
              <Image source={brandPhoto} style={styles.splitPhoto} resizeMode="cover" />
            </View>
          )}
          {book && brandPhoto === undefined && (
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
                    book={book.book.own === null ? book.book.id : undefined}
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
                  <View style={[styles.sign, (mono || forest) && styles.gone]}>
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
            <View style={[styles.sign, (mono || forest) && styles.gone]}>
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
                <View style={[styles.sign, (mono || forest) && styles.gone]}>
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
              <View style={[styles.sign, (mono || forest) && styles.gone]}>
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
          <Pressable
            style={[styles.box, styles.line]}
            onPress={() => router.push('/themes')}
            unstable_pressDelay={PRESS_DELAY}
            android_ripple={{ color: colors.border }}
            accessibilityRole="button"
          >
            <View style={[styles.sign, (mono || forest) && styles.gone]}>
              <Ionicons name="color-palette-outline" size={20} color={colors.text} />
            </View>
            <View style={styles.body}>
              <SectionLabel style={styles.label}>{t('themes.title')}</SectionLabel>
              <Text style={styles.title}>{t(`themes.names.${design}`)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
          <View style={[styles.last, forest && styles.lastOnForest]}>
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
const BAR = 84;
/** The painting at the head of the museum design's page, and the type over it. */
const HERO = 300;

// Every part is a box of its own, so that none reads as a line under the book
// (the owner chose this from drawn proposals, 2027-01-01). The boxes are frosted
// glass with a soft shadow, on plain paper: the light in a book's colours is
// gone (the owner, 2027-01-02).
const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    scene: { flex: 1, backgroundColor: colors.background },
    // The nature design: the forest behind the tabs shows through the page.
    clear: { backgroundColor: 'transparent' },
    barOnForest: { height: 150, alignItems: 'flex-end', paddingBottom: spacing.md },
    lastOnForest: {
      alignSelf: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: 999,
      backgroundColor: colors.glass,
    },
    status: { position: 'absolute', top: 0, left: 0, right: 0 },
    bar: { height: BAR, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xs },
    split: {
      flexDirection: 'row',
      padding: 0,
      overflow: 'hidden',
      borderRadius: 6,
      backgroundColor: brandPanel.ground,
    },
    splitText: { flex: 1, padding: spacing.md, paddingRight: spacing.sm },
    splitLabel: { fontSize: 10, letterSpacing: 2.4, color: brandPanel.quiet },
    splitTitle: {
      marginTop: spacing.md - 4,
      fontSize: 27,
      lineHeight: 29,
      letterSpacing: 0.8,
      color: brandPanel.ink,
    },
    splitAuthor: {
      marginTop: 2,
      fontFamily: readingFont,
      fontStyle: 'italic',
      fontSize: 16,
      color: brandPanel.quiet,
    },
    splitMeta: { marginTop: spacing.md, fontSize: 13, color: brandPanel.quiet },
    splitFoot: { alignItems: 'flex-start', marginTop: spacing.sm },
    splitPhoto: { width: '44%', height: '100%', minHeight: 220 },
    hero: { position: 'absolute', top: 0, left: 0, right: 0, height: HERO },
    heroPicture: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
    // The first box lies over the foot of the painting.
    barOnHero: { height: 116, marginBottom: 58 },
    onHero: { color: museumHero.ink, fontSize: 34, lineHeight: 38 },
    brandOnHero: { color: museumHero.gilt },
    day: { fontSize: 28, lineHeight: 36, color: colors.text },
    brand: { fontSize: 10.5, letterSpacing: 3.2, color: colors.muted },
    gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    screen: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xl },
    box: {
      marginTop: spacing.sm + 2,
      padding: spacing.md - 2,
      ...boxLook(colors),
    },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4 },
    // The main design's light look has no round signs in its boxes.
    gone: { display: 'none' },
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
