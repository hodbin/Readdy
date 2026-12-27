import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import { addOwnText, deleteOwnText, ownTextId } from '../ownTexts';
import {
  clearReadingHistory,
  getReadingPosition,
  listReadingPlaces,
  noteTextOpened,
  setReadingPosition,
} from '../readingPositions';
import { listReadTextIds, setTextRead } from '../textProgress';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

describe('reading positions', () => {
  it('keeps the last place of each text', async () => {
    expect(await getReadingPosition(db, 'a-text')).toBeNull();
    await setReadingPosition(db, 'a-text', { paragraph: 3, chunk: 12, fraction: 0.25 });
    await setReadingPosition(db, 'a-text', { paragraph: 7, chunk: 0, fraction: 1.4 }, 500);
    await setReadingPosition(db, 'b-text', { paragraph: 1, chunk: 0, fraction: 0 }, 900);
    expect(await getReadingPosition(db, 'a-text')).toEqual({ paragraph: 7, chunk: 0, fraction: 1 });
    expect(await listReadingPlaces(db)).toEqual({
      'a-text': { fraction: 1, updatedAt: 500 },
      'b-text': { fraction: 0, updatedAt: 900 },
    });
  });

  it('notes an opening without moving the place', async () => {
    await noteTextOpened(db, 'new-text', 100);
    expect(await getReadingPosition(db, 'new-text')).toEqual({
      paragraph: 0,
      chunk: 0,
      fraction: 0,
    });
    await setReadingPosition(db, 'a-text', { paragraph: 3, chunk: 12, fraction: 0.25 }, 200);
    await noteTextOpened(db, 'a-text', 300);
    expect(await getReadingPosition(db, 'a-text')).toEqual({
      paragraph: 3,
      chunk: 12,
      fraction: 0.25,
    });
    expect((await listReadingPlaces(db))['a-text'].updatedAt).toBe(300);
  });

  it('goes with a deleted own text', async () => {
    const id = await addOwnText(db, { title: 'Mine', origin: 'paste', paragraphs: [['One.']] });
    await setReadingPosition(db, ownTextId(id), { paragraph: 1, chunk: 0, fraction: 0.5 });
    await deleteOwnText(db, id);
    expect(await getReadingPosition(db, ownTextId(id))).toBeNull();
  });

  it('forgets the places and the read marks together', async () => {
    await setReadingPosition(db, 'a', { paragraph: 3, chunk: 1, fraction: 0.4 });
    await setTextRead(db, 'b', true);
    await clearReadingHistory(db);
    expect(await listReadingPlaces(db)).toEqual({});
    expect((await listReadTextIds(db)).size).toBe(0);
  });
});
