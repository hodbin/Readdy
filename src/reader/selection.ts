import { normalize, tokenize, type Token } from './tokenize';

/** Half-open character range [start, end) inside the sentence. */
export type Span = [start: number, end: number];

export interface Selection {
  /** Text as it appears in the sentence; gaps are shown as " … ". */
  surface: string;
  normalized: string;
  spans: Span[];
}

export const GAP = ' … ';

/**
 * Builds the saved form of the words picked in one sentence. Neighbouring
 * words merge into one span; words further apart become separate spans, so a
 * split phrase such as "gave it up" can be saved as "gave … up".
 *
 * @param wordIndexes positions among the sentence's words (Token.wordIndex)
 */
export function buildSelection(
  sentence: string,
  tokens: Token[],
  wordIndexes: Iterable<number>,
): Selection | null {
  const wanted = new Set(wordIndexes);
  const words = tokens.filter((token) => token.isWord && wanted.has(token.wordIndex));
  if (words.length === 0) return null;

  const spans: Span[] = [];
  let previous: Token | null = null;
  for (const word of words) {
    if (previous && word.wordIndex === previous.wordIndex + 1) {
      spans[spans.length - 1][1] = word.end;
    } else {
      spans.push([word.start, word.end]);
    }
    previous = word;
  }

  const surface = spans.map(([start, end]) => sentence.slice(start, end)).join(GAP);
  return { surface, normalized: normalize(surface), spans };
}

/**
 * Finds a typed word or phrase inside a sentence, ignoring case unless the
 * sentence has it in both forms. A gap can be
 * typed as "…" or "..." ("gave ... up"). Returns null when the phrase does not
 * occur in the sentence in that form.
 */
export function findPhrase(sentence: string, phrase: string): Selection | null {
  const tokens = tokenize(sentence);
  const sentenceWords = tokens.filter((token) => token.isWord);
  const parts = phrase
    .split(/…|\.{3}/)
    .map((part) =>
      tokenize(part)
        .filter((token) => token.isWord)
        .map((token) => ({ text: token.text, normalized: normalize(token.text) })),
    )
    .filter((part) => part.length > 0);
  if (parts.length === 0) return null;

  const picked: number[] = [];
  let from = 0;
  for (const part of parts) {
    // Written the same way wins over an earlier match that differs in case:
    // "world" is not the "World" of a name earlier in the sentence.
    let found = -1;
    for (const exact of [true, false]) {
      for (let i = from; found === -1 && i + part.length <= sentenceWords.length; i++) {
        const same = part.every((word, offset) => {
          const text = sentenceWords[i + offset].text;
          return exact ? text === word.text : normalize(text) === word.normalized;
        });
        if (same) found = i;
      }
    }
    if (found === -1) return null;
    for (let offset = 0; offset < part.length; offset++) picked.push(found + offset);
    from = found + part.length;
  }
  return buildSelection(sentence, tokens, picked);
}

/** Splits a sentence into plain and highlighted pieces for display. */
export function splitBySpans(
  sentence: string,
  spans: Span[],
): { text: string; highlighted: boolean }[] {
  const pieces: { text: string; highlighted: boolean }[] = [];
  let cursor = 0;
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (start < cursor || end > sentence.length || end <= start) continue;
    if (start > cursor) pieces.push({ text: sentence.slice(cursor, start), highlighted: false });
    pieces.push({ text: sentence.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < sentence.length) pieces.push({ text: sentence.slice(cursor), highlighted: false });
  return pieces;
}
