import type { DbDriver } from '../driver';
import { migrate, MIGRATIONS } from '../migrations';
import {
  addOwnText,
  deleteOwnText,
  getOwnText,
  listOwnTexts,
  ownTextId,
  parseOwnTextId,
  toReadingText,
} from '../ownTexts';
import { listWordsForText, saveWord } from '../savedWords';
import { createMemoryDriver } from '../testing/memoryDriver';
import { isTextRead, setTextRead } from '../textProgress';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

const PARAGRAPHS = [['She gave it up.', 'Nobody asked why.'], ['The rain went on.']];

describe('own texts', () => {
  it('stores a text and counts its words', async () => {
    const id = await addOwnText(
      db,
      { title: '  My  story ', origin: 'paste', paragraphs: PARAGRAPHS },
      1000,
    );
    expect(await getOwnText(db, id)).toEqual({
      id,
      title: 'My story',
      origin: 'paste',
      wordCount: 11,
      createdAt: 1000,
      paragraphs: PARAGRAPHS,
    });
    expect(await getOwnText(db, id + 1)).toBeNull();
  });

  it('refuses a text without a title or without sentences', async () => {
    await expect(
      addOwnText(db, { title: ' ', origin: 'txt', paragraphs: PARAGRAPHS }),
    ).rejects.toThrow();
    await expect(
      addOwnText(db, { title: 'Empty', origin: 'txt', paragraphs: [] }),
    ).rejects.toThrow();
  });

  it('lists the newest first, without the content', async () => {
    await addOwnText(db, { title: 'Old', origin: 'txt', paragraphs: PARAGRAPHS }, 1000);
    await addOwnText(db, { title: 'New', origin: 'epub', paragraphs: PARAGRAPHS }, 2000);
    const list = await listOwnTexts(db);
    expect(list.map((text) => text.title)).toEqual(['New', 'Old']);
    expect(list[0]).not.toHaveProperty('paragraphs');
  });

  it('deletes a text and its read mark, keeps its words and never reuses the id', async () => {
    const id = await addOwnText(db, { title: 'Gone', origin: 'paste', paragraphs: PARAGRAPHS });
    const textId = ownTextId(id);
    await setTextRead(db, textId, true);
    await saveWord(db, {
      surface: 'gave up',
      normalized: 'gave up',
      sentence: 'She gave it up.',
      spans: [
        [4, 8],
        [12, 14],
      ],
      sourceType: 'text',
      sourceTextId: textId,
      sourceLabel: 'Gone',
    });
    await deleteOwnText(db, id);
    expect(await getOwnText(db, id)).toBeNull();
    expect(await isTextRead(db, textId)).toBe(false);
    expect(await listWordsForText(db, textId)).toHaveLength(1);
    const next = await addOwnText(db, { title: 'Next', origin: 'paste', paragraphs: PARAGRAPHS });
    expect(next).toBeGreaterThan(id);
  });

  it('keeps texts and never reuses an id when the table is rebuilt for new kinds of file', async () => {
    const old = createMemoryDriver();
    await migrate(
      old,
      MIGRATIONS.filter((migration) => migration.version <= 6),
    );
    const insert =
      "INSERT INTO own_texts (title, origin, content, word_count, created_at) VALUES (?, 'epub', '[[\"A.\"]]', 1, 5)";
    await old.run(insert, ['Kept']);
    const { lastInsertRowId: gone } = await old.run(insert, ['Deleted']);
    await old.run('DELETE FROM own_texts WHERE id = ?', [gone]);
    await migrate(old);
    expect((await listOwnTexts(old)).map((text) => text.title)).toEqual(['Kept']);
    const next = await addOwnText(old, { title: 'Pdf', origin: 'pdf', paragraphs: PARAGRAPHS });
    expect(next).toBeGreaterThan(gone);
  });

  it('tells own text ids from in-app ones', () => {
    expect(parseOwnTextId(ownTextId(12))).toBe(12);
    expect(parseOwnTextId('own-0')).toBeNull();
    expect(parseOwnTextId('own-the-road')).toBeNull();
    expect(parseOwnTextId('the-slowest-drop')).toBeNull();
    expect(parseOwnTextId(undefined)).toBeNull();
  });

  it('gives the reader a text without level or explanations', async () => {
    const id = await addOwnText(db, { title: 'Mine', origin: 'paste', paragraphs: PARAGRAPHS });
    const text = await getOwnText(db, id);
    expect(toReadingText(text!)).toEqual({
      id: `own-${id}`,
      title: 'Mine',
      status: 'reviewed',
      paragraphs: PARAGRAPHS,
    });
  });
});
