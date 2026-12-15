import type { Token } from './tokenize';

export interface Piece {
  text: string;
  /** Position among the sentence's words, or -1 for punctuation. */
  wordIndex: number;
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
}

/** Groups a sentence's tokens into chunks, splitting at whitespace. */
export function chunkTokens(tokens: Token[]): Chunk[] {
  const chunks: Chunk[] = [];
  let pieces: Piece[] = [];

  const flush = () => {
    if (pieces.length === 0) return;
    const words = pieces.filter((piece) => piece.wordIndex >= 0);
    chunks.push({
      pieces,
      firstWord: words.length > 0 ? words[0].wordIndex : -1,
      lastWord: words.length > 0 ? words[words.length - 1].wordIndex : -1,
    });
    pieces = [];
  };

  for (const token of tokens) {
    if (token.isWord) {
      pieces.push({ text: token.text, wordIndex: token.wordIndex });
      continue;
    }
    token.text.split(/(\s+)/).forEach((part) => {
      if (part === '') return;
      if (/^\s+$/.test(part)) flush();
      else pieces.push({ text: part, wordIndex: -1 });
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
