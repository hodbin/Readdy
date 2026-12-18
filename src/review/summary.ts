import { startOfStudyDay } from './queue';

/** One answer from the review log. `wordId` is null when the word was deleted since. */
export interface WeekAnswer {
  reviewedAt: number;
  grade: number;
  wordId: number | null;
}

export interface WeekSummary {
  start: number;
  /** The start of the next week. */
  end: number;
  answers: number;
  /** Answers graded better than "again". */
  correct: number;
  /** Monday to Sunday: whether anything was answered that study day. */
  days: boolean[];
  activeDays: number;
  wordsAdded: number;
  textsRead: number;
  /** The words missed most often this week, hardest first. */
  hardest: { wordId: number; misses: number }[];
}

export const HARDEST_SHOWN = 5;

/**
 * The start of the study week `now` falls in: Monday, at the hour the study
 * day starts. `weeksBack` goes to earlier weeks.
 */
export function startOfStudyWeek(now: number, weeksBack = 0): number {
  const date = new Date(startOfStudyDay(now));
  // getDay(): Sunday is 0; Monday starts the week.
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - 7 * weeksBack);
  return date.getTime();
}

/** The start of the week after the one that starts at `start` (safe over clock changes). */
export function endOfStudyWeek(start: number): number {
  const date = new Date(start);
  date.setDate(date.getDate() + 7);
  return date.getTime();
}

/** Sums up one week; anything outside `[start, end)` is ignored. */
export function summariseWeek(
  start: number,
  answers: WeekAnswer[],
  addedAt: number[],
  readAt: number[],
): WeekSummary {
  const end = endOfStudyWeek(start);
  const inWeek = (time: number) => time >= start && time < end;
  const dayStarts: number[] = [];
  const cursor = new Date(start);
  for (let day = 0; day < 7; day++) {
    dayStarts.push(cursor.getTime());
    cursor.setDate(cursor.getDate() + 1);
  }

  const mine = answers.filter((answer) => inWeek(answer.reviewedAt));
  const studied = new Set(mine.map((answer) => startOfStudyDay(answer.reviewedAt)));
  const days = dayStarts.map((day) => studied.has(day));

  const misses = new Map<number, number>();
  for (const answer of mine) {
    if (answer.grade === 1 && answer.wordId !== null) {
      misses.set(answer.wordId, (misses.get(answer.wordId) ?? 0) + 1);
    }
  }
  const hardest = [...misses]
    .map(([wordId, count]) => ({ wordId, misses: count }))
    .sort((a, b) => b.misses - a.misses || a.wordId - b.wordId)
    .slice(0, HARDEST_SHOWN);

  return {
    start,
    end,
    answers: mine.length,
    correct: mine.filter((answer) => answer.grade > 1).length,
    days,
    activeDays: days.filter(Boolean).length,
    wordsAdded: addedAt.filter(inWeek).length,
    textsRead: readAt.filter(inWeek).length,
    hardest,
  };
}
