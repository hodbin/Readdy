/** Reader text sizes the user can step through, in points. */
export const FONT_SIZES = [16, 19, 22, 25, 28];
export const DEFAULT_FONT_SIZE = 19;
export const FONT_SIZE_SETTING = 'reader.fontSize';

/** The stored size if it is one of the allowed sizes, otherwise the default. */
export function parseFontSize(stored: string | null): number {
  const size = Number(stored);
  return FONT_SIZES.includes(size) ? size : DEFAULT_FONT_SIZE;
}

/** The next larger (+1) or smaller (-1) size; stays put at either end. */
export function stepFontSize(current: number, direction: 1 | -1): number {
  const index = FONT_SIZES.indexOf(current);
  if (index < 0) return DEFAULT_FONT_SIZE;
  return FONT_SIZES[Math.min(Math.max(index + direction, 0), FONT_SIZES.length - 1)];
}

export function lineHeightFor(fontSize: number): number {
  return Math.round(fontSize * 1.7);
}
