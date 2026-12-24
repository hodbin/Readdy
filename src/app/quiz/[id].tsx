import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import { placeOf, scoreOf, type QuizItem } from '@/content/quiz';
import { useDb } from '@/db/DbProvider';
import { addQuizResult, listQuizResults, type QuizResult } from '@/db/quizResults';

/** One question as the screen shows it, whatever its kind: a prompt and options. */
interface Shown {
  prompt: string;
  options: string[];
  answer: number;
  /** A sentence of the text with the asked word in it. */
  sentence?: { text: string; place: [number, number] | null };
}

/** The questions on a text: one at a time, the right answer shown after each, a result at the end. */
export default function QuizScreen() {
  const { styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const text = findText(id, SHOW_DRAFTS);
  const quiz = text?.quiz;

  const shown = useMemo<Shown[]>(
    () =>
      (quiz ?? []).map((item: QuizItem) => {
        if (item.kind === 'true-false') {
          return {
            prompt: item.statement,
            options: [t('quiz.true'), t('quiz.false')],
            answer: item.answer ? 0 : 1,
          };
        }
        if (item.kind === 'choice') {
          return { prompt: item.question, options: item.options, answer: item.answer };
        }
        return {
          prompt: t('quiz.reference', { word: item.word }),
          options: item.options,
          answer: item.answer,
          sentence: { text: item.sentence, place: placeOf(item.sentence, item.word) },
        };
      }),
    [quiz, t],
  );
  const [at, setAt] = useState(0);
  /** The option picked for each question so far. */
  const [picked, setPicked] = useState<number[]>([]);
  const db = useDb();
  /** The earlier runs of this text, the latest first; read when a run is finished. */
  const [earlier, setEarlier] = useState<QuizResult[]>([]);
  const finished = shown.length > 0 && at >= shown.length;
  useEffect(() => {
    if (!finished || !text) return;
    const right = shown.filter((item, index) => picked[index] === item.answer).length;
    let cancelled = false;
    listQuizResults(db, text.id)
      .then((before) => {
        if (!cancelled) setEarlier(before);
        return addQuizResult(db, text.id, right, shown.length);
      })
      .catch(() => {
        // The result is shown all the same; only the record of it is missing.
      });
    return () => {
      cancelled = true;
    };
    // Written once, when the last question has been answered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const side = { paddingLeft: spacing.md + insets.left, paddingRight: spacing.md + insets.right };
  if (!text || shown.length === 0) {
    return (
      <View style={[styles.center, side]}>
        <Text style={styles.note}>{t('quiz.none')}</Text>
      </View>
    );
  }

  if (at >= shown.length) {
    const missed = shown
      .map((item, index) => ({ item, index }))
      .filter(({ item, index }) => picked[index] !== item.answer);
    const right = shown.length - missed.length;
    return (
      <ScrollView
        contentContainerStyle={[styles.page, side, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Text style={styles.title}>{text.title}</Text>
        <Text style={styles.result}>{t('quiz.result', { right, of: shown.length })}</Text>
        <Text style={styles.percent}>
          {t('quiz.percent', { percent: scoreOf(right, shown.length) })}
        </Text>
        {missed.length === 0 ? (
          <Text style={styles.note}>{t('quiz.allRight')}</Text>
        ) : (
          <>
            <Text style={styles.heading}>{t('quiz.missed')}</Text>
            {missed.map(({ item, index }) => (
              <View key={index} style={styles.missed}>
                <Text style={styles.missedPrompt}>{item.sentence?.text ?? item.prompt}</Text>
                <Text style={styles.missedAnswer}>
                  {t('quiz.rightAnswer', { answer: item.options[item.answer] })}
                </Text>
              </View>
            ))}
          </>
        )}
        {earlier.length > 0 && (
          <>
            <Text style={styles.heading}>{t('quiz.earlier')}</Text>
            {earlier.slice(0, 5).map((result) => (
              <Text key={result.takenAt} style={styles.note}>
                {t('quiz.earlierRun', {
                  date: new Date(result.takenAt).toLocaleDateString('tr-TR', {
                    day: 'numeric',
                    month: 'long',
                  }),
                  right: result.right,
                  of: result.asked,
                  percent: scoreOf(result.right, result.asked),
                })}
              </Text>
            ))}
          </>
        )}
        <Pressable style={styles.primary} onPress={() => router.back()}>
          <Text style={styles.primaryText}>{t('quiz.back')}</Text>
        </Pressable>
        <Pressable
          style={styles.secondary}
          onPress={() => {
            setPicked([]);
            setAt(0);
          }}
        >
          <Text style={styles.secondaryText}>{t('quiz.again')}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const item = shown[at];
  const choice = picked[at];
  const answered = choice !== undefined;
  const place = item.sentence?.place;
  return (
    <ScrollView
      contentContainerStyle={[styles.page, side, { paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Text style={styles.progress}>{t('quiz.progress', { at: at + 1, of: shown.length })}</Text>
      {item.sentence && (
        <Text style={styles.sentence}>
          {place ? (
            <>
              {item.sentence.text.slice(0, place[0])}
              <Text style={styles.asked}>{item.sentence.text.slice(place[0], place[1])}</Text>
              {item.sentence.text.slice(place[1])}
            </>
          ) : (
            item.sentence.text
          )}
        </Text>
      )}
      {item.options.length === 2 && <Text style={styles.kind}>{t('quiz.trueFalse')}</Text>}
      <Text style={item.sentence ? styles.kind : styles.prompt}>{item.prompt}</Text>
      {item.options.map((option, index) => {
        const isAnswer = answered && index === item.answer;
        const isWrong = answered && index === choice && index !== item.answer;
        return (
          <Pressable
            key={option}
            disabled={answered}
            style={[styles.option, isAnswer && styles.optionRight, isWrong && styles.optionWrong]}
            onPress={() => setPicked((before) => [...before.slice(0, at), index])}
          >
            <Text
              style={[
                styles.optionText,
                isAnswer && styles.optionTextRight,
                isWrong && styles.optionTextWrong,
              ]}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
      {answered && (
        <Pressable style={styles.primary} onPress={() => setAt(at + 1)}>
          <Text style={styles.primaryText}>
            {t(at + 1 === shown.length ? 'quiz.finish' : 'quiz.next')}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    page: { paddingTop: spacing.lg, gap: spacing.sm },
    title: { fontFamily: readingFont, fontSize: 20, color: colors.text },
    progress: { fontSize: 13, color: colors.muted },
    kind: { fontSize: 14, color: colors.muted, marginTop: spacing.xs },
    prompt: {
      fontFamily: readingFont,
      fontSize: 19,
      lineHeight: 28,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    sentence: { fontFamily: readingFont, fontSize: 19, lineHeight: 28, color: colors.text },
    asked: { fontWeight: '700', textDecorationLine: 'underline' },
    option: {
      paddingVertical: 13,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inset,
    },
    optionRight: { borderColor: colors.success, backgroundColor: colors.successTint },
    optionWrong: { borderColor: colors.danger, backgroundColor: colors.dangerTint },
    optionText: { fontFamily: readingFont, fontSize: 16, lineHeight: 23, color: colors.text },
    optionTextRight: { color: colors.success },
    optionTextWrong: { color: colors.danger },
    primary: {
      marginTop: spacing.md,
      alignItems: 'center',
      paddingVertical: 13,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
    },
    primaryText: { fontSize: 15, fontWeight: '600', color: colors.onPrimary },
    secondary: { alignItems: 'center', paddingVertical: 13 },
    secondaryText: { fontSize: 15, color: colors.text, textDecorationLine: 'underline' },
    result: { fontSize: 17, color: colors.text, marginTop: spacing.sm },
    percent: { fontFamily: readingFont, fontSize: 34, color: colors.text },
    note: { fontSize: 15, color: colors.muted },
    heading: { fontSize: 13, color: colors.muted, marginTop: spacing.md },
    missed: {
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      gap: 4,
    },
    missedPrompt: { fontFamily: readingFont, fontSize: 16, lineHeight: 23, color: colors.text },
    missedAnswer: { fontSize: 14, color: colors.success },
  });
