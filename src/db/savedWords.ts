import type { CardState, Direction } from '@/review/cards';
import type { Span } from '@/reader/selection';

import type { DbDriver } from './driver';

export type SourceType = 'text' | 'manual' | 'camera';

export type { Span };

export interface SavedWord {
  id: number;
  /** The word or phrase as it appears in the sentence, e.g. "gave … up". */
  surface: string;
  /** Lower-cased form used to detect duplicates and group entries. */
  normalized: string;
  sentence: string;
  spans: Span[];
  sourceType: SourceType;
  sourceTextId: string | null;
  sourceLabel: string | null;
  note: string | null;
  /** UTC milliseconds. */
  createdAt: number;
}

export interface NewSavedWord {
  surface: string;
  normalized: string;
  sentence: string;
  spans: Span[];
  sourceType: SourceType;
  sourceTextId?: string | null;
  sourceLabel?: string | null;
  note?: string | null;
}

interface Row {
  id: number;
  surface: string;
  normalized: string;
  sentence: string;
  spans: string;
  source_type: SourceType;
  source_text_id: string | null;
  source_label: string | null;
  note: string | null;
  created_at: number;
}

const COLUMNS =
  'id, surface, normalized, sentence, spans, source_type, source_text_id, source_label, note, created_at';

function fromRow(row: Row): SavedWord {
  return {
    id: row.id,
    surface: row.surface,
    normalized: row.normalized,
    sentence: row.sentence,
    spans: JSON.parse(row.spans) as Span[],
    sourceType: row.source_type,
    sourceTextId: row.source_text_id,
    sourceLabel: row.source_label,
    note: row.note,
    createdAt: row.created_at,
  };
}

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export interface SaveResult {
  word: SavedWord;
  /** False when the same word in the same sentence was already saved. */
  created: boolean;
}

/**
 * Saves a word or phrase with its sentence. Saving the same word in the same
 * sentence twice is not an error: the existing entry is returned unchanged.
 */
export async function saveWord(
  db: DbDriver,
  input: NewSavedWord,
  now: number = Date.now(),
): Promise<SaveResult> {
  if (!input.surface.trim() || !input.normalized.trim()) {
    throw new Error('saveWord: word is empty');
  }
  if (!input.sentence.trim()) {
    throw new Error('saveWord: sentence is empty');
  }
  if (input.spans.length === 0) {
    throw new Error('saveWord: spans are empty');
  }

  const result = await db.run(
    `INSERT INTO saved_words
       (surface, normalized, sentence, spans, source_type, source_text_id, source_label, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (normalized, sentence) DO NOTHING`,
    [
      input.surface,
      input.normalized,
      input.sentence,
      JSON.stringify(input.spans),
      input.sourceType,
      emptyToNull(input.sourceTextId),
      emptyToNull(input.sourceLabel),
      emptyToNull(input.note),
      now,
    ],
  );

  const row = await db.getFirst<Row>(
    `SELECT ${COLUMNS} FROM saved_words WHERE normalized = ? AND sentence = ?`,
    [input.normalized, input.sentence],
  );
  if (!row) {
    throw new Error('saveWord: entry not found after insert');
  }
  return { word: fromRow(row), created: result.changes > 0 };
}

/** All saved words, newest first. */
export async function listWords(db: DbDriver): Promise<SavedWord[]> {
  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM saved_words ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(fromRow);
}

/** Words saved from one in-app text, used to mark them in the reader. */
export async function listWordsForText(db: DbDriver, textId: string): Promise<SavedWord[]> {
  const rows = await db.getAll<Row>(
    `SELECT ${COLUMNS} FROM saved_words WHERE source_text_id = ? ORDER BY id`,
    [textId],
  );
  return rows.map(fromRow);
}

/** Book names the user has typed before, most recently used first. */
export async function listSourceLabels(db: DbDriver): Promise<string[]> {
  const rows = await db.getAll<{ source_label: string }>(
    `SELECT source_label FROM saved_words
     WHERE source_label IS NOT NULL
     GROUP BY source_label
     ORDER BY MAX(created_at) DESC, MAX(id) DESC`,
  );
  return rows.map((row) => row.source_label);
}

export async function countWords(db: DbDriver): Promise<number> {
  const row = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM saved_words');
  return row?.n ?? 0;
}

/** Returns true if an entry was deleted. Its review cards go with it. */
export async function deleteWord(db: DbDriver, id: number): Promise<boolean> {
  return (await deleteWords(db, [id])) > 0;
}

/** Deletes several entries at once, all or none. Returns how many were deleted. */
export async function deleteWords(db: DbDriver, ids: number[]): Promise<number> {
  let deleted = 0;
  await db.transaction(async () => {
    for (const id of ids) {
      const result = await db.run('DELETE FROM saved_words WHERE id = ?', [id]);
      // Row ids can be reused, so cards must never outlive their word.
      await db.run('DELETE FROM review_cards WHERE word_id = ?', [id]);
      deleted += result.changes;
    }
  });
  return deleted;
}

/** Sets or clears the user's own note on an entry. Returns true if the entry exists. */
export async function updateNote(db: DbDriver, id: number, note: string | null): Promise<boolean> {
  const result = await db.run('UPDATE saved_words SET note = ? WHERE id = ?', [
    emptyToNull(note),
    id,
  ]);
  return result.changes > 0;
}

/** Number of entries saved from each in-app text, by text id. */
export async function countWordsByText(db: DbDriver): Promise<Record<string, number>> {
  const rows = await db.getAll<{ source_text_id: string; n: number }>(
    `SELECT source_text_id, COUNT(*) AS n FROM saved_words
     WHERE source_text_id IS NOT NULL GROUP BY source_text_id`,
  );
  return Object.fromEntries(rows.map((row) => [row.source_text_id, row.n]));
}

export interface ImportResult {
  added: number;
  /** Entries that were already there (same word in the same sentence). */
  alreadyThere: number;
}

/** A saved word as it travels in a backup, with its review progress if any. */
export type ImportedWord = Omit<SavedWord, 'id'> & {
  cards?: { direction: Direction; state: CardState; suspended?: boolean }[];
};

/**
 * Adds entries from a backup, all or none. Nothing existing is removed or
 * overwritten; an existing entry only gains the backup's note if it has none,
 * and keeps its own review progress.
 */
export async function importWords(db: DbDriver, words: ImportedWord[]): Promise<ImportResult> {
  let added = 0;
  await db.transaction(async () => {
    for (const word of words) {
      const result = await db.run(
        `INSERT INTO saved_words
           (surface, normalized, sentence, spans, source_type, source_text_id, source_label, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (normalized, sentence) DO NOTHING`,
        [
          word.surface,
          word.normalized,
          word.sentence,
          JSON.stringify(word.spans),
          word.sourceType,
          emptyToNull(word.sourceTextId),
          emptyToNull(word.sourceLabel),
          emptyToNull(word.note),
          word.createdAt,
        ],
      );
      if (result.changes > 0) {
        added++;
        for (const { direction, state, suspended } of word.cards ?? []) {
          await db.run(
            `INSERT INTO review_cards
               (word_id, direction, due, stability, difficulty, elapsed_days, scheduled_days,
                learning_steps, reps, lapses, state, last_review, suspended)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (word_id, direction) DO NOTHING`,
            [
              result.lastInsertRowId,
              direction,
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
              suspended ? 1 : 0,
            ],
          );
        }
      } else if (emptyToNull(word.note)) {
        await db.run(
          `UPDATE saved_words SET note = ?
           WHERE normalized = ? AND sentence = ? AND note IS NULL`,
          [emptyToNull(word.note), word.normalized, word.sentence],
        );
      }
    }
  });
  return { added, alreadyThere: words.length - added };
}
