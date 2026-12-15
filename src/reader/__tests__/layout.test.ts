import { chunkTokens, nearestRect, wordRange } from '../layout';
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
  const chunk = (firstWord: number, lastWord: number) => ({ pieces: [], firstWord, lastWord });

  it('covers the words between the anchor and the chunk in both directions', () => {
    expect(wordRange(2, chunk(4, 5))).toEqual([2, 3, 4, 5]);
    expect(wordRange(4, chunk(1, 1))).toEqual([1, 2, 3, 4]);
    expect(wordRange(3, chunk(3, 3))).toEqual([3]);
  });

  it('keeps only the anchor over punctuation', () => {
    expect(wordRange(3, chunk(-1, -1))).toEqual([3]);
  });
});
