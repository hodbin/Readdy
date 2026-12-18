/**
 * Turns a text the user brings (pasted, a .txt file, a chapter of a book)
 * into paragraphs of sentences, the shape the reader shows. Pure functions.
 */
import { toPageText, type PageText } from '@/capture/pageText';

/** The most words one imported text may have; a book comes in chapter by chapter. */
export const MAX_IMPORT_WORDS = 20000;

// A line longer than this was not wrapped by hand: it is a whole paragraph.
const WRAPPED_LINE_MAX = 100;

/**
 * Splits raw text into blocks, one per paragraph. Text wrapped by hand
 * (short lines, paragraphs set apart by an empty line) is split at the empty
 * lines; otherwise every line is a paragraph.
 */
export function toBlocks(raw: string): string[] {
  const text = raw
    .replace(/\r\n?/g, '\n')
    // Soft hyphens and zero-width marks are invisible and break word matching.
    .replace(/[\u00AD\u200B\u200C\u200D\uFEFF]/g, '');
  const lines = text.split('\n');
  const hasEmptyLine = /\n[ \t]*\n/.test(text.trim());
  const wrapped = hasEmptyLine && lines.every((line) => line.length <= WRAPPED_LINE_MAX);
  return wrapped ? text.split(/\n(?:[ \t]*\n)+/) : lines;
}

export function toParagraphs(raw: string): PageText {
  return toPageText(toBlocks(raw));
}

export function countWords(paragraphs: PageText): number {
  return paragraphs
    .flat()
    .reduce((total, sentence) => total + sentence.split(/\s+/).filter(Boolean).length, 0);
}

/** A title for a text that came without one: its first words. */
export function suggestTitle(paragraphs: PageText): string {
  const first = paragraphs[0]?.[0] ?? '';
  const words = first.split(/\s+/).filter(Boolean);
  const short = words
    .slice(0, 6)
    .join(' ')
    .replace(/[.,;:!?]+$/, '');
  return words.length > 6 ? `${short}…` : short;
}
