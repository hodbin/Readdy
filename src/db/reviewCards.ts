import {
  DIRECTIONS,
  type CardPhase,
  type CardState,
  type Direction,
  type Grade,
} from '@/review/cards';
import { buildQueue, endOfStudyDay, NEW_CARDS_PER_DAY, startOfStudyDay } from '@/review/queue';
import { streakDays, summariseWord, type WordProgress } from '@/review/stats';
import type { WeekAnswer } from '@/review/summary';

import type { DbDriver } from './driver';
import { listWords, type SavedWord } from './savedWords';

export interface ReviewCard {
  id: number;
  wordId: number;
  direction: Direction;
  state: CardState;
  /** The user asked not to be shown this card. */
  suspended: boolean;
}

/** A card ready to be shown, with the entry it practises. */
export interface ReviewItem {
  card: ReviewCard;
  word: SavedWord;
}

interface Row {
  id: number;
  word_id: number;
  direction: Direction;
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: CardPhase;
  last_review: number | null;
  suspended: number;
}

const COLUMNS = `c.id, c.word_id, c.direction, c.due, c.stability, c.difficulty, c.elapsed_days,
  c.scheduled_days, c.learning_steps, c.reps, c.lapses, c.state, c.last_review, c.suspended`;

function fromRow(row: Row): ReviewCard {
  return {
    id: row.id,
    wordId: row.word_id,
    direction: row.direction,
    suspended: row.suspended === 1,
    state: {
      due: row.due,
      stability: row.stability,
      difficulty: row.difficulty,
      elapsedDays: row.elapsed_days,
      scheduledDays: row.scheduled_days,
      learningSteps: row.learning_steps,
      reps: row.reps,
      lapses: row.lapses,
      phase: row.state,
      lastReview: row.last_review,
    },
  };
}

/**
 * Creates the cards that are missing: both directions for every entry. New
 * cards are ordered by when the entry was saved. Returns how many were made.
 */
export async function ensureCards(db: DbDriver): Promise<number> {
  // No transaction: each insert is complete on its own and safe to repeat.
  let created = 0;
  for (const direction of DIRECTIONS) {
    const result = await db.run(
      `INSERT INTO review_cards (word_id, direction, due)
       SELECT w.id, ?, w.created_at FROM saved_words w
       WHERE NOT EXISTS (
         SELECT 1 FROM review_cards c WHERE c.word_id = w.id AND c.direction = ?
       )`,
      [direction, direction],
    );
    created += result.changes;
  }
  return created;
}

/** Every card, grouped by entry; used by the backup. */
export async function listCardsByWord(
  db: DbDriver,
): Promise<Map<number, { direction: Direction; state: CardState; suspended: boolean }[]>> {
  const rows = await db.getAll<Row>(`SELECT ${COLUMNS} FROM review_cards c ORDER BY c.id`);
  const byWord = new Map<
    number,
    { direction: Direction; state: CardState; suspended: boolean }[]
  >();
  for (const { wordId, direction, state, suspended } of rows.map(fromRow)) {
    const list = byWord.get(wordId) ?? [];
    list.push({ direction, state, suspended });
    byWord.set(wordId, list);
  }
  return byWord;
}

async function attachWords(db: DbDriver, cards: ReviewCard[]): Promise<ReviewItem[]> {
  const wordById = new Map((await listWords(db)).map((word) => [word.id, word]));
  const items: ReviewItem[] = [];
  for (const card of cards) {
    const word = wordById.get(card.wordId);
    if (word) items.push({ card, word });
  }
  return items;
}

/**
 * The cards to show now, in order (see buildQueue for the rules). Makes
 * missing cards first, so a word saved a moment ago is included.
 */
export async function getReviewQueue(
  db: DbDriver,
  now: number = Date.now(),
  newLimit: number = NEW_CARDS_PER_DAY,
): Promise<ReviewItem[]> {
  await ensureCards(db);
  const dayStart = startOfStudyDay(now);

  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM review_cards c
     WHERE c.suspended = 0 AND (c.state = 0 OR c.due < ?)`,
    [endOfStudyDay(now)],
  );
  const answered = await db.getAll<{ id: number; word_id: number }>(
    'SELECT id, word_id FROM review_cards WHERE last_review >= ?',
    [dayStart],
  );
  const answeredToday = new Map<number, Set<number>>();
  for (const { id, word_id } of answered) {
    answeredToday.set(word_id, (answeredToday.get(word_id) ?? new Set()).add(id));
  }
  const newDone = await db.getFirst<{ n: number }>(
    'SELECT COUNT(*) AS n FROM review_log WHERE state_before = 0 AND reviewed_at >= ?',
    [dayStart],
  );

  const cards = rows.map(fromRow);
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const queue = buildQueue(
    cards.map((card) => ({
      id: card.id,
      wordId: card.wordId,
      direction: card.direction,
      phase: card.state.phase,
      due: card.state.due,
    })),
    { now, answeredToday, newDoneToday: newDone?.n ?? 0, newLimit },
  );
  return attachWords(
    db,
    queue.flatMap(({ id }) => cardById.get(id) ?? []),
  );
}

/**
 * Cards for free practice when nothing is due: one direction per word,
 * soonest due first and never-seen cards last. Practice does not change any
 * schedule.
 *
 * @param wordIds practise only these entries; all entries when omitted
 */
export async function getPracticeItems(
  db: DbDriver,
  limit: number = 20,
  wordIds?: Set<number>,
): Promise<ReviewItem[]> {
  await ensureCards(db);
  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM review_cards c
     WHERE c.suspended = 0 ORDER BY (c.state = 0), c.due, c.id`,
  );
  const used = new Set<number>();
  const cards: ReviewCard[] = [];
  for (const card of rows.map(fromRow)) {
    if (used.has(card.wordId) || (wordIds && !wordIds.has(card.wordId))) continue;
    used.add(card.wordId);
    cards.push(card);
  }
  return (await attachWords(db, cards)).slice(0, limit);
}

const STATE_UPDATE = `UPDATE review_cards
  SET due = ?, stability = ?, difficulty = ?, elapsed_days = ?, scheduled_days = ?,
      learning_steps = ?, reps = ?, lapses = ?, state = ?, last_review = ?
  WHERE id = ?`;

const stateParams = (state: CardState, cardId: number) => [
  state.due,
  state.stability,
  state.difficulty,
  state.elapsedDays,
  state.scheduledDays,
  state.learningSteps,
  state.reps,
  state.lapses,
  state.phase,
  state.lastReview,
  cardId,
];

/**
 * Stores the card's new schedule and logs the answer, together or not at all.
 * Returns the log entry's id, which undoReview needs.
 */
export async function recordReview(
  db: DbDriver,
  card: ReviewCard,
  grade: Grade,
  next: CardState,
  now: number = Date.now(),
): Promise<number> {
  let logId = 0;
  await db.transaction(async () => {
    const result = await db.run(STATE_UPDATE, stateParams(next, card.id));
    if (result.changes === 0) throw new Error('recordReview: card not found');
    const log = await db.run(
      `INSERT INTO review_log (card_id, grade, state_before, scheduled_days, reviewed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [card.id, grade, card.state.phase, next.scheduledDays, now],
    );
    logId = log.lastInsertRowId;
  });
  return logId;
}

/**
 * Takes back an answer: the card gets the schedule it had before and the log
 * entry is removed, as if the answer had never been given.
 *
 * @param before the card as it was when it was shown
 */
export async function undoReview(db: DbDriver, before: ReviewCard, logId: number): Promise<void> {
  await db.transaction(async () => {
    const log = await db.run('DELETE FROM review_log WHERE id = ? AND card_id = ?', [
      logId,
      before.id,
    ]);
    if (log.changes === 0) throw new Error('undoReview: answer not found');
    await db.run(STATE_UPDATE, stateParams(before.state, before.id));
  });
}

/** Stops or resumes asking a word, in both directions. Its schedule is kept. */
export async function setWordSuspended(
  db: DbDriver,
  wordId: number,
  suspended: boolean,
): Promise<void> {
  await ensureCards(db);
  await db.run('UPDATE review_cards SET suspended = ? WHERE word_id = ?', [
    suspended ? 1 : 0,
    wordId,
  ]);
}

/** Forgets a word's schedule: it becomes a new card again in both directions. */
export async function resetWordProgress(db: DbDriver, wordId: number): Promise<void> {
  await db.run('DELETE FROM review_cards WHERE word_id = ?', [wordId]);
  await ensureCards(db);
}

/** Where each word stands: new, learning, known or suspended, and when it is next asked. */
export async function listWordProgress(db: DbDriver): Promise<Map<number, WordProgress>> {
  await ensureCards(db);
  const cards = (await db.getAll<Row>(`SELECT ${COLUMNS} FROM review_cards c`)).map(fromRow);
  const missRows = await db.getAll<{ word_id: number; n: number }>(
    `SELECT c.word_id, COUNT(*) AS n FROM review_log l JOIN review_cards c ON c.id = l.card_id
     WHERE l.grade = 1 GROUP BY c.word_id`,
  );
  const misses = new Map(missRows.map((row) => [row.word_id, row.n]));
  const byWord = new Map<number, ReviewCard[]>();
  for (const card of cards) byWord.set(card.wordId, [...(byWord.get(card.wordId) ?? []), card]);

  const progress = new Map<number, WordProgress>();
  for (const [wordId, list] of byWord) {
    progress.set(
      wordId,
      summariseWord(
        list.map((card) => ({
          phase: card.state.phase,
          due: card.state.due,
          scheduledDays: card.state.scheduledDays,
          suspended: card.suspended,
        })),
        misses.get(wordId) ?? 0,
      ),
    );
  }
  return progress;
}

export interface TodayStats {
  /** Answers given in this study day. */
  answered: number;
  /** Of those, how many were not "again". */
  correct: number;
  /** Consecutive study days with at least one answer. */
  streak: number;
}

export async function getTodayStats(db: DbDriver, now: number = Date.now()): Promise<TodayStats> {
  const today = await db.getFirst<{ answered: number; correct: number | null }>(
    `SELECT COUNT(*) AS answered, SUM(grade > 1) AS correct
     FROM review_log WHERE reviewed_at >= ?`,
    [startOfStudyDay(now)],
  );
  // One time per hour that has an answer is enough to tell which days were studied.
  const hours = await db.getAll<{ at: number }>(
    'SELECT MIN(reviewed_at) AS at FROM review_log GROUP BY reviewed_at / 3600000',
  );
  return {
    answered: today?.answered ?? 0,
    correct: today?.correct ?? 0,
    streak: streakDays(
      hours.map((row) => row.at),
      now,
    ),
  };
}

/** Ids of the words answered "again" at least once during this study day. */
export async function listMissedToday(db: DbDriver, now: number = Date.now()): Promise<number[]> {
  const rows = await db.getAll<{ word_id: number }>(
    `SELECT c.word_id FROM review_log l JOIN review_cards c ON c.id = l.card_id
     WHERE l.grade = 1 AND l.reviewed_at >= ?
     GROUP BY c.word_id ORDER BY MAX(l.reviewed_at) DESC`,
    [startOfStudyDay(now)],
  );
  return rows.map((row) => row.word_id);
}

/** The earliest time a card that is not new becomes due, or null if there is none. */
export async function nextDueTime(db: DbDriver): Promise<number | null> {
  const row = await db.getFirst<{ due: number | null }>(
    'SELECT MIN(due) AS due FROM review_cards WHERE state <> 0 AND suspended = 0',
  );
  return row?.due ?? null;
}

/** What happened from `from` up to `to`: the answers, and when words were added and texts read. */
export async function getActivity(
  db: DbDriver,
  from: number,
  to: number,
): Promise<{ answers: WeekAnswer[]; addedAt: number[]; readAt: number[] }> {
  const answers = await db.getAll<{ reviewed_at: number; grade: number; word_id: number | null }>(
    `SELECT l.reviewed_at, l.grade, c.word_id FROM review_log l
     LEFT JOIN review_cards c ON c.id = l.card_id
     WHERE l.reviewed_at >= ? AND l.reviewed_at < ? ORDER BY l.reviewed_at`,
    [from, to],
  );
  const added = await db.getAll<{ created_at: number }>(
    'SELECT created_at FROM saved_words WHERE created_at >= ? AND created_at < ?',
    [from, to],
  );
  const read = await db.getAll<{ read_at: number }>(
    'SELECT read_at FROM text_progress WHERE read_at >= ? AND read_at < ?',
    [from, to],
  );
  return {
    answers: answers.map((row) => ({
      reviewedAt: row.reviewed_at,
      grade: row.grade,
      wordId: row.word_id,
    })),
    addedAt: added.map((row) => row.created_at),
    readAt: read.map((row) => row.read_at),
  };
}
