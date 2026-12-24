import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import {
  addQuizResult,
  listQuizResults,
  listQuizResultsBetween,
  summariseQuizzes,
} from '../quizResults';
import { createMemoryDriver } from '../testing/memoryDriver';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

describe('quiz results', () => {
  it('keeps every run of a text, the latest first', async () => {
    await addQuizResult(db, 'the-slowest-drop', 6, 10, 1000);
    await addQuizResult(db, 'the-slowest-drop', 9, 10, 2000);
    await addQuizResult(db, 'the-empty-wall', 4, 8, 1500);
    expect(await listQuizResults(db, 'the-slowest-drop')).toEqual([
      { textId: 'the-slowest-drop', takenAt: 2000, right: 9, asked: 10 },
      { textId: 'the-slowest-drop', takenAt: 1000, right: 6, asked: 10 },
    ]);
  });

  it('keeps nothing for a run without questions and never more right than asked', async () => {
    await addQuizResult(db, 'a', 0, 0, 1);
    await addQuizResult(db, 'a', 12, 10, 2);
    expect(await listQuizResults(db, 'a')).toEqual([
      { textId: 'a', takenAt: 2, right: 10, asked: 10 },
    ]);
  });

  it('lists the runs of a stretch of time and sums them up', async () => {
    await addQuizResult(db, 'a', 5, 10, 100);
    await addQuizResult(db, 'b', 8, 10, 200);
    await addQuizResult(db, 'c', 1, 10, 300);
    const week = await listQuizResultsBetween(db, 100, 300);
    expect(week.map((result) => result.textId)).toEqual(['a', 'b']);
    expect(summariseQuizzes(week)).toEqual({ taken: 2, percent: 65 });
    expect(summariseQuizzes([])).toEqual({ taken: 0, percent: null });
  });
});
