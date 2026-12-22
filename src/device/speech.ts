import * as Speech from 'expo-speech';

import { GAP } from '@/reader/selection';

/**
 * Reads English text aloud with the phone's own voice; nothing leaves the
 * device. Starting a new text stops the one being read. Never throws: a phone
 * without an English voice simply stays silent.
 */
export function speakEnglish(text: string): void {
  try {
    void Speech.stop().catch(() => {});
    // A split phrase is read as its parts with a pause, not as "dot dot dot".
    Speech.speak(text.split(GAP).join(', '), { language: 'en-US', rate: 0.9 });
  } catch {
    // Speech is a convenience; ignore failures.
  }
}

/** Stops whatever is being read aloud. Never throws. */
export function stopSpeaking(): void {
  try {
    void Speech.stop().catch(() => {});
  } catch {
    // Nothing was being read.
  }
}
