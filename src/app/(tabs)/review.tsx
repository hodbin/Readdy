import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { HighlightedSentence } from '@/components/HighlightedSentence';
import { colors, spacing } from '@/components/theme';
import { ALL_TEXTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { getReviewQueue, nextDueTime, recordReview, type ReviewItem } from '@/db/reviewCards';
import { GRADES, type Grade } from '@/review/cards';
import { setDueCount } from '@/review/dueStore';
import { clozeSentence, describeInterval } from '@/review/present';
import { LEARN_AHEAD_MS } from '@/review/queue';
import { createScheduler } from '@/review/scheduler';

const GRADE_KEYS = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' } as const;

function sourceName(item: ReviewItem): string | null {
  const { sourceTextId, sourceLabel } = item.word;
  if (sourceTextId) return ALL_TEXTS.find((text) => text.id === sourceTextId)?.title ?? null;
  return sourceLabel;
}

/** Read only in event handlers, never while rendering. */
const timeNow = () => Date.now();

/** The answer side is open: when it was opened and where each grade would lead. */
interface Reveal {
  at: number;
  due: Record<Grade, number>;
}

export default function ReviewScreen() {
  const { t } = useTranslation();
  const db = useDb();
  const scheduler = useMemo(() => createScheduler(), []);
  const [queue, setQueue] = useState<ReviewItem[] | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [nextDue, setNextDue] = useState<number | null>(null);
  const [answered, setAnswered] = useState(0);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const items = await getReviewQueue(db);
      setQueue(items);
      setDueCount(items.length);
      setNextDue(await nextDueTime(db));
      setReveal(null);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const current = queue?.[0];

  const onReveal = () => {
    if (!current) return;
    const at = timeNow();
    setReveal({ at, due: scheduler.preview(current.card.state, at) });
  };

  const onGrade = async (grade: Grade) => {
    if (!current || !queue || saving) return;
    const now = timeNow();
    const next = scheduler.rate(current.card.state, grade, now);
    setSaving(true);
    try {
      await recordReview(db, current.card, grade, next, now);
      const rest = queue.slice(1);
      // A card still being learned comes back at the end of this session.
      if (next.due - now <= LEARN_AHEAD_MS) {
        rest.push({ word: current.word, card: { ...current.card, state: next } });
      }
      setQueue(rest);
      setDueCount(rest.length);
      setAnswered((n) => n + 1);
      setReveal(null);
      if (rest.length === 0) setNextDue(await nextDueTime(db));
    } catch {
      // The card or its word was removed meanwhile; start from what is there now.
      await load();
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
        {answered > 0 && (
          <Text style={styles.doneText}>{t('review.answeredCount', { n: answered })}</Text>
        )}
      </View>
    );
  }

  const { word, card } = current;
  const recall = card.direction === 'recall';
  const cloze = recall ? clozeSentence(word.sentence, word.spans) : null;
  const source = sourceName(current);

  return (
    <View style={styles.screen}>
      <Text style={styles.remaining}>{t('review.remaining', { n: queue.length })}</Text>
      <ScrollView contentContainerStyle={styles.cardArea}>
        <View style={styles.card}>
          <Text style={styles.prompt}>
            {t(recall ? 'review.promptRecall' : 'review.promptRecognize')}
          </Text>
          {cloze && !reveal ? (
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
          {recall && <Text style={styles.hint}>{word.note}</Text>}
          {reveal && (
            <View style={styles.answer}>
              <Text style={styles.answerWord}>{word.surface}</Text>
              {!recall &&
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

      {reveal ? (
        <View style={styles.grades}>
          {GRADES.map((grade) => (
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
                {intervalLabel(reveal.due[grade] - reveal.at)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable style={styles.show} onPress={onReveal}>
          <Text style={styles.showLabel}>{t('review.show')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.md },
  remaining: { color: colors.muted, fontSize: 13, marginBottom: spacing.sm },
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
  answer: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  answerWord: { fontSize: 20, fontWeight: '700', color: colors.text },
  answerNote: { marginTop: spacing.xs, fontSize: 18, color: colors.primary },
  noNote: { marginTop: spacing.xs, fontSize: 14, lineHeight: 20, color: colors.muted },
  source: { marginTop: spacing.md, fontSize: 12, color: colors.muted },
  show: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  showLabel: { color: colors.onPrimary, fontSize: 17, fontWeight: '600' },
  grades: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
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
  centerText: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
});
