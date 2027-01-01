/**
 * Reader text sizes, in points: small, medium, large (the owner, 2027-01-01;
 * there were five, stepped through by two buttons).
 */
export const FONT_SIZES = [16, 19, 22];
export const DEFAULT_FONT_SIZE = 19;
export const FONT_SIZE_SETTING = 'reader.fontSize';

/**
 * The stored size if it is one of the allowed sizes; a larger one that was
 * allowed once becomes the largest, anything else the default.
 */
export function parseFontSize(stored: string | null): number {
  const size = Number(stored);
  if (FONT_SIZES.includes(size)) return size;
  const largest = FONT_SIZES[FONT_SIZES.length - 1];
  return Number.isFinite(size) && size > largest ? largest : DEFAULT_FONT_SIZE;
}

/** The next larger (+1) or smaller (-1) size; stays put at either end. */
export function stepFontSize(current: number, direction: 1 | -1): number {
  const index = FONT_SIZES.indexOf(current);
  if (index < 0) return DEFAULT_FONT_SIZE;
  return FONT_SIZES[Math.min(Math.max(index + direction, 0), FONT_SIZES.length - 1)];
}

/**
 * What two fingers that came apart or together ask for: `ratio` is their
 * distance now over their distance when the last step was taken. A step
 * larger (+1) once they are a sixth further apart, a step smaller (-1)
 * once they are a seventh closer, otherwise nothing yet (0).
 */
export function pinchStep(ratio: number): 1 | -1 | 0 {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  if (ratio >= 1.17) return 1;
  if (ratio <= 0.86) return -1;
  return 0;
}

export function lineHeightFor(fontSize: number): number {
  return Math.round(fontSize * 1.7);
}
