import { pickContext } from '../context';

const word = {
  sentence: 'She did not want to wake him up.',
  spans: [
    [20, 24],
    [29, 31],
  ] as [number, number][],
  surface: 'wake … up',
};
const examples = [
  {
    sentence: 'The noise woke me up at five.',
    spans: [
      [10, 14],
      [18, 20],
    ] as [number, number][],
    translation: 'Gürültü beni beşte uyandırdı.',
    gloss: null,
  },
  {
    sentence: 'Wake up, it is late.',
    spans: [[0, 7]] as [number, number][],
    translation: 'Uyan, geç oldu.',
    gloss: null,
  },
];

describe('pickContext', () => {
  it('asks a new card in the sentence it was saved from', () => {
    expect(pickContext(word, examples, true, () => 0.99)).toMatchObject({
      original: true,
      sentence: word.sentence,
      surface: 'wake … up',
      translation: null,
    });
  });

  it('later picks among the original and the examples', () => {
    expect(pickContext(word, examples, false, () => 0).original).toBe(true);
    expect(pickContext(word, examples, false, () => 0.5)).toMatchObject({
      sentence: 'The noise woke me up at five.',
      spans: [
        [10, 14],
        [18, 20],
      ],
      surface: 'woke … up',
      translation: 'Gürültü beni beşte uyandırdı.',
      original: false,
    });
    expect(pickContext(word, examples, false, () => 0.99).surface).toBe('Wake up');
  });

  it('stays with the original when there are no examples', () => {
    expect(pickContext(word, [], false, () => 0.99).original).toBe(true);
  });
});
