import { breakLines } from '../layout';

describe('breakLines', () => {
  it('fills each line and justifies all but the last', () => {
    expect(breakLines([40, 30, 20, 50, 20], 100, 20)).toEqual([
      { start: 0, end: 3, justified: true },
      { start: 3, end: 5, justified: false },
    ]);
  });

  it('keeps a line ragged when its words would be pulled too far apart', () => {
    expect(breakLines([30, 20, 80], 100, 20)).toEqual([
      { start: 0, end: 2, justified: false },
      { start: 2, end: 3, justified: false },
    ]);
  });

  it('gives a chunk wider than the page a line of its own', () => {
    expect(breakLines([150, 40], 100, 20)).toEqual([
      { start: 0, end: 1, justified: false },
      { start: 1, end: 2, justified: false },
    ]);
  });

  it('forgives the rounding of measured widths', () => {
    expect(breakLines([50.2, 50.2, 10], 100, 20)[0]).toEqual({
      start: 0,
      end: 2,
      justified: true,
    });
  });

  it('breaks differently for a wider page', () => {
    expect(breakLines([40, 30, 20, 50, 20], 200, 20)).toEqual([
      { start: 0, end: 5, justified: false },
    ]);
  });

  it('returns no lines for an empty paragraph', () => {
    expect(breakLines([], 100, 20)).toEqual([]);
  });
});
