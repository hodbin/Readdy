import { Storage } from 'expo-sqlite/kv-store';

import {
  emptyWidthCache,
  parseWidths,
  serializeWidths,
  type WidthCache,
} from '@/reader/widthCache';

const KEY = 'reader_word_widths';

let loaded: WidthCache | null = null;

/**
 * The word widths kept on this phone, read once per run of the app (at once,
 * not later: the reader needs them for its first frame). Never throws.
 */
export function getWidthCache(signature: string): WidthCache {
  if (loaded?.signature === signature) return loaded;
  try {
    loaded = parseWidths(Storage.getItemSync(KEY), signature);
  } catch {
    loaded = emptyWidthCache(signature);
  }
  return loaded;
}

/** Writes the widths when something new was measured. */
export function keepWidthCache(cache: WidthCache): void {
  if (!cache.dirty) return;
  try {
    Storage.setItemSync(KEY, serializeWidths(cache));
    cache.dirty = false;
  } catch {
    // Kept in memory for this run; measured again next time.
  }
}
