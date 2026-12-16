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
import { SpeakButton } from '@/components/SpeakButton';
import { spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { WordSheet } from '@/components/WordSheet';
import { ALL_TEXTS } from '@/content';
import { meaningOf, quizMeaning } from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import {
  getPracticeItems,
  getReviewQueue,
  getTodayStats,
  listWordProgress,
  nextDueTime,
  recordReview,
  undoReview,
  type ReviewItem,
  type TodayStats,
} from '@/db/reviewCards';
import {
  DEFAULT_REVIEW_SETTINGS,
  loadReviewSettings,
  type ReviewSettings,
} from '@/db/reviewSettings';
import { listWords, updateNote, type SavedWord } from '@/db/savedWords';
import { answerFeedback } from '@/device/haptics';
import { syncReminders } from '@/device/reminders';
import { buildChoices, judgeTyped } from '@/review/answer';
import type { Grade } from '@/review/cards';
import { setDueCount } from '@/review/dueStore';
import { clozeSentence, describeInterval } from '@/review/present';
import { LEARN_AHEAD_MS } from '@/review/queue';
import { createScheduler } from '@/review/scheduler';
import type { WordProgress } from '@/review/stats';
import { filterWords, sourceFilters } from '@/words/filters';

/** Practice scope for the words answered wrong more than once. */
const DIFFICULT = 'difficult';

function textTitle(textId: string): string | undefined {
  return ALL_TEXTS.find((text) => text.id === textId)?.title;
}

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
  const { surface } = item.word;
  const note = quizMeaning(item.word);
  if (note) {
    const options = buildChoices(
      note,
      others.map((word) => quizMeaning(word) ?? ''),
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
  /** Typed with a slip: counted as right, but "easy" is not offered. */
  close?: boolean;
  at: number;
  due: Record<Grade, number>;
}

export default function ReviewScreen() {
  const { colors, styles } = useThemed(makeStyles);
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
  const [settings, setSettings] = useState<ReviewSettings>(DEFAULT_REVIEW_SETTINGS);
  const [stats, setStats] = useState<TodayStats | null>(null);
  const [words, setWords] = useState<SavedWord[]>([]);
  const [progress, setProgress] = useState<Map<number, WordProgress>>(new Map());
  /** What free practice draws from: null for everything, DIFFICULT, or a source key. */
  const [scope, setScope] = useState<string | null>(null);
  /** The last answer, kept so it can be taken back. */
  const [last, setLast] = useState<{ before: Item; logId: number } | null>(null);
  const [editing, setEditing] = useState(false);

  const reminderText = useMemo(
    () => ({
      title: t('reminder.title'),
      body: t('reminder.body'),
      channelName: t('reminder.channel'),
    }),
    [t],
  );

  const resetCard = () => {
    setResult(null);
    setTyped('');
    setPicked(null);
  };

  const load = useCallback(
    async (wanted: Mode, practiceScope: string | null = null) => {
      try {
        const prefs = await loadReviewSettings(db);
        const due = await getReviewQueue(db, timeNow(), prefs.newPerDay);
        setDueCount(due.length);
        const allWords = await listWords(db);
        const allProgress = await listWordProgress(db);
        // Scheduled cards always come first; practice is only for when none are left.
        const next: Mode = due.length > 0 ? 'due' : wanted;
        let items = due;
        if (next === 'practice') {
          const chosen =
            practiceScope === null
              ? undefined
              : practiceScope === DIFFICULT
                ? allWords.filter((word) => allProgress.get(word.id)?.difficult)
                : filterWords(allWords, practiceScope);
          items = await getPracticeItems(
            db,
            prefs.practiceSize,
            chosen && new Set(chosen.map((word) => word.id)),
          );
        }
        setQueue(
          items.map((item) => ({
            ...item,
            choice: makeChoice(
              item,
              allWords.filter((word) => word.id !== item.word.id),
            ),
          })),
        );
        setMode(next);
        setSettings(prefs);
        setWords(allWords);
        setProgress(allProgress);
        setStats(await getTodayStats(db));
        setNextDue(await nextDueTime(db));
        setLast(null);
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

  const open = (correct: boolean | null, close = false) => {
    if (!current) return;
    const at = timeNow();
    setResult({ correct, close, at, due: scheduler.preview(current.card.state, at) });
    if (correct !== null && settings.haptics) answerFeedback(correct);
  };

  const checkTyped = () => {
    if (!current || !typed.trim()) return;
    const verdict = judgeTyped(typed, current.word.surface);
    open(verdict !== 'wrong', verdict === 'close');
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
      const logId = await recordReview(db, current.card, grade, next, now);
      setLast({ before: current, logId });
      // A card still being learned comes back at the end of this session.
      const again =
        next.due - now <= LEARN_AHEAD_MS
          ? { ...current, card: { ...current.card, state: next } }
          : null;
      const rest = advance(again) ?? [];
      setDueCount(rest.length);
      if (rest.length === 0) {
        setNextDue(await nextDueTime(db));
        setStats(await getTodayStats(db));
        setProgress(await listWordProgress(db));
        // Today is done: no reminder needed until tomorrow.
        void syncReminders(db, reminderText);
      }
    } catch {
      // The card or its word was removed meanwhile; start from what is there now.
      await load('due');
    } finally {
      setSaving(false);
    }
  };

  const onUndo = async () => {
    if (!last || !queue || saving) return;
    setSaving(true);
    try {
      await undoReview(db, last.before.card, last.logId);
      const rest = [last.before, ...queue.filter((item) => item.card.id !== last.before.card.id)];
      setQueue(rest);
      setDueCount(rest.length);
      setAnswered((n) => Math.max(0, n - 1));
      setLast(null);
      resetCard();
    } catch {
      await load('due');
    } finally {
      setSaving(false);
    }
  };

  const onSaveNote = async (text: string) => {
    if (!current || !queue) return;
    const wordId = current.word.id;
    setEditing(false);
    try {
      await updateNote(db, wordId, text);
      const note = text.trim() || null;
      setQueue(
        queue.map((item) =>
          item.word.id === wordId ? { ...item, word: { ...item.word, note } } : item,
        ),
      );
    } catch {
      await load(mode);
    }
  };

  const intervalLabel = (ms: number) => {
    const { n, unit } = describeInterval(ms);
    return t(`review.interval.${unit}`, { n: String(n).replace('.', ',') });
  };

  if (failed) return <Text style={styles.centerText}>{t('review.loadFailed')}</Text>;
  if (!queue) return null;

  if (!current) {
    const sources = sourceFilters(words, textTitle);
    const difficultCount = words.filter((word) => progress.get(word.id)?.difficult).length;
    const scopes: { key: string | null; label: string }[] = [
      { key: null, label: t('review.scopeAll') },
      ...(difficultCount > 0
        ? [{ key: DIFFICULT, label: `${t('words.filterDifficult')} · ${difficultCount}` }]
        : []),
      ...(sources.length > 1
        ? sources.map((source) => ({
            key: source.key,
            label: `${source.label ?? t('words.filterNoSource')} · ${source.count}`,
          }))
        : []),
    ];
    const activeScope = scopes.some((option) => option.key === scope) ? scope : null;
    return (
      <ScrollView contentContainerStyle={styles.done}>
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
              })}
        </Text>
        {stats && stats.answered > 0 && (
          <Text style={styles.stats}>
            {t('review.today', { n: stats.answered, correct: stats.correct })}
            {stats.streak > 1 ? ` · ${t('review.streak', { n: stats.streak })}` : ''}
          </Text>
        )}
        {last && mode === 'due' && (
          <Pressable style={styles.override} onPress={() => void onUndo()} hitSlop={8}>
            <Text style={styles.link}>{t('review.undo')}</Text>
          </Pressable>
        )}
        {words.length > 0 && (
          <>
            <Pressable style={styles.primary} onPress={() => void load('practice', activeScope)}>
              <Text style={styles.primaryLabel}>{t('review.practice')}</Text>
            </Pressable>
            {scopes.length > 1 && (
              <View style={styles.scopes}>
                {scopes.map((option) => {
                  const active = option.key === activeScope;
                  return (
                    <Pressable
                      key={option.key ?? 'all'}
                      style={[styles.scope, active && styles.scopeActive]}
                      onPress={() => setScope(option.key)}
                    >
                      <Text style={[styles.scopeText, active && styles.scopeTextActive]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <Text style={styles.practiceNote}>{t('review.practiceNote')}</Text>
          </>
        )}
      </ScrollView>
    );
  }

  const { word, card, choice } = current;
  const choices = choice?.options;
  const recall = card.direction === 'recall';
  const meaning = meaningOf(word);
  const hint = quizMeaning(word);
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
        : result.close
          ? [1, 2, 3]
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
        {practice ? (
          <Pressable onPress={() => void load('due')} hitSlop={12}>
            <Text style={styles.link}>{t('review.finish')}</Text>
          </Pressable>
        ) : (
          last &&
          !result && (
            <Pressable onPress={() => void onUndo()} hitSlop={12} disabled={saving}>
              <Text style={styles.link}>{t('review.undo')}</Text>
            </Pressable>
          )
        )}
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${Math.round((answered / (answered + queue.length)) * 100)}%` },
          ]}
        />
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
            <View style={styles.sentenceRow}>
              <HighlightedSentence
                sentence={word.sentence}
                spans={word.spans}
                style={[styles.sentence, styles.flex]}
              />
              <SpeakButton text={word.sentence} />
            </View>
          )}
          {recall && hint && <Text style={styles.hint}>{hint}</Text>}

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
              onSubmitEditing={checkTyped}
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
                <Text
                  style={result.close ? styles.close : result.correct ? styles.right : styles.wrong}
                >
                  {t(
                    result.close
                      ? 'review.almost'
                      : result.correct
                        ? 'review.correct'
                        : 'review.incorrect',
                  )}
                  {recall && (result.close || !result.correct) && typed.trim()
                    ? `  “${typed.trim()}”`
                    : ''}
                </Text>
              )}
              <View style={styles.wordRow}>
                <Text style={[styles.answerWord, styles.flex]}>{word.surface}</Text>
                <SpeakButton text={word.surface} />
              </View>
              {meaning && (meaning !== hint || (choice?.kind !== 'meaning' && !recall)) && (
                <Text style={styles.answerNote}>{meaning}</Text>
              )}
              <Pressable style={styles.noteLink} onPress={() => setEditing(true)} hitSlop={8}>
                <Text style={styles.link}>
                  {t(word.note ? 'review.editNote' : 'review.addNote')}
                </Text>
              </Pressable>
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
            onPress={checkTyped}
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
      {editing && (
        <WordSheet
          key={word.id}
          word={word}
          onSaveNote={(text) => void onSaveNote(text)}
          onClose={() => setEditing(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    remaining: { color: colors.muted, fontSize: 12, letterSpacing: 0.5 },
    link: { color: colors.text, fontSize: 14, textDecorationLine: 'underline' },
    cardArea: { flexGrow: 1, justifyContent: 'center' },
    card: { paddingVertical: spacing.lg },
    prompt: {
      marginBottom: spacing.md,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    sentence: { fontFamily: readingFont, fontSize: 23, lineHeight: 35, color: colors.text },
    hint: { marginTop: spacing.md, fontSize: 17, fontStyle: 'italic', color: colors.muted },
    input: {
      marginTop: spacing.lg,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
      paddingHorizontal: 2,
      paddingVertical: 10,
      fontFamily: readingFont,
      fontSize: 21,
      color: colors.text,
    },
    choices: { marginTop: spacing.lg, gap: spacing.sm },
    choice: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 13,
    },
    choiceRight: { borderColor: colors.success, backgroundColor: colors.successTint },
    choiceWrong: { borderColor: colors.danger, backgroundColor: colors.dangerTint },
    choiceLabel: { fontSize: 16, color: colors.text },
    answer: {
      marginTop: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    close: {
      color: colors.warning,
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 0.5,
      marginBottom: spacing.xs,
    },
    right: {
      color: colors.success,
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 0.5,
      marginBottom: spacing.xs,
    },
    wrong: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 0.5,
      marginBottom: spacing.xs,
    },
    answerWord: { fontFamily: readingFont, fontSize: 24, fontWeight: '700', color: colors.text },
    answerNote: { marginTop: spacing.xs, fontSize: 17, fontStyle: 'italic', color: colors.text },
    sentenceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    wordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    noteLink: { marginTop: spacing.md, alignSelf: 'flex-start' },
    source: { marginTop: spacing.md, fontSize: 12, color: colors.muted },
    row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    flex: { flex: 1 },
    flex2: { flex: 2 },
    primary: {
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: 15,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      marginTop: spacing.md,
    },
    primaryLabel: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
    secondary: {
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingVertical: 15,
      alignItems: 'center',
      marginTop: spacing.md,
    },
    secondaryLabel: { color: colors.text, fontSize: 16 },
    override: { alignItems: 'center', paddingTop: spacing.md },
    gradeHelp: {
      marginTop: spacing.md,
      color: colors.muted,
      fontSize: 12,
      letterSpacing: 0.5,
      textAlign: 'center',
    },
    grade: {
      flex: 1,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingVertical: 12,
      alignItems: 'center',
    },
    gradeAgain: { borderColor: colors.danger },
    gradeLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
    gradeAgainLabel: { color: colors.danger },
    gradeInterval: { marginTop: 2, fontSize: 12, color: colors.muted },
    off: { opacity: 0.5 },
    done: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
    stats: { marginTop: spacing.md, fontSize: 14, color: colors.text },
    scopes: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    scope: {
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
    },
    scopeActive: { backgroundColor: colors.text, borderColor: colors.text },
    scopeText: { fontSize: 13, color: colors.text },
    scopeTextActive: { color: colors.background, fontWeight: '600' },
    doneTitle: { fontFamily: readingFont, fontSize: 26, color: colors.text, textAlign: 'center' },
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
    track: { height: 2, backgroundColor: colors.border, marginTop: spacing.sm },
    fill: { height: 2, backgroundColor: colors.text },
  });
