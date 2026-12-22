import { Storage } from 'expo-sqlite/kv-store';

import { parseShelfFilter, type ShelfFilter } from '@/content/shelf';

const KEY = 'texts_filter';

/**
 * The filter the list of texts was left with, read at once so that the list
 * never shows everything first and narrows afterwards. Never throws.
 */
export function getShelfFilter(): ShelfFilter {
  try {
    return parseShelfFilter(Storage.getItemSync(KEY));
  } catch {
    return parseShelfFilter(null);
  }
}

export function keepShelfFilter(filter: ShelfFilter): void {
  try {
    Storage.setItemSync(KEY, JSON.stringify(filter));
  } catch {
    // Kept for this run only.
  }
}
