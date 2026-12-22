import * as Speech from 'expo-speech';

import { GAP } from '@/reader/selection';

/**
 * The better of the phone's own English voices, when it has one: phones
 * often speak with a plain voice although a finer one is installed. Only a
 * voice that works without a connection is taken. Looked up once; until
 * then, and when nothing better is found, the phone's usual voice speaks.
 */
let voice: string | null = null;
export function pickVoice(voices: readonly Speech.Voice[]): string | null {
  const english = voices.filter(
    (one) =>
      one.quality === Speech.VoiceQuality.Enhanced &&
      /^en[-_]/i.test(one.language) &&
      !/network/i.test(one.identifier),
  );
  const american = english.find((one) => /^en[-_]US/i.test(one.language));
  return (american ?? english[0])?.identifier ?? null;
}
Speech.getAvailableVoicesAsync()
  .then((voices) => {
    voice = pickVoice(voices);
  })
  .catch(() => {});

/**
 * Reads English text aloud with the phone's own voice; nothing leaves the
 * device. Starting a new text stops the one being read. Never throws: a phone
 * without an English voice simply stays silent.
 */
export function speakEnglish(text: string): void {
  try {
    void Speech.stop().catch(() => {});
    // A split phrase is read as its parts with a pause, not as "dot dot dot".
    Speech.speak(text.split(GAP).join(', '), {
      language: 'en-US',
      rate: 0.9,
      ...(voice ? { voice } : {}),
    });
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
