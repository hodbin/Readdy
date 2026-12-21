import type { DbDriver } from './driver';

/** Where the user stopped reading a text. */
export interface ReadingPosition {
  /** Block of the reader (0 is the title) and the chunk of it at the top of the screen. */
  paragraph: number;
  chunk: number;
  /** How far into the text that is, 0 to 1: for lists. */
  fraction: number;
}

export async function getReadingPosition(
  db: DbDriver,
  textId: string,
): Promise<ReadingPosition | null> {
  return db.getFirst<ReadingPosition>(
    'SELECT paragraph, chunk, fraction FROM reading_positions WHERE text_id = ?',
    [textId],
  );
}

export async function setReadingPosition(
  db: DbDriver,
  textId: string,
  position: ReadingPosition,
  now: number = Date.now(),
): Promise<void> {
  const fraction = Math.min(1, Math.max(0, position.fraction));
  await db.run(
    `INSERT INTO reading_positions (text_id, paragraph, chunk, fraction, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (text_id) DO UPDATE SET
       paragraph = excluded.paragraph, chunk = excluded.chunk,
       fraction = excluded.fraction, updated_at = excluded.updated_at`,
    [textId, Math.trunc(position.paragraph), Math.trunc(position.chunk), fraction, now],
  );
}

/** How far each started text has been read, 0 to 1, by text id. */
export async function listReadingFractions(db: DbDriver): Promise<Record<string, number>> {
  const rows = await db.getAll<{ text_id: string; fraction: number }>(
    'SELECT text_id, fraction FROM reading_positions',
  );
  return Object.fromEntries(rows.map((row) => [row.text_id, row.fraction]));
}
