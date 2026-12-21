/**
 * A file with more than one text in it (a book's chapters, the parts of a
 * long document), in the shape the import screen offers to choose from.
 */
import { toPageText, type PageText } from '@/capture/pageText';

import { parseFigureBlock } from './pdf';
import { countWords, MAX_IMPORT_WORDS } from './plainText';

/** A figure or a table of the file, shown as a part of its page drawn as a picture. */
export interface TextFigure {
  /** It stands before this paragraph; after the last one when equal to their number. */
  paragraph: number;
  /** Page of the file, counted from 0. */
  page: number;
  /** Left, top, right and bottom as shares of the page. */
  box: [number, number, number, number];
  /** Width over height. */
  aspect: number;
}

export interface Chapter {
  /** Empty when the file gives none; the screen then numbers it. */
  title: string;
  paragraphs: PageText;
  /** First and last page, for a part of a PDF. */
  pages?: [number, number];
  /** Its figures and tables, in reading order. */
  figures?: TextFigure[];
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
  // A page's figures, each with the number of the page's paragraphs before it.
  const parsed = pages.map((blocks) => {
    const paragraphs: PageText = [];
    const figures: TextFigure[] = [];
    let texts: string[] = [];
    const flush = () => {
      paragraphs.push(...toPageText(texts));
      texts = [];
    };
    for (const block of blocks) {
      const figure = parseFigureBlock(block);
      if (!figure) texts.push(block);
      else {
        flush();
        figures.push({ ...figure, paragraph: paragraphs.length });
      }
    }
    flush();
    return { paragraphs, figures };
  });
  const counts = parsed.map((page) => countWords(page.paragraphs));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const limit = total <= MAX_IMPORT_WORDS ? MAX_IMPORT_WORDS : PART_WORDS;
  const chapters: Chapter[] = [];
  let current: Chapter | null = null;
  let words = 0;
  parsed.forEach(({ paragraphs, figures }, index) => {
    if (paragraphs.length === 0 && (figures.length === 0 || !current)) return;
    if (!current || words + counts[index] > limit) {
      current = { title: '', paragraphs: [], pages: [index + 1, index + 1] };
      chapters.push(current);
      words = 0;
    }
    const before = current.paragraphs.length;
    if (figures.length > 0) {
      (current.figures ??= []).push(
        ...figures.map((figure) => ({ ...figure, paragraph: before + figure.paragraph })),
      );
    }
    current.paragraphs.push(...paragraphs);
    current.pages = [current.pages?.[0] ?? index + 1, index + 1];
    words += counts[index];
  });
  return { title, chapters };
}
