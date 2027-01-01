import { Storage } from 'expo-sqlite/kv-store';

import { EXPLANATION_LANGUAGES, type ExplanationLanguage } from '@/content/languages';

const KEY = 'explanation_language';

/**
 * The language words are explained in, as the user left it: read at once
 * when the app starts, because the texts and the word store are put
 * together for one language. Turkish when nothing was chosen. Never throws.
 */
export function readExplanationLanguage(): ExplanationLanguage {
  try {
    const kept = Storage.getItemSync(KEY);
    return EXPLANATION_LANGUAGES.find((language) => language === kept) ?? 'tr';
  } catch {
    return 'tr';
  }
}

/** Kept for the next start: the app has to be started again to take it. */
export function keepExplanationLanguage(language: ExplanationLanguage): void {
  try {
    Storage.setItemSync(KEY, language);
  } catch {
    // Not kept: the language stays as it was.
  }
}
