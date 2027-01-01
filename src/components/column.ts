import { useWindowDimensions } from 'react-native';

/** A screen whose shorter side is at least this wide is a tablet. */
export const TABLET_MIN = 600;
/** The widest a list or a form is laid out on a tablet. */
export const COLUMN_MAX = 720;
/** The widest the reader's page is on a tablet: longer lines are tiring to read. */
export const READING_MAX = 700;

/**
 * The empty room on either side of a column of at most `max` on a tablet.
 * Always 0 on a phone, upright or turned: its screens fill the width (the
 * owner, 2026-12-29).
 */
export function gutterOf(width: number, height: number, max: number): number {
  if (Math.min(width, height) < TABLET_MIN) return 0;
  return Math.max(0, Math.floor((width - max) / 2));
}

/** `gutterOf` for the window as it is now. */
export function useGutter(max: number = COLUMN_MAX): number {
  const { width, height } = useWindowDimensions();
  return gutterOf(width, height, max);
}

/** The style that keeps a screen's content in the middle column of a tablet. */
export function columnStyle(gutter: number) {
  return gutter > 0
    ? ({ width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' } as const)
    : null;
}
