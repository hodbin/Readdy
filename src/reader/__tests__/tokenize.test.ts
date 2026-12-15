import { normalize, tokenize } from '../tokenize';

describe('tokenize', () => {
  it('covers the sentence exactly', () => {
    const sentence = '"Wait," she said - don\'t go!';
    const tokens = tokenize(sentence);
    expect(tokens.map((t) => t.text).join('')).toBe(sentence);
    for (const token of tokens) {
      expect(sentence.slice(token.start, token.end)).toBe(token.text);
    }
  });

  it('separates words from punctuation and numbers them', () => {
    const words = tokenize('Hello, world.').filter((t) => t.isWord);
    expect(words.map((t) => [t.text, t.wordIndex])).toEqual([
      ['Hello', 0],
      ['world', 1],
    ]);
  });

  it('keeps apostrophes and hyphens inside a word', () => {
    const words = tokenize("It's a well-known café, isn’t it?")
      .filter((t) => t.isWord)
      .map((t) => t.text);
    expect(words).toEqual(["It's", 'a', 'well-known', 'café', 'isn’t', 'it']);
  });

  it('does not attach quotes or a trailing hyphen to a word', () => {
    const words = tokenize("'Stop' - now")
      .filter((t) => t.isWord)
      .map((t) => t.text);
    expect(words).toEqual(['Stop', 'now']);
  });

  it('handles empty and punctuation-only input', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize('...').every((t) => !t.isWord)).toBe(true);
  });
});

describe('normalize', () => {
  it('lower-cases, straightens apostrophes and collapses spaces', () => {
    expect(normalize('  Isn’t   IT ')).toBe("isn't it");
  });

  it('does not apply Turkish casing rules to English words', () => {
    expect(normalize('INSIST')).toBe('insist');
  });
});
