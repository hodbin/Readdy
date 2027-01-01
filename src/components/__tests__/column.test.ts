import { COLUMN_MAX, columnStyle, gutterOf } from '../column';

describe('gutterOf', () => {
  it('leaves a phone as it is, upright and turned', () => {
    expect(gutterOf(400, 850, COLUMN_MAX)).toBe(0);
    expect(gutterOf(850, 400, COLUMN_MAX)).toBe(0);
    expect(gutterOf(932, 430, COLUMN_MAX)).toBe(0);
  });

  it('centres a column on a tablet', () => {
    expect(gutterOf(820, 1180, COLUMN_MAX)).toBe(50);
    expect(gutterOf(1180, 820, COLUMN_MAX)).toBe(230);
  });

  it('is never negative on a small tablet', () => {
    expect(gutterOf(600, 960, COLUMN_MAX)).toBe(0);
  });
});

describe('columnStyle', () => {
  it('is nothing without a gutter', () => {
    expect(columnStyle(0)).toBeNull();
    expect(columnStyle(50)).toMatchObject({ maxWidth: COLUMN_MAX, alignSelf: 'center' });
  });
});
