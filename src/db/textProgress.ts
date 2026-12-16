import type { DbDriver } from './driver';

/** Ids of the in-app texts the user has marked as read. */
export async function listReadTextIds(db: DbDriver): Promise<Set<string>> {
  const rows = await db.getAll<{ text_id: string }>('SELECT text_id FROM text_progress');
  return new Set(rows.map((row) => row.text_id));
}

export async function isTextRead(db: DbDriver, textId: string): Promise<boolean> {
  const row = await db.getFirst<{ text_id: string }>(
    'SELECT text_id FROM text_progress WHERE text_id = ?',
    [textId],
  );
  return row !== null;
}

/** Marks a text as read or not read. Marking twice keeps the first date. */
export async function setTextRead(
  db: DbDriver,
  textId: string,
  read: boolean,
  now: number = Date.now(),
): Promise<void> {
  if (read) {
    await db.run(
      'INSERT INTO text_progress (text_id, read_at) VALUES (?, ?) ON CONFLICT (text_id) DO NOTHING',
      [textId, now],
    );
  } else {
    await db.run('DELETE FROM text_progress WHERE text_id = ?', [textId]);
  }
}
