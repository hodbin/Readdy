import type { PageText } from '@/capture/pageText';
import type { ReadingText } from '@/content/types';
import { countWords } from '@/import/plainText';

import type { DbDriver } from './driver';

export type OwnTextOrigin = 'paste' | 'txt' | 'epub' | 'docx' | 'pdf';

/** A text the user brought in, without its content: enough for a list. */
export interface OwnTextSummary {
  id: number;
  title: string;
  origin: OwnTextOrigin;
  wordCount: number;
  createdAt: number;
}

/** It never leaves the device: not in the backup file or any export. */
export interface OwnText extends OwnTextSummary {
  paragraphs: PageText;
}

interface Row {
  id: number;
  title: string;
  origin: OwnTextOrigin;
  word_count: number;
  created_at: number;
}

const SUMMARY = 'id, title, origin, word_count, created_at';

function fromRow(row: Row): OwnTextSummary {
  return {
    id: row.id,
    title: row.title,
    origin: row.origin,
    wordCount: row.word_count,
    createdAt: row.created_at,
  };
}

const OWN_PREFIX = 'own-';

/** The id saved words and reading progress know an own text by. */
export const ownTextId = (id: number): string => `${OWN_PREFIX}${id}`;

/** The row id in a text id like "own-12"; null for an in-app text. */
export function parseOwnTextId(textId: string | undefined): number | null {
  const match = textId?.match(/^own-([1-9]\d*)$/);
  return match ? Number(match[1]) : null;
}

/** An own text in the shape the reader shows; it has no level and no explanations. */
export function toReadingText(text: OwnText): ReadingText {
  return {
    id: ownTextId(text.id),
    title: text.title,
    status: 'reviewed',
    paragraphs: text.paragraphs,
  };
}

const clean = (title: string): string => title.replace(/\s+/g, ' ').trim();

export async function addOwnText(
  db: DbDriver,
  input: { title: string; origin: OwnTextOrigin; paragraphs: PageText },
  now: number = Date.now(),
): Promise<number> {
  const title = clean(input.title);
  if (!title) throw new Error('An own text needs a title');
  if (input.paragraphs.length === 0) throw new Error('An own text needs at least one sentence');
  const result = await db.run(
    'INSERT INTO own_texts (title, origin, content, word_count, created_at) VALUES (?, ?, ?, ?, ?)',
    [title, input.origin, JSON.stringify(input.paragraphs), countWords(input.paragraphs), now],
  );
  return result.lastInsertRowId;
}

/** Newest first. */
export async function listOwnTexts(db: DbDriver): Promise<OwnTextSummary[]> {
  const rows = await db.getAll<Row>(
    `SELECT ${SUMMARY} FROM own_texts ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(fromRow);
}

export async function getOwnText(db: DbDriver, id: number): Promise<OwnText | null> {
  const row = await db.getFirst<Row & { content: string }>(
    `SELECT ${SUMMARY}, content FROM own_texts WHERE id = ?`,
    [id],
  );
  return row ? { ...fromRow(row), paragraphs: JSON.parse(row.content) as PageText } : null;
}

/** Deletes the text and its "read" mark; the words saved from it stay. */
export async function deleteOwnText(db: DbDriver, id: number): Promise<void> {
  await db.transaction(async () => {
    await db.run('DELETE FROM own_texts WHERE id = ?', [id]);
    await db.run('DELETE FROM text_progress WHERE text_id = ?', [ownTextId(id)]);
  });
}
