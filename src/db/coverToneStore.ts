import { Storage } from 'expo-sqlite/kv-store';

const KEY = 'own_cover_tones';

type Kept = Record<string, [string, string] | null>;

let loaded: Kept | null = null;

function all(): Kept {
  if (loaded) return loaded;
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(KEY) ?? '{}');
    loaded = parsed && typeof parsed === 'object' ? (parsed as Kept) : {};
  } catch {
    loaded = {};
  }
  return loaded;
}

/**
 * The two colours worked out of a kept cover picture, by the name of its
 * file: undefined when they were never worked out, null when the picture
 * could not be read. They stay on the device. Never throws.
 */
export function getCoverTones(name: string): [string, string] | null | undefined {
  return all()[name];
}

export function keepCoverTones(name: string, tones: [string, string] | null): void {
  const kept = all();
  kept[name] = tones;
  try {
    Storage.setItemSync(KEY, JSON.stringify(kept));
  } catch {
    // Kept in memory for this run; worked out again next time.
  }
}
