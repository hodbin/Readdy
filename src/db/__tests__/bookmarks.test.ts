import { addBookmark, listBookmarks, removeBookmark, renameBookmark } from '../bookmarks';
import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

describe('bookmarks', () => {
  it('keeps several a text, numbered as they were put and listed as they stand', async () => {
    expect(await listBookmarks(db, 'a')).toEqual([]);
    const first = await addBookmark(db, 'a', { paragraph: 12, chunk: 5 }, 1000);
    const second = await addBookmark(db, 'a', { paragraph: 3, chunk: 0 }, 2000);
    await addBookmark(db, 'own-4', { paragraph: 1, chunk: 1 }, 3000);
    expect(first.number).toBe(1);
    expect(second.number).toBe(2);
    expect((await listBookmarks(db, 'a')).map((one) => [one.number, one.paragraph])).toEqual([
      [2, 3],
      [1, 12],
    ]);
    expect((await listBookmarks(db, 'own-4')).map((one) => one.number)).toEqual([1]);
  });

  it('names one, and an empty name gives the number back', async () => {
    const one = await addBookmark(db, 'a', { paragraph: 3, chunk: 0 });
    await renameBookmark(db, one.id, '  The trial  ');
    expect((await listBookmarks(db, 'a'))[0].name).toBe('The trial');
    await renameBookmark(db, one.id, ' ');
    expect((await listBookmarks(db, 'a'))[0].name).toBeNull();
  });

  it('removes one only, and does not give its number away while a higher one stands', async () => {
    const first = await addBookmark(db, 'a', { paragraph: 3, chunk: 0 });
    await addBookmark(db, 'a', { paragraph: 4, chunk: 0 });
    await removeBookmark(db, first.id);
    expect((await listBookmarks(db, 'a')).map((one) => one.number)).toEqual([2]);
    expect((await addBookmark(db, 'a', { paragraph: 9, chunk: 0 })).number).toBe(3);
  });
});
