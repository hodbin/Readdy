/**
 * Turns the text recognised on a photographed book page into paragraphs of
 * sentences, the shape the app shows text in. Pure functions: the camera and
 * the recogniser are in src/device/pageScan.ts.
 */

/** Paragraphs, each a list of sentences. */
export type PageText = string[][];

// Short forms whose dot does not end a sentence.
const ABBREVIATIONS = new Set([
  ...['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'etc', 'e.g', 'i.e'],
  // Papers: "Fig. 1", "Eq. 2", "Sec. 3", "Mitrica et al. propose", "cf. [4]".
  ...['fig', 'figs', 'eq', 'eqs', 'sec', 'ref', 'refs', 'al', 'cf'],
]);

/** Letters some fonts draw as one sign: a word with one would not be found in any word list. */
const LIGATURES: Record<string, string> = {
  '\uFB00': 'ff',
  '\uFB01': 'fi',
  '\uFB02': 'fl',
  '\uFB03': 'ffi',
  '\uFB04': 'ffl',
  '\uFB05': 'st',
  '\uFB06': 'st',
};

/**
 * One recognised block as running text: line breaks become spaces, a word
 * split over two lines with a hyphen is put together again, repeated spaces
 * are dropped. Joined letters are written out, and a sentence set right
 * against the one before ("Broadcasting.She was") gets its space.
 */
export function joinLines(block: string): string {
  return (
    block
      .replace(/[\uFB00-\uFB06]/g, (sign) => LIGATURES[sign])
      .replace(/(\p{Ll}{3})\.(\p{Lu}\p{Ll})/gu, '$1. $2')
      // "exam-\nple" is one word; "well-\nKnown" (a capital follows) keeps its hyphen.
      .replace(/(\p{L})[-\u2010]\s*\n\s*(\p{Ll})/gu, '$1$2')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Splits running text into sentences: after ".", "!" or "?" (and any closing
 * quote or bracket) when a capital letter, a digit or an opening quote
 * follows. A dot after an abbreviation or a single initial does not split.
 */
export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  const boundary = /[.!?]+["'”’)\]]*\s+(?=["'“‘(\[]?[\p{Lu}\p{N}])/gu;
  for (const match of text.matchAll(boundary)) {
    const end = match.index + match[0].length;
    const before = text.slice(start, match.index);
    const lastWord = before.split(/\s+/).pop()?.toLowerCase() ?? '';
    const isDot = match[0].trimEnd().startsWith('.') && !match[0].startsWith('..');
    if (isDot && (ABBREVIATIONS.has(lastWord) || /^\p{L}$/u.test(lastWord))) continue;
    sentences.push(text.slice(start, end).trim());
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

/** Whether a block is worth showing: page numbers and stray marks are not. */
const hasWords = (text: string) => /\p{L}{2,}/u.test(text);

/** The recognised blocks of a page as paragraphs of sentences. */
export function toPageText(blocks: string[]): PageText {
  return blocks
    .map(joinLines)
    .filter(hasWords)
    .map(splitSentences)
    .filter((paragraph) => paragraph.length > 0);
}
