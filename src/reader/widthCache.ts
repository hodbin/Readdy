import type { Chunk } from './layout';

/**
 * How wide every word is in the reading font, kept between texts and between
 * runs of the app. A word is measured by laying it out once (the costly part
 * of opening a text); its width grows with the font size, so one number per
 * word, for a font size of 1, serves every size and both ways of holding the
 * phone. "the " is as wide in one text as in the next: a text opened later
 * needs only the words that are new.
 */
export interface WidthCache {
  /** What the widths were measured with: font, the phone's font scale. Another signature empties it. */
  signature: string;
  widths: Map<string, number>;
  /** True when there is something new to keep. */
  dirty: boolean;
}

/** Past this many words it is emptied and filled anew (a guard, far above what reading fills). */
export const MAX_WIDTHS = 60000;
/** A width off by less than this (dp) is the same width: text boxes are rounded to pixels. */
export const WIDTH_TOLERANCE = 0.6;

const BOLD = '\u0001';

export const emptyWidthCache = (signature: string): WidthCache => ({
  signature,
  widths: new Map(),
  dirty: false,
});

/** What a chunk is known by: its characters, the space after it and whether it is set bold. */
export function widthKey(chunk: Chunk, spaceAfter: boolean, bold: boolean): string {
  let text = bold ? BOLD : '';
  for (const piece of chunk.pieces) text += piece.text;
  return spaceAfter ? `${text} ` : text;
}

/**
 * Notes a width measured at `fontSize`. Returns true when it was not known,
 * or was known differently (the phone's font has changed).
 */
export function noteWidth(
  cache: WidthCache,
  key: string,
  width: number,
  fontSize: number,
): boolean {
  if (!(fontSize > 0) || !(width >= 0)) return false;
  const known = cache.widths.get(key);
  if (known !== undefined && Math.abs(known * fontSize - width) < WIDTH_TOLERANCE) return false;
  if (known === undefined && cache.widths.size >= MAX_WIDTHS) cache.widths.clear();
  cache.widths.set(key, width / fontSize);
  cache.dirty = true;
  return true;
}

export function serializeWidths(cache: WidthCache): string {
  const widths: Record<string, number> = {};
  // Four decimals of a font size of 1: a hundredth of a pixel at any size in use.
  for (const [key, unit] of cache.widths) widths[key] = Math.round(unit * 10000) / 10000;
  return JSON.stringify({ version: 1, signature: cache.signature, widths });
}

/** What was kept, or an empty cache when it is missing, broken or measured with something else. */
export function parseWidths(stored: string | null, signature: string): WidthCache {
  const cache = emptyWidthCache(signature);
  if (!stored) return cache;
  try {
    const value = JSON.parse(stored) as {
      version?: number;
      signature?: string;
      widths?: Record<string, unknown>;
    };
    if (value.version !== 1 || value.signature !== signature || !value.widths) return cache;
    for (const [key, unit] of Object.entries(value.widths)) {
      if (typeof unit === 'number' && Number.isFinite(unit) && unit >= 0) {
        cache.widths.set(key, unit);
      }
    }
  } catch {
    cache.widths.clear();
  }
  return cache;
}
