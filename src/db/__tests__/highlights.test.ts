import type { DbDriver } from '../driver';
import {
  addHighlight,
  listHighlights,
  removeHighlight,
  setHighlightColor,
  setHighlightNote,
} from '../highlights';
import { migrate } from '../migrations';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

const mark = (paragraph: number, from: number, to: number) =>
  ({ paragraph, sentence: 0, from, to, color: 'yellow', note: null }) as const;

describe('highlights', () => {
  it('keeps them by text, in the order they stand', async () => {
    await addHighlight(db, 'a', mark(4, 2, 5));
    await addHighlight(db, 'a', mark(1, 0, 1));
    await addHighlight(db, 'own-2', mark(1, 0, 0));
    expect((await listHighlights(db, 'a')).map((one) => [one.paragraph, one.from, one.to])).toEqual(
      [
        [1, 0, 1],
        [4, 2, 5],
      ],
    );
    expect(await listHighlights(db, 'own-2')).toHaveLength(1);
  });

  it('replaces the ones a new stroke covers', async () => {
    const first = await addHighlight(db, 'a', mark(1, 0, 1));
    const second = await addHighlight(db, 'a', mark(1, 3, 4));
    await addHighlight(db, 'a', { ...mark(1, 0, 4), color: 'pink' }, [first.id, second.id]);
    const all = await listHighlights(db, 'a');
    expect(all.map((one) => [one.from, one.to, one.color])).toEqual([[0, 4, 'pink']]);
  });

  it('changes the colour and the note, and removes one', async () => {
    const one = await addHighlight(db, 'a', mark(1, 0, 1));
    await setHighlightColor(db, one.id, 'blue');
    await setHighlightNote(db, one.id, '  the turning point ');
    expect(await listHighlights(db, 'a')).toMatchObject([
      { color: 'blue', note: 'the turning point' },
    ]);
    await setHighlightNote(db, one.id, '  ');
    expect((await listHighlights(db, 'a'))[0].note).toBeNull();
    await removeHighlight(db, one.id);
    expect(await listHighlights(db, 'a')).toEqual([]);
  });
});
