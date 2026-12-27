import type { DbDriver } from './driver';

/** A place in a text: a block of the reader and a chunk of it. */
export interface Place {
  paragraph: number;
  chunk: number;
}

/**
 * A place in a text the user marked by hand. A text may have several; each
 * has a number of its own within the text ("bookmark 3") and, if the user
 * gave one, a name.
 */
export interface Bookmark extends Place {
  id: number;
  number: number;
  name: string | null;
}

/** The bookmarks of a text, in the order they stand in it. */
export async function listBookmarks(db: DbDriver, textId: string): Promise<Bookmark[]> {
  return db.getAll<Bookmark>(
    `SELECT id, number, name, paragraph, chunk FROM bookmark_list
     WHERE text_id = ? ORDER BY paragraph, chunk, id`,
    [textId],
  );
}

/** Puts a new bookmark at a place; its number is one more than the highest of the text. */
export async function addBookmark(
  db: DbDriver,
  textId: string,
  place: Place,
  now: number = Date.now(),
): Promise<Bookmark> {
  const last = await db.getFirst<{ highest: number | null }>(
    'SELECT MAX(number) AS highest FROM bookmark_list WHERE text_id = ?',
    [textId],
  );
  const number = (last?.highest ?? 0) + 1;
  const paragraph = Math.trunc(place.paragraph);
  const chunk = Math.trunc(place.chunk);
  const result = await db.run(
    `INSERT INTO bookmark_list (text_id, number, paragraph, chunk, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [textId, number, paragraph, chunk, now],
  );
  return { id: result.lastInsertRowId, number, name: null, paragraph, chunk };
}

/** Names a bookmark; an empty name gives it back its number. */
export async function renameBookmark(db: DbDriver, id: number, name: string): Promise<void> {
  const trimmed = name.trim();
  await db.run('UPDATE bookmark_list SET name = ? WHERE id = ?', [
    trimmed === '' ? null : trimmed,
    id,
  ]);
}

export async function removeBookmark(db: DbDriver, id: number): Promise<void> {
  await db.run('DELETE FROM bookmark_list WHERE id = ?', [id]);
}
