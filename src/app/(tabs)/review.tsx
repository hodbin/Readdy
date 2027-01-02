import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AnswerOption } from '@/components/AnswerOption';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { GlossedSentence } from '@/components/GlossedSentence';
import { ProgressLine } from '@/components/ProgressLine';
import { SectionLabel } from '@/components/SectionLabel';
import { SpeakButton } from '@/components/SpeakButton';
import { TextLink } from '@/components/TextLink';
import { boxLook, spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { WordSheet } from '@/components/WordSheet';
import { ALL_TEXTS } from '@/content';
import { titleOfChapter } from '@/content/chapters';
import { parseOwnTextId } from '@/db/ownTexts';
import {
  examplesOf,
  explainEntry,
  glossOf,
  meaningOf,
  meaningPool,
  peekByForm,
  peekInGloss,
  quizMeaning,
  type Peek,
} from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import {
  getPracticeItems,
  getReviewQueue,
  getTodayStats,
  listMissedToday,
  listWordProgress,
  nextDueTime,
  recordReview,
  setWordSuspended,
  undoReview,
  type ReviewItem,
  type TodayStats,
} from '@/db/reviewCards';
import {
  DEFAULT_REVIEW_SETTINGS,
  loadReviewSettings,
  type ReviewSettings,
} from '@/db/reviewSettings';
import { deleteWord, listWords, updateNote, type SavedWord } from '@/db/savedWords';
import { answerFeedback } from '@/device/haptics';
import { syncReminders } from '@/device/reminders';
import { speakEnglish, stopSpeaking } from '@/device/speech';
import type { Span } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';
import { buildChoices, buildMeaningChoices, judgeTyped, letterHint } from '@/review/answer';
import type { Grade } from '@/review/cards';
import { setDueCount } from '@/review/dueStore';
import { describeInterval, dueDay } from '@/review/present';
import { LEARN_AHEAD_MS } from '@/review/queue';
import { pickContext, type CardContext } from '@/review/context';
import {
  buildQuestion,
  isBuiltCorrect,
  partQuestion,
  pickFormat,
  type BuildQuestion,
  type Format,
  type PartQuestion,
} from '@/review/formats';
import { createScheduler } from '@/review/scheduler';
import type { WordProgress } from '@/review/stats';
import { filterWords, sourceFilters } from '@/words/filters';
import { caps } from '@/i18n/caps';
import { PRESS_DELAY } from '@/components/pressDelay';
import { dateLocale } from '@/i18n/locale';

/** Practice scope for the words answered wrong more than once. */
const DIFFICULT = 'difficult';
/** Height of the tab's own header, which stands above this screen. */
const HEADER_HEIGHT = 56;
/** How long the keyboard takes to come up, roughly. */
const KEYBOARD_MS = 300;

function textTitle(textId: string): string | undefined {
  return ALL_TEXTS.find((text) => text.id === textId)?.title ?? titleOfChapter(textId);
}

const GRADE_KEYS = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' } as const;

/** Read only in event handlers, never while rendering. */
const timeNow = () => Date.now();

function sourceName(item: ReviewItem): string | null {
  const { sourceTextId, sourceLabel } = item.word;
  if (sourceTextId) {
    return (
      ALL_TEXTS.find((text) => text.id === sourceTextId)?.title ??
      titleOfChapter(sourceTextId) ??
      sourceLabel
    );
  }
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

/** A card with the sentence and the kind of question it is asked with this time. */
type Item = ReviewItem & {
  /** Answer options, if the usual question is a multiple choice. */
  choice: Choice | null;
  context: CardContext;
  format: Format;
  part: PartQuestion | null;
  build: BuildQuestion | null;
};

/** A saved word with what it is asked by. */
interface Asked {
  word: ReviewItem['word'];
  meaning: string | null;
  /** Kind of word or unit, when the meaning is a prepared one. */
  category: string | null;
}

function asked(word: ReviewItem['word']): Asked {
  return {
    word,
    meaning: quizMeaning(word),
    category: word.note?.trim() ? null : (explainEntry(word)?.category ?? null),
  };
}

/** Picks the sentence a card is asked in and builds its question for that sentence. */
function inContext(
  item: ReviewItem,
  firstTime: boolean,
  everything: Asked[],
  listening: boolean,
): Item {
  const context = pickContext(item.word, examplesOf(item.word), firstTime);
  const choice = makeChoice(
    item,
    context,
    everything.filter((other) => other.word.id !== item.word.id),
  );
  // The other formats stand in for typing the word; listening also for choosing a meaning.
  const recall = item.card.direction === 'recall';
  const part = recall ? partQuestion(context.sentence, context.spans) : null;
  const build = recall && translationOf(item, context) ? buildQuestion(context.sentence) : null;
  const available: Format[] = [];
  if (part) available.push('part');
  if (build) available.push('build');
  if (listening && (recall || choice?.kind === 'meaning')) available.push('listen');
  return { ...item, context, choice, part, build, format: pickFormat(available, firstTime) };
}

/** The sentence of a card in the user's language, when a prepared one exists. */
function translationOf(item: ReviewItem, context: CardContext): string | null {
  return context.translation ?? (context.original ? glossOf(item.word)?.translation : null) ?? null;
}

/** What is read aloud for a listening question: for a meaning, the word first. */
function spokenFor(item: Item): string {
  const { sentence, surface } = item.context;
  return item.card.direction === 'recall' ? sentence : `${surface}. ${sentence}`;
}

function makeChoice(item: ReviewItem, context: CardContext, others: Asked[]): Choice | null {
  if (item.card.direction !== 'recognize') return null;
  const { surface } = context;
  const { meaning, category } = asked(item.word);
  if (meaning) {
    const all = others.map((other) => other.meaning ?? '');
    // A prepared meaning is asked among meanings of the same kind of word.
    const options = category
      ? buildMeaningChoices(
          meaning,
          others.filter((other) => other.category === category).map((other) => other.meaning ?? ''),
          meaningPool(category),
        )
      : buildChoices(meaning, all);
    if (options) return { kind: 'meaning', answer: meaning, options };
  }
  const options = buildChoices(
    surface,
    others.map((other) => other.word.surface),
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
  /** The first letters were shown: at best "hard". */
  hinted?: boolean;
  at: number;
  due: Record<Grade, number>;
}

export default function ReviewScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const insets = useSafeAreaInsets();
  const cardScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { t } = useTranslation();
  const db = useDb();
  const scheduler = useMemo(() => createScheduler(), []);
  const [mode, setMode] = useState<Mode>('due');
  const [queue, setQueue] = useState<Item[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  /** The card on the screen while it is still unanswered. */
  const shownCard = useRef<{ item: Item; mode: Mode } | null>(null);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [nextDue, setNextDue] = useState<number | null>(null);
  /** Counts the touches beside a sentence: a looked-up word is shut by one. */
  const [beside, setBeside] = useState(0);
  /** When the next due time was read: "today" and "tomorrow" are counted from then. */
  const [dueSeen, setDueSeen] = useState(0);
  /** How far down the card of this question began: it stays there when answered. */
  const [aboveAt, setAboveAt] = useState<{ id: number; height: number } | null>(null);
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
  /** The question "never ask this again?" is open. */
  const [dropping, setDropping] = useState(false);
  const [hinted, setHinted] = useState(false);
  /** Positions of the tiles put down so far in a sentence being built. */
  const [built, setBuilt] = useState<number[]>([]);
  /** The user cannot listen now: this card is asked the usual way. */
  const [plain, setPlain] = useState(false);
  /** Ids of the words answered wrong today, for the end of the session. */
  const [missed, setMissed] = useState<number[]>([]);
  const router = useRouter();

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
    setHinted(false);
    setBuilt([]);
    setPlain(false);
  };

  const load = useCallback(
    async (wanted: Mode, practiceScope: string | null = null, keepShown = false) => {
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
        const everything = allWords.map(asked);
        // Everything is read before anything is shown, so that the screen is
        // laid out once and not piece by piece.
        const missedToday = await listMissedToday(db);
        const today = await getTodayStats(db);
        const dueNext = await nextDueTime(db);
        // A card asked for the first time keeps the sentence it was saved from.
        const fresh = items.map((item) =>
          inContext(item, item.card.state.reps === 0, everything, prefs.listening),
        );
        // Coming back to the tab with the same card still unanswered: it
        // stays as it was, with what was typed, not asked anew in another
        // sentence.
        const shown = shownCard.current;
        const same =
          keepShown &&
          shown !== null &&
          fresh.length > 0 &&
          shown.mode === next &&
          shown.item.card.id === fresh[0].card.id;
        setQueue(same ? [shown.item, ...fresh.slice(1)] : fresh);
        setMissed(missedToday);
        setMode(next);
        setSettings(prefs);
        setWords(allWords);
        setProgress(allProgress);
        setStats(today);
        setNextDue(dueNext);
        setDueSeen(timeNow());
        setFailed(false);
        if (same) return;
        setLast(null);
        setResult(null);
        setTyped('');
        setPicked(null);
        setHinted(false);
      } catch {
        setFailed(true);
      }
    },
    [db],
  );

  // The tab is built when the app starts, so that it is ready when opened,
  // and looked at again each time it comes into view.
  useEffect(() => {
    void load('due');
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      void load('due', null, true);
      // Whatever is being read aloud stops when the user leaves the tab.
      return stopSpeaking;
    }, [load]),
  );

  const current = queue?.[0];
  useEffect(() => {
    shownCard.current = current && !result ? { item: current, mode } : null;
  }, [current, result, mode]);
  const format: Format = current ? (plain ? 'base' : current.format) : 'base';

  const open = (correct: boolean | null, close = false) => {
    if (!current) return;
    const at = timeNow();
    // Writing down a word that was just heard is easier than recalling it: "hard" at best.
    const helped = hinted || (format === 'listen' && current.card.direction === 'recall');
    setResult({
      correct,
      close,
      hinted: helped,
      at,
      due: scheduler.preview(current.card.state, at),
    });
    if (correct !== null && settings.haptics) answerFeedback(correct);
  };

  const checkTyped = () => {
    if (!current || !typed.trim()) return;
    const verdict = judgeTyped(typed, current.context.surface);
    open(verdict !== 'wrong', verdict === 'close');
  };

  /** Moves on; `again` puts the card at the end of this session. */
  const advance = (again: ReviewItem | null) => {
    if (!queue) return;
    const rest = queue.slice(1);
    // It returns in another sentence when there is one, so the word is recalled, not the sentence.
    if (again) rest.push(inContext(again, false, words.map(asked), settings.listening));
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
        setDueSeen(timeNow());
        setStats(await getTodayStats(db));
        setProgress(await listWordProgress(db));
        setMissed(await listMissedToday(db));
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

  /**
   * The user knows this word for good: it leaves the review (its schedule is
   * kept, the words tab can bring it back) or the saved words altogether.
   * Not an answer: nothing is logged and the count of answers stays.
   */
  const onDrop = async (remove: boolean) => {
    setDropping(false);
    if (!current || !queue || saving) return;
    const wordId = current.word.id;
    setSaving(true);
    try {
      if (remove) await deleteWord(db, wordId);
      else await setWordSuspended(db, wordId, true);
      const rest = queue.filter((item) => item.word.id !== wordId);
      if (rest.length === 0) {
        await load('due');
        return;
      }
      if (remove) setWords(words.filter((word) => word.id !== wordId));
      if (last?.before.word.id === wordId) setLast(null);
      setQueue(rest);
      if (mode === 'due') setDueCount(rest.length);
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
    return t(`review.interval.${unit}`, { n: n.toLocaleString(dateLocale()) });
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
    const missedWords = missed
      .map((id) => words.find((word) => word.id === id))
      .filter((word): word is SavedWord => word !== undefined);
    return (
      <ScrollView contentContainerStyle={styles.done}>
        <Text style={styles.doneTitle}>
          {answered > 0 ? t('review.doneTitle') : t('review.nothingTitle')}
        </Text>
        <Text style={styles.doneText}>
          {nextDue === null
            ? t('review.nothingText')
            : dueDay(dueSeen, nextDue) === 'today'
              ? t('review.nextDueToday', {
                  time: new Date(nextDue).toLocaleTimeString(dateLocale(), {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })
              : dueDay(dueSeen, nextDue) === 'tomorrow'
                ? t('review.nextDueTomorrow')
                : t('review.nextDue', {
                    date: new Date(nextDue).toLocaleDateString(dateLocale(), {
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
        {missedWords.length > 0 && (
          <View style={styles.missed}>
            <SectionLabel style={styles.missedHead}>{t('review.missedToday')}</SectionLabel>
            {missedWords.map((word) => (
              <Pressable
                key={word.id}
                style={styles.missedRow}
                disabled={!word.sourceTextId}
                onPress={() =>
                  router.push({
                    pathname: '/reader/[id]',
                    params: { id: word.sourceTextId ?? '', entry: String(word.id) },
                  })
                }
              >
                <Text style={styles.missedWord}>{word.surface}</Text>
                <Text style={styles.missedMeaning} numberOfLines={2}>
                  {meaningOf(word) ?? ''}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {last && mode === 'due' && (
          <TextLink label={t('review.undo')} onPress={() => void onUndo()} />
        )}
        {words.length > 0 && (
          <>
            <SectionLabel style={styles.practiceHead}>{t('review.practiceTitle')}</SectionLabel>
            <Text style={styles.practiceNote}>{t('review.practiceNote')}</Text>
            {scopes.length > 1 && (
              <View style={styles.scopes}>
                {scopes.map((option) => (
                  <Chip
                    key={option.key ?? 'all'}
                    label={option.label}
                    selected={option.key === activeScope}
                    onPress={() => setScope(option.key)}
                  />
                ))}
              </View>
            )}
            <Button
              kind="secondary"
              label={t('review.practice')}
              style={styles.wide}
              onPress={() => void load('practice', activeScope)}
            />
          </>
        )}
      </ScrollView>
    );
  }

  const { word, card, choice, context } = current;
  const recall = card.direction === 'recall';
  const listen = format === 'listen';
  const part = format === 'part' ? current.part : null;
  const building = format === 'build' ? current.build : null;
  const typing = recall && !part && !building;
  /** The multiple choice on screen, if any: the missing particle or the usual options. */
  const asking = part ?? (building ? null : choice);
  const choices = asking?.options;
  const hint = quizMeaning(word);
  const explained = explainEntry(word);
  const gloss = glossOf(word);
  const translation = translationOf(current, context);
  const blanks: Span[] = part
    ? [part.hole]
    : typing || choice?.kind === 'word'
      ? context.spans
      : [];
  // Any other word of the sentence can be tapped for its meaning, before the
  // answer too; only what would give the answer away stays shut until then.
  const contextGloss = context.original ? gloss : context.gloss;
  const askedAt = tokenize(context.sentence)
    .filter(
      (token) =>
        token.isWord &&
        context.spans.some(([start, end]) => token.start >= start && token.end <= end),
    )
    .map((token) => token.wordIndex);
  const lookup = (at: number, text: string): Peek[] | null => {
    if (contextGloss) {
      const peek = peekInGloss(contextGloss, at, result ? null : askedAt);
      return peek ? [peek] : null;
    }
    return !result && askedAt.includes(at) ? null : peekByForm(text);
  };
  const checkBuilt = () => {
    if (!building) return;
    open(
      isBuiltCorrect(
        built.map((at) => building.tiles[at]),
        building.answer,
      ),
    );
  };
  const source = sourceName(current);
  const practice = mode === 'practice';

  // Once the answer is open: a checked right answer goes on with "good" in
  // one tap ("hard" after a hint) and may be marked otherwise; an answer the
  // app could not check is rated by the user.
  const rated = result !== null && result.correct === null && !practice;
  const usual: Grade = result?.hinted ? 2 : 3;
  const others: Grade[] =
    !result || practice || result.correct !== true || result.hinted
      ? []
      : result.close
        ? [2]
        : [2, 4];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      // The window is not resized for the keyboard: without the padding the
      // field being typed in lay under it (the owner, 2026-12-22).
      behavior="padding"
      keyboardVerticalOffset={HEADER_HEIGHT + insets.top}
    >
      <View style={styles.top}>
        <Text style={styles.remaining}>
          {t(practice ? 'review.practiceRemaining' : 'review.remaining', { n: queue.length })}
        </Text>
        <View style={styles.topLinks}>
          {!practice && last && !result && (
            <TextLink label={t('review.undo')} disabled={saving} onPress={() => void onUndo()} />
          )}
          <TextLink label={t('review.drop')} disabled={saving} onPress={() => setDropping(true)} />
          {practice && <TextLink label={t('review.finish')} onPress={() => void load('due')} />}
        </View>
      </View>

      <ProgressLine fraction={answered / (answered + queue.length)} />

      <ScrollView
        ref={cardScroll}
        contentContainerStyle={styles.cardArea}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          style={styles.cardTouch}
          accessible={false}
          onPress={() => setBeside((n) => n + 1)}
        >
          <View
            style={result && aboveAt?.id === card.id ? { height: aboveAt.height } : styles.above}
            onLayout={(event) => {
              if (result) return;
              const { height } = event.nativeEvent.layout;
              if (aboveAt?.id !== card.id || Math.abs(aboveAt.height - height) > 0.5) {
                setAboveAt({ id: card.id, height });
              }
            }}
          />
          <View style={styles.card}>
            <View style={styles.promptRow}>
              <Text style={styles.prompt}>
                {caps(
                  t(
                    part
                      ? 'review.promptPart'
                      : building
                        ? 'review.promptBuild'
                        : listen
                          ? recall
                            ? 'review.promptListenType'
                            : 'review.promptListenChoose'
                          : recall
                            ? 'review.promptRecall'
                            : choice?.kind === 'meaning'
                              ? 'review.promptChoose'
                              : choice
                                ? 'review.promptChooseWord'
                                : 'review.promptRecognize',
                  ),
                )}
              </Text>
              {!(building && !result) &&
                !(listen && !recall && !result) &&
                (result || blanks.length === 0 || listen) && (
                  <SpeakButton text={context.sentence} />
                )}
            </View>
            {building && !result ? (
              <>
                <Text style={styles.buildPrompt}>{translation}</Text>
                <View style={styles.builtLine}>
                  {built.length === 0 && (
                    <Text style={styles.buildHelp}>{t('review.buildHere')}</Text>
                  )}
                  {built.map((at) => (
                    <Pressable
                      key={at}
                      style={styles.tile}
                      onPress={() => setBuilt(built.filter((other) => other !== at))}
                    >
                      <Text style={styles.tileLabel}>{building.tiles[at]}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.tiles}>
                  {building.tiles.map((tile, at) => (
                    <Pressable
                      key={at}
                      style={[styles.tile, built.includes(at) && styles.tileUsed]}
                      disabled={built.includes(at)}
                      onPress={() => setBuilt([...built, at])}
                    >
                      <Text style={[styles.tileLabel, built.includes(at) && styles.tileGone]}>
                        {tile}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : listen && !recall && !result ? (
              // Never read aloud unasked: the user may be among other people.
              <Pressable style={styles.play} onPress={() => speakEnglish(spokenFor(current))}>
                <Ionicons name="volume-high-outline" size={28} color={colors.text} />
                <Text style={styles.playLabel}>{t('review.play')}</Text>
              </Pressable>
            ) : (
              <View style={styles.sentenceRow}>
                <View style={styles.flex}>
                  <GlossedSentence
                    key={`${card.id}-${result ? 'answer' : 'question'}`}
                    sentence={context.sentence}
                    spans={context.spans}
                    blanks={result ? [] : blanks}
                    lookup={lookup}
                    elsewhere={!contextGloss}
                    closeSignal={beside}
                    style={styles.sentence}
                  />
                </View>
              </View>
            )}
            {recall && !building && hint && !result && <Text style={styles.hint}>{hint}</Text>}
            {typing && !result && hinted && (
              <Text style={styles.letters}>{letterHint(context.surface)}</Text>
            )}

            {typing && !result && (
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
                // The field is the last thing on the card: bring it above the keyboard.
                onFocus={() => setTimeout(() => cardScroll.current?.scrollToEnd(), KEYBOARD_MS)}
              />
            )}

            {choices && (
              <View style={styles.choices}>
                {choices.map((option) => {
                  const right = result !== null && option === asking?.answer;
                  const wrong = result !== null && option === picked && !right;
                  // Once answered, only the right option and the one picked stay,
                  // to leave room for the explanation.
                  if (result && !right && !wrong) return null;
                  return (
                    <AnswerOption
                      key={option}
                      label={option}
                      state={right ? 'right' : wrong ? 'wrong' : null}
                      disabled={result !== null}
                      onPress={() => {
                        setPicked(option);
                        open(option === asking?.answer);
                      }}
                    />
                  );
                })}
              </View>
            )}

            {result && (
              <View style={styles.answer}>
                {result.correct !== null && (
                  <Text
                    style={
                      result.close ? styles.close : result.correct ? styles.right : styles.wrong
                    }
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
                {building && result.correct === false && built.length > 0 && (
                  <Text style={styles.answerDetail}>
                    {t('review.yourSentence', {
                      sentence: built.map((at) => building.tiles[at]).join(' '),
                    })}
                  </Text>
                )}
                <View style={styles.wordRow}>
                  <Text style={[styles.answerWord, styles.flex]}>
                    {explained?.headword ?? word.surface}
                  </Text>
                  <SpeakButton text={explained?.headword ?? word.surface} />
                </View>
                {explained && <Text style={styles.answerNote}>{explained.meaning}</Text>}
                {explained && parseOwnTextId(word.sourceTextId ?? undefined) !== null && (
                  <Text style={styles.answerDetail}>{t('reader.automatic')}</Text>
                )}
                {explained?.here && (
                  <Text style={styles.answerDetail}>
                    {t('review.hereMeans', { word: word.surface, meaning: explained.here })}
                  </Text>
                )}
                {word.note && (
                  <Text style={explained ? styles.answerDetail : styles.answerNote}>
                    {explained ? t('reader.yourNote', { note: word.note }) : word.note}
                  </Text>
                )}
                {context.translation && (
                  <Text style={styles.translation}>{context.translation}</Text>
                )}
                {gloss && !context.original && (
                  <>
                    <Text style={styles.fromText}>{caps(t('review.inText'))}</Text>
                    <GlossedSentence
                      sentence={word.sentence}
                      spans={word.spans}
                      lookup={(at) => {
                        const peek = peekInGloss(gloss, at, null);
                        return peek ? [peek] : [];
                      }}
                      style={styles.textSentence}
                      closeSignal={beside}
                    />
                  </>
                )}
                {context.loose && (
                  <>
                    <Text style={styles.fromText}>{caps(t('review.inOwn'))}</Text>
                    <Text style={styles.textSentence}>{word.sentence}</Text>
                    <Text style={styles.source}>{t('review.looseExample')}</Text>
                  </>
                )}
                {context.original && gloss && (
                  <Text style={styles.translation}>{gloss.translation}</Text>
                )}
                <Text style={styles.source}>{t('review.tapWords')}</Text>
                <TextLink
                  label={t(word.note ? 'review.editNote' : 'review.addNote')}
                  style={styles.noteLink}
                  onPress={() => setEditing(true)}
                />
                {source && <Text style={styles.source}>{source}</Text>}
              </View>
            )}
          </View>
          {!result && building && (
            <View style={styles.row}>
              <Button
                compact
                kind="secondary"
                label={t('review.dontKnow')}
                style={styles.flex}
                onPress={() => open(false)}
              />
              <Button
                compact
                label={t('review.check')}
                style={styles.flex2}
                disabled={built.length < building.tiles.length}
                onPress={checkBuilt}
              />
            </View>
          )}
          {!result && typing && (
            <View style={styles.row}>
              <Button
                compact
                kind="secondary"
                label={t('review.dontKnow')}
                style={styles.flex}
                onPress={() => open(false)}
              />
              <Button
                compact
                label={t('review.check')}
                style={styles.flex2}
                disabled={!typed.trim()}
                onPress={checkTyped}
              />
            </View>
          )}
          {!result && !typing && !building && (
            <Button
              compact
              kind={choices ? 'secondary' : 'primary'}
              label={t(choices ? 'review.dontKnow' : 'review.show')}
              style={styles.below12}
              onPress={() => open(choices ? false : null)}
            />
          )}

          {!result && listen && (
            <TextLink
              label={t('review.cannotListen')}
              style={styles.override}
              onPress={() => setPlain(true)}
            />
          )}
          {!result && typing && !listen && !hinted && (
            <TextLink
              label={t('review.showLetters')}
              style={styles.override}
              onPress={() => setHinted(true)}
            />
          )}
          <View style={styles.below} />
        </Pressable>
      </ScrollView>

      {result && !rated && (
        <>
          <Button
            label={t('review.continue')}
            style={styles.below12}
            disabled={saving}
            onPress={() => void onGrade(result.correct === false ? 1 : usual)}
          />
          {!practice && (
            <Text style={styles.continueDetail}>
              {result.correct === false
                ? `${t(`review.${GRADE_KEYS[1]}`)} ${intervalLabel(result.due[1] - result.at)}`
                : `${t(`review.${GRADE_KEYS[usual]}`)} ${intervalLabel(result.due[usual] - result.at)}`}
            </Text>
          )}
          {others.length > 0 && (
            <View style={styles.otherGrades}>
              {others.map((grade) => (
                <Button
                  key={grade}
                  kind="secondary"
                  label={t(`review.${GRADE_KEYS[grade]}`)}
                  detail={intervalLabel(result.due[grade] - result.at)}
                  style={styles.flex}
                  disabled={saving}
                  onPress={() => void onGrade(grade)}
                />
              ))}
            </View>
          )}
          {!practice && result.correct === false && (
            <TextLink
              label={t('review.iKnewIt')}
              style={styles.override}
              onPress={() => setResult({ ...result, correct: true })}
            />
          )}
        </>
      )}
      {result && rated && (
        <>
          <Text style={styles.gradeHelp}>{t('review.rateSelf')}</Text>
          <View style={styles.row}>
            {([1, 2, 3, 4] as Grade[]).map((grade) => (
              <Pressable
                key={grade}
                style={[styles.grade, grade === 1 && styles.gradeAgain, saving && styles.off]}
                disabled={saving}
                onPress={() => void onGrade(grade)}
                unstable_pressDelay={PRESS_DELAY}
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
      <ConfirmDialog
        visible={dropping}
        title={t('review.dropTitle', { word: current.word.surface })}
        message={t('review.dropMessage')}
        confirmLabel={t('review.dropSuspend')}
        secondLabel={t('review.dropDelete')}
        cancelLabel={t('words.cancel')}
        onConfirm={() => void onDrop(false)}
        onSecond={() => void onDrop(true)}
        onCancel={() => setDropping(false)}
      />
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
    // As high as its link, also without one: the card under it never moves for it.
    top: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      minHeight: 44,
    },
    topLinks: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    remaining: { color: colors.muted, fontSize: 12, letterSpacing: 0.5 },
    // A little above the middle: the question does not jump far when answered,
    // and the options stay within reach of a thumb.
    // Room at both ends: scrolled lines are not cut right at the line above or the button below.
    cardArea: { flexGrow: 1, paddingTop: spacing.sm, paddingBottom: spacing.md },
    cardTouch: { flexGrow: 1 },
    above: { flex: 2 },
    below: { flex: 3 },
    // The card is a box, like the parts of the home tab.
    card: { paddingVertical: spacing.lg, paddingHorizontal: spacing.md, ...boxLook(colors) },
    // The label and, when the sentence may be heard, the speaker: the
    // sentence under them has the whole width.
    promptRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 36,
      marginBottom: spacing.sm,
    },
    prompt: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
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
    fromText: {
      marginTop: spacing.md,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    textSentence: {
      marginTop: spacing.xs,
      fontFamily: readingFont,
      fontSize: 17,
      lineHeight: 26,
      color: colors.text,
    },
    answerDetail: { marginTop: spacing.xs, fontSize: 14, color: colors.muted },
    translation: { marginTop: spacing.md, fontSize: 15, fontStyle: 'italic', color: colors.text },
    letters: {
      marginTop: spacing.sm,
      fontFamily: readingFont,
      fontSize: 19,
      letterSpacing: 2,
      color: colors.text,
    },
    otherGrades: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.sm },
    missed: { alignSelf: 'stretch', marginTop: spacing.lg },
    missedRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.md,
      paddingVertical: spacing.sm,
      minHeight: 44,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    missedWord: { fontFamily: readingFont, fontSize: 17, fontWeight: '700', color: colors.text },
    missedMeaning: { flex: 1, fontSize: 14, color: colors.muted },
    answerNote: { marginTop: spacing.xs, fontSize: 17, fontStyle: 'italic', color: colors.text },
    sentenceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    buildPrompt: { fontSize: 18, lineHeight: 26, color: colors.text },
    buildHelp: { fontSize: 15, color: colors.muted },
    builtLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
      // Room for two lines of words from the start: the words below do not move.
      minHeight: 112,
      marginTop: spacing.md,
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.inset,
    },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
    tile: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    // A word that is used leaves its box behind, empty.
    tileUsed: { backgroundColor: 'transparent' },
    tileGone: { color: 'transparent' },
    tileLabel: { fontFamily: readingFont, fontSize: 18, color: colors.text },
    play: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.lg,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    playLabel: { fontSize: 16, color: colors.text },
    wordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    noteLink: { marginTop: spacing.xs, alignSelf: 'flex-start' },
    source: { marginTop: spacing.md, fontSize: 12, color: colors.muted },
    row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    flex: { flex: 1 },
    flex2: { flex: 2 },
    override: { alignItems: 'center', marginTop: spacing.xs },
    below12: { marginTop: spacing.md },
    wide: { alignSelf: 'stretch', marginTop: spacing.md },
    missedHead: { marginTop: 0, marginBottom: spacing.sm },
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
      // As wide as the screen allows and no wider: a long title is cut in its chip.
      alignSelf: 'stretch',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    doneTitle: { fontFamily: readingFont, fontSize: 26, color: colors.text, textAlign: 'center' },
    doneText: {
      marginTop: spacing.sm,
      fontSize: 15,
      lineHeight: 22,
      color: colors.muted,
      textAlign: 'center',
    },
    continueDetail: {
      marginTop: spacing.xs,
      fontSize: 12,
      color: colors.muted,
      textAlign: 'center',
    },
    practiceHead: { alignSelf: 'stretch', marginTop: spacing.xl, marginBottom: 0 },
    practiceNote: {
      alignSelf: 'stretch',
      marginTop: spacing.sm,
      fontSize: 13,
      lineHeight: 19,
      color: colors.muted,
      textAlign: 'left',
    },
    centerText: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
  });
