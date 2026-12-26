import { BOOK_WORDS } from '../../../content/books/words';
import {
  chapterList,
  readChapterFiles,
  readChapterGlossary,
  readChapters,
} from '../../../scripts/chapterFiles';
import {
  ALL_BOOKS,
  chaptersOf,
  nextChapter,
  validateBooks,
  visibleBooks,
  type Book,
} from '../books';
import { ALL_CHAPTERS, chapterUrls, findChapter, toChapter, type ChapterInfo } from '../chapters';
import { ALL_TEXTS, EXPLANATION_LANGUAGE } from '../index';
import { knownUnits, peekByForm, summariseBooks, type BookWords } from '../lexicon';

const chapter = (id: string, extra: Partial<ChapterInfo> = {}): ChapterInfo => ({
  id,
  title: id,
  level: 'C1',
  status: 'draft',
  book: 'a-book',
  words: 2,
  ...extra,
});
const book: Book = {
  id: 'a-book',
  title: 'A Book',
  author: 'An Author',
  year: 1900,
  level: 'C1',
  chapters: ['one', 'two'],
};

describe('books', () => {
  it('the books of the app fit their chapters', () => {
    expect(validateBooks(ALL_BOOKS, ALL_CHAPTERS)).toEqual([]);
  });

  it('the list of chapters is up to date (npm run book-index)', () => {
    expect(ALL_CHAPTERS).toEqual(chapterList());
  });

  it('what the books add to the word store is up to date (npm run book-index)', () => {
    for (const [language, words] of Object.entries(BOOK_WORDS)) {
      expect(words).toEqual(summariseBooks(readChapters(language)));
    }
  });

  it('a word only a book holds is known to the store, after what the texts say', () => {
    const { words, forms, units } = BOOK_WORDS.tr as BookWords;
    expect(words.length).toBeGreaterThan(1000);
    const [word, meaning] = words[0];
    expect(peekByForm(word)[0]).toMatchObject({ word, meaning });
    const [form, lemma] = Object.entries(forms)[0];
    expect(peekByForm(form)[0].word.toLowerCase()).toBe(lemma);
    const [kind, base, unitWords, unitMeaning] = units[0];
    expect(knownUnits(unitWords.split(' '))).toContainEqual(
      expect.objectContaining({ kind, base, meaning: unitMeaning }),
    );
    expect(summariseBooks([])).toEqual({ words: [], forms: {}, units: [] });
  });

  it('no chapter is carried in the app itself', () => {
    const carried = new Set(ALL_TEXTS.map((text) => text.id));
    expect(ALL_CHAPTERS.filter((info) => carried.has(info.id))).toEqual([]);
    expect(ALL_TEXTS.filter((text) => text.book !== undefined)).toEqual([]);
  });

  it('every chapter file is a story without a quiz and passes the checks of a fetched chapter', () => {
    for (const text of readChapterFiles()) {
      // The owner, 2026-12-25: books come without questions.
      expect([text.id, text.quiz]).toEqual([text.id, undefined]);
      expect([text.id, text.genre]).toEqual([text.id, 'story']);
      const fetched = toChapter(findChapter(text.id)!, {
        text,
        glossary: readChapterGlossary(text.id, EXPLANATION_LANGUAGE),
      });
      expect([text.id, fetched?.glossary?.length]).toEqual([text.id, text.paragraphs.length]);
    }
  });

  it('refuses fetched files that are not the chapter asked for', () => {
    const [text] = readChapterFiles();
    const info = findChapter(text.id)!;
    const glossary = readChapterGlossary(text.id, EXPLANATION_LANGUAGE);
    expect(toChapter(info, { text: 'Not found', glossary })).toBeNull();
    expect(toChapter(info, { text, glossary: { id: 'another' } })).toBeNull();
    expect(toChapter({ ...info, id: 'another' }, { text, glossary })).toBeNull();
    expect(toChapter(info, { text: { ...text, analysis: undefined }, glossary })).toBeNull();
  });

  it('names the two files of a chapter', () => {
    expect(chapterUrls('https://example.org/content', 'one', 'tr')).toEqual([
      'https://example.org/content/texts/one.json',
      'https://example.org/content/glossary/tr/one.json',
    ]);
  });

  it('names what does not fit', () => {
    const chapters = [
      chapter('one', { level: 'B2' }),
      chapter('three'),
      chapter('four', { book: 'another' }),
    ];
    expect(validateBooks([book], chapters)).toEqual([
      'book a-book: text one has another level',
      'book a-book: no text two',
      'text three: not among the chapters of a-book',
      'text four: no book another',
    ]);
  });

  it('lists chapters in the order of the book', () => {
    const chapters = [chapter('two'), chapter('one')];
    expect(chaptersOf(book, true, chapters).map((info) => info.id)).toEqual(['one', 'two']);
    expect(nextChapter(chapters[1], true, [book], chapters)?.id).toBe('two');
    expect(nextChapter(chapters[0], true, [book], chapters)).toBeNull();
    expect(nextChapter({ id: 'loose' }, true, [book], chapters)).toBeNull();
  });

  it('shows a book only when one of its chapters shows', () => {
    const chapters = [chapter('one'), chapter('two')];
    expect(visibleBooks(true, [book], chapters)).toHaveLength(1);
    expect(visibleBooks(false, [book], chapters)).toHaveLength(0);
  });
});
