import type { SavedWord } from '@/db/savedWords';

import { searchWords } from '../search';

function word(surface: string, sentence: string, note: string | null = null): SavedWord {
  return {
    id: 0,
    surface,
    normalized: surface.toLowerCase(),
    sentence,
    spans: [[0, 1]],
    sourceType: 'manual',
    sourceTextId: null,
    sourceLabel: null,
    note,
    createdAt: 0,
  };
}

const words = [
  word('flicker', 'Lamps that flicker.', 'titremek'),
  word('gave … up', 'She gave it up.'),
  word('Queue', 'People queue at the door.', 'kuyruk; sıraya girmek'),
];

describe('searchWords', () => {
  it('keeps everything for an empty query', () => {
    expect(searchWords(words, '  ')).toBe(words);
  });

  it('searches the word, the sentence and the note, ignoring case', () => {
    expect(searchWords(words, 'QUEUE')).toEqual([words[2]]);
    expect(searchWords(words, 'lamps')).toEqual([words[0]]);
    expect(searchWords(words, 'kuyruk')).toEqual([words[2]]);
  });

  it('requires every term', () => {
    expect(searchWords(words, 'gave up')).toEqual([words[1]]);
    expect(searchWords(words, 'gave door')).toEqual([]);
  });
});
