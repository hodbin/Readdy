import { useSyncExternalStore } from 'react';

import { loadReaderFont } from '@/device/readerFonts';
import { FONT_FAMILIES } from '@/reader/fonts';

import { readingFont } from './theme';

let ready = false;
const listeners = new Set<() => void>();

/** Makes the typeface of the large titles ready; asked for once, when the app starts. */
export function loadDisplayFont(): void {
  void loadReaderFont('garamond').then((ok) => {
    if (!ok || ready) return;
    ready = true;
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The typeface of a screen's large title: a fine, high-contrast serif of the
 * app's own (EB Garamond). Until its file is loaded, and if it cannot be,
 * the phone's serif.
 */
export function useDisplayFont(): string | undefined {
  const loaded = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
  return loaded ? FONT_FAMILIES.garamond?.regular : readingFont;
}
