// What the books add to the word store, per explanation language: the
// words and units of their chapters that nothing else in the app knows.
// Written by `npm run book-index`; see `BookWords` in src/content/lexicon.ts.
import tr from './tr.json';

export const BOOK_WORDS: Record<string, unknown> = { tr };
