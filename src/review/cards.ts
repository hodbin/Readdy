/**
 * Each saved word is practised in two directions, each with its own schedule:
 * - recognize: the sentence is shown, the user recalls the meaning;
 * - recall: the word is blanked out, the user recalls the word from the note.
 */
export type Direction = 'recognize' | 'recall';

export const DIRECTIONS: Direction[] = ['recognize', 'recall'];

/** FSRS card states: 0 new, 1 learning, 2 review, 3 relearning. */
export type CardPhase = 0 | 1 | 2 | 3;

/** 1 again, 2 hard, 3 good, 4 easy. */
export type Grade = 1 | 2 | 3 | 4;

export const GRADES: Grade[] = [1, 2, 3, 4];

/** The scheduling memory of one card. Times are UTC milliseconds. */
export interface CardState {
  due: number;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  phase: CardPhase;
  lastReview: number | null;
}

export function newCardState(due: number): CardState {
  return {
    due,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    phase: 0,
    lastReview: null,
  };
}
