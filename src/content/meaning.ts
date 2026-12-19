import type { SavedWord } from '@/db/savedWords';
import { wordIndexesOfEntry } from '@/reader/saved';
import { tokenize } from '@/reader/tokenize';

import type { Example } from './examples';
import {
  exampleTranslation,
  lookupSelection,
  mergeGloss,
  type Lookup,
  type SentenceGloss,
} from './glossary';
import { ALL_TEXTS } from './index';
import type { ReadingText } from './types';

type GlossIndex = Map<string, Map<string, SentenceGloss>>;

function buildIndex(texts: ReadingText[]): GlossIndex {
  const index: GlossIndex = new Map();
  for (const text of texts) {
    if (!text.glossary) continue;
    const bySentence = new Map<string, SentenceGloss>();
    if (text.titleGloss) bySentence.set(text.title, text.titleGloss);
    text.paragraphs.forEach((paragraph, p) =>
      paragraph.forEach((sentence, s) => {
        const gloss = text.glossary?.[p]?.[s];
        if (gloss) bySentence.set(sentence, gloss);
      }),
    );
    index.set(text.id, bySentence);
  }
  return index;
}

let appIndex: GlossIndex | null = null;

/** Own texts with explanations: known only while the app runs, read from the database. */
const ownTexts = new Map<string, ReadingText>();

/**
 * Lets saved words of an own text find its explanations. Only the meaning of
 * the saved entry itself comes from them: the stock of wrong answers and the
 * meanings shown for other sentences stay those of the app's texts.
 */
export function registerOwnText(text: ReadingText): void {
  ownTexts.set(text.id, text);
  appIndex = null;
}

export function forgetOwnText(textId: string): void {
  if (ownTexts.delete(textId)) appIndex = null;
}

const indexedTexts = () => [...ALL_TEXTS, ...ownTexts.values()];

type Entry = Pick<SavedWord, 'sentence' | 'spans' | 'sourceTextId'>;
type Noted = Entry & Pick<SavedWord, 'note'>;

/** The prepared explanation of an entry's sentence, if it comes from an in-app text. */
export function glossOf(entry: Entry, texts?: ReadingText[]): SentenceGloss | null {
  if (!entry.sourceTextId) return null;
  const index = texts ? buildIndex(texts) : (appIndex ??= buildIndex(indexedTexts()));
  return index.get(entry.sourceTextId)?.get(entry.sentence) ?? null;
}

/** What a saved entry is known to be, for showing and for asking. */
export interface Explained {
  /** Dictionary form: "miss", "wake up". */
  headword: string;
  /** Meaning of the dictionary form. */
  meaning: string;
  /** Meaning in the sentence, when that reads differently ("kaçırdı"). */
  here: string | null;
  /** Entries of one category can stand in for each other as wrong answers. */
  category: string;
}

/** A unit built on a verb is asked among such units, a noun phrase among noun phrases. */
function shapeOf(words: number[], gloss: SentenceGloss): string {
  const kinds = words.map((word) => gloss.words[word].pos);
  return kinds.includes('verb') ? 'verb' : kinds.includes('noun') ? 'noun' : 'other';
}

function explain(found: Lookup | null, gloss: SentenceGloss): Explained | null {
  if (found?.kind === 'word') {
    const { word } = found;
    const meaning = word.baseMeaning ?? word.meaning;
    return {
      headword: word.lemma ?? word.text,
      meaning,
      here: word.meaning !== meaning ? word.meaning : null,
      category: word.pos,
    };
  }
  if (found?.kind === 'unit') {
    const { unit } = found;
    return {
      headword: unit.base,
      meaning: unit.meaning,
      here: null,
      category: unit.kind === 'grammar' ? 'grammar' : `unit:${shapeOf(unit.words, gloss)}`,
    };
  }
  return null;
}

/**
 * The prepared explanation of a saved entry: set when it was saved from an
 * in-app text and is exactly one word or one marked unit of its sentence.
 * Anything else has none; the app does not make one up.
 */
export function explainEntry(entry: Entry, texts?: ReadingText[]): Explained | null {
  const gloss = glossOf(entry, texts);
  if (!gloss) return null;
  return explain(
    lookupSelection(gloss, wordIndexesOfEntry(entry as SavedWord, tokenize(entry.sentence))),
    gloss,
  );
}

export function preparedMeaning(entry: Entry, texts?: ReadingText[]): string | null {
  return explainEntry(entry, texts)?.meaning ?? null;
}

/** What the entry means to the user: their own note first, else the prepared meaning. */
export function meaningOf(entry: Noted): string | null {
  return entry.note?.trim() ? entry.note : preparedMeaning(entry);
}

/**
 * A prepared meaning as it may be shown while the word is still being asked:
 * a remark that names the sentence's own words ("(wake up: uyandırmak)") has
 * them blanked.
 */
export function withoutAnswer(meaning: string, sentence: string): string {
  const words = new Set(
    tokenize(sentence)
      .filter((token) => token.isWord)
      .map((token) => token.text.toLowerCase()),
  );
  return tokenize(meaning)
    .map((token) => (token.isWord && words.has(token.text.toLowerCase()) ? '…' : token.text))
    .join('');
}

/** The meaning to ask with: the user's note as it is, else the prepared one made safe. */
export function quizMeaning(entry: Noted): string | null {
  if (entry.note?.trim()) return entry.note;
  const prepared = preparedMeaning(entry);
  return prepared ? withoutAnswer(prepared, entry.sentence) : null;
}

let appPools: Map<string, string[]> | null = null;

/**
 * Every prepared meaning of one category in the texts: the stock of wrong
 * answers, so that a noun is asked among nouns and a phrase among phrases
 * however few words the user has saved.
 */
export function meaningPool(category: string, texts?: ReadingText[]): string[] {
  if (!texts && appPools) return appPools.get(category) ?? [];
  const pools = new Map<string, Set<string>>();
  const add = (found: Lookup | null, gloss: SentenceGloss) => {
    const explained = explain(found, gloss);
    if (!explained) return;
    const pool = pools.get(explained.category) ?? new Set<string>();
    pool.add(explained.meaning);
    pools.set(explained.category, pool);
  };
  for (const bySentence of buildIndex(texts ?? ALL_TEXTS).values()) {
    for (const gloss of bySentence.values()) {
      gloss.words.forEach((_, index) => add(lookupSelection(gloss, [index]), gloss));
      gloss.units.forEach((unit) => add(lookupSelection(gloss, unit.words), gloss));
    }
  }
  const lists = new Map([...pools].map(([key, pool]) => [key, [...pool]]));
  if (!texts) appPools = lists;
  return lists.get(category) ?? [];
}

type ExampleIndex = Map<string, Example[]>;
let appExamples: ExampleIndex | null = null;

const exampleKey = (textId: string, explained: Explained) =>
  [textId, explained.headword, explained.category, explained.meaning].join('|');

function buildExamples(texts: ReadingText[]): ExampleIndex {
  const index: ExampleIndex = new Map();
  for (const text of texts) {
    (text.examples ?? []).forEach((set, at) => {
      const gloss = text.glossary?.[set.at[0]]?.[set.at[1]];
      const explained = gloss && explain(lookupSelection(gloss, set.words), gloss);
      const translations = text.exampleMeanings?.[at];
      if (!explained || !translations) return;
      const key = exampleKey(text.id, explained);
      const list = index.get(key) ?? [];
      set.sentences.forEach((example, n) => {
        const meaning = translations[n];
        list.push({
          sentence: example.text,
          spans: example.spans,
          translation: exampleTranslation(meaning),
          gloss:
            example.analysis && typeof meaning === 'object'
              ? mergeGloss(example.analysis, meaning)
              : null,
        });
      });
      index.set(key, list);
    });
  }
  return index;
}

/**
 * Other sentences with the entry's word or unit in the same meaning. They
 * belong to a meaning, not to a place: the same word saved from another
 * sentence of the text, in the same sense, gets them too.
 */
export function examplesOf(entry: Entry, texts?: ReadingText[]): Example[] {
  const explained = explainEntry(entry, texts);
  if (!explained || !entry.sourceTextId) return [];
  const index = texts ? buildExamples(texts) : (appExamples ??= buildExamples(ALL_TEXTS));
  return index.get(exampleKey(entry.sourceTextId, explained)) ?? [];
}

/** One line shown when a word of a sentence is tapped. */
export interface Peek {
  /** The word as tapped, or its dictionary form. */
  word: string;
  meaning: string;
  /** Dictionary form and its meaning, when that says more: "miss: kaçırmak". */
  base: string | null;
}

/** A meaning that only points at a phrase ("(wake up: uyandırmak)") says nothing on its own. */
const isPointer = (meaning: string) => /\([^)]*:[^)]*\)/.test(meaning);

type FormIndex = Map<string, Peek[]>;
let appForms: FormIndex | null = null;

function buildForms(texts: ReadingText[]): FormIndex {
  const index: FormIndex = new Map();
  for (const bySentence of buildIndex(texts).values()) {
    for (const gloss of bySentence.values()) {
      for (const word of gloss.words) {
        const meaning = word.baseMeaning ?? word.meaning;
        if (word.pos === 'name' || isPointer(meaning)) continue;
        const key = word.text.toLowerCase();
        const list = index.get(key) ?? [];
        const headword = word.lemma ?? word.text.toLowerCase();
        if (!list.some((peek) => peek.word === headword && peek.meaning === meaning)) {
          list.push({ word: headword, meaning, base: null });
        }
        index.set(key, list);
      }
    }
  }
  return index;
}

const MAX_FORM_MEANINGS = 3;

/**
 * What a word form means somewhere in the texts: for a sentence that has no
 * explanation of its own (a prepared example). These are meanings prepared
 * for other sentences, so the screen says so; nothing is made up. Empty when
 * the form occurs in no text.
 */
export function peekByForm(text: string, texts?: ReadingText[]): Peek[] {
  const index = texts ? buildForms(texts) : (appForms ??= buildForms(ALL_TEXTS));
  return (index.get(text.toLowerCase()) ?? []).slice(0, MAX_FORM_MEANINGS);
}

/**
 * What a word of an explained sentence means there.
 *
 * While a card is still being asked, `asked` holds the positions of its
 * words: a word that shares a phrase with them is not explained (null),
 * because its explanation would be the answer, and the asked words are
 * blanked in any other explanation.
 */
export function peekInGloss(
  gloss: SentenceGloss,
  wordIndex: number,
  asked: number[] | null,
): Peek | null {
  const word = gloss.words[wordIndex];
  if (!word) return null;
  let meaning = word.meaning;
  if (asked) {
    if (asked.includes(wordIndex)) return null;
    const shared = gloss.units.some(
      (unit) => unit.words.includes(wordIndex) && unit.words.some((at) => asked.includes(at)),
    );
    if (shared) return null;
    const hidden = new Set(asked.map((at) => gloss.words[at]?.text.toLowerCase()));
    meaning = tokenize(meaning)
      .map((token) => (token.isWord && hidden.has(token.text.toLowerCase()) ? '…' : token.text))
      .join('');
  }
  return {
    word: word.text,
    meaning,
    base:
      word.lemma && word.baseMeaning && word.baseMeaning !== word.meaning
        ? `${word.lemma}: ${word.baseMeaning}`
        : null,
  };
}
