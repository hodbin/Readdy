import { newCardState, type CardState, type Grade } from '../cards';
import { createScheduler } from '../scheduler';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const scheduler = createScheduler({ fuzz: false });
const start = Date.UTC(2026, 11, 16, 9, 0);

/** Answers the card with each grade in turn, each time exactly when it is due. */
function answerWhenDue(grades: Grade[]): CardState {
  let state = newCardState(start);
  let now = start;
  for (const grade of grades) {
    state = scheduler.rate(state, grade, now);
    now = state.due;
  }
  return state;
}

describe('scheduler', () => {
  it('shows a new card again within minutes unless it was easy', () => {
    const card = newCardState(start);
    expect(scheduler.rate(card, 1, start).due - start).toBe(1 * MINUTE);
    expect(scheduler.rate(card, 3, start).due - start).toBe(10 * MINUTE);
    const easy = scheduler.rate(card, 4, start);
    expect(easy.due - start).toBeGreaterThanOrEqual(DAY);
    expect(easy.phase).toBe(2);
  });

  it('records the answer on the card', () => {
    const next = scheduler.rate(newCardState(start), 3, start);
    expect(next).toMatchObject({ phase: 1, reps: 1, lapses: 0, lastReview: start });
    expect(next.stability).toBeGreaterThan(0);
  });

  it('graduates to days after the learning steps and then spaces reviews further apart', () => {
    const graduated = answerWhenDue([3, 3]);
    expect(graduated.phase).toBe(2);
    expect(graduated.scheduledDays).toBeGreaterThanOrEqual(1);

    const intervals = [3, 4, 5, 6].map(
      (reviews) => answerWhenDue(Array<Grade>(reviews).fill(3)).scheduledDays,
    );
    for (let i = 1; i < intervals.length; i++) {
      expect(intervals[i]).toBeGreaterThan(intervals[i - 1]);
    }
  });

  it('brings a forgotten card back soon and counts the lapse', () => {
    const known = answerWhenDue([3, 3, 3, 3]);
    const forgotten = scheduler.rate(known, 1, known.due);
    expect(forgotten.phase).toBe(3);
    expect(forgotten.lapses).toBe(1);
    expect(forgotten.due - known.due).toBeLessThan(DAY);
    expect(forgotten.stability).toBeLessThan(known.stability);
  });

  it('gives longer waits for better grades', () => {
    const known = answerWhenDue([3, 3, 3]);
    const due = scheduler.preview(known, known.due);
    expect(due[1]).toBeLessThan(due[2]);
    expect(due[2]).toBeLessThanOrEqual(due[3]);
    expect(due[3]).toBeLessThan(due[4]);
  });

  it('previews exactly what rating would do, without changing the card', () => {
    const known = answerWhenDue([3, 3]);
    const copy = { ...known };
    const due = scheduler.preview(known, known.due);
    expect(known).toEqual(copy);
    for (const grade of [1, 2, 3, 4] as Grade[]) {
      expect(scheduler.rate(known, grade, known.due).due).toBe(due[grade]);
    }
  });

  it('is repeatable without fuzz and stays close to it with fuzz', () => {
    const known = answerWhenDue([3, 3, 3, 3, 3]);
    const exact = scheduler.rate(known, 3, known.due);
    expect(scheduler.rate(known, 3, known.due)).toEqual(exact);
    const fuzzed = createScheduler().rate(known, 3, known.due);
    expect(Math.abs(fuzzed.scheduledDays - exact.scheduledDays)).toBeLessThanOrEqual(
      Math.max(2, exact.scheduledDays * 0.25),
    );
  });

  it('still answers a card when the clock was set back after the last answer', () => {
    const state = answerWhenDue([3, 3, 3]);
    const earlier = (state.lastReview ?? start) - 2 * DAY;
    expect(() => scheduler.preview(state, earlier)).not.toThrow();
    expect(scheduler.rate(state, 3, earlier).due).toBeGreaterThan(state.lastReview ?? 0);
  });
});
