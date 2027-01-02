import { parseMarkColor, type Highlight, type MarkColor } from '@/reader/highlights';

import type { DbDriver } from './driver';

interface Row {
  id: number;
  paragraph: number;
  sentence: number;
  from_word: number;
  to_word: number;
  color: string;
  note: string | null;
}

/** The highlights of a text, in the order they stand in it. They stay on the device. */
export async function listHighlights(db: DbDriver, textId: string): Promise<Highlight[]> {
  const rows = await db.getAll<Row>(
    `SELECT id, paragraph, sentence, from_word, to_word, color, note FROM highlights
     WHERE text_id = ? ORDER BY paragraph, sentence, from_word, id`,
    [textId],
  );
  return rows.map((row) => ({
    id: row.id,
    paragraph: row.paragraph,
    sentence: row.sentence,
    from: row.from_word,
    to: row.to_word,
    color: parseMarkColor(row.color),
    note: row.note,
  }));
}

/** Puts a highlight in and takes out those it replaces, in one go. */
export async function addHighlight(
  db: DbDriver,
  textId: string,
  mark: Omit<Highlight, 'id'>,
  replaces: number[] = [],
  now: number = Date.now(),
): Promise<Highlight> {
  let id = 0;
  await db.transaction(async () => {
    for (const old of replaces) await db.run('DELETE FROM highlights WHERE id = ?', [old]);
    const result = await db.run(
      `INSERT INTO highlights (text_id, paragraph, sentence, from_word, to_word, color, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [textId, mark.paragraph, mark.sentence, mark.from, mark.to, mark.color, mark.note, now],
    );
    id = result.lastInsertRowId;
  });
  return { ...mark, id };
}

export async function setHighlightColor(db: DbDriver, id: number, color: MarkColor): Promise<void> {
  await db.run('UPDATE highlights SET color = ? WHERE id = ?', [color, id]);
}

/** Writes the user's note on a highlight; an empty note takes it away. */
export async function setHighlightNote(db: DbDriver, id: number, note: string): Promise<void> {
  const trimmed = note.trim();
  await db.run('UPDATE highlights SET note = ? WHERE id = ?', [
    trimmed === '' ? null : trimmed,
    id,
  ]);
}

export async function removeHighlight(db: DbDriver, id: number): Promise<void> {
  await db.run('DELETE FROM highlights WHERE id = ?', [id]);
}
