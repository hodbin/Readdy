import type { CardPhase, CardState, Direction, Grade } from '@/review/cards';
import { buildQueue, startOfLocalDay } from '@/review/queue';

import type { DbDriver } from './driver';
import { listWords, type SavedWord } from './savedWords';

export interface ReviewCard {
  id: number;
  wordId: number;
  direction: Direction;
  state: CardState;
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
}

const COLUMNS = `c.id, c.word_id, c.direction, c.due, c.stability, c.difficulty, c.elapsed_days,
  c.scheduled_days, c.learning_steps, c.reps, c.lapses, c.state, c.last_review`;

function fromRow(row: Row): ReviewCard {
  return {
    id: row.id,
    wordId: row.word_id,
    direction: row.direction,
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
 * Creates the cards that are missing: "recognize" for every entry, "recall"
 * only for entries with a note, because the note is the question there.
 * New cards are ordered by when the entry was saved. Returns how many were made.
 */
export async function ensureCards(db: DbDriver): Promise<number> {
  // No transaction: each insert is complete on its own and safe to repeat.
  let created = 0;
  for (const [direction, condition] of [
    ['recognize', '1'],
    ['recall', "w.note IS NOT NULL AND w.note <> ''"],
  ] as const) {
    const result = await db.run(
      `INSERT INTO review_cards (word_id, direction, due)
       SELECT w.id, ?, w.created_at FROM saved_words w
       WHERE ${condition}
         AND NOT EXISTS (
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
): Promise<Map<number, { direction: Direction; state: CardState }[]>> {
  const rows = await db.getAll<Row>(`SELECT ${COLUMNS} FROM review_cards c ORDER BY c.id`);
  const byWord = new Map<number, { direction: Direction; state: CardState }[]>();
  for (const card of rows.map(fromRow)) {
    const list = byWord.get(card.wordId) ?? [];
    list.push({ direction: card.direction, state: card.state });
    byWord.set(card.wordId, list);
  }
  return byWord;
}

/**
 * The cards to show now, in order (see buildQueue for the rules). Makes
 * missing cards first, so a word saved a moment ago is included.
 */
export async function getReviewQueue(
  db: DbDriver,
  now: number = Date.now(),
): Promise<ReviewItem[]> {
  await ensureCards(db);
  const dayStart = startOfLocalDay(now);

  // A recall card whose note was deleted later has no question; leave it out.
  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM review_cards c JOIN saved_words w ON w.id = c.word_id
     WHERE (c.state = 0 OR c.due <= ?)
       AND (c.direction = 'recognize' OR (w.note IS NOT NULL AND w.note <> ''))`,
    [now],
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
  const queue = buildQueue(
    cards.map((card) => ({
      id: card.id,
      wordId: card.wordId,
      direction: card.direction,
      phase: card.state.phase,
      due: card.state.due,
    })),
    { now, answeredToday, newDoneToday: newDone?.n ?? 0 },
  );

  const cardById = new Map(cards.map((card) => [card.id, card]));
  const wordById = new Map((await listWords(db)).map((word) => [word.id, word]));
  const items: ReviewItem[] = [];
  for (const { id, wordId } of queue) {
    const card = cardById.get(id);
    const word = wordById.get(wordId);
    if (card && word) items.push({ card, word });
  }
  return items;
}

/**
 * Cards for free practice when nothing is due: every card that can be asked,
 * one direction per word, soonest due first and never-seen cards last.
 * Practice does not change any schedule.
 */
export async function getPracticeItems(db: DbDriver, limit: number = 20): Promise<ReviewItem[]> {
  await ensureCards(db);
  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM review_cards c JOIN saved_words w ON w.id = c.word_id
     WHERE c.direction = 'recognize' OR (w.note IS NOT NULL AND w.note <> '')
     ORDER BY (c.state = 0), c.due, c.id`,
  );
  const wordById = new Map((await listWords(db)).map((word) => [word.id, word]));
  const items: ReviewItem[] = [];
  const used = new Set<number>();
  for (const card of rows.map(fromRow)) {
    const word = wordById.get(card.wordId);
    if (!word || used.has(card.wordId)) continue;
    used.add(card.wordId);
    items.push({ card, word });
    if (items.length === limit) break;
  }
  return items;
}

/** Stores the card's new schedule and logs the answer, together or not at all. */
export async function recordReview(
  db: DbDriver,
  card: ReviewCard,
  grade: Grade,
  next: CardState,
  now: number = Date.now(),
): Promise<void> {
  await db.transaction(async () => {
    const result = await db.run(
      `UPDATE review_cards
       SET due = ?, stability = ?, difficulty = ?, elapsed_days = ?, scheduled_days = ?,
           learning_steps = ?, reps = ?, lapses = ?, state = ?, last_review = ?
       WHERE id = ?`,
      [
        next.due,
        next.stability,
        next.difficulty,
        next.elapsedDays,
        next.scheduledDays,
        next.learningSteps,
        next.reps,
        next.lapses,
        next.phase,
        next.lastReview,
        card.id,
      ],
    );
    if (result.changes === 0) throw new Error('recordReview: card not found');
    await db.run(
      `INSERT INTO review_log (card_id, grade, state_before, scheduled_days, reviewed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [card.id, grade, card.state.phase, next.scheduledDays, now],
    );
  });
}

/** The earliest time a card that is not new becomes due, or null if there is none. */
export async function nextDueTime(db: DbDriver): Promise<number | null> {
  const row = await db.getFirst<{ due: number | null }>(
    'SELECT MIN(due) AS due FROM review_cards WHERE state <> 0',
  );
  return row?.due ?? null;
}
