import { Storage } from 'expo-sqlite/kv-store';

/**
 * A design of the whole app: the plain one, or one with pictures and shapes
 * of its own (the owner, 2027-01-02: a few of them, the reader chooses).
 */
export const DESIGNS = ['classic', 'museum', 'brand', 'nature', 'winter'] as const;
export type Design = (typeof DESIGNS)[number];

const KEY = 'design';

/** The design the app was left in, read at once for the first frame. Never throws. */
export function getDesign(): Design {
  try {
    const value = Storage.getItemSync(KEY);
    return DESIGNS.includes(value as Design) ? (value as Design) : 'classic';
  } catch {
    return 'classic';
  }
}

export function keepDesign(design: Design): void {
  try {
    Storage.setItemSync(KEY, design);
  } catch {
    // Kept for this run only.
  }
}
