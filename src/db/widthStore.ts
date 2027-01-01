import { Storage } from 'expo-sqlite/kv-store';

import {
  emptyWidthCache,
  parseWidths,
  serializeWidths,
  type WidthCache,
} from '@/reader/widthCache';

const KEY = 'reader_word_widths';

/** The caches read in this run, by the key they are kept under. */
const loaded = new Map<string, WidthCache>();
const keyOf = new WeakMap<WidthCache, string>();

/**
 * The word widths kept on this phone, read once per run of the app (at once,
 * not later: the reader needs them for its first frame). Never throws.
 * `slot` names a typeface other than the phone's serif: every typeface has
 * widths of its own, kept apart so that going back to one finds them.
 */
export function getWidthCache(signature: string, slot = ''): WidthCache {
  const key = slot ? `${KEY}:${slot}` : KEY;
  const held = loaded.get(key);
  if (held?.signature === signature) return held;
  let cache: WidthCache;
  try {
    cache = parseWidths(Storage.getItemSync(key), signature);
  } catch {
    cache = emptyWidthCache(signature);
  }
  loaded.set(key, cache);
  keyOf.set(cache, key);
  return cache;
}

/** Writes the widths when something new was measured. */
export function keepWidthCache(cache: WidthCache): void {
  if (!cache.dirty) return;
  try {
    Storage.setItemSync(keyOf.get(cache) ?? KEY, serializeWidths(cache));
    cache.dirty = false;
  } catch {
    // Kept in memory for this run; measured again next time.
  }
}
