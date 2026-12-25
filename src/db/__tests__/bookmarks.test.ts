import { getBookmark, removeBookmark, setBookmark } from '../bookmarks';
import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

describe('bookmarks', () => {
  it('has none for a text until one is put', async () => {
    expect(await getBookmark(db, 'the-selfish-giant')).toBeNull();
    await setBookmark(db, 'the-selfish-giant', { paragraph: 7, chunk: 2 });
    expect(await getBookmark(db, 'the-selfish-giant')).toEqual({ paragraph: 7, chunk: 2 });
  });

  it('keeps one a text: putting it again moves it', async () => {
    await setBookmark(db, 'a', { paragraph: 3, chunk: 0 }, 1000);
    await setBookmark(db, 'a', { paragraph: 12, chunk: 5 }, 2000);
    await setBookmark(db, 'own-4', { paragraph: 1, chunk: 1 }, 3000);
    expect(await getBookmark(db, 'a')).toEqual({ paragraph: 12, chunk: 5 });
    expect(await getBookmark(db, 'own-4')).toEqual({ paragraph: 1, chunk: 1 });
  });

  it('removes the bookmark of one text only', async () => {
    await setBookmark(db, 'a', { paragraph: 3, chunk: 0 });
    await setBookmark(db, 'b', { paragraph: 4, chunk: 0 });
    await removeBookmark(db, 'a');
    expect(await getBookmark(db, 'a')).toBeNull();
    expect(await getBookmark(db, 'b')).toEqual({ paragraph: 4, chunk: 0 });
  });
});
