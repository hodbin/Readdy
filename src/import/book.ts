/**
 * A file with more than one text in it (a book's chapters, the parts of a
 * long document), in the shape the import screen offers to choose from.
 */
import { toPageText, type PageText } from '@/capture/pageText';

import { countWords, MAX_IMPORT_WORDS } from './plainText';

export interface Chapter {
  /** Empty when the file gives none; the screen then numbers it. */
  title: string;
  paragraphs: PageText;
  /** First and last page, for a part of a PDF. */
  pages?: [number, number];
}

export interface Book {
  /** Empty when the file gives none. */
  title: string;
  chapters: Chapter[];
}

// A long PDF is offered in parts of about this many words.
const PART_WORDS = 8000;

/**
 * The pages of a PDF as one text when it fits the limit, otherwise as parts
 * of whole pages. Each page is a list of paragraph blocks.
 */
export function pagesToBook(pages: string[][], title = ''): Book {
  const texts = pages.map(toPageText);
  const counts = texts.map(countWords);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const limit = total <= MAX_IMPORT_WORDS ? MAX_IMPORT_WORDS : PART_WORDS;
  const chapters: Chapter[] = [];
  let current: Chapter | null = null;
  let words = 0;
  texts.forEach((paragraphs, index) => {
    if (paragraphs.length === 0) return;
    if (!current || words + counts[index] > limit) {
      current = { title: '', paragraphs: [], pages: [index + 1, index + 1] };
      chapters.push(current);
      words = 0;
    }
    current.paragraphs.push(...paragraphs);
    current.pages = [current.pages?.[0] ?? index + 1, index + 1];
    words += counts[index];
  });
  return { title, chapters };
}
