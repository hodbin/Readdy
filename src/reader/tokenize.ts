export interface Token {
  text: string;
  /** Character offsets into the sentence, half-open. */
  start: number;
  end: number;
  isWord: boolean;
  /** Position among the sentence's words, or -1 for punctuation and spaces. */
  wordIndex: number;
}

// Letters and digits, with inner apostrophes or hyphens: "don't", "well-known".
const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/** Splits a sentence into word and non-word tokens that together cover it exactly. */
export function tokenize(sentence: string): Token[] {
  const tokens: Token[] = [];
  let cursor = 0;
  let wordIndex = 0;
  for (const match of sentence.matchAll(WORD_PATTERN)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start > cursor) {
      tokens.push({
        text: sentence.slice(cursor, start),
        start: cursor,
        end: start,
        isWord: false,
        wordIndex: -1,
      });
    }
    tokens.push({ text: match[0], start, end, isWord: true, wordIndex: wordIndex++ });
    cursor = end;
  }
  if (cursor < sentence.length) {
    tokens.push({
      text: sentence.slice(cursor),
      start: cursor,
      end: sentence.length,
      isWord: false,
      wordIndex: -1,
    });
  }
  return tokens;
}

/** Form used to compare entries: lower case, straight apostrophes, single spaces. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
}
