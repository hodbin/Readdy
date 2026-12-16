import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { colors, spacing } from '@/components/theme';
import { ALL_TEXTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import {
  getPracticeItems,
  getReviewQueue,
  nextDueTime,
  recordReview,
  type ReviewItem,
} from '@/db/reviewCards';
import { listWords } from '@/db/savedWords';
import { buildChoices, isTypedCorrect } from '@/review/answer';
import type { Grade } from '@/review/cards';
import { setDueCount } from '@/review/dueStore';
import { clozeSentence, describeInterval } from '@/review/present';
import { LEARN_AHEAD_MS } from '@/review/queue';
import { createScheduler } from '@/review/scheduler';

const GRADE_KEYS = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' } as const;

/** Read only in event handlers, never while rendering. */
const timeNow = () => Date.now();

function sourceName(item: ReviewItem): string | null {
  const { sourceTextId, sourceLabel } = item.word;
  if (sourceTextId) return ALL_TEXTS.find((text) => text.id === sourceTextId)?.title ?? null;
  return sourceLabel;
}

/**
 * A multiple choice: pick the meaning (among the user's notes) or, when notes
 * are missing, pick the word that fits the blank (among the saved words).
 */
interface Choice {
  kind: 'meaning' | 'word';
  answer: string;
  options: string[];
}

/** A card with its answer options, if it is asked as a multiple choice. */
type Item = ReviewItem & { choice: Choice | null };

function makeChoice(item: ReviewItem, others: ReviewItem['word'][]): Choice | null {
  if (item.card.direction !== 'recognize') return null;
  const { note, surface } = item.word;
  if (note) {
    const options = buildChoices(
      note,
      others.map((word) => word.note ?? ''),
    );
    if (options) return { kind: 'meaning', answer: note, options };
  }
  const options = buildChoices(
    surface,
    others.map((word) => word.surface),
  );
  return options ? { kind: 'word', answer: surface, options } : null;
}

/** "due": today's scheduled cards. "practice": extra rounds that change no schedule. */
type Mode = 'due' | 'practice';

/**
 * The answer side is open.
 * `correct` is null when the app could not check the answer and the user
 * judges it themselves.
 */
interface Result {
  correct: boolean | null;
  at: number;
  due: Record<Grade, number>;
}

export default function ReviewScreen() {
  const { t } = useTranslation();
  const db = useDb();
  const scheduler = useMemo(() => createScheduler(), []);
  const [mode, setMode] = useState<Mode>('due');
  const [queue, setQueue] = useState<Item[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [nextDue, setNextDue] = useState<number | null>(null);
  const [answered, setAnswered] = useState(0);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetCard = () => {
    setResult(null);
    setTyped('');
    setPicked(null);
  };

  const load = useCallback(
    async (wanted: Mode) => {
      try {
        const due = await getReviewQueue(db);
        setDueCount(due.length);
        // Scheduled cards always come first; practice is only for when none are left.
        const next: Mode = due.length > 0 ? 'due' : wanted;
        const items = next === 'due' ? due : await getPracticeItems(db);
        const words = await listWords(db);
        setQueue(
          items.map((item) => ({
            ...item,
            choice: makeChoice(
              item,
              words.filter((word) => word.id !== item.word.id),
            ),
          })),
        );
        setMode(next);
        setNextDue(await nextDueTime(db));
        setResult(null);
        setTyped('');
        setPicked(null);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
    [db],
  );

  useFocusEffect(
    useCallback(() => {
      void load('due');
    }, [load]),
  );

  const current = queue?.[0];

  const open = (correct: boolean | null) => {
    if (!current) return;
    const at = timeNow();
    setResult({ correct, at, due: scheduler.preview(current.card.state, at) });
  };

  /** Moves on; `again` puts the card at the end of this session. */
  const advance = (again: Item | null) => {
    if (!queue) return;
    const rest = queue.slice(1);
    if (again) rest.push(again);
    setQueue(rest);
    setAnswered((n) => n + 1);
    resetCard();
    return rest;
  };

  const onGrade = async (grade: Grade) => {
    if (!current || saving) return;
    if (mode === 'practice') {
      advance(grade === 1 ? current : null);
      return;
    }
    const now = timeNow();
    const next = scheduler.rate(current.card.state, grade, now);
    setSaving(true);
    try {
      await recordReview(db, current.card, grade, next, now);
      // A card still being learned comes back at the end of this session.
      const again =
        next.due - now <= LEARN_AHEAD_MS
          ? { ...current, card: { ...current.card, state: next } }
          : null;
      const rest = advance(again) ?? [];
      setDueCount(rest.length);
      if (rest.length === 0) setNextDue(await nextDueTime(db));
    } catch {
      // The card or its word was removed meanwhile; start from what is there now.
      await load('due');
    } finally {
      setSaving(false);
    }
  };

  const intervalLabel = (ms: number) => {
    const { n, unit } = describeInterval(ms);
    return t(`review.interval.${unit}`, { n: String(n).replace('.', ',') });
  };

  if (failed) return <Text style={styles.centerText}>{t('review.loadFailed')}</Text>;
  if (!queue) return null;

  if (!current) {
    return (
      <View style={styles.done}>
        <Text style={styles.doneTitle}>
          {answered > 0 ? t('review.doneTitle') : t('review.nothingTitle')}
        </Text>
        <Text style={styles.doneText}>
          {nextDue === null
            ? t('review.nothingText')
            : t('review.nextDue', {
                date: new Date(nextDue).toLocaleDateString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                }),
                time: new Date(nextDue).toLocaleTimeString('tr-TR', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              })}
        </Text>
        {nextDue !== null && (
          <>
            <Pressable style={styles.primary} onPress={() => void load('practice')}>
              <Text style={styles.primaryLabel}>{t('review.practice')}</Text>
            </Pressable>
            <Text style={styles.practiceNote}>{t('review.practiceNote')}</Text>
          </>
        )}
      </View>
    );
  }

  const { word, card, choice } = current;
  const choices = choice?.options;
  const recall = card.direction === 'recall';
  const cloze = recall || choice?.kind === 'word' ? clozeSentence(word.sentence, word.spans) : null;
  const source = sourceName(current);
  const practice = mode === 'practice';

  // Which grades to offer once the answer is open.
  const grades: Grade[] = !result
    ? []
    : practice || result.correct === false
      ? []
      : result.correct === null
        ? [1, 2, 3, 4]
        : [2, 3, 4];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.top}>
        <Text style={styles.remaining}>
          {t(practice ? 'review.practiceRemaining' : 'review.remaining', { n: queue.length })}
        </Text>
        {practice && (
          <Pressable onPress={() => void load('due')} hitSlop={12}>
            <Text style={styles.link}>{t('review.finish')}</Text>
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.cardArea} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.prompt}>
            {t(
              recall
                ? 'review.promptRecall'
                : choice?.kind === 'meaning'
                  ? 'review.promptChoose'
                  : choice
                    ? 'review.promptChooseWord'
                    : 'review.promptRecognize',
            )}
          </Text>
          {cloze && !result ? (
            <HighlightedSentence
              sentence={cloze.sentence}
              spans={cloze.spans}
              style={styles.sentence}
            />
          ) : (
            <HighlightedSentence
              sentence={word.sentence}
              spans={word.spans}
              style={styles.sentence}
            />
          )}
          {recall && word.note && <Text style={styles.hint}>{word.note}</Text>}

          {recall && !result && (
            <TextInput
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              placeholder={t('review.typeHere')}
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="done"
              onSubmitEditing={() => typed.trim() && open(isTypedCorrect(typed, word.surface))}
            />
          )}

          {choices && (
            <View style={styles.choices}>
              {choices.map((option) => {
                const right = result !== null && option === choice?.answer;
                const wrong = result !== null && option === picked && !right;
                return (
                  <Pressable
                    key={option}
                    style={[
                      styles.choice,
                      right && styles.choiceRight,
                      wrong && styles.choiceWrong,
                    ]}
                    disabled={result !== null}
                    onPress={() => {
                      setPicked(option);
                      open(option === choice?.answer);
                    }}
                  >
                    <Text style={styles.choiceLabel}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {result && (
            <View style={styles.answer}>
              {result.correct !== null && (
                <Text style={result.correct ? styles.right : styles.wrong}>
                  {t(result.correct ? 'review.correct' : 'review.incorrect')}
                  {recall && !result.correct && typed.trim() ? `  “${typed.trim()}”` : ''}
                </Text>
              )}
              <Text style={styles.answerWord}>{word.surface}</Text>
              {choice?.kind !== 'meaning' &&
                !(recall && word.note) &&
                (word.note ? (
                  <Text style={styles.answerNote}>{word.note}</Text>
                ) : (
                  <Text style={styles.noNote}>{t('review.noNote')}</Text>
                ))}
              {source && <Text style={styles.source}>{source}</Text>}
            </View>
          )}
        </View>
      </ScrollView>

      {!result && recall && (
        <View style={styles.row}>
          <Pressable style={[styles.secondary, styles.flex]} onPress={() => open(false)}>
            <Text style={styles.secondaryLabel}>{t('review.dontKnow')}</Text>
          </Pressable>
          <Pressable
            style={[styles.primary, styles.flex2, !typed.trim() && styles.off]}
            disabled={!typed.trim()}
            onPress={() => open(isTypedCorrect(typed, word.surface))}
          >
            <Text style={styles.primaryLabel}>{t('review.check')}</Text>
          </Pressable>
        </View>
      )}
      {!result && !recall && (
        <Pressable
          style={choices ? styles.secondary : styles.primary}
          onPress={() => open(choices ? false : null)}
        >
          <Text style={choices ? styles.secondaryLabel : styles.primaryLabel}>
            {t(choices ? 'review.dontKnow' : 'review.show')}
          </Text>
        </Pressable>
      )}

      {result && grades.length === 0 && (
        <>
          <Pressable
            style={[styles.primary, saving && styles.off]}
            disabled={saving}
            onPress={() => void onGrade(result.correct === false ? 1 : 3)}
          >
            <Text style={styles.primaryLabel}>
              {t('review.continue')}
              {!practice && ` · ${intervalLabel(result.due[1] - result.at)}`}
            </Text>
          </Pressable>
          {!practice && (
            <Pressable
              style={styles.override}
              onPress={() => setResult({ ...result, correct: true })}
              hitSlop={8}
            >
              <Text style={styles.link}>{t('review.iKnewIt')}</Text>
            </Pressable>
          )}
        </>
      )}
      {result && grades.length > 0 && (
        <>
          <Text style={styles.gradeHelp}>
            {t(result.correct === null ? 'review.rateSelf' : 'review.rateEase')}
          </Text>
          <View style={styles.row}>
            {grades.map((grade) => (
              <Pressable
                key={grade}
                style={[styles.grade, grade === 1 && styles.gradeAgain, saving && styles.off]}
                disabled={saving}
                onPress={() => void onGrade(grade)}
                android_ripple={{ color: colors.selected }}
              >
                <Text style={[styles.gradeLabel, grade === 1 && styles.gradeAgainLabel]}>
                  {t(`review.${GRADE_KEYS[grade]}`)}
                </Text>
                <Text style={styles.gradeInterval}>
                  {intervalLabel(result.due[grade] - result.at)}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  remaining: { color: colors.muted, fontSize: 13 },
  link: { color: colors.primary, fontSize: 14 },
  cardArea: { flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: spacing.lg,
  },
  prompt: { color: colors.muted, fontSize: 14, marginBottom: spacing.md },
  sentence: { fontSize: 21, lineHeight: 32, color: colors.text },
  hint: { marginTop: spacing.md, fontSize: 17, color: colors.primary },
  input: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.text,
    backgroundColor: colors.background,
  },
  choices: { marginTop: spacing.md, gap: spacing.sm },
  choice: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.background,
  },
  choiceRight: { borderColor: colors.success, backgroundColor: colors.successTint },
  choiceWrong: { borderColor: colors.danger },
  choiceLabel: { fontSize: 16, color: colors.text },
  answer: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  right: { color: colors.success, fontSize: 15, fontWeight: '600', marginBottom: spacing.xs },
  wrong: { color: colors.danger, fontSize: 15, fontWeight: '600', marginBottom: spacing.xs },
  answerWord: { fontSize: 20, fontWeight: '700', color: colors.text },
  answerNote: { marginTop: spacing.xs, fontSize: 18, color: colors.primary },
  noNote: { marginTop: spacing.xs, fontSize: 14, lineHeight: 20, color: colors.muted },
  source: { marginTop: spacing.md, fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  primaryLabel: { color: colors.onPrimary, fontSize: 17, fontWeight: '600' },
  secondary: {
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  secondaryLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  override: { alignItems: 'center', paddingTop: spacing.md },
  gradeHelp: { marginTop: spacing.md, color: colors.muted, fontSize: 13, textAlign: 'center' },
  grade: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  gradeAgain: { borderColor: colors.danger },
  gradeLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  gradeAgainLabel: { color: colors.danger },
  gradeInterval: { marginTop: 2, fontSize: 12, color: colors.muted },
  off: { opacity: 0.5 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  doneTitle: { fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' },
  doneText: {
    marginTop: spacing.sm,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    textAlign: 'center',
  },
  practiceNote: {
    marginTop: spacing.sm,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textAlign: 'center',
  },
  centerText: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
});
