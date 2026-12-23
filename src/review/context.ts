import type { Example } from '@/content/examples';
import type { SentenceGloss } from '@/content/glossary';
import { surfaceOf } from '@/content/examples';
import type { Span } from '@/reader/selection';

/** The sentence a card is asked in this time. */
export interface CardContext {
  sentence: string;
  spans: Span[];
  /** The word or phrase as it stands in this sentence; what a typed answer must match. */
  surface: string;
  /** Set for a prepared example; the text's own sentence has a full explanation instead. */
  translation: string | null;
  /** The explanation of every word of a prepared example, when it has one. */
  gloss: SentenceGloss | null;
  /** Whether this is the sentence the word was saved from. */
  original: boolean;
  /** Set for a sentence of the word store: the word may mean something else in the user's own. */
  loose?: true;
}

/**
 * Picks the sentence for a card. The first time a card is asked it is the
 * sentence the word was saved from; after that each of the prepared examples
 * and the original are equally likely, so the word is recognised and not the
 * sentence.
 *
 * @param random returns a number in [0, 1); injected so tests are repeatable
 */
export function pickContext(
  word: { sentence: string; spans: Span[]; surface: string },
  examples: Example[],
  firstTime: boolean,
  random: () => number = Math.random,
): CardContext {
  const pick = firstTime ? 0 : Math.floor(random() * (examples.length + 1));
  const example = examples[pick - 1];
  if (!example) {
    return {
      sentence: word.sentence,
      spans: word.spans,
      surface: word.surface,
      translation: null,
      gloss: null,
      original: true,
    };
  }
  return {
    sentence: example.sentence,
    spans: example.spans,
    surface: surfaceOf(example.sentence, example.spans),
    translation: example.translation,
    gloss: example.gloss,
    original: false,
    ...(example.loose ? { loose: true as const } : {}),
  };
}
