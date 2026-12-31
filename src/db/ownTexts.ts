import type { PageText } from '@/capture/pageText';
import { explained, type OwnExplanations } from '@/content/annotated';
import { EXPLANATION_LANGUAGE } from '@/content';
import { forgetOwnText, registerOwnText } from '@/content/meaning';
import type { ReadingText } from '@/content/types';
import type { TextFigure } from '@/import/book';
import { countWords } from '@/import/plainText';

import type { DbDriver } from './driver';

export type OwnTextOrigin = 'paste' | 'txt' | 'epub' | 'docx' | 'pdf' | 'annotated';

/** A text the user brought in, without its content: enough for a list. */
export interface OwnTextSummary {
  id: number;
  title: string;
  origin: OwnTextOrigin;
  wordCount: number;
  createdAt: number;
  /** Whether it has explanations (automatic ones: nobody has read them). */
  explained: boolean;
  /** The book of the user's own it is a chapter of, if any. */
  bookId: number | null;
}

/** A book the user brought in whole: its chapters are own texts. */
export interface OwnBookSummary {
  id: number;
  title: string;
  createdAt: number;
  chapters: number;
  wordCount: number;
  author: string | null;
  /** The name of the file its cover picture is kept in, if the book had one. */
  cover: string | null;
}

/** The figures and tables of an own text and the folder its page pictures are in. */
export interface OwnFigures {
  folder: string;
  figures: TextFigure[];
  /**
   * True when every figure has a picture of its own (`f<index>.jpg`). Texts
   * saved before APK 1.8.0 have pictures of whole pages, cut when shown.
   */
  cut?: boolean;
}

/** It never leaves the device: not in the backup file or any export. */
export interface OwnText extends OwnTextSummary {
  paragraphs: PageText;
  explanations: OwnExplanations | null;
  figures: OwnFigures | null;
  /** One letter per paragraph (p, h, c, s; see `Chapter.kinds`); null when all are running text. */
  kinds: string | null;
}

interface Row {
  id: number;
  title: string;
  origin: OwnTextOrigin;
  word_count: number;
  created_at: number;
  explained: number;
  book_id: number | null;
}

const SUMMARY =
  'id, title, origin, word_count, created_at, explanations IS NOT NULL AS explained, book_id';

function fromRow(row: Row): OwnTextSummary {
  return {
    id: row.id,
    title: row.title,
    origin: row.origin,
    wordCount: row.word_count,
    createdAt: row.created_at,
    explained: row.explained === 1,
    bookId: row.book_id,
  };
}

type FullRow = Row & {
  content: string;
  explanations: string | null;
  figures: string | null;
  kinds: string | null;
};

function fromFullRow(row: FullRow): OwnText {
  return {
    ...fromRow(row),
    paragraphs: JSON.parse(row.content) as PageText,
    explanations: row.explanations ? (JSON.parse(row.explanations) as OwnExplanations) : null,
    figures: row.figures ? (JSON.parse(row.figures) as OwnFigures) : null,
    kinds: row.kinds,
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

/**
 * An own text in the shape the reader shows. It has no level; its
 * explanations, if any, are joined when they are in the app's language.
 */
export function toReadingText(text: OwnText): ReadingText {
  const plain: ReadingText = {
    id: ownTextId(text.id),
    title: text.title,
    status: 'reviewed',
    paragraphs: text.paragraphs,
  };
  return text.explanations?.language === EXPLANATION_LANGUAGE
    ? explained(plain, text.explanations)
    : plain;
}

const clean = (title: string): string => title.replace(/\s+/g, ' ').trim();

export async function addOwnText(
  db: DbDriver,
  input: {
    title: string;
    origin: OwnTextOrigin;
    paragraphs: PageText;
    explanations?: OwnExplanations;
    figures?: OwnFigures;
    kinds?: string;
    /** For a chapter: its book and its place in it. */
    book?: { id: number; order: number };
  },
  now: number = Date.now(),
): Promise<number> {
  const title = clean(input.title);
  if (!title) throw new Error('An own text needs a title');
  if (input.paragraphs.length === 0) throw new Error('An own text needs at least one sentence');
  const result = await db.run(
    `INSERT INTO own_texts
       (title, origin, content, word_count, created_at, explanations, figures, kinds, book_id, book_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title,
      input.origin,
      JSON.stringify(input.paragraphs),
      countWords(input.paragraphs),
      now,
      input.explanations ? JSON.stringify(input.explanations) : null,
      input.figures && input.figures.figures.length > 0 ? JSON.stringify(input.figures) : null,
      input.kinds && input.kinds.length === input.paragraphs.length ? input.kinds : null,
      input.book?.id ?? null,
      input.book?.order ?? null,
    ],
  );
  return result.lastInsertRowId;
}

/** Newest first. The chapters of the user's books are among them (`bookId`). */
export async function listOwnTexts(db: DbDriver): Promise<OwnTextSummary[]> {
  const rows = await db.getAll<Row>(
    `SELECT ${SUMMARY} FROM own_texts ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(fromRow);
}

export async function getOwnText(db: DbDriver, id: number): Promise<OwnText | null> {
  const row = await db.getFirst<FullRow>(
    `SELECT ${SUMMARY}, content, explanations, figures, kinds FROM own_texts WHERE id = ?`,
    [id],
  );
  return row ? fromFullRow(row) : null;
}

/** An empty book; its chapters follow with `addOwnText` and `book`. */
export async function addOwnBook(
  db: DbDriver,
  input: { title: string; author?: string; cover?: string | null },
  now: number = Date.now(),
): Promise<number> {
  const name = clean(input.title);
  if (!name) throw new Error('An own book needs a title');
  const result = await db.run(
    'INSERT INTO own_books (title, created_at, author, cover) VALUES (?, ?, ?, ?)',
    [name, now, clean(input.author ?? '') || null, input.cover ?? null],
  );
  return result.lastInsertRowId;
}

/** The book an own text is a chapter of, if it is one. */
export async function ownBookOf(
  db: DbDriver,
  textRowId: number,
): Promise<{ id: number; title: string } | null> {
  const row = await db.getFirst<{ id: number; title: string }>(
    `SELECT b.id, b.title FROM own_texts t JOIN own_books b ON b.id = t.book_id WHERE t.id = ?`,
    [textRowId],
  );
  return row ?? null;
}

/** Newest first; a book without a chapter is not listed. */
export async function listOwnBooks(db: DbDriver): Promise<OwnBookSummary[]> {
  const rows = await db.getAll<{
    id: number;
    title: string;
    created_at: number;
    chapters: number;
    words: number;
    author: string | null;
    cover: string | null;
  }>(
    `SELECT b.id, b.title, b.created_at, b.author, b.cover,
            COUNT(t.id) AS chapters, SUM(t.word_count) AS words
     FROM own_books b JOIN own_texts t ON t.book_id = b.id
     GROUP BY b.id ORDER BY b.created_at DESC, b.id DESC`,
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    chapters: row.chapters,
    wordCount: row.words,
    author: row.author,
    cover: row.cover,
  }));
}

/** A book's title and its chapters in reading order; null when there is no such book. */
export async function getOwnBook(
  db: DbDriver,
  id: number,
): Promise<{
  title: string;
  author: string | null;
  cover: string | null;
  chapters: OwnTextSummary[];
} | null> {
  const book = await db.getFirst<{ title: string; author: string | null; cover: string | null }>(
    'SELECT title, author, cover FROM own_books WHERE id = ?',
    [id],
  );
  if (!book) return null;
  const rows = await db.getAll<Row>(
    `SELECT ${SUMMARY} FROM own_texts WHERE book_id = ? ORDER BY book_order, id`,
    [id],
  );
  return { ...book, chapters: rows.map(fromRow) };
}

/** The chapter after this own text in its book, if it is a chapter and not the last. */
export async function nextOwnChapter(
  db: DbDriver,
  id: number,
): Promise<{ id: number; title: string } | null> {
  const row = await db.getFirst<{ id: number; title: string }>(
    `SELECT n.id, n.title FROM own_texts t
     JOIN own_texts n ON n.book_id = t.book_id AND n.book_order > t.book_order
     WHERE t.id = ? ORDER BY n.book_order LIMIT 1`,
    [id],
  );
  return row ?? null;
}

/**
 * Deletes a book with its chapters, their "read" marks and kept places; the
 * words saved from it stay. Returns the folders of the chapters' pictures
 * and the cover's file, for the caller to remove.
 */
export async function deleteOwnBook(
  db: DbDriver,
  id: number,
): Promise<{ folders: string[]; cover: string | null }> {
  const book = await db.getFirst<{ cover: string | null }>(
    'SELECT cover FROM own_books WHERE id = ?',
    [id],
  );
  const rows = await db.getAll<{ id: number; figures: string | null }>(
    'SELECT id, figures FROM own_texts WHERE book_id = ?',
    [id],
  );
  await db.transaction(async () => {
    for (const row of rows) {
      await db.run('DELETE FROM text_progress WHERE text_id = ?', [ownTextId(row.id)]);
      await db.run('DELETE FROM reading_positions WHERE text_id = ?', [ownTextId(row.id)]);
    }
    await db.run('DELETE FROM own_texts WHERE book_id = ?', [id]);
    await db.run('DELETE FROM own_books WHERE id = ?', [id]);
  });
  for (const row of rows) forgetOwnText(ownTextId(row.id));
  return {
    folders: rows.flatMap((row) =>
      row.figures ? [(JSON.parse(row.figures) as OwnFigures).folder] : [],
    ),
    cover: book?.cover ?? null,
  };
}

/**
 * Makes the explanations of own texts known to review and the word list
 * (`registerOwnText`): only of texts a word was saved from, so that a long
 * book nobody saved from is not read at every start.
 */
export async function loadOwnExplanations(db: DbDriver): Promise<void> {
  const rows = await db.getAll<FullRow>(
    `SELECT ${SUMMARY}, content, explanations, figures, kinds FROM own_texts
     WHERE explanations IS NOT NULL
       AND ('${OWN_PREFIX}' || id) IN (SELECT source_text_id FROM saved_words)`,
  );
  for (const row of rows) {
    const text = toReadingText(fromFullRow(row));
    if (text.glossary) registerOwnText(text);
  }
}

/**
 * Deletes the text and its "read" mark; the words saved from it stay, but
 * lose the explanations that came with the text. Returns the folder of its
 * page pictures, if it had any, for the caller to remove.
 */
export async function deleteOwnText(db: DbDriver, id: number): Promise<string | null> {
  const row = await db.getFirst<{ figures: string | null }>(
    'SELECT figures FROM own_texts WHERE id = ?',
    [id],
  );
  await db.transaction(async () => {
    await db.run('DELETE FROM own_texts WHERE id = ?', [id]);
    await db.run('DELETE FROM text_progress WHERE text_id = ?', [ownTextId(id)]);
    await db.run('DELETE FROM reading_positions WHERE text_id = ?', [ownTextId(id)]);
  });
  forgetOwnText(ownTextId(id));
  return row?.figures ? (JSON.parse(row.figures) as OwnFigures).folder : null;
}
