import { meaningOf } from '@/content/meaning';
import type { SavedWord } from '@/db/savedWords';

/** Day.month.year in the device's time zone, e.g. 16.12.2026. */
export function formatDate(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Year-month-day for file names, e.g. 2026-12-16. */
export function fileDate(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function sourceOf(word: SavedWord, titleOf: (textId: string) => string | undefined): string {
  if (word.sourceTextId) return titleOf(word.sourceTextId) ?? word.sourceLabel ?? word.sourceTextId;
  return word.sourceLabel ?? '';
}

/**
 * The saved words as a table: a header row, then one row per entry.
 *
 * @param headers column titles: word, sentence, note, source, date
 */
export function wordRows(
  words: SavedWord[],
  headers: [string, string, string, string, string],
  titleOf: (textId: string) => string | undefined,
): string[][] {
  return [
    headers,
    ...words.map((word) => [
      word.surface,
      word.sentence,
      meaningOf(word) ?? '',
      sourceOf(word, titleOf),
      formatDate(word.createdAt),
    ]),
  ];
}
