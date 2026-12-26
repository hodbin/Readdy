import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { meaningOf } from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import { listQuizResultsBetween, summariseQuizzes, type QuizResult } from '@/db/quizResults';
import { getActivity } from '@/db/reviewCards';
import { listWords, type SavedWord } from '@/db/savedWords';
import { caps } from '@/i18n/caps';
import {
  endOfStudyWeek,
  startOfStudyWeek,
  summariseWeek,
  type WeekSummary,
} from '@/review/summary';

const shortDate = (time: number) =>
  new Date(time).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

/** What the user did this week and the week before: answers, new words, the hardest words. */
export default function SummaryScreen() {
  const { styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /** 0 is this week, 1 the week before. */
  const [back, setBack] = useState(0);
  const [weeks, setWeeks] = useState<[WeekSummary, WeekSummary] | null>(null);
  const [words, setWords] = useState<SavedWord[]>([]);
  const [quizzes, setQuizzes] = useState<QuizResult[]>([]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const now = Date.now();
      const thisWeek = startOfStudyWeek(now);
      const lastWeek = startOfStudyWeek(now, 1);
      Promise.all([
        getActivity(db, lastWeek, endOfStudyWeek(thisWeek)),
        listWords(db),
        listQuizResultsBetween(db, lastWeek, endOfStudyWeek(thisWeek)),
      ])
        .then(([activity, all, taken]) => {
          if (cancelled) return;
          const of = (start: number) =>
            summariseWeek(start, activity.answers, activity.addedAt, activity.readAt);
          setWeeks([of(thisWeek), of(lastWeek)]);
          setWords(all);
          setQuizzes(taken);
        })
        .catch(() => {
          // The screen stays empty; nothing here can be lost.
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  if (!weeks) return <View style={styles.screen} />;
  const week = weeks[back];
  const dayNames = t('summary.days', { returnObjects: true }) as string[];
  const lastDay = new Date(week.end);
  lastDay.setDate(lastDay.getDate() - 1);
  const hardest = week.hardest
    .map((entry) => ({ ...entry, word: words.find((word) => word.id === entry.wordId) }))
    .filter((entry): entry is typeof entry & { word: SavedWord } => entry.word !== undefined);
  const quizWeek = summariseQuizzes(
    quizzes.filter((result) => result.takenAt >= week.start && result.takenAt < week.end),
  );
  const figures: [string, number | string][] = [
    [t('summary.answers'), week.answers],
    [
      t('summary.correct'),
      week.answers > 0 ? `%${Math.round((100 * week.correct) / week.answers)}` : '–',
    ],
    [t('summary.wordsAdded'), week.wordsAdded],
    [t('summary.textsRead'), week.textsRead],
    [t('summary.quizzes'), quizWeek.taken],
    [t('summary.quizScore'), quizWeek.percent === null ? '–' : `%${quizWeek.percent}`],
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingLeft: spacing.lg + insets.left, paddingRight: spacing.lg + insets.right },
      ]}
    >
      <View style={styles.tabs}>
        {[0, 1].map((key) => (
          <Pressable
            key={key}
            style={[styles.chip, back === key && styles.chipActive]}
            onPress={() => setBack(key)}
          >
            <Text style={[styles.chipText, back === key && styles.chipTextActive]}>
              {t(key === 0 ? 'summary.thisWeek' : 'summary.lastWeek')}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.range}>
        {shortDate(week.start)} – {shortDate(lastDay.getTime())}
      </Text>

      <View style={styles.days}>
        {week.days.map((studied, day) => (
          <View key={day} style={styles.day}>
            <View style={[styles.dot, studied && styles.dotOn]} />
            <Text style={styles.dayName}>{dayNames[day]}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>{t('summary.activeDays', { n: week.activeDays })}</Text>

      {figures.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      ))}

      <Text style={styles.heading}>{caps(t('summary.hardest'))}</Text>
      {hardest.length === 0 && (
        <Text style={styles.note}>
          {t(week.answers > 0 ? 'summary.noMisses' : 'summary.nothing')}
        </Text>
      )}
      {hardest.map(({ word, misses }) => (
        <Pressable
          key={word.id}
          style={styles.wordRow}
          disabled={!word.sourceTextId}
          onPress={() =>
            router.push({
              pathname: '/reader/[id]',
              params: { id: word.sourceTextId ?? '', entry: String(word.id) },
            })
          }
        >
          <Text style={styles.word}>{word.surface}</Text>
          <Text style={styles.meaning} numberOfLines={1}>
            {meaningOf(word) ?? ''}
          </Text>
          <Text style={styles.misses}>{t('summary.misses', { n: misses })}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingVertical: spacing.lg },
    tabs: { flexDirection: 'row', gap: spacing.sm },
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
    range: {
      marginTop: spacing.lg,
      fontFamily: readingFont,
      fontSize: 22,
      color: colors.text,
    },
    days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg },
    day: { alignItems: 'center', gap: spacing.xs },
    dot: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dotOn: { backgroundColor: colors.text, borderColor: colors.text },
    dayName: { fontSize: 12, color: colors.muted },
    note: { marginTop: spacing.sm, marginBottom: spacing.sm, fontSize: 14, color: colors.muted },
    row: {
      flexDirection: 'row',
      alignItems: 'baseline',
      paddingVertical: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    label: { flex: 1, fontSize: 16, color: colors.text },
    value: { fontFamily: readingFont, fontSize: 20, fontWeight: '700', color: colors.text },
    heading: {
      marginTop: spacing.xl,
      paddingBottom: spacing.sm,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
    },
    wordRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.md,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    word: { fontFamily: readingFont, fontSize: 17, fontWeight: '700', color: colors.text },
    meaning: { flex: 1, fontSize: 14, color: colors.muted },
    misses: { fontSize: 13, color: colors.muted },
  });
