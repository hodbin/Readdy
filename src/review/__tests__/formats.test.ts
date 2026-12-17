import {
  PARTICLES,
  buildQuestion,
  isBuiltCorrect,
  partQuestion,
  pickFormat,
} from '@/review/formats';

const first = () => 0;
const last = () => 0.999;

describe('partQuestion', () => {
  it('hides the particle of a split phrasal verb', () => {
    const sentence = 'She gave the plan up in the end.';
    const question = partQuestion(
      sentence,
      [
        [4, 8],
        [18, 20],
      ],
      first,
    );
    expect(question?.answer).toBe('up');
    expect(sentence.slice(...(question?.hole ?? [0, 0]))).toBe('up');
    expect(question?.options).toHaveLength(4);
    expect(new Set(question?.options).size).toBe(4);
    expect(question?.options).toContain('up');
    question?.options.forEach((option) => expect(PARTICLES).toContain(option));
  });

  it('takes the last particle of a longer phrase', () => {
    const sentence = 'We went out in spite of the rain.';
    expect(partQuestion(sentence, [[12, 23]], first)?.answer).toBe('of');
  });

  it('has nothing to ask for a single word or a phrase without a particle', () => {
    expect(partQuestion('She gave up.', [[4, 8]])).toBeNull();
    expect(partQuestion('It was heavy rain.', [[7, 17]])).toBeNull();
  });
});

describe('buildQuestion', () => {
  it('shuffles the words and never leaves them in order', () => {
    const question = buildQuestion('I missed the early bus again.', last);
    expect(question?.answer).toEqual(['I', 'missed', 'the', 'early', 'bus', 'again']);
    expect([...(question?.tiles ?? [])].sort()).toEqual([...(question?.answer ?? [])].sort());
    expect(question?.tiles).not.toEqual(question?.answer);
  });

  it('skips sentences that are too short or too long', () => {
    expect(buildQuestion('Nobody came.')).toBeNull();
    expect(
      buildQuestion('One two three four five six seven eight nine ten eleven twelve thirteen.'),
    ).toBeNull();
  });
});

describe('isBuiltCorrect', () => {
  it('compares the order and ignores capitals', () => {
    expect(isBuiltCorrect(['the', 'bus', 'left'], ['The', 'bus', 'left'])).toBe(true);
    expect(isBuiltCorrect(['bus', 'the', 'left'], ['The', 'bus', 'left'])).toBe(false);
    expect(isBuiltCorrect(['The', 'bus'], ['The', 'bus', 'left'])).toBe(false);
  });
});

describe('pickFormat', () => {
  it('asks the usual question the first time', () => {
    expect(pickFormat(['part', 'build'], true, last)).toBe('base');
  });

  it('later picks among the usual question and the formats that fit', () => {
    expect(pickFormat(['part', 'build'], false, first)).toBe('base');
    expect(pickFormat(['part', 'build'], false, last)).toBe('build');
    expect(pickFormat([], false, last)).toBe('base');
  });
});
