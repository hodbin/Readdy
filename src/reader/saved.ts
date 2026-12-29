import type { SavedWord } from '@/db/savedWords';

import { normalize, tokenize, type Token } from './tokenize';

function covers(entry: SavedWord, token: Token): boolean {
  return entry.spans.some(([start, end]) => token.start >= start && token.end <= end);
}

/**
 * Word positions to mark as saved in one sentence: the exact places that were
 * saved, plus every other occurrence of a saved word, and of a saved phrase
 * where its words stand together in the saved form (the owner, 2026-12-29).
 */
export function savedWordIndexes(
  saved: SavedWord[],
  sentence: string,
  tokens: Token[],
): Set<number> {
  const singleWords = new Set(
    saved.filter((entry) => !entry.normalized.includes(' ')).map((entry) => entry.normalized),
  );
  const phrases = new Set(
    saved.filter((entry) => entry.normalized.includes(' ')).map((entry) => entry.normalized),
  );
  const here = saved.filter((entry) => entry.sentence === sentence);
  const result = new Set<number>();
  const words = tokens.filter((token) => token.isWord);
  for (const token of words) {
    const savedHere = here.some((entry) => covers(entry, token));
    if (savedHere || singleWords.has(normalize(token.text))) result.add(token.wordIndex);
  }
  if (phrases.size > 0) {
    const forms = words.map((token) => normalize(token.text));
    for (const phrase of phrases) {
      // The words alone: a phrase saved with a gap ("gave … up") is also
      // marked where its words stand side by side.
      const parts = tokenize(phrase)
        .filter((token) => token.isWord)
        .map((token) => normalize(token.text));
      if (parts.length < 2) continue;
      for (let at = 0; at + parts.length <= forms.length; at++) {
        if (parts.every((part, i) => forms[at + i] === part)) {
          for (let i = 0; i < parts.length; i++) result.add(words[at + i].wordIndex);
        }
      }
    }
  }
  return result;
}

/** The entry saved from this sentence that includes the given word, if any. */
export function entryAtWord(
  saved: SavedWord[],
  sentence: string,
  tokens: Token[],
  wordIndex: number,
): SavedWord | undefined {
  const token = tokens.find((candidate) => candidate.isWord && candidate.wordIndex === wordIndex);
  if (!token) return undefined;
  return saved.find((entry) => entry.sentence === sentence && covers(entry, token));
}

/** The word positions an entry covers in its sentence. */
export function wordIndexesOfEntry(entry: SavedWord, tokens: Token[]): number[] {
  return tokens
    .filter((token) => token.isWord && covers(entry, token))
    .map((token) => token.wordIndex);
}

/** The entry for exactly this word or phrase in this sentence, if it is saved. */
export function findEntry(
  saved: SavedWord[],
  sentence: string,
  normalized: string,
): SavedWord | undefined {
  return saved.find((entry) => entry.sentence === sentence && entry.normalized === normalized);
}
