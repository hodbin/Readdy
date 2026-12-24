import { ALL_TEXTS } from '..';
import { placeOf, scoreOf, validateQuiz } from '../quiz';

const SENTENCES = ['The farmers planted trees, and they grew fast.', 'Nobody expected this.'];

describe('validateQuiz', () => {
  it('accepts the three kinds of question', () => {
    expect(
      validateQuiz(
        [
          { kind: 'true-false', statement: 'The trees grew slowly.', answer: false },
          {
            kind: 'choice',
            question: 'Who planted?',
            options: ['Farmers', 'Children', 'Soldiers'],
            answer: 0,
          },
          {
            kind: 'reference',
            sentence: SENTENCES[0],
            word: 'they',
            options: ['the trees', 'the farmers', 'the fields'],
            answer: 0,
          },
        ],
        SENTENCES,
      ),
    ).toEqual([]);
  });

  it('names what is wrong', () => {
    const problems = validateQuiz(
      [
        { kind: 'true-false', statement: '', answer: 'yes' },
        { kind: 'choice', question: 'Who?', options: ['A', 'A', 'B'], answer: 3 },
        {
          kind: 'reference',
          sentence: 'Not in the text.',
          word: 'it',
          options: ['a', 'b', 'c'],
          answer: 0,
        },
        {
          kind: 'reference',
          sentence: SENTENCES[1],
          word: 'his',
          options: ['a', 'b', 'c'],
          answer: 0,
        },
        { kind: 'essay' },
      ],
      SENTENCES,
    );
    expect(problems).toHaveLength(7);
    expect(validateQuiz([], SENTENCES)).toHaveLength(1);
  });
});

describe('placeOf', () => {
  it('finds the whole word, not a part of another', () => {
    expect(placeOf('Then they said it.', 'he')).toBeNull();
    expect(placeOf('Then they said it.', 'they')).toEqual([5, 9]);
  });
});

it('gives the share of right answers', () => {
  expect(scoreOf(3, 4)).toBe(75);
  expect(scoreOf(0, 0)).toBe(0);
});

it('asks about every part of a text that has questions', () => {
  for (const text of ALL_TEXTS) {
    if (!text.quiz) continue;
    expect(text.quiz.length).toBeGreaterThanOrEqual(5);
    // The right answer is not always in the same place.
    const places = new Set(
      text.quiz.flatMap((item) => (item.kind === 'true-false' ? [] : [item.answer])),
    );
    expect(places.size).toBeGreaterThan(1);
  }
});
