import type { Span } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

/**
 * How a card is asked this time. A card keeps its one schedule; the format
 * only varies the question, so that a word is not always met the same way.
 *
 * - `base`: the card's usual question (choose the meaning, or type the word)
 * - `part`: a phrase with one small word missing, chosen among particles
 * - `listen`: the sentence is read aloud instead of shown
 * - `build`: the sentence is put together from its shuffled words
 */
export type Format = 'base' | 'part' | 'listen' | 'build';

/** The small words a phrase turns on; one of them is what a `part` question hides. */
export const PARTICLES = [
  'about',
  'after',
  'at',
  'away',
  'back',
  'by',
  'down',
  'for',
  'from',
  'in',
  'into',
  'of',
  'off',
  'on',
  'out',
  'over',
  'through',
  'to',
  'up',
  'with',
];

const BUILD_MIN_WORDS = 4;
const BUILD_MAX_WORDS = 12;

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface PartQuestion {
  /** Where the missing word stands in the sentence. */
  hole: Span;
  answer: string;
  options: string[];
}

/**
 * A question about the particle of a phrase ("gave ___ smoking"): the last
 * particle among the marked words is hidden and asked among three others.
 * Null for a single word or a phrase without a particle.
 *
 * @param random returns a number in [0, 1); injected so tests are repeatable
 */
export function partQuestion(
  sentence: string,
  spans: Span[],
  random: () => number = Math.random,
): PartQuestion | null {
  const marked = tokenize(sentence).filter(
    (token) =>
      token.isWord && spans.some(([start, end]) => token.start >= start && token.end <= end),
  );
  if (marked.length < 2) return null;
  const hidden = [...marked]
    .reverse()
    .find((token) => PARTICLES.includes(token.text.toLowerCase()));
  if (!hidden) return null;
  const answer = hidden.text.toLowerCase();
  const wrong = shuffled(
    PARTICLES.filter((particle) => particle !== answer),
    random,
  ).slice(0, 3);
  return {
    hole: [hidden.start, hidden.end],
    answer,
    options: shuffled([answer, ...wrong], random),
  };
}

export interface BuildQuestion {
  /** The words of the sentence in a shuffled order. */
  tiles: string[];
  /** The words in the right order. */
  answer: string[];
}

/**
 * The words of a short sentence, shuffled, to be put back in order. Null for
 * a sentence too short to be a task or too long for a phone screen.
 */
export function buildQuestion(
  sentence: string,
  random: () => number = Math.random,
): BuildQuestion | null {
  const answer = tokenize(sentence)
    .filter((token) => token.isWord)
    .map((token) => token.text);
  if (answer.length < BUILD_MIN_WORDS || answer.length > BUILD_MAX_WORDS) return null;
  let tiles = shuffled(answer, random);
  // A shuffle may leave the sentence as it was; then turn it round once.
  if (tiles.every((tile, index) => tile === answer[index])) tiles = [...tiles.slice(1), tiles[0]];
  return { tiles, answer };
}

/** Whether the words stand in the sentence's order; capitals do not matter. */
export function isBuiltCorrect(built: string[], answer: string[]): boolean {
  return (
    built.length === answer.length &&
    built.every((word, index) => word.toLowerCase() === answer[index].toLowerCase())
  );
}

/**
 * Picks how a card is asked. The first time it is the usual question; after
 * that the usual one and each format that fits the card are equally likely.
 */
export function pickFormat(
  available: Format[],
  firstTime: boolean,
  random: () => number = Math.random,
): Format {
  if (firstTime) return 'base';
  const all: Format[] = ['base', ...available];
  return all[Math.floor(random() * all.length)];
}
