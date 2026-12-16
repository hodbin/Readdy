import type { SavedWord } from '@/db/savedWords';

/**
 * Entries whose word, sentence or note contains every typed term, ignoring
 * case. An empty query keeps everything.
 */
export function searchWords(words: SavedWord[], query: string): SavedWord[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return words;
  return words.filter((word) => {
    const haystack = `${word.surface}\n${word.sentence}\n${word.note ?? ''}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
