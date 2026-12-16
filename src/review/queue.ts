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

/**
 * The study day starts at 04:00, not midnight, so a session that runs past
 * midnight still belongs to the evening it started in.
 */
export const DAY_START_HOUR = 4;

/** The start of the study day `now` falls in, in the device's time zone. */
export function startOfStudyDay(now: number): number {
  const date = new Date(now);
  if (date.getHours() < DAY_START_HOUR) date.setDate(date.getDate() - 1);
  date.setHours(DAY_START_HOUR, 0, 0, 0);
  return date.getTime();
}

/** The start of the next study day. */
export function endOfStudyDay(now: number): number {
  const date = new Date(startOfStudyDay(now));
  date.setDate(date.getDate() + 1);
  return date.getTime();
}

const isLearning = (card: QueueCard) => card.phase === 1 || card.phase === 3;

/**
 * Picks and orders the cards for a session.
 *
 * - A new card is always a candidate. A card being learned is one when its
 *   minutes are up. A card in review is one for the whole study day it falls
 *   due in: its interval is counted in days, so the hour does not matter.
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
  const dayEnd = endOfStudyDay(now);

  const isCandidate = (card: T) =>
    card.phase === 0 || (card.phase === 2 ? card.due < dayEnd : card.due <= now);
  // Lower is preferred: in progress before new, then recognize, then earlier due.
  const rank = (card: T): [number, number, number] => [
    card.phase === 0 ? 1 : 0,
    card.direction === 'recognize' ? 0 : 1,
    card.due,
  ];
  const better = (a: T, b: T) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };

  const perWord = new Map<number, T>();
  for (const card of cards) {
    if (!isCandidate(card)) continue;
    const answered = answeredToday.get(card.wordId);
    if (answered && [...answered].some((id) => id !== card.id)) continue;
    const chosen = perWord.get(card.wordId);
    if (!chosen || better(card, chosen) < 0) perWord.set(card.wordId, card);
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
