import {
  chunkTokens,
  estimateLineCount,
  isInsideRun,
  nearestRect,
  portionEnd,
  wordAtFraction,
  wordRange,
} from '../layout';
import { tokenize } from '../tokenize';

describe('chunkTokens', () => {
  it('splits at spaces and keeps punctuation with its word', () => {
    const chunks = chunkTokens(tokenize('"Wait," she said - so-called and/or.'));
    expect(chunks.map((chunk) => chunk.pieces.map((piece) => piece.text).join(''))).toEqual([
      '"Wait,"',
      'she',
      'said',
      '-',
      'so-called',
      'and/or.',
    ]);
    expect(chunks.map((chunk) => [chunk.firstWord, chunk.lastWord])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [-1, -1],
      [3, 3],
      [4, 5],
    ]);
  });

  it('loses nothing but whitespace', () => {
    const sentence = 'One,  two (three) - four!';
    const text = chunkTokens(tokenize(sentence))
      .flatMap((chunk) => chunk.pieces.map((piece) => piece.text))
      .join('');
    expect(text).toBe(sentence.replace(/\s+/g, ''));
  });

  it('returns nothing for an empty sentence', () => {
    expect(chunkTokens([])).toEqual([]);
  });
});

describe('nearestRect', () => {
  const rects = [
    { x: 0, y: 0, width: 40, height: 20 },
    { x: 50, y: 0, width: 40, height: 20 },
    undefined,
    { x: 0, y: 30, width: 40, height: 20 },
  ];

  it('finds the rectangle under the point', () => {
    expect(nearestRect(rects, 60, 10)).toBe(1);
    expect(nearestRect(rects, 10, 35)).toBe(3);
  });

  it('falls back to the closest one, preferring the same line', () => {
    expect(nearestRect(rects, 46, 10)).toBe(1);
    expect(nearestRect(rects, 200, 5)).toBe(1);
    expect(nearestRect(rects, 80, 40)).toBe(3);
  });

  it('returns -1 when nothing is measured', () => {
    expect(nearestRect([undefined], 0, 0)).toBe(-1);
  });
});

describe('wordRange', () => {
  const chunk = (firstWord: number, lastWord: number) => ({
    pieces: [],
    firstWord,
    lastWord,
    endsAfter: lastWord,
  });

  it('covers the words between the anchor and the chunk in both directions', () => {
    expect(wordRange(2, chunk(4, 5))).toEqual([2, 3, 4, 5]);
    expect(wordRange(4, chunk(1, 1))).toEqual([1, 2, 3, 4]);
    expect(wordRange(3, chunk(3, 3))).toEqual([3]);
  });

  it('keeps only the anchor over punctuation', () => {
    expect(wordRange(3, chunk(-1, -1))).toEqual([3]);
  });
});

describe('punctuation and spaces between words', () => {
  const chunks = chunkTokens(tokenize('"Wait," she said - and/or.'));

  it('records which word each piece and each trailing space follows', () => {
    expect(chunks.map((chunk) => chunk.endsAfter)).toEqual([0, 1, 2, 2, 4]);
    expect(chunks[0].pieces.map((piece) => piece.after)).toEqual([-1, 0, 0]);
    expect(chunks[3].pieces.map((piece) => piece.after)).toEqual([2]);
  });

  it('is inside a run only when the words on both sides are selected', () => {
    expect(isInsideRun(new Set([1, 2]), 1)).toBe(true);
    expect(isInsideRun(new Set([1, 2]), 2)).toBe(false);
    expect(isInsideRun(new Set([1, 3]), 1)).toBe(false);
    expect(isInsideRun(new Set([0]), -1)).toBe(false);
  });
});

describe('wordAtFraction', () => {
  const [quoted, , , dash, pair] = chunkTokens(tokenize('"Wait," she said - and/or.'));

  it('finds the word under a position', () => {
    expect(wordAtFraction(pair, 0.1)).toBe(3);
    expect(wordAtFraction(pair, 0.8)).toBe(4);
  });

  it('snaps punctuation to a neighbouring word', () => {
    expect(wordAtFraction(quoted, 0)).toBe(0);
    expect(wordAtFraction(quoted, 1)).toBe(0);
    expect(wordAtFraction(pair, 1)).toBe(4);
  });

  it('returns -1 for punctuation-only chunks', () => {
    expect(wordAtFraction(dash, 0.5)).toBe(-1);
  });
});

describe('portionEnd', () => {
  const counts = [3, 100, 250, 200, 50, 600, 10];

  it('ends a portion at the block that fills it', () => {
    expect(portionEnd(counts, 1, 400)).toBe(3);
    expect(portionEnd(counts, 4, 400)).toBe(5);
  });

  it('takes a block longer than a portion whole', () => {
    expect(portionEnd(counts, 5, 400)).toBe(5);
  });

  it('ends at the last block when the text runs out', () => {
    expect(portionEnd(counts, 6, 400)).toBe(6);
    expect(portionEnd([3, 20, 30], 1, 400)).toBe(2);
  });
});

describe('estimateLineCount', () => {
  it('grows with the text and shrinks with the width', () => {
    expect(estimateLineCount(10, 300, 20)).toBe(1);
    expect(estimateLineCount(330, 300, 20)).toBe(10);
    expect(estimateLineCount(330, 600, 20)).toBe(5);
  });
});
