import type { DbDriver } from './driver';

/** A place in a text the user marked by hand: a block of the reader and a chunk of it. */
export interface Bookmark {
  paragraph: number;
  chunk: number;
}

/** The bookmark of a text; a text has one at most. */
export async function getBookmark(db: DbDriver, textId: string): Promise<Bookmark | null> {
  return db.getFirst<Bookmark>('SELECT paragraph, chunk FROM bookmarks WHERE text_id = ?', [
    textId,
  ]);
}

/** Puts the bookmark of a text at a place; an earlier one moves there. */
export async function setBookmark(
  db: DbDriver,
  textId: string,
  place: Bookmark,
  now: number = Date.now(),
): Promise<void> {
  await db.run(
    `INSERT INTO bookmarks (text_id, paragraph, chunk, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (text_id) DO UPDATE SET
       paragraph = excluded.paragraph, chunk = excluded.chunk,
       created_at = excluded.created_at`,
    [textId, Math.trunc(place.paragraph), Math.trunc(place.chunk), now],
  );
}

export async function removeBookmark(db: DbDriver, textId: string): Promise<void> {
  await db.run('DELETE FROM bookmarks WHERE text_id = ?', [textId]);
}
