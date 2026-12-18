import { buildSelection, findPhrase, splitBySpans } from '../selection';
import { tokenize } from '../tokenize';

const SENTENCE = 'She Gave it up, after a week.';
const tokens = tokenize(SENTENCE);

describe('buildSelection', () => {
  it('returns null when nothing is selected', () => {
    expect(buildSelection(SENTENCE, tokens, [])).toBeNull();
  });

  it('saves a single word', () => {
    expect(buildSelection(SENTENCE, tokens, [1])).toEqual({
      surface: 'Gave',
      normalized: 'gave',
      spans: [[4, 8]],
    });
  });

  it('merges neighbouring words into one span, whatever the tap order', () => {
    expect(buildSelection(SENTENCE, tokens, [6, 5])).toEqual({
      surface: 'a week',
      normalized: 'a week',
      spans: [[22, 28]],
    });
  });

  it('keeps a split phrase as separate spans', () => {
    expect(buildSelection(SENTENCE, tokens, [1, 3])).toEqual({
      surface: 'Gave … up',
      normalized: 'gave … up',
      spans: [
        [4, 8],
        [12, 14],
      ],
    });
  });

  it('includes punctuation between neighbouring words', () => {
    expect(buildSelection(SENTENCE, tokens, [3, 4])?.surface).toBe('up, after');
  });
});

describe('findPhrase', () => {
  it('prefers the word written the same way to an earlier one in another case', () => {
    const sentence = 'Guinness World Records lists the oldest in the world.';
    expect(findPhrase(sentence, 'world')?.spans).toEqual([[47, 52]]);
    expect(findPhrase(sentence, 'World')?.spans).toEqual([[9, 14]]);
    expect(findPhrase(sentence, 'GUINNESS')?.spans).toEqual([[0, 8]]);
  });

  it('finds a word regardless of case and takes the surface from the sentence', () => {
    expect(findPhrase(SENTENCE, 'gave')).toEqual({
      surface: 'Gave',
      normalized: 'gave',
      spans: [[4, 8]],
    });
  });

  it('finds a phrase', () => {
    expect(findPhrase(SENTENCE, 'a week')?.spans).toEqual([[22, 28]]);
  });

  it('finds a split phrase typed with dots or an ellipsis', () => {
    const expected = [
      [4, 8],
      [12, 14],
    ];
    expect(findPhrase(SENTENCE, 'gave ... up')?.spans).toEqual(expected);
    expect(findPhrase(SENTENCE, 'gave … up')?.spans).toEqual(expected);
  });

  it('matches whole words only', () => {
    expect(findPhrase(SENTENCE, 'wee')).toBeNull();
    expect(findPhrase('The cat sat.', 'at')).toBeNull();
  });

  it('returns null when the phrase is absent, out of order or empty', () => {
    expect(findPhrase(SENTENCE, 'give up')).toBeNull();
    expect(findPhrase(SENTENCE, 'up ... gave')).toBeNull();
    expect(findPhrase(SENTENCE, '  ')).toBeNull();
    expect(findPhrase(SENTENCE, '...')).toBeNull();
  });

  it('picks the first occurrence', () => {
    expect(findPhrase('The dog saw the other dog.', 'dog')?.spans).toEqual([[4, 7]]);
  });
});

describe('splitBySpans', () => {
  it('splits a sentence into plain and highlighted pieces', () => {
    expect(
      splitBySpans(SENTENCE, [
        [12, 14],
        [4, 8],
      ]),
    ).toEqual([
      { text: 'She ', highlighted: false },
      { text: 'Gave', highlighted: true },
      { text: ' it ', highlighted: false },
      { text: 'up', highlighted: true },
      { text: ', after a week.', highlighted: false },
    ]);
  });

  it('ignores spans that do not fit the sentence', () => {
    expect(splitBySpans('Hi.', [[1, 99]])).toEqual([{ text: 'Hi.', highlighted: false }]);
  });
});
