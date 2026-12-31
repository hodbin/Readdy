/**
 * How long the reader took to open the last text, measured on the device:
 * from the touch that asked for it to the page being seen. Kept in the
 * settings and shown in test builds, like the smoothness reading.
 */
export interface OpenTimes {
  /** From the touch to the screen's first render, ms. */
  screen: number;
  /** Until the text and the kept settings were there, ms since the touch. */
  found: number;
  /** Until the reader's first render was on the screen. */
  mounted: number;
  /** Until the lines of the page were set. */
  set: number;
  /** Until the page began to show. */
  shown: number;
  /** Words of the text. */
  words: number;
  /** Words whose width was not known yet. */
  unknown: number;
}

export const OPEN_SETTING = 'reader_open';

/** A touch older than this did not ask for the text (a link from elsewhere). */
const TOUCH_AGE_MS = 3000;

let lastTouch = 0;

/** Called for every touch that ends anywhere in the app. */
export function noteTouch(now: number): void {
  lastTouch = now;
}

/** When the opening began: the touch that asked for it, else now. */
export function openingBegan(now: number): number {
  return lastTouch > 0 && now - lastTouch < TOUCH_AGE_MS ? lastTouch : now;
}

export function parseOpenTimes(stored: string | null): OpenTimes | null {
  if (!stored) return null;
  try {
    const value = JSON.parse(stored) as Partial<OpenTimes>;
    const count = (n: unknown) =>
      typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    return {
      screen: count(value.screen),
      found: count(value.found),
      mounted: count(value.mounted),
      set: count(value.set),
      shown: count(value.shown),
      words: count(value.words),
      unknown: count(value.unknown),
    };
  } catch {
    return null;
  }
}
