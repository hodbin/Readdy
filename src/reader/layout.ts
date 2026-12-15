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
