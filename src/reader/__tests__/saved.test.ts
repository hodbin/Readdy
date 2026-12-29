import type { SavedWord } from '@/db/savedWords';

import { entryAtWord, findEntry, savedWordIndexes, wordIndexesOfEntry } from '../saved';
import { buildSelection } from '../selection';
import { tokenize } from '../tokenize';

const SENTENCE = 'She gave it up after a week.';
const tokens = tokenize(SENTENCE);

function entry(sentence: string, wordIndexes: number[], id = 1): SavedWord {
  const selection = buildSelection(sentence, tokenize(sentence), wordIndexes)!;
  return {
    id,
    ...selection,
    sentence,
    sourceType: 'text',
    sourceTextId: 'sample',
    sourceLabel: null,
    note: null,
    createdAt: 0,
  };
}

const phrase = entry(SENTENCE, [1, 3], 1); // gave … up
const week = entry('A long week.', [2], 2);

describe('savedWordIndexes', () => {
  it('marks the saved place and other occurrences of saved single words', () => {
    expect([...savedWordIndexes([phrase, week], SENTENCE, tokens)]).toEqual([1, 3, 6]);
  });

  it('marks a phrase saved in another sentence where its words stand together', () => {
    const other = 'He gave up, and she gave it all up.';
    expect([...savedWordIndexes([phrase], other, tokenize(other))]).toEqual([1, 2]);
  });

  it('does not mark one word of a saved phrase alone', () => {
    const other = 'He gave me a week.';
    expect([...savedWordIndexes([phrase], other, tokenize(other))]).toEqual([]);
  });
});

describe('entryAtWord', () => {
  it('finds the entry a word belongs to in this sentence', () => {
    expect(entryAtWord([week, phrase], SENTENCE, tokens, 3)).toBe(phrase);
  });

  it('ignores words between the parts of a split phrase', () => {
    expect(entryAtWord([phrase], SENTENCE, tokens, 2)).toBeUndefined();
  });

  it('ignores a word that is only saved from another sentence', () => {
    expect(entryAtWord([week], SENTENCE, tokens, 6)).toBeUndefined();
  });
});

describe('wordIndexesOfEntry', () => {
  it('returns every word of the entry', () => {
    expect(wordIndexesOfEntry(phrase, tokens)).toEqual([1, 3]);
  });
});

describe('findEntry', () => {
  it('matches the exact word or phrase in the same sentence only', () => {
    expect(findEntry([phrase, week], SENTENCE, 'gave … up')).toBe(phrase);
    expect(findEntry([phrase, week], SENTENCE, 'gave')).toBeUndefined();
    expect(findEntry([phrase, week], SENTENCE, 'week')).toBeUndefined();
  });
});
