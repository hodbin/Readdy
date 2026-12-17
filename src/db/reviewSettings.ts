import { NEW_CARDS_PER_DAY } from '@/review/queue';

import type { DbDriver } from './driver';
import { getSetting, setSetting } from './settings';

export interface ReviewSettings {
  newPerDay: number;
  practiceSize: number;
  reminderOn: boolean;
  reminderHour: number;
  reminderMinute: number;
  haptics: boolean;
  /** Whether review may ask by reading a sentence aloud. */
  listening: boolean;
}

export const NEW_PER_DAY_OPTIONS = [5, 10, 20, 30, 50];
export const PRACTICE_SIZE_OPTIONS = [10, 20, 30, 50];

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = {
  newPerDay: NEW_CARDS_PER_DAY,
  practiceSize: 20,
  reminderOn: false,
  reminderHour: 20,
  reminderMinute: 0,
  haptics: true,
  listening: true,
};

const KEYS: Record<keyof ReviewSettings, string> = {
  newPerDay: 'review.newPerDay',
  practiceSize: 'review.practiceSize',
  reminderOn: 'reminder.on',
  reminderHour: 'reminder.hour',
  reminderMinute: 'reminder.minute',
  haptics: 'review.haptics',
  listening: 'review.listening',
};

/** A stored whole number within range, or the fallback if missing or damaged. */
function numberIn(value: string | null, min: number, max: number, fallback: number): number {
  const n = Number(value);
  return value !== null && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export async function loadReviewSettings(db: DbDriver): Promise<ReviewSettings> {
  const d = DEFAULT_REVIEW_SETTINGS;
  const read = (key: keyof ReviewSettings) => getSetting(db, KEYS[key]);
  const flag = (value: string | null, fallback: boolean) =>
    value === null ? fallback : value === '1';
  return {
    newPerDay: numberIn(await read('newPerDay'), 1, 200, d.newPerDay),
    practiceSize: numberIn(await read('practiceSize'), 1, 200, d.practiceSize),
    reminderOn: flag(await read('reminderOn'), d.reminderOn),
    reminderHour: numberIn(await read('reminderHour'), 0, 23, d.reminderHour),
    reminderMinute: numberIn(await read('reminderMinute'), 0, 59, d.reminderMinute),
    haptics: flag(await read('haptics'), d.haptics),
    listening: flag(await read('listening'), d.listening),
  };
}

export async function saveReviewSettings(
  db: DbDriver,
  changes: Partial<ReviewSettings>,
): Promise<void> {
  for (const [key, value] of Object.entries(changes) as [
    keyof ReviewSettings,
    number | boolean,
  ][]) {
    await setSetting(
      db,
      KEYS[key],
      typeof value === 'boolean' ? (value ? '1' : '0') : String(value),
    );
  }
}
