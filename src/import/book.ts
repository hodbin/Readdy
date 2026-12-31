/**
 * A file with more than one text in it (a book's chapters, the parts of a
 * long document), in the shape the import screen offers to choose from.
 */
import { joinLines, toPageText, type PageText } from '@/capture/pageText';

import { isCaption, parseFigureBlock, styleOf } from './pdf';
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
  /**
   * What each paragraph is, one letter each: p running text, h a heading,
   * c the caption of a figure or a table, s small print (the references).
   */
  kinds?: string;
}

export interface Book {
  /** Empty when the file gives none. */
  title: string;
  chapters: Chapter[];
  /** Its author, when the file names one. */
  author?: string;
  /** Its cover picture as the file holds it. */
  cover?: { bytes: Uint8Array; type: 'jpg' | 'png' };
}

// A long PDF is offered in parts of about this many words.
const PART_WORDS = 8000;

/**
 * The pages of a PDF as one text when it fits the limit, otherwise as parts
 * of whole pages. Each page is a list of paragraph blocks.
 */
export function pagesToBook(pages: string[][], title = ''): Book {
  // A page's figures, each with the number of the page's paragraphs before it.
  let references = false;
  const parsed = pages.map((blocks) => {
    const paragraphs: PageText = [];
    const figures: TextFigure[] = [];
    let kinds = '';
    for (const block of blocks) {
      const figure = parseFigureBlock(block);
      if (figure) {
        figures.push({ ...figure, paragraph: paragraphs.length });
        continue;
      }
      const { kind, text } = styleOf(block);
      if (kind === 'h') {
        // A heading is one piece, whatever dots its number has.
        const heading = joinLines(text);
        references = /^(?:[IVXL\d.]+\s+)?(?:references|bibliography)$/i.test(heading);
        if (heading) {
          paragraphs.push([heading]);
          kinds += 'h';
        }
        continue;
      }
      for (const paragraph of toPageText([text])) {
        paragraphs.push(paragraph);
        kinds += isCaption(text) ? 'c' : kind === 's' || references ? 's' : 'p';
      }
    }
    return { paragraphs, figures, kinds };
  });
  const counts = parsed.map((page) => countWords(page.paragraphs));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const limit = total <= MAX_IMPORT_WORDS ? MAX_IMPORT_WORDS : PART_WORDS;
  const chapters: Chapter[] = [];
  let current: Chapter | null = null;
  let words = 0;
  parsed.forEach(({ paragraphs, figures, kinds }, index) => {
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
    current.kinds = (current.kinds ?? '') + kinds;
    current.pages = [current.pages?.[0] ?? index + 1, index + 1];
    words += counts[index];
  });
  // Nothing to tell apart: the text is laid out like any other.
  for (const chapter of chapters) if (!/[^p]/.test(chapter.kinds ?? '')) delete chapter.kinds;
  return { title: title || headTitle(chapters[0]), chapters };
}

/** A text that opens with a heading is called by it (the title of a paper). */
function headTitle(chapter: Chapter | undefined): string {
  const at = chapter?.kinds?.slice(0, 3).indexOf('h') ?? -1;
  const heading = at < 0 ? '' : (chapter?.paragraphs[at][0] ?? '');
  // "Abstract" or "1 Introduction" names a part, not the text.
  return heading.length >= 12 && heading.length <= 120 && !/^[\dIVX]+\.?\s/.test(heading)
    ? heading
    : '';
}
