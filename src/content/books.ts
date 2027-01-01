import { BOOK_FILES } from '../../content/books';
import { ALL_CHAPTERS, type ChapterInfo } from './chapters';
import { isVisible } from './index';
import { LEVELS, type Level } from './types';

/**
 * A book whose copyright has run out, kept in its author's words and read
 * chapter by chapter. A chapter is an ordinary text that names its book; the
 * app carries only its title and length (`ChapterInfo`) and fetches the rest.
 */
export interface Book {
  id: string;
  title: string;
  author: string;
  /** The year it was first published. */
  year: number;
  level: Level;
  /** The cover's picture, made for the book (`content/books/covers`); a book may lack one. */
  cover?: number;
  /** Two colours of the cover, for the light behind the home tab. */
  tones?: readonly string[];
  /** Text ids, in reading order. */
  chapters: string[];
}

export const ALL_BOOKS = BOOK_FILES as Book[];

/** Checks the books against their chapters; an empty list means all is well. */
export function validateBooks(books: Book[], chapters: ChapterInfo[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const book of books) {
    const at = `book ${book.id}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(book.id)) problems.push(`${at}: id must be kebab-case`);
    if (seen.has(book.id)) problems.push(`${at}: listed twice`);
    seen.add(book.id);
    if (!book.title.trim() || !book.author.trim()) problems.push(`${at}: needs title and author`);
    if (!Number.isInteger(book.year)) problems.push(`${at}: needs the year it was published`);
    if (!LEVELS.includes(book.level)) problems.push(`${at}: unknown level`);
    if (book.chapters.length === 0) problems.push(`${at}: has no chapters`);
    if (new Set(book.chapters).size !== book.chapters.length) {
      problems.push(`${at}: a chapter is listed twice`);
    }
    for (const id of book.chapters) {
      const chapter = chapters.find((candidate) => candidate.id === id);
      if (!chapter) problems.push(`${at}: no text ${id}`);
      else {
        if (chapter.book !== book.id) problems.push(`${at}: text ${id} does not name this book`);
        if (chapter.level !== book.level) problems.push(`${at}: text ${id} has another level`);
      }
    }
  }
  for (const chapter of chapters) {
    const book = books.find((candidate) => candidate.id === chapter.book);
    if (!book) problems.push(`text ${chapter.id}: no book ${chapter.book}`);
    else if (!book.chapters.includes(chapter.id)) {
      problems.push(`text ${chapter.id}: not among the chapters of ${book.id}`);
    }
  }
  return problems;
}

/** The chapters of a book this build shows, in reading order. */
export function chaptersOf(
  book: Book,
  showDrafts: boolean,
  chapters: ChapterInfo[] = ALL_CHAPTERS,
): ChapterInfo[] {
  return book.chapters
    .map((id) => chapters.find((chapter) => chapter.id === id))
    .filter(
      (chapter): chapter is ChapterInfo => chapter !== undefined && isVisible(chapter, showDrafts),
    );
}

/** The books with at least one chapter to show. */
export function visibleBooks(
  showDrafts: boolean,
  books: Book[] = ALL_BOOKS,
  chapters: ChapterInfo[] = ALL_CHAPTERS,
): Book[] {
  return books.filter((book) => chaptersOf(book, showDrafts, chapters).length > 0);
}

export function findBook(id: string | undefined, books: Book[] = ALL_BOOKS): Book | null {
  return books.find((book) => book.id === id) ?? null;
}

/** The chapter after this text in its book, if the build shows one. */
export function nextChapter(
  text: { id: string; book?: string },
  showDrafts: boolean,
  books: Book[] = ALL_BOOKS,
  chapters: ChapterInfo[] = ALL_CHAPTERS,
): ChapterInfo | null {
  const book = findBook(text.book, books);
  if (!book) return null;
  const shown = chaptersOf(book, showDrafts, chapters);
  const at = shown.findIndex((chapter) => chapter.id === text.id);
  return at >= 0 ? (shown[at + 1] ?? null) : null;
}
