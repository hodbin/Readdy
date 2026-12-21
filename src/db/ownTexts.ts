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
}

const SUMMARY = 'id, title, origin, word_count, created_at, explanations IS NOT NULL AS explained';

function fromRow(row: Row): OwnTextSummary {
  return {
    id: row.id,
    title: row.title,
    origin: row.origin,
    wordCount: row.word_count,
    createdAt: row.created_at,
    explained: row.explained === 1,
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
  },
  now: number = Date.now(),
): Promise<number> {
  const title = clean(input.title);
  if (!title) throw new Error('An own text needs a title');
  if (input.paragraphs.length === 0) throw new Error('An own text needs at least one sentence');
  const result = await db.run(
    `INSERT INTO own_texts (title, origin, content, word_count, created_at, explanations, figures, kinds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title,
      input.origin,
      JSON.stringify(input.paragraphs),
      countWords(input.paragraphs),
      now,
      input.explanations ? JSON.stringify(input.explanations) : null,
      input.figures && input.figures.figures.length > 0 ? JSON.stringify(input.figures) : null,
      input.kinds && input.kinds.length === input.paragraphs.length ? input.kinds : null,
    ],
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
  const row = await db.getFirst<FullRow>(
    `SELECT ${SUMMARY}, content, explanations, figures, kinds FROM own_texts WHERE id = ?`,
    [id],
  );
  return row ? fromFullRow(row) : null;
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
