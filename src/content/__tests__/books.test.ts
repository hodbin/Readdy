import { ALL_TEXTS, visibleTextsByLevel } from '../index';
import {
  ALL_BOOKS,
  chaptersOf,
  nextChapter,
  validateBooks,
  visibleBooks,
  type Book,
} from '../books';
import type { ReadingText } from '../types';

const chapter = (id: string, extra: Partial<ReadingText> = {}): ReadingText => ({
  id,
  title: id,
  level: 'C1',
  status: 'draft',
  genre: 'story',
  book: 'a-book',
  paragraphs: [['One sentence.']],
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
  it('the books of the app fit its texts', () => {
    expect(validateBooks(ALL_BOOKS, ALL_TEXTS)).toEqual([]);
  });

  it('names what does not fit', () => {
    const texts = [
      chapter('one', { quiz: [{ kind: 'true-false', statement: 'x', answer: true }] }),
      chapter('three'),
      chapter('four', { book: 'another' }),
    ];
    expect(validateBooks([book], texts)).toEqual([
      'book a-book: chapter one must not have a quiz',
      'book a-book: no text two',
      'text three: not among the chapters of a-book',
      'text four: no book another',
    ]);
  });

  it('lists chapters in the order of the book and leaves them out of the texts', () => {
    const texts = [chapter('two'), chapter('one'), chapter('loose', { book: undefined })];
    expect(chaptersOf(book, true, texts).map((text) => text.id)).toEqual(['one', 'two']);
    expect(nextChapter(texts[1], true, [book], texts)?.id).toBe('two');
    expect(nextChapter(texts[0], true, [book], texts)).toBeNull();
    expect(nextChapter(texts[2], true, [book], texts)).toBeNull();
    expect(visibleTextsByLevel(true, texts)[0].texts.map((text) => text.id)).toEqual(['loose']);
  });

  it('shows a book only when one of its chapters shows', () => {
    const texts = [chapter('one'), chapter('two')];
    expect(visibleBooks(true, [book], texts)).toHaveLength(1);
    expect(visibleBooks(false, [book], texts)).toHaveLength(0);
  });
});
