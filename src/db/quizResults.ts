import type { DbDriver } from './driver';

/** One finished run through the questions of a text. */
export interface QuizResult {
  textId: string;
  /** UTC milliseconds. */
  takenAt: number;
  right: number;
  asked: number;
}

/** Keeps a finished quiz; a run without questions is not kept. */
export async function addQuizResult(
  db: DbDriver,
  textId: string,
  right: number,
  asked: number,
  now: number = Date.now(),
): Promise<void> {
  if (asked <= 0) return;
  const kept = Math.min(Math.max(0, Math.trunc(right)), Math.trunc(asked));
  await db.run(
    'INSERT INTO quiz_results (text_id, taken_at, right_count, asked) VALUES (?, ?, ?, ?)',
    [textId, now, kept, Math.trunc(asked)],
  );
}

const COLUMNS = 'text_id AS textId, taken_at AS takenAt, right_count AS "right", asked';

/** The runs of one text, the latest first. */
export async function listQuizResults(db: DbDriver, textId: string): Promise<QuizResult[]> {
  return db.getAll<QuizResult>(
    `SELECT ${COLUMNS} FROM quiz_results WHERE text_id = ? ORDER BY taken_at DESC, id DESC`,
    [textId],
  );
}

/** Every run from `from` up to, not including, `to`: for the weekly summary. */
export async function listQuizResultsBetween(
  db: DbDriver,
  from: number,
  to: number,
): Promise<QuizResult[]> {
  return db.getAll<QuizResult>(
    `SELECT ${COLUMNS} FROM quiz_results WHERE taken_at >= ? AND taken_at < ? ORDER BY taken_at`,
    [from, to],
  );
}

/** How many runs there are and the share of right answers over all of them, in per cent. */
export function summariseQuizzes(results: QuizResult[]): { taken: number; percent: number | null } {
  const asked = results.reduce((sum, result) => sum + result.asked, 0);
  const right = results.reduce((sum, result) => sum + result.right, 0);
  return { taken: results.length, percent: asked > 0 ? Math.round((100 * right) / asked) : null };
}
