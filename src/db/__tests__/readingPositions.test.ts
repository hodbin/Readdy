import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import { addOwnText, deleteOwnText, ownTextId } from '../ownTexts';
import { getReadingPosition, listReadingFractions, setReadingPosition } from '../readingPositions';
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
    await setReadingPosition(db, 'a-text', { paragraph: 7, chunk: 0, fraction: 1.4 });
    await setReadingPosition(db, 'b-text', { paragraph: 1, chunk: 0, fraction: 0 });
    expect(await getReadingPosition(db, 'a-text')).toEqual({ paragraph: 7, chunk: 0, fraction: 1 });
    expect(await listReadingFractions(db)).toEqual({ 'a-text': 1, 'b-text': 0 });
  });

  it('goes with a deleted own text', async () => {
    const id = await addOwnText(db, { title: 'Mine', origin: 'paste', paragraphs: [['One.']] });
    await setReadingPosition(db, ownTextId(id), { paragraph: 1, chunk: 0, fraction: 0.5 });
    await deleteOwnText(db, id);
    expect(await getReadingPosition(db, ownTextId(id))).toBeNull();
  });
});
