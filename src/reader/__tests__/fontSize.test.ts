import { DEFAULT_FONT_SIZE, FONT_SIZES, parseFontSize, stepFontSize } from '../fontSize';

describe('reader font size', () => {
  it('accepts only known stored sizes', () => {
    expect(parseFontSize('22')).toBe(22);
    expect(parseFontSize(null)).toBe(DEFAULT_FONT_SIZE);
    expect(parseFontSize('17')).toBe(DEFAULT_FONT_SIZE);
    expect(parseFontSize('big')).toBe(DEFAULT_FONT_SIZE);
    // A size of the earlier five steps.
    expect(parseFontSize('28')).toBe(22);
    expect(FONT_SIZES).toHaveLength(3);
  });

  it('steps up and down and stops at the ends', () => {
    expect(stepFontSize(19, 1)).toBe(22);
    expect(stepFontSize(19, -1)).toBe(16);
    expect(stepFontSize(FONT_SIZES[0], -1)).toBe(FONT_SIZES[0]);
    const largest = FONT_SIZES[FONT_SIZES.length - 1];
    expect(stepFontSize(largest, 1)).toBe(largest);
    expect(stepFontSize(17, 1)).toBe(DEFAULT_FONT_SIZE);
  });
});
