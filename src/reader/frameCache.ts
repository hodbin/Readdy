/**
 * What the reader measures of a page once it is on the screen, kept so that
 * the next opening starts with it: the height of the reading area and of the
 * header and the width of the page (the same for every text), and where a
 * text's first paragraph begins and how tall what follows it is. With them
 * the first frame is already the page as it will stay; without them the
 * reader draws, measures and draws again. A kept number that no longer fits
 * is put right by the measurement, as before.
 */
export interface Frame {
  /** Height of the part of the screen the text is read in. */
  viewport: number;
  /** Height of the header. */
  bar: number;
  /** Width of the page. */
  width: number;
  /** Top of the first paragraph: the room of the title. */
  top: number;
  /** Height of what follows the text. */
  tail: number;
}

interface Shared {
  viewport: number;
  bar: number;
  width: number;
}
interface OfText {
  key: string;
  top: number;
  tail: number;
}

export interface FrameCache {
  /** By screen, type size and mode. */
  shared: Record<string, Shared>;
  /** By text; `key` says what the numbers were measured with. */
  texts: Record<string, OfText>;
  /** The texts, the one opened last at the end. */
  order: string[];
  dirty: boolean;
}

/** The texts whose numbers are kept: the ones opened last. */
export const KEPT_TEXTS = 60;
const KEPT_SHARED = 24;

export const emptyFrameCache = (): FrameCache => ({
  shared: {},
  texts: {},
  order: [],
  dirty: false,
});

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function parseFrames(stored: string | null): FrameCache {
  const cache = emptyFrameCache();
  if (!stored) return cache;
  try {
    const value = JSON.parse(stored) as Partial<FrameCache>;
    for (const [key, one] of Object.entries(value.shared ?? {})) {
      if (isNumber(one?.viewport) && isNumber(one?.bar) && isNumber(one?.width)) {
        cache.shared[key] = { viewport: one.viewport, bar: one.bar, width: one.width };
      }
    }
    for (const id of Array.isArray(value.order) ? value.order : []) {
      const one = value.texts?.[id];
      if (typeof id !== 'string' || typeof one?.key !== 'string') continue;
      if (!isNumber(one.top) || !isNumber(one.tail) || cache.texts[id]) continue;
      cache.texts[id] = { key: one.key, top: one.top, tail: one.tail };
      cache.order.push(id);
    }
  } catch {
    return emptyFrameCache();
  }
  return cache;
}

export const serializeFrames = (cache: FrameCache): string =>
  JSON.stringify({ shared: cache.shared, texts: cache.texts, order: cache.order });

/** What is known for this text on this screen; a number not known is 0. */
export function frameOf(cache: FrameCache, textId: string, key: string, textKey: string): Frame {
  const shared = cache.shared[key];
  const own = cache.texts[textId];
  const fits = own?.key === textKey;
  return {
    viewport: shared?.viewport ?? 0,
    bar: shared?.bar ?? 0,
    width: shared?.width ?? 0,
    top: fits ? own.top : 0,
    tail: fits ? own.tail : 0,
  };
}

const same = (a: number, b: number) => Math.abs(a - b) < 0.5;

/** Keeps what was measured. Changes `cache`; true when something was new. */
export function noteFrame(
  cache: FrameCache,
  textId: string,
  key: string,
  textKey: string,
  frame: Frame,
): boolean {
  let changed = false;
  const shared = cache.shared[key];
  if (
    !shared ||
    !same(shared.viewport, frame.viewport) ||
    !same(shared.bar, frame.bar) ||
    !same(shared.width, frame.width)
  ) {
    const keys = Object.keys(cache.shared);
    // A screen size or type size no longer used makes room.
    if (!shared && keys.length >= KEPT_SHARED) delete cache.shared[keys[0]];
    cache.shared[key] = { viewport: frame.viewport, bar: frame.bar, width: frame.width };
    changed = true;
  }
  const own = cache.texts[textId];
  if (!own || own.key !== textKey || !same(own.top, frame.top) || !same(own.tail, frame.tail)) {
    cache.texts[textId] = { key: textKey, top: frame.top, tail: frame.tail };
    changed = true;
  }
  if (cache.order[cache.order.length - 1] !== textId) {
    cache.order = cache.order.filter((id) => id !== textId);
    cache.order.push(textId);
    while (cache.order.length > KEPT_TEXTS) {
      const gone = cache.order.shift();
      if (gone !== undefined) delete cache.texts[gone];
    }
    changed = true;
  }
  if (changed) cache.dirty = true;
  return changed;
}
