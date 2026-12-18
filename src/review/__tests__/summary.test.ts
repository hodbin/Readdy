import { endOfStudyWeek, startOfStudyWeek, summariseWeek } from '../summary';

// Local times, so the tests hold in any time zone. 16 December 2026 is a Wednesday.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();

describe('startOfStudyWeek', () => {
  it('is Monday at the hour the study day starts', () => {
    expect(startOfStudyWeek(at(16, 12))).toBe(at(14, 4));
    expect(startOfStudyWeek(at(20, 23))).toBe(at(14, 4));
  });

  it('counts the small hours of Monday to the week before', () => {
    expect(startOfStudyWeek(at(14, 3, 59))).toBe(at(7, 4));
    expect(startOfStudyWeek(at(14, 4))).toBe(at(14, 4));
  });

  it('goes back whole weeks', () => {
    expect(startOfStudyWeek(at(16, 12), 1)).toBe(at(7, 4));
    expect(endOfStudyWeek(at(7, 4))).toBe(at(14, 4));
  });
});

describe('summariseWeek', () => {
  const start = at(14, 4);

  it('counts answers, right answers and the days studied', () => {
    const summary = summariseWeek(
      start,
      [
        { reviewedAt: at(14, 9), grade: 3, wordId: 1 },
        { reviewedAt: at(14, 9, 5), grade: 1, wordId: 2 },
        // After midnight still belongs to Wednesday's study day.
        { reviewedAt: at(17, 1), grade: 2, wordId: 1 },
        // Outside the week.
        { reviewedAt: at(13, 22), grade: 3, wordId: 1 },
        { reviewedAt: at(21, 5), grade: 3, wordId: 1 },
      ],
      [],
      [],
    );
    expect(summary.answers).toBe(3);
    expect(summary.correct).toBe(2);
    expect(summary.days).toEqual([true, false, true, false, false, false, false]);
    expect(summary.activeDays).toBe(2);
  });

  it('counts the words added and the texts read in the week only', () => {
    const summary = summariseWeek(start, [], [at(15, 10), at(20, 23), at(8, 10)], [at(16, 8)]);
    expect(summary.wordsAdded).toBe(2);
    expect(summary.textsRead).toBe(1);
  });

  it('lists the words missed most often, leaving deleted ones out', () => {
    const miss = (wordId: number | null, hour: number) => ({
      reviewedAt: at(15, hour),
      grade: 1,
      wordId,
    });
    const summary = summariseWeek(
      start,
      [miss(7, 9), miss(3, 10), miss(3, 11), miss(null, 12), miss(null, 13), miss(9, 14)],
      [],
      [],
    );
    expect(summary.hardest).toEqual([
      { wordId: 3, misses: 2 },
      { wordId: 7, misses: 1 },
      { wordId: 9, misses: 1 },
    ]);
  });

  it('is empty for a week without anything', () => {
    const summary = summariseWeek(start, [], [], []);
    expect(summary).toMatchObject({ answers: 0, correct: 0, activeDays: 0, hardest: [] });
  });
});
