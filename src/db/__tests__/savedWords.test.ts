import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import {
  countWords,
  countWordsByText,
  deleteWord,
  deleteWords,
  listSourceLabels,
  listWords,
  listWordsForText,
  saveWord,
  updateNote,
  type NewSavedWord,
} from '../savedWords';
import { createMemoryDriver } from '../testing/memoryDriver';

const SENTENCE = 'She gave it up after a week.';

function entry(overrides: Partial<NewSavedWord> = {}): NewSavedWord {
  return {
    surface: 'week',
    normalized: 'week',
    sentence: SENTENCE,
    spans: [[22, 26]],
    sourceType: 'text',
    sourceTextId: 'sample-text',
    ...overrides,
  };
}

describe('saved words repository', () => {
  let db: DbDriver;

  beforeEach(async () => {
    db = createMemoryDriver();
    await migrate(db);
  });

  it('saves a word with its sentence and reads it back', async () => {
    const { word, created } = await saveWord(db, entry(), 1000);
    expect(created).toBe(true);
    expect(word).toEqual({
      id: expect.any(Number),
      surface: 'week',
      normalized: 'week',
      sentence: SENTENCE,
      spans: [[22, 26]],
      sourceType: 'text',
      sourceTextId: 'sample-text',
      sourceLabel: null,
      note: null,
      createdAt: 1000,
    });
    expect(await listWords(db)).toEqual([word]);
  });

  it('keeps a discontinuous phrase as several spans', async () => {
    const { word } = await saveWord(
      db,
      entry({
        surface: 'gave … up',
        normalized: 'gave … up',
        spans: [
          [4, 8],
          [12, 14],
        ],
      }),
    );
    expect(word.spans).toEqual([
      [4, 8],
      [12, 14],
    ]);
    expect(word.spans.map(([s, e]) => word.sentence.slice(s, e))).toEqual(['gave', 'up']);
  });

  it('does not duplicate the same word in the same sentence', async () => {
    const first = await saveWord(db, entry({ note: 'hafta' }), 1000);
    const second = await saveWord(db, entry({ note: 'something else' }), 2000);
    expect(second.created).toBe(false);
    expect(second.word).toEqual(first.word);
    expect(await countWords(db)).toBe(1);
  });

  it('treats the same word in another sentence as a new entry', async () => {
    await saveWord(db, entry());
    const other = await saveWord(
      db,
      entry({ sentence: 'It took a week.', spans: [[10, 14]], sourceType: 'manual' }),
    );
    expect(other.created).toBe(true);
    expect(await countWords(db)).toBe(2);
  });

  it('lists newest first', async () => {
    await saveWord(db, entry({ surface: 'a', normalized: 'a', spans: [[20, 21]] }), 1000);
    await saveWord(db, entry({ surface: 'gave', normalized: 'gave', spans: [[4, 8]] }), 3000);
    await saveWord(db, entry(), 2000);
    expect((await listWords(db)).map((w) => w.normalized)).toEqual(['gave', 'week', 'a']);
  });

  it('lists the words of one text', async () => {
    await saveWord(db, entry());
    await saveWord(db, entry({ sentence: 'One week.', spans: [[4, 8]], sourceTextId: 'other' }));
    await saveWord(
      db,
      entry({
        sentence: 'A long week.',
        spans: [[7, 11]],
        sourceType: 'manual',
        sourceTextId: null,
      }),
    );
    const words = await listWordsForText(db, 'sample-text');
    expect(words.map((w) => w.sentence)).toEqual([SENTENCE]);
  });

  it('stores blank optional fields as null and trims the others', async () => {
    const { word } = await saveWord(
      db,
      entry({ sourceType: 'manual', sourceTextId: null, sourceLabel: '  ', note: ' hafta ' }),
    );
    expect(word.sourceLabel).toBeNull();
    expect(word.note).toBe('hafta');
  });

  it('lists distinct book names, most recently used first', async () => {
    const manual = { sourceType: 'manual' as const, sourceTextId: null };
    await saveWord(db, entry({ ...manual, sentence: 'One week.', sourceLabel: 'Old Book' }), 1);
    await saveWord(db, entry({ ...manual, sentence: 'Two weeks.', sourceLabel: 'New Book' }), 2);
    await saveWord(db, entry({ ...manual, sentence: 'A week.', sourceLabel: 'Old Book' }), 3);
    await saveWord(db, entry(), 4);
    expect(await listSourceLabels(db)).toEqual(['Old Book', 'New Book']);
  });

  it('rejects empty input', async () => {
    await expect(saveWord(db, entry({ surface: ' ' }))).rejects.toThrow();
    await expect(saveWord(db, entry({ sentence: '' }))).rejects.toThrow();
    await expect(saveWord(db, entry({ spans: [] }))).rejects.toThrow();
    expect(await countWords(db)).toBe(0);
  });

  it('deletes an entry', async () => {
    const { word } = await saveWord(db, entry());
    expect(await deleteWord(db, word.id)).toBe(true);
    expect(await deleteWord(db, word.id)).toBe(false);
    expect(await listWords(db)).toEqual([]);
  });

  it('deletes several entries at once and skips unknown ids', async () => {
    const a = await saveWord(db, entry({ sentence: 'One week.' }));
    const b = await saveWord(db, entry({ sentence: 'Two weeks.' }));
    const c = await saveWord(db, entry({ sentence: 'A week.' }));
    expect(await deleteWords(db, [a.word.id, c.word.id, 9999])).toBe(2);
    expect((await listWords(db)).map((w) => w.id)).toEqual([b.word.id]);
    expect(await deleteWords(db, [])).toBe(0);
  });

  it('sets, trims and clears a note', async () => {
    const { word } = await saveWord(db, entry());
    expect(await updateNote(db, word.id, '  hafta ')).toBe(true);
    expect((await listWords(db))[0].note).toBe('hafta');
    expect(await updateNote(db, word.id, '   ')).toBe(true);
    expect((await listWords(db))[0].note).toBeNull();
    expect(await updateNote(db, 9999, 'x')).toBe(false);
  });

  it('counts entries per in-app text', async () => {
    await saveWord(db, entry());
    await saveWord(db, entry({ sentence: 'One week.' }));
    await saveWord(db, entry({ sentence: 'Two weeks.', sourceTextId: 'other' }));
    await saveWord(db, entry({ sentence: 'A week.', sourceType: 'manual', sourceTextId: null }));
    expect(await countWordsByText(db)).toEqual({ 'sample-text': 2, other: 1 });
  });
});
