import { breakLinesOnce, chunkTokens } from '../layout';
import { tokenize } from '../tokenize';
import {
  emptyWidthCache,
  MAX_WIDTHS,
  noteWidth,
  parseWidths,
  serializeWidths,
  widthKey,
} from '../widthCache';

const chunksOf = (sentence: string) => chunkTokens(tokenize(sentence));

describe('word width cache', () => {
  it('knows a word by its characters, the space after it and its weight', () => {
    const [wait, there] = chunksOf('"Wait, there.');
    expect(widthKey(wait, true, false)).toBe('"Wait, ');
    expect(widthKey(there, false, false)).toBe('there.');
    expect(widthKey(there, false, true)).not.toBe(widthKey(there, false, false));
  });

  it('keeps one width per word for a font size of 1', () => {
    const cache = emptyWidthCache('a');
    expect(noteWidth(cache, 'the ', 38, 19)).toBe(true);
    expect(cache.widths.get('the ')).toBe(2);
    expect(cache.dirty).toBe(true);
    // The same width at another size, off by a rounded pixel: nothing new.
    expect(noteWidth(cache, 'the ', 46.3, 23)).toBe(false);
    // Really another width: the font has changed.
    expect(noteWidth(cache, 'the ', 57.5, 23)).toBe(true);
    expect(cache.widths.get('the ')).toBe(2.5);
    expect(noteWidth(cache, 'odd', 10, 0)).toBe(false);
  });

  it('starts anew when it is full', () => {
    const cache = emptyWidthCache('a');
    for (let k = 0; k < MAX_WIDTHS; k++) cache.widths.set(`w${k}`, 1);
    expect(noteWidth(cache, 'w0', 30, 10)).toBe(true);
    expect(cache.widths.size).toBe(MAX_WIDTHS);
    expect(noteWidth(cache, 'new', 10, 10)).toBe(true);
    expect(cache.widths.size).toBe(1);
  });

  it('is written and read back, and starts empty for another font', () => {
    const cache = emptyWidthCache('serif:1');
    noteWidth(cache, 'the ', 38, 19);
    noteWidth(cache, 'harbour', 71.23456, 19);
    const stored = serializeWidths(cache);
    const back = parseWidths(stored, 'serif:1');
    expect(back.dirty).toBe(false);
    expect(back.widths.get('the ')).toBe(2);
    expect(back.widths.get('harbour')).toBeCloseTo(71.23456 / 19, 4);
    expect(parseWidths(stored, 'serif:1.3').widths.size).toBe(0);
    expect(parseWidths('broken', 'serif:1').widths.size).toBe(0);
    expect(parseWidths(null, 'serif:1').widths.size).toBe(0);
  });
});

describe('breakLinesOnce', () => {
  it('gives the same lines back while nothing has changed', () => {
    const block = {};
    const first = breakLinesOnce(block, [40, 40, 40, 40], 100, 16);
    expect(breakLinesOnce(block, [40, 40, 40, 40], 100, 16)).toBe(first);
    expect(breakLinesOnce(block, [40, 40, 40, 41], 100, 16)).not.toBe(first);
    expect(breakLinesOnce(block, [40, 40, 40, 41], 120, 16)).toHaveLength(2);
    expect(breakLinesOnce({}, [40, 40, 40, 40], 100, 16)).toEqual(first);
  });
});
