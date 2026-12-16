import type { SavedWord } from '@/db/savedWords';

import { filterWords, NO_SOURCE, sourceFilters, sourceKey } from '../filters';

let nextId = 1;
function word(source: Partial<SavedWord>): SavedWord {
  return {
    id: nextId++,
    surface: 'word',
    normalized: 'word',
    sentence: 'A word.',
    spans: [[2, 6]],
    sourceType: source.sourceTextId ? 'text' : 'manual',
    sourceTextId: null,
    sourceLabel: null,
    note: null,
    createdAt: 0,
    ...source,
  };
}

const words = [
  word({ sourceLabel: 'My Book' }),
  word({}),
  word({ sourceTextId: 'cafe' }),
  word({ sourceTextId: 'gone' }),
  word({ sourceTextId: 'cafe' }),
  word({}),
];
const titleOf = (id: string) => (id === 'cafe' ? 'The Café' : undefined);

describe('sourceKey', () => {
  it('tells in-app texts, books and unlabelled words apart', () => {
    expect(words.map(sourceKey)).toEqual([
      'book:My Book',
      NO_SOURCE,
      'text:cafe',
      'text:gone',
      'text:cafe',
      NO_SOURCE,
    ]);
  });

  it('does not confuse a book named like a text id', () => {
    expect(sourceKey(word({ sourceLabel: 'cafe' }))).not.toBe(sourceKey(words[2]));
  });
});

describe('sourceFilters', () => {
  it('lists each source once with its count, unlabelled last', () => {
    expect(sourceFilters(words, titleOf)).toEqual([
      { key: 'book:My Book', label: 'My Book', count: 1 },
      { key: 'text:cafe', label: 'The Café', count: 2 },
      { key: 'text:gone', label: 'gone', count: 1 },
      { key: NO_SOURCE, label: null, count: 2 },
    ]);
  });

  it('is empty without words', () => {
    expect(sourceFilters([], titleOf)).toEqual([]);
  });
});

describe('filterWords', () => {
  it('returns everything without a filter', () => {
    expect(filterWords(words, null)).toBe(words);
  });

  it('keeps the words of one source', () => {
    expect(filterWords(words, 'text:cafe')).toEqual([words[2], words[4]]);
    expect(filterWords(words, NO_SOURCE)).toEqual([words[1], words[5]]);
    expect(filterWords(words, 'text:missing')).toEqual([]);
  });
});
