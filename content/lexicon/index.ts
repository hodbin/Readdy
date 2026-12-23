// The prepared part of the word store: words and units the texts do not
// hold, with one example sentence each (en.json), and their meanings per
// explanation language, keyed by "word|kind" (tr.json). Written with
// prompts/lexicon.md and put in with `npm run lexicon`. levels.json holds
// CEFR levels from the CEFR-J Wordlist: see SOURCES.md.
import en from './en.json';
import levels from './levels.json';
import tr from './tr.json';

export const LEXICON_ENTRIES: unknown = en;
export const LEXICON_MEANINGS: Record<string, unknown> = { tr };
export const LEXICON_LEVELS: Record<string, string> = levels;
