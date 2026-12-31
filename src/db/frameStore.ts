import { Storage } from 'expo-sqlite/kv-store';

import {
  emptyFrameCache,
  parseFrames,
  serializeFrames,
  type FrameCache,
} from '@/reader/frameCache';

const KEY = 'reader_frames';

let loaded: FrameCache | null = null;

/**
 * What the reader measured of its pages, read once per run of the app and at
 * once: the reader needs it for its first frame. Never throws.
 */
export function getFrameCache(): FrameCache {
  if (loaded) return loaded;
  try {
    loaded = parseFrames(Storage.getItemSync(KEY));
  } catch {
    loaded = emptyFrameCache();
  }
  return loaded;
}

export function keepFrameCache(cache: FrameCache): void {
  if (!cache.dirty) return;
  try {
    Storage.setItemSync(KEY, serializeFrames(cache));
    cache.dirty = false;
  } catch {
    // Kept in memory for this run; measured again next time.
  }
}
