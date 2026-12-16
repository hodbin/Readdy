import { justifyMargins, type Rect } from '../layout';

const row = (y: number, widths: number[]): Rect[] => {
  let x = 0;
  return widths.map((width) => {
    const rect = { x, y, width, height: 30 };
    x += width;
    return rect;
  });
};

describe('justifyMargins', () => {
  it('stretches full lines to the width and leaves the last line alone', () => {
    const rects = [...row(0, [40, 30, 20]), ...row(30, [50, 20])];
    // 100 wide: natural 90, 1 kept as slack, shared by two gaps.
    expect(justifyMargins(rects, 5, 100, 20, 0)).toEqual([4.5, 4.5, 0, 0, 0]);
  });

  it('gives the same result when the margins are already applied', () => {
    const rects = [...row(0, [40, 30, 20]), ...row(30, [50, 20])];
    rects[1].x += 4.5;
    rects[2].x += 9;
    expect(justifyMargins(rects, 5, 100, 20, 0)).toEqual([4.5, 4.5, 0, 0, 0]);
  });

  it('keeps a line ragged when the gaps would be too wide', () => {
    const rects = [...row(0, [30, 20]), ...row(30, [80])];
    expect(justifyMargins(rects, 3, 100, 20, 0)).toEqual([0, 0, 0]);
  });

  it('keeps a one-word line as it is', () => {
    const rects = [...row(0, [70]), ...row(30, [60])];
    expect(justifyMargins(rects, 2, 100, 20, 0)).toEqual([0, 0]);
  });

  it('asks for a reflow when a word would fit on the line above', () => {
    // Line breaks left over from a narrower screen.
    const rects = [...row(0, [40, 30]), ...row(30, [20, 50])];
    expect(justifyMargins(rects, 4, 200, 20, 0)).toBe('reflow');
  });

  it('leaves more room on lines with many chunks', () => {
    const rects = [...row(0, [40, 30, 20]), ...row(30, [50, 20])];
    // 3 chunks at 1 each: 4 unused instead of 1.
    expect(justifyMargins(rects, 5, 100, 20, 1)).toEqual([3, 3, 0, 0, 0]);
  });

  it('waits until every chunk is measured', () => {
    expect(justifyMargins([row(0, [40])[0], undefined], 2, 100, 20, 0)).toBeNull();
  });
});
