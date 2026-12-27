import { fsrs, generatorParameters, type Card, type Grade as FsrsGrade } from 'ts-fsrs';

import { GRADES, type CardPhase, type CardState, type Grade } from './cards';

/**
 * Thin wrapper around the open-source FSRS implementation (ts-fsrs), so the
 * rest of the app only sees CardState in plain numbers. No scheduling maths
 * lives here.
 */
export interface Scheduler {
  /** The card's state after it is answered with the given grade. */
  rate(state: CardState, grade: Grade, now: number): CardState;
  /** When the card would next be due for each grade, in UTC milliseconds. */
  preview(state: CardState, now: number): Record<Grade, number>;
}

function toFsrs(state: CardState): Card {
  return {
    due: new Date(state.due),
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsedDays,
    scheduled_days: state.scheduledDays,
    learning_steps: state.learningSteps,
    reps: state.reps,
    lapses: state.lapses,
    state: state.phase,
    last_review: state.lastReview === null ? undefined : new Date(state.lastReview),
  };
}

function fromFsrs(card: Card): CardState {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    phase: card.state as CardPhase,
    lastReview: card.last_review ? card.last_review.getTime() : null,
  };
}

/**
 * @param fuzz spreads review dates a little so cards saved together do not
 *   stay together forever. Tests turn it off to get exact dates.
 */
export function createScheduler({ fuzz = true }: { fuzz?: boolean } = {}): Scheduler {
  const engine = fsrs(generatorParameters({ enable_fuzz: fuzz }));
  // A phone's clock may be set back after an answer; the engine refuses a
  // time before the last answer, so such an answer counts as given then.
  const when = (state: CardState, now: number) => new Date(Math.max(now, state.lastReview ?? now));
  return {
    rate: (state, grade, now) =>
      fromFsrs(engine.next(toFsrs(state), when(state, now), grade as FsrsGrade).card),
    preview: (state, now) => {
      const card = toFsrs(state);
      const at = when(state, now);
      const due = {} as Record<Grade, number>;
      for (const grade of GRADES) {
        due[grade] = engine.next(card, at, grade as FsrsGrade).card.due.getTime();
      }
      return due;
    },
  };
}
