import type { PageText } from '@/capture/pageText';

import type { DbDriver } from './driver';

/** A page of the user's own book as the camera read it. It never leaves the device. */
export interface ScannedPage {
  id: number;
  /** Book name; empty when the user gave none. */
  label: string;
  page: PageText;
  createdAt: number;
}

interface Row {
  id: number;
  label: string;
  content: string;
  created_at: number;
}

function fromRow(row: Row): ScannedPage {
  return {
    id: row.id,
    label: row.label,
    page: JSON.parse(row.content) as PageText,
    createdAt: row.created_at,
  };
}

const clean = (label: string): string => label.replace(/\s+/g, ' ').trim();

export async function addScannedPage(
  db: DbDriver,
  page: PageText,
  label: string,
  now: number = Date.now(),
): Promise<number> {
  const result = await db.run(
    'INSERT INTO scanned_pages (label, content, created_at) VALUES (?, ?, ?)',
    [clean(label), JSON.stringify(page), now],
  );
  return result.lastInsertRowId;
}

/** Newest first. */
export async function listScannedPages(db: DbDriver): Promise<ScannedPage[]> {
  const rows = await db.getAll<Row>(
    'SELECT id, label, content, created_at FROM scanned_pages ORDER BY created_at DESC, id DESC',
  );
  return rows.map(fromRow);
}

export async function getScannedPage(db: DbDriver, id: number): Promise<ScannedPage | null> {
  const row = await db.getFirst<Row>(
    'SELECT id, label, content, created_at FROM scanned_pages WHERE id = ?',
    [id],
  );
  return row ? fromRow(row) : null;
}

export async function setScannedPageLabel(db: DbDriver, id: number, label: string): Promise<void> {
  await db.run('UPDATE scanned_pages SET label = ? WHERE id = ?', [clean(label), id]);
}

/** Removes the page only; the words saved from it stay. */
export async function deleteScannedPage(db: DbDriver, id: number): Promise<void> {
  await db.run('DELETE FROM scanned_pages WHERE id = ?', [id]);
}

/** The first words of a page, for a list row. */
export function pageExcerpt(page: PageText, length = 90): string {
  const text = page.flat().join(' ');
  return text.length <= length ? text : `${text.slice(0, length).trimEnd()}…`;
}
