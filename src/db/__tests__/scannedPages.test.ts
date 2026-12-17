import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import {
  addScannedPage,
  deleteScannedPage,
  getScannedPage,
  listScannedPages,
  pageExcerpt,
  setScannedPageLabel,
} from '../scannedPages';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

const PAGE = [['She gave it up.', 'Nobody asked why.'], ['The rain went on.']];

describe('scanned pages', () => {
  it('stores a page with its paragraphs and sentences', async () => {
    const id = await addScannedPage(db, PAGE, '  The  Long Road ', 1000);
    expect(await getScannedPage(db, id)).toEqual({
      id,
      label: 'The Long Road',
      page: PAGE,
      createdAt: 1000,
    });
  });

  it('lists the newest page first', async () => {
    const first = await addScannedPage(db, PAGE, 'A', 1000);
    const second = await addScannedPage(db, [['Later.']], 'B', 2000);
    expect((await listScannedPages(db)).map((page) => page.id)).toEqual([second, first]);
  });

  it('renames and deletes a page', async () => {
    const id = await addScannedPage(db, PAGE, '', 1000);
    await setScannedPageLabel(db, id, 'Dune');
    expect((await getScannedPage(db, id))?.label).toBe('Dune');
    await deleteScannedPage(db, id);
    expect(await getScannedPage(db, id)).toBeNull();
    expect(await listScannedPages(db)).toEqual([]);
  });

  it('returns null for an unknown page', async () => {
    expect(await getScannedPage(db, 42)).toBeNull();
  });

  it('cuts a long page down for a list row', () => {
    expect(pageExcerpt(PAGE, 20)).toBe('She gave it up. Nobo…');
    expect(pageExcerpt([['Short.']])).toBe('Short.');
  });
});
