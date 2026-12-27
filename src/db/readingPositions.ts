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

/**
 * Notes that a text was opened now: its place stays, or is the start for a
 * text never opened before.
 */
export async function noteTextOpened(
  db: DbDriver,
  textId: string,
  now: number = Date.now(),
): Promise<void> {
  await db.run(
    `INSERT INTO reading_positions (text_id, paragraph, chunk, fraction, updated_at)
     VALUES (?, 0, 0, 0, ?)
     ON CONFLICT (text_id) DO UPDATE SET updated_at = excluded.updated_at`,
    [textId, now],
  );
}

/** Where a started text stands: how far it has been read, 0 to 1, and when it was last read. */
export interface ReadingPlace {
  fraction: number;
  updatedAt: number;
}

export async function listReadingPlaces(db: DbDriver): Promise<Record<string, ReadingPlace>> {
  const rows = await db.getAll<{ text_id: string; fraction: number; updated_at: number }>(
    'SELECT text_id, fraction, updated_at FROM reading_positions',
  );
  return Object.fromEntries(
    rows.map((row) => [row.text_id, { fraction: row.fraction, updatedAt: row.updated_at }]),
  );
}

/**
 * Forgets what was read: the place kept in every text and the "read" marks.
 * Saved words, bookmarks and quiz results stay.
 */
export async function clearReadingHistory(db: DbDriver): Promise<void> {
  await db.transaction(async () => {
    await db.run('DELETE FROM reading_positions');
    await db.run('DELETE FROM text_progress');
  });
}
