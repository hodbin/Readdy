import { BOOK_FILES } from '../../content/books';
import { ALL_TEXTS, isVisible } from './index';
import { LEVELS, type Level, type ReadingText } from './types';

/**
 * A book whose copyright has run out, kept in its author's words and read
 * chapter by chapter. A chapter is an ordinary text that names its book.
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
  /** Text ids, in reading order. */
  chapters: string[];
}

export const ALL_BOOKS = BOOK_FILES as Book[];

/** Checks the books against the texts; an empty list means all is well. */
export function validateBooks(books: Book[], texts: ReadingText[]): string[] {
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
      const text = texts.find((candidate) => candidate.id === id);
      if (!text) problems.push(`${at}: no text ${id}`);
      else {
        if (text.book !== book.id) problems.push(`${at}: text ${id} does not name this book`);
        if (text.level !== book.level) problems.push(`${at}: text ${id} has another level`);
        // The owner, 2026-12-25: books come without questions.
        if (text.quiz) problems.push(`${at}: chapter ${id} must not have a quiz`);
        if (text.genre !== 'story') problems.push(`${at}: chapter ${id} must be a story`);
      }
    }
  }
  for (const text of texts) {
    if (text.book === undefined) continue;
    const book = books.find((candidate) => candidate.id === text.book);
    if (!book) problems.push(`text ${text.id}: no book ${text.book}`);
    else if (!book.chapters.includes(text.id)) {
      problems.push(`text ${text.id}: not among the chapters of ${book.id}`);
    }
  }
  return problems;
}

/** The chapters of a book this build shows, in reading order. */
export function chaptersOf(
  book: Book,
  showDrafts: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): ReadingText[] {
  return book.chapters
    .map((id) => texts.find((text) => text.id === id))
    .filter((text): text is ReadingText => text !== undefined && isVisible(text, showDrafts));
}

/** The books with at least one chapter to show. */
export function visibleBooks(
  showDrafts: boolean,
  books: Book[] = ALL_BOOKS,
  texts: ReadingText[] = ALL_TEXTS,
): Book[] {
  return books.filter((book) => chaptersOf(book, showDrafts, texts).length > 0);
}

export function findBook(id: string | undefined, books: Book[] = ALL_BOOKS): Book | null {
  return books.find((book) => book.id === id) ?? null;
}

/** The chapter after this text in its book, if the build shows one. */
export function nextChapter(
  text: ReadingText,
  showDrafts: boolean,
  books: Book[] = ALL_BOOKS,
  texts: ReadingText[] = ALL_TEXTS,
): ReadingText | null {
  const book = findBook(text.book, books);
  if (!book) return null;
  const chapters = chaptersOf(book, showDrafts, texts);
  const at = chapters.findIndex((chapter) => chapter.id === text.id);
  return at >= 0 ? (chapters[at + 1] ?? null) : null;
}
