import type { Token } from './tokenize';

export interface Piece {
  text: string;
  /** Position among the sentence's words, or -1 for punctuation. */
  wordIndex: number;
  /** For punctuation: the word it follows, or -1 at the start of the sentence. */
  after: number;
}

/**
 * A run of text with no spaces in it, e.g. `"Wait,` or `so-called`. Chunks are
 * laid out as separate boxes so that the word under a finger can be found.
 */
export interface Chunk {
  pieces: Piece[];
  /** First and last word in the chunk, or -1 when it is punctuation only. */
  firstWord: number;
  lastWord: number;
  /** The last word at or before the end of this chunk; the space after it follows that word. */
  endsAfter: number;
}

/** Groups a sentence's tokens into chunks, splitting at whitespace. */
export function chunkTokens(tokens: Token[]): Chunk[] {
  const chunks: Chunk[] = [];
  let pieces: Piece[] = [];
  let lastWordSeen = -1;

  const flush = () => {
    if (pieces.length === 0) return;
    const words = pieces.filter((piece) => piece.wordIndex >= 0);
    chunks.push({
      pieces,
      firstWord: words.length > 0 ? words[0].wordIndex : -1,
      lastWord: words.length > 0 ? words[words.length - 1].wordIndex : -1,
      endsAfter: lastWordSeen,
    });
    pieces = [];
  };

  for (const token of tokens) {
    if (token.isWord) {
      pieces.push({ text: token.text, wordIndex: token.wordIndex, after: token.wordIndex });
      lastWordSeen = token.wordIndex;
      continue;
    }
    token.text.split(/(\s+)/).forEach((part) => {
      if (part === '') return;
      if (/^\s+$/.test(part)) flush();
      else pieces.push({ text: part, wordIndex: -1, after: lastWordSeen });
    });
  }
  flush();
  return chunks;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Index of the rectangle containing the point, or else the closest one; -1 if none. */
export function nearestRect(rects: (Rect | undefined)[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  rects.forEach((rect, index) => {
    if (!rect) return;
    const dx = Math.max(rect.x - x, 0, x - (rect.x + rect.width));
    const dy = Math.max(rect.y - y, 0, y - (rect.y + rect.height));
    // Being on the right line matters more than being horizontally close.
    const distance = dx + dy * 4;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Every word position from the anchor to the given chunk, in either direction. */
export function wordRange(anchor: number, chunk: Chunk): number[] {
  if (chunk.firstWord < 0) return [anchor];
  const from = Math.min(anchor, chunk.firstWord);
  const to = Math.max(anchor, chunk.lastWord);
  return Array.from({ length: to - from + 1 }, (_, offset) => from + offset);
}

/**
 * The word at a horizontal position inside a chunk, given as a fraction of its
 * width. Chunks are nearly always one word; this matters for "and/or".
 * Returns -1 for a chunk without words.
 */
export function wordAtFraction(chunk: Chunk, fraction: number): number {
  if (chunk.firstWord < 0) return -1;
  const total = chunk.pieces.reduce((sum, piece) => sum + piece.text.length, 0);
  const target = Math.min(Math.max(fraction, 0), 1) * total;
  let seen = 0;
  let previousWord = -1;
  for (const piece of chunk.pieces) {
    seen += piece.text.length;
    if (piece.wordIndex >= 0) previousWord = piece.wordIndex;
    if (target <= seen) {
      if (piece.wordIndex >= 0) return piece.wordIndex;
      // On punctuation: take the word before it, or the first word if none.
      return previousWord >= 0 ? previousWord : chunk.firstWord;
    }
  }
  return chunk.lastWord;
}

/** Whether the text between word `after` and the next word lies inside a selected run. */
export function isInsideRun(picked: ReadonlySet<number>, after: number): boolean {
  return picked.has(after) && picked.has(after + 1);
}

/** A line is stretched by at most this many font sizes per gap; looser lines stay ragged. */
const MAX_GAP_IN_FONT_SIZES = 0.9;
/** Measured widths are rounded to the pixel grid; a line may be over by this much. */
const FIT_TOLERANCE = 0.5;

export interface Line {
  /** Chunks `start` up to, not including, `end`. */
  start: number;
  end: number;
  /** Whether the line is stretched to the full width. */
  justified: boolean;
}

/**
 * Breaks a paragraph into lines, given the width of each chunk (with the
 * space that follows it) and the width available. Every line but the last is
 * justified, unless that would pull its words too far apart.
 */
export function breakLines(widths: number[], width: number, fontSize: number): Line[] {
  const lines: Line[] = [];
  let start = 0;
  let used = 0;
  const close = (end: number, last: boolean) => {
    const gaps = end - start - 1;
    const gap = gaps > 0 ? (width - used) / gaps : Infinity;
    lines.push({ start, end, justified: !last && gap <= fontSize * MAX_GAP_IN_FONT_SIZES });
  };
  for (let c = 0; c < widths.length; c++) {
    if (c > start && used + widths[c] > width + FIT_TOLERANCE) {
      close(c, false);
      start = c;
      used = 0;
    }
    used += widths[c];
  }
  if (widths.length > 0) close(widths.length, true);
  return lines;
}

const brokenBefore = new WeakMap<
  object,
  { widths: number[]; width: number; fontSize: number; lines: Line[] }
>();

/**
 * `breakLines` for one block (`block` is whatever stands for it, such as its
 * list of chunks), giving back the very same lines as last time while the
 * widths, the page width and the font size are the same. What draws the
 * lines can then see that nothing has changed and leave them alone.
 */
export function breakLinesOnce(
  block: object,
  widths: number[],
  width: number,
  fontSize: number,
): Line[] {
  const before = brokenBefore.get(block);
  if (
    before &&
    before.width === width &&
    before.fontSize === fontSize &&
    before.widths.length === widths.length &&
    before.widths.every((one, index) => one === widths[index])
  ) {
    return before.lines;
  }
  const lines = breakLines(widths, width, fontSize);
  brokenBefore.set(block, { widths, width, fontSize, lines });
  return lines;
}

/** About this many words are measured at a time when a text is opened. */
export const PORTION_WORDS = 400;

/**
 * Where the next portion to measure ends: the block (inclusive) at which at
 * least `size` words have been gathered since `from`, or the last block.
 * A long text is measured portion by portion, so that it opens as fast as a
 * short one; `counts` holds the number of words of each block.
 */
export function portionEnd(counts: number[], from: number, size = PORTION_WORDS): number {
  let words = 0;
  for (let block = from; block < counts.length; block++) {
    words += counts[block];
    if (words >= size) return block;
  }
  return counts.length - 1;
}

/** How many lines a block of `chars` characters will need, before its words are measured. */
export function estimateLineCount(chars: number, width: number, fontSize: number): number {
  // An average character of a serif face is a little under half the font size wide.
  const perLine = Math.max(1, Math.floor(width / (fontSize * 0.45)));
  return Math.max(1, Math.ceil(chars / perLine));
}
