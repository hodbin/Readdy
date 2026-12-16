import type { CardPhase } from './cards';
import { startOfStudyDay } from './queue';

/** A card counts as known once its interval reaches this many days. */
export const KNOWN_AFTER_DAYS = 21;

/** A word answered wrong this many times is listed as difficult. */
export const DIFFICULT_AFTER_MISSES = 2;

export type WordStatus = 'new' | 'learning' | 'known' | 'suspended';

export interface WordProgress {
  status: WordStatus;
  /** When the word is next asked; null if never answered or suspended. */
  nextDue: number | null;
  /** How many times the word was answered wrong, in either direction. */
  misses: number;
  difficult: boolean;
}

export function summariseWord(
  cards: { phase: CardPhase; due: number; scheduledDays: number; suspended: boolean }[],
  misses: number,
): WordProgress {
  const difficult = misses >= DIFFICULT_AFTER_MISSES;
  if (cards.length > 0 && cards.every((card) => card.suspended)) {
    return { status: 'suspended', nextDue: null, misses, difficult };
  }
  const seen = cards.filter((card) => card.phase !== 0 && !card.suspended);
  if (seen.length === 0) return { status: 'new', nextDue: null, misses, difficult };
  const known = seen.every((card) => card.phase === 2 && card.scheduledDays >= KNOWN_AFTER_DAYS);
  return {
    status: known ? 'known' : 'learning',
    nextDue: Math.min(...seen.map((card) => card.due)),
    misses,
    difficult,
  };
}

/**
 * Consecutive study days with at least one answer, ending today, or yesterday
 * if nothing was answered yet today (the streak is not lost until the day ends).
 */
export function streakDays(answerTimes: number[], now: number): number {
  const days = new Set(answerTimes.map(startOfStudyDay));
  const cursor = new Date(startOfStudyDay(now));
  if (!days.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(cursor.getTime())) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
