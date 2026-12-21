import { lineAt, lineIndex, mapLines, pageOf, pageStarts, topOf } from '../pages';

// Title above 100; three paragraphs of 3, 2 and 4 lines, 20 high, 10 apart.
const map = mapLines([0, 3, 2, 4], 20, 100, 10);

describe('mapLines', () => {
  it('puts every line below the one before, with a gap between blocks', () => {
    expect(map.tops).toEqual([100, 120, 140, 170, 190, 220, 240, 260, 280]);
    expect(map.paragraphs).toEqual([1, 1, 1, 2, 2, 3, 3, 3, 3]);
    expect(map.lines).toEqual([0, 1, 2, 0, 1, 0, 1, 2, 3]);
    expect(map.end).toBe(300);
  });

  it('finds a line by place and by number', () => {
    expect(lineAt(map, 0)).toBe(0);
    expect(lineAt(map, 121)).toBe(2);
    expect(lineAt(map, 999)).toBe(9);
    expect(lineIndex(map, 2, 1)).toBe(4);
    expect(lineIndex(map, 3, 0)).toBe(5);
    // A line the block no longer has: its last one.
    expect(lineIndex(map, 2, 7)).toBe(4);
    expect(lineIndex(map, 9, 0)).toBe(9);
    expect(topOf(map, 9)).toBe(300);
  });
});

describe('pageStarts', () => {
  it('cuts at whole lines', () => {
    // 150 high: the first page ends before the line at 140 (it would end at 160).
    expect(pageStarts(map, 20, 150)).toEqual([0, 140, 280]);
    expect(pageStarts(map, 20, 150, 0, 5)).toEqual([0, 135, 275]);
    expect(pageStarts(map, 20, 1000)).toEqual([0]);
    expect(pageStarts(map, 20, 0)).toEqual([0]);
  });

  it('gives what follows the text its own page when it does not fit', () => {
    expect(pageStarts(map, 20, 150, 200)).toEqual([0, 140, 280, 300]);
    expect(pageStarts(map, 20, 150, 100)).toEqual([0, 140, 280]);
    expect(pageStarts(map, 20, 400, 50)).toEqual([0]);
  });

  it('knows the page of a place', () => {
    const starts = [0, 140, 280];
    expect(pageOf(starts, 0)).toBe(0);
    expect(pageOf(starts, 139)).toBe(0);
    expect(pageOf(starts, 140)).toBe(1);
    expect(pageOf(starts, 5000)).toBe(2);
  });
});
