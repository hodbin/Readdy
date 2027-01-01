import { Storage } from 'expo-sqlite/kv-store';

/** The interface in the user's own language, or in English. */
export type InterfaceChoice = 'native' | 'en';

const KEY = 'interface_language';

/**
 * The language the interface was left in, read at once so that the app
 * never starts in one language and switches. Never throws.
 */
export function getInterfaceChoice(): InterfaceChoice {
  try {
    return Storage.getItemSync(KEY) === 'en' ? 'en' : 'native';
  } catch {
    return 'native';
  }
}

export function keepInterfaceChoice(choice: InterfaceChoice): void {
  try {
    Storage.setItemSync(KEY, choice);
  } catch {
    // Kept for this run only.
  }
}
