// The prepared part of the word store: words and units the texts do not
// hold, with one example sentence each (en.json), and their meanings per
// explanation language, keyed by "word|kind" (tr.json, es.json, pt-BR.json). Written with
// prompts/lexicon.md and put in with `npm run lexicon`. levels.json holds
// CEFR levels from the CEFR-J Wordlist: see SOURCES.md.
import en from './en.json';
import levels from './levels.json';

export const LEXICON_ENTRIES: unknown = en;
/**
 * A language's meanings are loaded only when they are asked for: the app
 * explains in one language a run, and each file is several megabytes.
 */
export const LEXICON_MEANINGS: Record<string, unknown> = {
  get tr() {
    return require('./tr.json');
  },
  get es() {
    return require('./es.json');
  },
  get 'pt-BR'() {
    return require('./pt-BR.json');
  },
};
export const LEXICON_LEVELS: Record<string, string> = levels;
