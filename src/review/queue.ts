import type { CardPhase, Direction } from './cards';

/** New cards introduced per day, so a large import does not flood one session. */
export const NEW_CARDS_PER_DAY = 20;

/** A learning card due within this time is shown again in the same session. */
export const LEARN_AHEAD_MS = 20 * 60 * 1000;

export interface QueueCard {
  id: number;
  wordId: number;
  direction: Direction;
  phase: CardPhase;
  due: number;
}

export interface QueueOptions {
  now: number;
  /** Cards of each word answered today: `wordId -> card ids`. */
  answeredToday: Map<number, Set<number>>;
  /** New cards already introduced today. */
  newDoneToday: number;
  newLimit?: number;
}

/** Midnight at the start of the day `now` falls in, in the device's time zone. */
export function startOfLocalDay(now: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

const isLearning = (card: QueueCard) => card.phase === 1 || card.phase === 3;

/**
 * Picks and orders the cards for a session.
 *
 * - A card is a candidate when it is new or its due time has come.
 * - The two directions of one word never appear on the same day: seeing the
 *   sentence would give the other answer away. A card waits if the other
 *   direction was answered today, and when both are candidates the one already
 *   in progress wins, then "recognize".
 * - New cards are capped per day.
 * - Order: cards being learned, then reviews (most overdue first), then new
 *   cards (oldest entry first).
 */
export function buildQueue<T extends QueueCard>(cards: T[], options: QueueOptions): T[] {
  const { now, answeredToday, newDoneToday, newLimit = NEW_CARDS_PER_DAY } = options;

  const rank = (card: T) =>
    (card.phase === 0 ? 2 : 0) + (card.direction === 'recognize' ? 0 : 1) + card.due / 1e15;

  const perWord = new Map<number, T>();
  for (const card of cards) {
    if (card.phase !== 0 && card.due > now) continue;
    const answered = answeredToday.get(card.wordId);
    if (answered && [...answered].some((id) => id !== card.id)) continue;
    const chosen = perWord.get(card.wordId);
    if (!chosen || rank(card) < rank(chosen)) perWord.set(card.wordId, card);
  }

  const byDue = (a: T, b: T) => a.due - b.due || a.id - b.id;
  const chosen = [...perWord.values()];
  const learning = chosen.filter(isLearning).sort(byDue);
  const reviews = chosen.filter((card) => card.phase === 2).sort(byDue);
  const fresh = chosen
    .filter((card) => card.phase === 0)
    .sort(byDue)
    .slice(0, Math.max(0, newLimit - newDoneToday));
  return [...learning, ...reviews, ...fresh];
}
