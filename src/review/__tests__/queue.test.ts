import type { CardPhase, Direction } from '../cards';
import { describeInterval, clozeSentence } from '../present';
import { buildQueue, endOfStudyDay, startOfStudyDay, type QueueCard } from '../queue';

const now = new Date(2026, 11, 16, 10, 0).getTime();
let nextId = 1;
function card(wordId: number, direction: Direction, phase: CardPhase, due: number): QueueCard {
  return { id: nextId++, wordId, direction, phase, due };
}
const none = new Map<number, Set<number>>();
const ids = (cards: QueueCard[]) => cards.map((c) => c.id);

describe('buildQueue', () => {
  it('takes due and new cards and leaves future ones', () => {
    const due = card(1, 'recognize', 2, now - 5);
    const tomorrow = card(2, 'recognize', 2, endOfStudyDay(now));
    const learningLater = card(4, 'recognize', 1, now + 5);
    const fresh = card(3, 'recognize', 0, now + 999);
    const queue = buildQueue([tomorrow, learningLater, fresh, due], {
      now,
      answeredToday: none,
      newDoneToday: 0,
    });
    expect(ids(queue)).toEqual([due.id, fresh.id]);
  });

  it('takes a review that falls due later the same study day', () => {
    const tonight = card(1, 'recognize', 2, endOfStudyDay(now) - 1);
    const queue = buildQueue([tonight], { now, answeredToday: none, newDoneToday: 0 });
    expect(ids(queue)).toEqual([tonight.id]);
  });

  it('orders learning, then reviews by how overdue, then new by age', () => {
    const newOld = card(1, 'recognize', 0, 10);
    const newYoung = card(2, 'recognize', 0, 20);
    const reviewLate = card(3, 'recognize', 2, now - 500);
    const reviewLater = card(4, 'recognize', 2, now - 900);
    const learning = card(5, 'recognize', 1, now - 1);
    const relearning = card(6, 'recognize', 3, now - 2);
    const queue = buildQueue([newYoung, reviewLate, learning, newOld, reviewLater, relearning], {
      now,
      answeredToday: none,
      newDoneToday: 0,
    });
    expect(ids(queue)).toEqual(
      ids([relearning, learning, reviewLater, reviewLate, newOld, newYoung]),
    );
  });

  it('shows only one direction of a word per session, recognize first', () => {
    const recall = card(1, 'recall', 0, 10);
    const recognize = card(1, 'recognize', 0, 10);
    const queue = buildQueue([recall, recognize], { now, answeredToday: none, newDoneToday: 0 });
    expect(ids(queue)).toEqual([recognize.id]);
  });

  it('prefers the direction already in progress over a new one', () => {
    const recognizeNew = card(1, 'recognize', 0, 10);
    const recallDue = card(1, 'recall', 2, now - 1);
    const queue = buildQueue([recognizeNew, recallDue], {
      now,
      answeredToday: none,
      newDoneToday: 0,
    });
    expect(ids(queue)).toEqual([recallDue.id]);
  });

  it('holds a card back when the other direction was answered today', () => {
    const recognize = card(1, 'recognize', 1, now - 1);
    const recall = card(1, 'recall', 0, 10);
    const answeredToday = new Map([[1, new Set([recognize.id])]]);
    const queue = buildQueue([recognize, recall], { now, answeredToday, newDoneToday: 0 });
    // The card answered today may come back (learning step); its sibling waits.
    expect(ids(queue)).toEqual([recognize.id]);
    expect(buildQueue([recall], { now, answeredToday, newDoneToday: 0 })).toEqual([]);
  });

  it('caps new cards per day, counting those already introduced', () => {
    const fresh = [1, 2, 3, 4, 5].map((word) => card(word, 'recognize', 0, word));
    const review = card(9, 'recognize', 2, now - 1);
    const options = { now, answeredToday: none, newLimit: 3 };
    expect(buildQueue([...fresh, review], { ...options, newDoneToday: 0 })).toHaveLength(4);
    expect(ids(buildQueue([...fresh, review], { ...options, newDoneToday: 2 }))).toEqual([
      review.id,
      fresh[0].id,
    ]);
    expect(ids(buildQueue([...fresh, review], { ...options, newDoneToday: 7 }))).toEqual([
      review.id,
    ]);
  });
});

describe('study day', () => {
  it('starts at four in the morning', () => {
    const afternoon = new Date(2026, 11, 16, 15, 42, 7).getTime();
    expect(startOfStudyDay(afternoon)).toBe(new Date(2026, 11, 16, 4).getTime());
    expect(endOfStudyDay(afternoon)).toBe(new Date(2026, 11, 17, 4).getTime());
  });

  it('counts the small hours as the evening before', () => {
    const late = new Date(2026, 11, 17, 1, 30).getTime();
    expect(startOfStudyDay(late)).toBe(new Date(2026, 11, 16, 4).getTime());
    expect(startOfStudyDay(new Date(2026, 11, 17, 4).getTime())).toBe(
      new Date(2026, 11, 17, 4).getTime(),
    );
  });
});

describe('clozeSentence', () => {
  it('blanks out a word and reports where the blank is', () => {
    expect(clozeSentence('A long week.', [[7, 11]])).toEqual({
      sentence: 'A long _____.',
      spans: [[7, 12]],
    });
  });

  it('blanks every part of a split phrase', () => {
    const cloze = clozeSentence('She gave it up.', [
      [4, 8],
      [12, 14],
    ]);
    expect(cloze.sentence).toBe('She _____ it _____.');
    expect(cloze.spans.map(([a, b]) => cloze.sentence.slice(a, b))).toEqual(['_____', '_____']);
  });
});

describe('describeInterval', () => {
  const MIN = 60_000;
  const DAY = 1440 * MIN;
  it('picks a natural unit', () => {
    expect(describeInterval(10)).toEqual({ n: 1, unit: 'minute' });
    expect(describeInterval(10 * MIN)).toEqual({ n: 10, unit: 'minute' });
    expect(describeInterval(90 * MIN)).toEqual({ n: 2, unit: 'hour' });
    expect(describeInterval(3 * DAY)).toEqual({ n: 3, unit: 'day' });
    expect(describeInterval(60 * DAY)).toEqual({ n: 2, unit: 'month' });
    expect(describeInterval(548 * DAY)).toEqual({ n: 1.5, unit: 'year' });
  });
});
