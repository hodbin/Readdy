import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnswerOption } from '@/components/AnswerOption';
import { Button } from '@/components/Button';
import { ProgressLine } from '@/components/ProgressLine';
import { SectionLabel } from '@/components/SectionLabel';
import { readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import { placeOf, scoreOf, type QuizItem } from '@/content/quiz';
import { useDb } from '@/db/DbProvider';
import { addQuizResult, listQuizResults, type QuizResult } from '@/db/quizResults';
import { dateLocale } from '@/i18n/locale';

/** One question as the screen shows it, whatever its kind: a prompt and options. */
interface Shown {
  kind: QuizItem['kind'];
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
            kind: item.kind,
            prompt: item.statement,
            options: [t('quiz.true'), t('quiz.false')],
            answer: item.answer ? 0 : 1,
          };
        }
        if (item.kind === 'choice') {
          return {
            kind: item.kind,
            prompt: item.question,
            options: item.options,
            answer: item.answer,
          };
        }
        return {
          kind: item.kind,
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

  // The same inset as a review card.
  const side = { paddingLeft: spacing.lg + insets.left, paddingRight: spacing.lg + insets.right };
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
        contentContainerStyle={[styles.result, side, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Text style={styles.title}>{text.title}</Text>
        <Text style={styles.percent}>{t('quiz.score', { right, of: shown.length })}</Text>
        <Text style={styles.score}>
          {t('quiz.rightShare', { percent: scoreOf(right, shown.length) })}
        </Text>
        {missed.length === 0 ? (
          <Text style={styles.note}>{t('quiz.allRight')}</Text>
        ) : (
          <>
            <SectionLabel rule>{t('quiz.missed')}</SectionLabel>
            {missed.map(({ item, index }) => (
              <View key={index} style={styles.missed}>
                <Text style={styles.missedPrompt}>{item.sentence?.text ?? item.prompt}</Text>
                {picked[index] !== undefined && (
                  <Text style={styles.missedYours}>
                    {t('quiz.yourAnswer', { answer: item.options[picked[index]] })}
                  </Text>
                )}
                <Text style={styles.missedAnswer}>
                  {t('quiz.rightAnswer', { answer: item.options[item.answer] })}
                </Text>
              </View>
            ))}
          </>
        )}
        {earlier.length > 0 && (
          <>
            <SectionLabel rule>{t('quiz.earlier')}</SectionLabel>
            {earlier.slice(0, 5).map((result) => (
              <Text key={result.takenAt} style={styles.earlier}>
                {t('quiz.earlierRun', {
                  date: new Date(result.takenAt).toLocaleDateString(dateLocale(), {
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
        <View style={styles.row}>
          <Button
            kind="secondary"
            label={t('quiz.again')}
            style={styles.flex}
            onPress={() => {
              setPicked([]);
              setAt(0);
            }}
          />
          <Button label={t('quiz.back')} style={styles.flex} onPress={() => router.back()} />
        </View>
      </ScrollView>
    );
  }

  const item = shown[at];
  const choice = picked[at];
  const answered = choice !== undefined;
  const place = item.sentence?.place;
  // Laid out like a review card: how far, the question a little above the
  // middle, the button that goes on at the bottom.
  return (
    <View style={[styles.screen, side, { paddingBottom: insets.bottom + spacing.md }]}>
      <Text style={styles.remaining}>{t('quiz.progress', { at: at + 1, of: shown.length })}</Text>
      <ProgressLine fraction={(at + (answered ? 1 : 0)) / shown.length} />
      <ScrollView contentContainerStyle={styles.cardArea}>
        <View style={styles.above} />
        <View style={styles.card}>
          <SectionLabel style={styles.kind}>
            {
              // The question under the sentence already asks what the word refers to.
              item.sentence ? t('quiz.question', { n: at + 1 }) : t(`quiz.kinds.${item.kind}`)
            }
          </SectionLabel>
          {item.sentence ? (
            <>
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
              <Text style={styles.asks}>{item.prompt}</Text>
            </>
          ) : (
            <Text style={styles.sentence}>{item.prompt}</Text>
          )}
          <View style={styles.choices}>
            {item.options.map((option, index) => (
              <AnswerOption
                key={option}
                label={option}
                reading={item.kind !== 'true-false'}
                state={
                  !answered
                    ? null
                    : index === item.answer
                      ? 'right'
                      : index === choice
                        ? 'wrong'
                        : null
                }
                disabled={answered}
                onPress={() => setPicked((before) => [...before.slice(0, at), index])}
              />
            ))}
          </View>
        </View>
        <View style={styles.below} />
      </ScrollView>
      <Button
        label={t(at + 1 === shown.length ? 'quiz.finish' : 'quiz.next')}
        disabled={!answered}
        onPress={() => setAt(at + 1)}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    screen: { flex: 1, paddingTop: spacing.sm },
    remaining: { color: colors.muted, fontSize: 12, letterSpacing: 0.5 },
    cardArea: { flexGrow: 1 },
    above: { flex: 2 },
    below: { flex: 3 },
    card: { paddingVertical: spacing.lg },
    kind: { marginTop: 0, marginBottom: spacing.md },
    sentence: { fontFamily: readingFont, fontSize: 21, lineHeight: 32, color: colors.text },
    asked: { fontWeight: '700', backgroundColor: colors.selected },
    asks: { marginTop: spacing.md, fontSize: 15, lineHeight: 21, color: colors.muted },
    choices: { marginTop: spacing.lg, gap: spacing.sm },
    result: { paddingTop: spacing.lg },
    title: { fontFamily: readingFont, fontSize: 20, color: colors.text },
    percent: { fontFamily: readingFont, fontSize: 34, color: colors.text, marginTop: spacing.md },
    score: { fontSize: 15, color: colors.muted },
    note: { fontSize: 15, color: colors.muted, marginTop: spacing.sm },
    earlier: { fontSize: 15, color: colors.muted, marginTop: spacing.sm },
    missed: {
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      gap: 4,
    },
    missedPrompt: { fontFamily: readingFont, fontSize: 16, lineHeight: 23, color: colors.text },
    missedYours: { fontSize: 14, color: colors.muted },
    missedAnswer: { fontSize: 14, color: colors.success },
    row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl },
    flex: { flex: 1 },
  });
