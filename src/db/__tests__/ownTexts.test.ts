import type { DbDriver } from '../driver';
import { migrate, MIGRATIONS } from '../migrations';
import {
  addOwnBook,
  addOwnText,
  deleteOwnBook,
  deleteOwnText,
  getOwnBook,
  getOwnText,
  listOwnBooks,
  listOwnTexts,
  nextOwnChapter,
  ownBookOf,
  ownTextId,
  parseOwnTextId,
  loadOwnExplanations,
  toReadingText,
  type OwnFigures,
} from '../ownTexts';
import { buildAnnotatedText, readAnnotatedText } from '@/content/annotated';
import { explainEntry } from '@/content/meaning';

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
      explained: false,
      bookId: null,
      paragraphs: PARAGRAPHS,
      explanations: null,
      figures: null,
      kinds: null,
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

  it('keeps explanations and lets a saved word find them', async () => {
    const draft = `
## title
= Hikâyem
My | function | benim
story | noun | hikâye | story: hikâye

## 0.0
= Onu bıraktı.
She | function | o (kadın)
gave | verb | (gave up: bıraktı) | give: vermek
it | function | onu
up | function | (gave up: bıraktı)
+ phrasal-verb | gave … up | give up | bırakmak
`;
    const built = buildAnnotatedText('My story', [['She gave it up.']], draft, 'tr');
    expect(built.problems).toEqual([]);
    const read = readAnnotatedText(built.json, 'tr');
    if (!read.ok) throw new Error(read.problem);
    const id = await addOwnText(db, { ...read.text, origin: 'annotated' });
    expect((await listOwnTexts(db))[0].explained).toBe(true);

    const own = await getOwnText(db, id);
    const text = toReadingText(own!);
    expect(text.glossary?.[0][0].translation).toBe('Onu bıraktı.');
    expect(text.titleGloss?.words[1].meaning).toBe('hikâye');

    const entry = {
      sentence: 'She gave it up.',
      spans: [
        [4, 8],
        [12, 14],
      ] as [number, number][],
    };
    const saved = { ...entry, sourceTextId: ownTextId(id) };
    // Nothing was saved from the text yet, so it is not read at the start.
    await loadOwnExplanations(db);
    expect(explainEntry(saved)).toBeNull();
    await saveWord(db, {
      surface: 'gave up',
      normalized: 'gave up',
      ...entry,
      sourceType: 'text',
      sourceTextId: ownTextId(id),
    });
    await loadOwnExplanations(db);
    expect(explainEntry(saved)).toMatchObject({ headword: 'give up', meaning: 'bırakmak' });
    await deleteOwnText(db, id);
    expect(explainEntry(saved)).toBeNull();
  });

  it('keeps what each paragraph is, unless the letters do not fit the paragraphs', async () => {
    const paragraphs = [['A Heading'], ['Some text.']];
    const id = await addOwnText(db, { title: 'Paper', origin: 'pdf', paragraphs, kinds: 'hp' });
    expect((await getOwnText(db, id))?.kinds).toBe('hp');
    const odd = await addOwnText(db, { title: 'Odd', origin: 'pdf', paragraphs, kinds: 'hpp' });
    expect((await getOwnText(db, odd))?.kinds).toBeNull();
  });

  it('keeps the figures of a text and names their folder when the text is deleted', async () => {
    const figures = {
      folder: 'f1',
      figures: [{ paragraph: 1, page: 2, box: [0.1, 0.2, 0.9, 0.5], aspect: 2 }],
    } satisfies OwnFigures;
    const id = await addOwnText(db, {
      title: 'Paper',
      origin: 'pdf',
      paragraphs: [['One.'], ['Two.']],
      figures,
    });
    expect((await getOwnText(db, id))?.figures).toEqual(figures);
    expect(await deleteOwnText(db, id)).toBe('f1');
    const plain = await addOwnText(db, { title: 'Plain', origin: 'paste', paragraphs: [['One.']] });
    expect((await getOwnText(db, plain))?.figures).toBeNull();
    expect(await deleteOwnText(db, plain)).toBeNull();
  });
});

describe('own books', () => {
  const chapter = (book: number, order: number, title: string) =>
    addOwnText(db, { title, origin: 'epub', paragraphs: PARAGRAPHS, book: { id: book, order } });

  it('keeps the chapters of a book in their order', async () => {
    const book = await addOwnBook(
      db,
      { title: ' A  Book ', author: 'A. Writer', cover: 'c.jpg' },
      500,
    );
    const second = await chapter(book, 1, 'Two');
    const first = await chapter(book, 0, 'One');
    const alone = await addOwnText(db, { title: 'Alone', origin: 'paste', paragraphs: PARAGRAPHS });

    expect(await listOwnBooks(db)).toEqual([
      {
        id: book,
        title: 'A Book',
        createdAt: 500,
        chapters: 2,
        wordCount: 22,
        author: 'A. Writer',
        cover: 'c.jpg',
      },
    ]);
    const found = await getOwnBook(db, book);
    expect(found?.title).toBe('A Book');
    expect(found?.chapters.map((one) => one.title)).toEqual(['One', 'Two']);
    expect(found?.chapters[0].bookId).toBe(book);
    expect((await getOwnText(db, alone))?.bookId).toBeNull();

    expect(await nextOwnChapter(db, first)).toEqual({ id: second, title: 'Two' });
    expect(await nextOwnChapter(db, second)).toBeNull();
    expect(await nextOwnChapter(db, alone)).toBeNull();
    expect(await ownBookOf(db, first)).toEqual({ id: book, title: 'A Book' });
    expect(await ownBookOf(db, alone)).toBeNull();
    expect(await getOwnBook(db, book + 1)).toBeNull();
  });

  it('deletes a book with its chapters and their marks, not the words', async () => {
    const book = await addOwnBook(db, { title: 'A Book' });
    const first = await chapter(book, 0, 'One');
    await chapter(book, 1, 'Two');
    const alone = await addOwnText(db, { title: 'Alone', origin: 'paste', paragraphs: PARAGRAPHS });
    await setTextRead(db, ownTextId(first), true);
    await saveWord(db, {
      surface: 'gave',
      normalized: 'gave',
      sentence: 'She gave it up.',
      spans: [[4, 8]],
      sourceType: 'text',
      sourceTextId: ownTextId(first),
    });

    expect(await deleteOwnBook(db, book)).toEqual({ folders: [], cover: null });
    expect(await listOwnBooks(db)).toEqual([]);
    expect((await listOwnTexts(db)).map((one) => one.id)).toEqual([alone]);
    expect(await isTextRead(db, ownTextId(first))).toBe(false);
    expect(await listWordsForText(db, ownTextId(first))).toHaveLength(1);
  });
});
