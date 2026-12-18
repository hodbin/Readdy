import type { SavedWord } from '@/db/savedWords';

/** Filter key for words added by hand without a book name. */
export const NO_SOURCE = 'none';

export interface SourceFilter {
  /** "text:<id>" for an in-app text, "book:<name>" for the user's book, or NO_SOURCE. */
  key: string;
  /** Null for NO_SOURCE; the screen supplies the translated label. */
  label: string | null;
  count: number;
}

export function sourceKey(word: SavedWord): string {
  if (word.sourceTextId) return `text:${word.sourceTextId}`;
  if (word.sourceLabel) return `book:${word.sourceLabel}`;
  return NO_SOURCE;
}

/**
 * The sources that have at least one saved word, in the order the words are
 * listed, with words that have no source last.
 *
 * @param titleOf title of an in-app text, or undefined if it no longer exists
 */
export function sourceFilters(
  words: SavedWord[],
  titleOf: (textId: string) => string | undefined,
): SourceFilter[] {
  const filters = new Map<string, SourceFilter>();
  for (const word of words) {
    const key = sourceKey(word);
    const existing = filters.get(key);
    if (existing) {
      existing.count++;
      continue;
    }
    const label = word.sourceTextId
      ? (titleOf(word.sourceTextId) ?? word.sourceLabel ?? word.sourceTextId)
      : word.sourceLabel;
    filters.set(key, { key, label, count: 1 });
  }
  const all = [...filters.values()];
  return [...all.filter((f) => f.key !== NO_SOURCE), ...all.filter((f) => f.key === NO_SOURCE)];
}

/** Words of one source; a null key means no filter. */
export function filterWords(words: SavedWord[], key: string | null): SavedWord[] {
  return key === null ? words : words.filter((word) => sourceKey(word) === key);
}
