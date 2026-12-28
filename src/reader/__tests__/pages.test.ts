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

describe('pictures above a block', () => {
  // The second paragraph has two pictures above its text, 50 and 30 high.
  const withPictures = mapLines([0, 2, 2], 20, 100, 10, [[], [], [50, 30]]);

  it('counts each as a line of its own height, numbered below zero', () => {
    expect(withPictures.tops).toEqual([100, 120, 150, 200, 230, 250]);
    expect(withPictures.lines).toEqual([0, 1, -2, -1, 0, 1]);
    expect(withPictures.heights).toEqual([20, 20, 50, 30, 20, 20]);
    expect(withPictures.end).toBe(270);
    expect(topOf(withPictures, lineIndex(withPictures, 2, -1))).toBe(200);
    expect(topOf(withPictures, lineIndex(withPictures, 2, 0))).toBe(230);
  });

  it('never cuts a picture in two', () => {
    // 90 high: the first picture would end at 200, past 190.
    expect(pageStarts(withPictures, 20, 90)).toEqual([0, 100, 150, 230]);
  });
});

describe('pageStarts', () => {
  it('cuts at whole lines', () => {
    // 150 high: the first page ends before the line at 140 (it would end at 160).
    expect(pageStarts(map, 20, 150)).toEqual([0, 140, 280]);
    expect(pageStarts(map, 20, 150, 0, 5)).toEqual([0, 135, 275]);
    // The line at 140 may reach 10 under the foot: it stays on the first page.
    expect(pageStarts(map, 20, 150, 0, 0, new Set(), 10)[1]).toBe(170);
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

  it('gives a block set in another size its own line height', () => {
    // Block 2 is a caption: three lines of 20 between blocks with lines of 30.
    const map = mapLines([0, 2, 3, 1], 30, 100, 10, [], [undefined, undefined, 20]);
    expect(map.tops).toEqual([100, 130, 170, 190, 210, 240]);
    expect(map.heights).toEqual([30, 30, 20, 20, 20, 30]);
    expect(map.end).toBe(270);
  });

  it('takes a heading over to the page of the block below it', () => {
    // Blocks of one, one and four lines of 20; the screen holds two lines.
    const map = mapLines([0, 1, 1, 4], 20, 0, 0);
    expect(pageStarts(map, 20, 40)).toEqual([0, 40, 80]);
    // Block 2 is a heading: the page is cut above it.
    expect(pageStarts(map, 20, 40, 0, 0, new Set([2]))).toEqual([0, 20, 60, 100]);
    // A heading at the top of its page stays there.
    expect(pageStarts(map, 20, 40, 0, 0, new Set([1]))).toEqual([0, 40, 80]);
  });
});
