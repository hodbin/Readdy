import { Storage } from 'expo-sqlite/kv-store';

import { parseProfile, type Profile } from '@/content/profile';

const KEY = 'profile';

/**
 * What the user answered when the app was first opened, read at once so
 * that the questions never flash before the tabs. Null: not asked yet.
 * Never throws; when the store cannot be read the questions are not asked.
 */
export function getProfile(): Profile | null {
  try {
    return parseProfile(Storage.getItemSync(KEY));
  } catch {
    return { level: null, interests: [], goal: null };
  }
}

export function keepProfile(profile: Profile): void {
  try {
    Storage.setItemSync(KEY, JSON.stringify(profile));
  } catch {
    // Asked again at the next start.
  }
}
