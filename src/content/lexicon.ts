import { irregularBases } from './irregular';
import { BOOK_WORDS } from '../../content/books/words';
import { LEXICON_ENTRIES, LEXICON_LEVELS, LEXICON_MEANINGS } from '../../content/lexicon';
import { tokenize } from '@/reader/tokenize';
import type { Span } from '@/reader/selection';

import { mergeGloss, type SentenceGloss, type UnitKind } from './glossary';
import { ALL_TEXTS, EXPLANATION_LANGUAGE } from './index';
import {
  isFormOf,
  isUnitKind,
  lowestLevels,
  storeKey,
  type StoreEntry,
  type StoreLevel,
  type StoreMeanings,
} from './store';
import type { ReadingText } from './types';

/**
 * The word store: every meaning prepared for the app's texts and their
 * explained example sentences, found by word form instead of by place. It
 * answers for a sentence that has no explanation of its own (the user's own
 * text, an unexplained example). A meaning from here was written for another
 * sentence, so the screens say that it may differ; nothing is made up.
 */

/** One line shown when a word of a sentence is tapped. */
export interface Peek {
  /** The word as tapped, or its dictionary form. */
  word: string;
  meaning: string;
  /** Dictionary form and its meaning, when that says more: "miss: kaçırmak". */
  base: string | null;
  /**
   * Set when the store does not know the word itself and this is a word it
   * is built from ("compress" for "compression", the halves of "long-term").
   */
  related?: true;
  /** The word's CEFR level, where a list gives one (content/lexicon/SOURCES.md). */
  level?: StoreLevel;
}

let levels: Map<string, StoreLevel> | null = null;
/** The CEFR level of a dictionary form, when known: the lowest among its kinds. */
export function levelOf(word: string): StoreLevel | undefined {
  levels ??= lowestLevels(LEXICON_LEVELS);
  return levels.get(word.toLowerCase());
}

/** A unit of the store found in a sentence. */
export interface KnownUnit {
  /** Positions among the words handed in, ascending and next to each other. */
  words: number[];
  kind: UnitKind;
  base: string;
  meaning: string;
}

interface Sense {
  word: string;
  meaning: string;
  count: number;
}

interface UnitSense {
  kind: UnitKind;
  base: string;
  meaning: string;
  count: number;
}

interface Lexicon {
  /** By the word as written, lower case. */
  forms: Map<string, Sense[]>;
  /** By dictionary form. */
  lemmas: Map<string, Sense[]>;
  /** The dictionary form a written form was seen with most. */
  lemmaOf: Map<string, string>;
  /** By the unit's words in their dictionary forms, joined by a space. */
  units: Map<string, UnitSense[]>;
  longestUnit: number;
}

/** A meaning that only points at a phrase ("(wake up: uyandırmak)") says nothing on its own. */
const isPointer = (meaning: string) => /\([^)]*:[^)]*\)/.test(meaning);

function* glossesOf(texts: ReadingText[]): Generator<SentenceGloss> {
  for (const text of texts) {
    if (!text.glossary) continue;
    if (text.titleGloss) yield text.titleGloss;
    for (const paragraph of text.glossary) yield* paragraph;
    const sets = text.examples ?? [];
    for (let set = 0; set < sets.length; set++) {
      const sentences = sets[set].sentences;
      for (let n = 0; n < sentences.length; n++) {
        const analysis = sentences[n].analysis;
        const meaning = text.exampleMeanings?.[set]?.[n];
        if (analysis && typeof meaning === 'object') yield mergeGloss(analysis, meaning);
      }
    }
  }
}

function count<T extends { count: number }>(
  index: Map<string, T[]>,
  key: string,
  same: (sense: T) => boolean,
  make: () => T,
): void {
  const list = index.get(key) ?? [];
  const found = list.find(same);
  if (found) found.count += 1;
  else list.push(make());
  index.set(key, list);
}

const isRun = (words: number[]) => words.every((at, n) => n === 0 || at === words[n - 1] + 1);

/** The prepared entries with their meanings in the explanation language. */
export interface Prepared {
  entries: StoreEntry[];
  meanings: StoreMeanings;
}
const NOTHING_PREPARED: Prepared = { entries: [], meanings: {} };
const APP_PREPARED: Prepared = {
  entries: LEXICON_ENTRIES as StoreEntry[],
  meanings: (LEXICON_MEANINGS[EXPLANATION_LANGUAGE] ?? {}) as StoreMeanings,
};

/**
 * What the books add to the store. Their chapters are fetched, not carried,
 * so the app has only this summary of them (`npm run book-index` writes it):
 * the words and units no text and no prepared entry knows, and the written
 * forms that lead to a dictionary form ("crept" to "creep").
 */
export interface BookWords {
  /** Dictionary form and meaning, the meaning met most often first. */
  words: [word: string, meaning: string][];
  /** Written form to dictionary form, where no regular ending tells. */
  forms: Record<string, string>;
  /** Kind, dictionary form, its words in dictionary form, meaning. */
  units: [kind: UnitKind, base: string, words: string, meaning: string][];
}
const NO_BOOKS: BookWords = { words: [], forms: {}, units: [] };
const APP_BOOKS = (BOOK_WORDS[EXPLANATION_LANGUAGE] ?? NO_BOOKS) as BookWords;

function build(texts: ReadingText[], prepared: Prepared, books: BookWords = NO_BOOKS): Lexicon {
  const forms = new Map<string, Sense[]>();
  const lemmas = new Map<string, Sense[]>();
  const seenWith = new Map<string, Map<string, number>>();
  const units = new Map<string, UnitSense[]>();
  let longestUnit = 0;
  const glosses = [...glossesOf(texts)];

  for (const gloss of glosses) {
    for (const word of gloss.words) {
      const form = word.text.toLowerCase();
      if (word.lemma) {
        const tally = seenWith.get(form) ?? new Map<string, number>();
        tally.set(word.lemma.toLowerCase(), (tally.get(word.lemma.toLowerCase()) ?? 0) + 1);
        seenWith.set(form, tally);
      }
      const meaning = word.baseMeaning ?? word.meaning;
      if (word.pos === 'name' || isPointer(meaning)) continue;
      const headword = word.lemma ?? form;
      const same = (sense: Sense) => sense.word === headword && sense.meaning === meaning;
      const make = () => ({ word: headword, meaning, count: 1 });
      count(forms, form, same, make);
      if (word.lemma) count(lemmas, word.lemma.toLowerCase(), same, make);
    }
  }

  const lemmaOf = new Map<string, string>();
  for (const [form, tally] of seenWith) {
    lemmaOf.set(form, [...tally].sort((a, b) => b[1] - a[1])[0][0]);
  }

  for (const gloss of glosses) {
    for (const unit of gloss.units) {
      // A grammar pattern is explained for its sentence, not for its words, and
      // a base with a gap or a remark ("is that …?") names more than its words.
      // A unit with other words in between cannot be told apart from chance by its forms.
      if (unit.kind === 'grammar' || /[…(+]/.test(unit.base)) continue;
      if (unit.words.length < 2 || !isRun(unit.words) || !unit.meaning) continue;
      const key = unit.words
        .map((at) => plain(gloss.words[at]?.text.toLowerCase() ?? '', lemmaOf, lemmas))
        .join(' ');
      count(
        units,
        key,
        (sense) => sense.base === unit.base && sense.meaning === unit.meaning,
        () => ({ kind: unit.kind, base: unit.base, meaning: unit.meaning, count: 1 }),
      );
      longestUnit = Math.max(longestUnit, unit.words.length);
    }
  }

  const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
  for (const list of forms.values()) list.sort(byCount);
  for (const list of lemmas.values()) list.sort(byCount);
  for (const list of units.values()) list.sort(byCount);

  // Forms only the books hold, before any unit is filed by its plain words.
  for (const [form, lemma] of Object.entries(books.forms)) {
    if (!lemmaOf.has(form)) lemmaOf.set(form, lemma);
  }

  // The prepared entries come after what the texts say: a meaning that was
  // written for a sentence of the app has been met, these have not.
  for (const entry of prepared.entries) {
    const meaning = prepared.meanings[storeKey(entry)]?.meaning;
    if (!meaning) continue;
    if (isUnitKind(entry.kind)) {
      const parts = entry.word.split(' ');
      const key = parts.map((part) => plain(part, lemmaOf, lemmas)).join(' ');
      const list = units.get(key) ?? [];
      if (!list.some((sense) => sense.meaning === meaning)) {
        list.push({ kind: entry.kind, base: entry.word, meaning, count: 0 });
      }
      units.set(key, list);
      longestUnit = Math.max(longestUnit, parts.length);
      continue;
    }
    const sense = { word: entry.word, meaning, count: 0 };
    for (const index of [forms, lemmas]) {
      const list = index.get(entry.word) ?? [];
      if (!list.some((other) => other.word === entry.word && other.meaning === meaning)) {
        list.push(sense);
      }
      index.set(entry.word, list);
    }
  }
  // Last what only the books know: written for a sentence of an old book.
  for (const [word, meaning] of books.words) {
    const sense = { word, meaning, count: 0 };
    const key = word.toLowerCase();
    for (const index of [forms, lemmas]) {
      const list = index.get(key) ?? [];
      if (!list.some((other) => other.word === word && other.meaning === meaning)) list.push(sense);
      index.set(key, list);
    }
  }
  for (const [kind, base, words, meaning] of books.units) {
    const parts = words.split(' ');
    const key = parts.map((part) => plain(part, lemmaOf, lemmas)).join(' ');
    if (units.has(key)) continue;
    units.set(key, [{ kind, base, meaning, count: 0 }]);
    longestUnit = Math.max(longestUnit, parts.length);
  }
  return { forms, lemmas, lemmaOf, units, longestUnit };
}

const MAX_BOOK_MEANINGS = 2;
const A_WORD = /^\p{L}{2,}(-\p{L}+)*$/u;

/**
 * The summary of the books' chapters: what they know and the store built
 * from `texts` and `prepared` does not. Run by `npm run book-index`.
 */
export function summariseBooks(
  chapters: ReadingText[],
  texts: ReadingText[] = ALL_TEXTS,
  prepared: Prepared = APP_PREPARED,
): BookWords {
  const store = build(texts, prepared);
  const read = build(chapters, NOTHING_PREPARED);
  const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

  const senses = new Map<string, Sense[]>();
  for (const list of [...read.forms.values(), ...read.lemmas.values()]) {
    for (const sense of list) {
      // "26s", "No": a figure or an abbreviation teaches nothing elsewhere.
      if (!A_WORD.test(sense.word) || sensesOf(store, sense.word.toLowerCase())) continue;
      const known = senses.get(sense.word) ?? [];
      const same = known.find((other) => other.meaning === sense.meaning);
      if (same) same.count = Math.max(same.count, sense.count);
      else known.push({ ...sense });
      senses.set(sense.word, known);
    }
  }
  const words: BookWords['words'] = [...senses.keys()].sort(byText).flatMap((word) =>
    senses
      .get(word)!
      .sort((a, b) => b.count - a.count || byText(a.meaning, b.meaning))
      .slice(0, MAX_BOOK_MEANINGS)
      .map((sense): [string, string] => [word, sense.meaning]),
  );

  const known = new Set([...senses.keys()].map((word) => word.toLowerCase()));
  const forms: Record<string, string> = {};
  for (const form of [...read.lemmaOf.keys()].sort(byText)) {
    const lemma = read.lemmaOf.get(form)!;
    if (form === lemma || store.lemmaOf.has(form) || store.forms.has(form)) continue;
    // A possessive is tried without its ending anyway; a clipped word is no form.
    if (!A_WORD.test(form) || !A_WORD.test(lemma) || stemsOf(form).includes(lemma)) continue;
    if (form[0] !== lemma[0] || form.length < 4) continue;
    if (store.lemmas.has(lemma) || known.has(lemma)) forms[form] = lemma;
  }

  const units: BookWords['units'] = [];
  for (const words of [...read.units.keys()].sort(byText)) {
    const key = words
      .split(' ')
      .map((part) => plain(part, store.lemmaOf, store.lemmas))
      .join(' ');
    if (store.units.has(key)) continue;
    const sense = read.units.get(words)![0];
    units.push([sense.kind, sense.base, words, sense.meaning]);
  }
  return { words, forms, units };
}

const SHORTEST_STEM = 3;
const CLASSICAL_PLURALS: [string, string[]][] = [
  ['ices', ['ex', 'ix']],
  ['era', ['us']],
  ['ora', ['us']],
  ['ae', ['a']],
  ['es', ['is']],
  ['a', ['um', 'on']],
  ['i', ['us']],
];

/**
 * Dictionary forms a regular ending may hide: "allocates", "allocated",
 * "allocating" give "allocate" among others. Only a candidate the store
 * knows as a dictionary form is ever used, and only for a form it has not
 * seen as written.
 */
export function stemsOf(form: string): string[] {
  const found: string[] = [];
  const add = (stem: string) => {
    if (stem.length >= SHORTEST_STEM && !found.includes(stem)) found.push(stem);
  };
  const cut = (ending: string) => form.slice(0, form.length - ending.length);
  const undouble = (stem: string) =>
    /([b-df-hj-np-tv-z])\1$/.test(stem) ? stem.slice(0, -1) : stem;
  for (const base of irregularBases(form)) add(base);
  // "wolves", "knives", "policemen", "countrywomen".
  if (form.endsWith('ves')) {
    add(`${cut('ves')}f`);
    add(`${cut('ves')}fe`);
  }
  if (form.endsWith('men')) add(`${cut('men')}man`);
  if (form.endsWith('ies')) add(`${cut('ies')}y`);
  if (form.endsWith('es')) add(cut('es'));
  if (form.endsWith('s') && !form.endsWith('ss')) add(cut('s'));
  if (form.endsWith('ied')) add(`${cut('ied')}y`);
  // The plurals science keeps from Latin and Greek: "spectra", "criteria",
  // "nuclei", "larvae", "matrices", "hypotheses", "genera", "corpora".
  for (const [ending, singulars] of CLASSICAL_PLURALS) {
    if (form.length < ending.length + 3 || !form.endsWith(ending)) continue;
    for (const singular of singulars) add(`${cut(ending)}${singular}`);
  }
  for (const ending of ['ed', 'ing']) {
    if (!form.endsWith(ending)) continue;
    const stem = cut(ending);
    add(stem);
    add(`${stem}e`);
    add(undouble(stem));
  }
  return found;
}

/** Spellings the store may keep the other way: it is written in British English. */
const SPELLINGS: [RegExp, string][] = [
  [/iz(e|es|ed|ing|ation|ations|er|ers|able)$/, 'is$1'],
  [/yz(e|es|ed|ing)$/, 'ys$1'],
  [/or(s|ed|ing|ful|less)?$/, 'our$1'],
  // "favorable", "behavioral", "neighboring", "peritumoral".
  [/(behavi|col|fav|flav|harb|hon|hum|lab|neighb|od|rum|tum|vap)or(?=[a-z])/, '$1our'],
  [/er(s)?$/, 're$1'],
  [/og(s)?$/, 'ogue$1'],
  [/ense$/, 'ence'],
  [/l(ed|ing|er|ers)$/, 'll$1'],
  // Medicine and chemistry: "anemia", "ischemic", "pediatric", "edema", "sulfate".
  [/emi(a|as|c)$/, 'aemi$1'],
  [/^(an|hyper|hypo)?esthe/, '$1aesthe'],
  [/^(an|pro)?hem(?=[aeo])/, '$1haem'],
  [/^(ortho)?ped(?=i[ac]|o)/, '$1paed'],
  [/^etiolog/, 'aetiolog'],
  [/^edema/, 'oedema'],
  [/^esophag/, 'oesophag'],
  [/^estr(ogen|ous)/, 'oestr$1'],
  [/^gynec/, 'gynaec'],
  [/^(c)esarean/, '$1aesarean'],
  [/^fec(es|al)/, 'faec$1'],
  [/^leuk(a?)emi/, 'leukaemi'],
  [/(rrh|pn)ea(s|l|ic)?$/, '$1oea$2'],
  [/sulf/, 'sulph'],
  [/sulph/, 'sulf'],
  [/^aluminum/, 'aluminium'],
  [/^(a)ging$/, '$1geing'],
  [/^gray/, 'grey'],
  [/^artifact/, 'artefact'],
  [/^artefact/, 'artifact'],
];

/**
 * The same word in the other spelling: "standardized" gives "standardised",
 * "color" "colour"; with every rule that fits at once too
 * ("decolorization" gives "decolourisation").
 */
export function respell(form: string): string[] {
  const found: string[] = [];
  let all = form;
  for (const [pattern, other] of SPELLINGS) {
    if (!pattern.test(form)) continue;
    found.push(form.replace(pattern, other));
    all = all.replace(pattern, other);
  }
  if (all !== form && !found.includes(all)) found.push(all);
  return found;
}

/** Endings that make a new word of a word, with what may stand in their place. */
const DERIVED: [string, string[]][] = [
  ['ifications', ['ify']],
  ['ification', ['ify']],
  ['isations', ['ise']],
  ['isation', ['ise']],
  ['ations', ['', 'e', 'ate']],
  ['ation', ['', 'e', 'ate']],
  ['itions', ['e', 'ish']],
  ['ition', ['e', 'ish']],
  ['ctions', ['ct', 'ce']],
  ['ction', ['ct', 'ce']],
  ['ions', ['', 'e']],
  ['ion', ['', 'e']],
  ['ically', ['ic', 'ical']],
  ['ably', ['able']],
  ['ibly', ['ible']],
  ['ily', ['y']],
  ['ly', ['', 'le']],
  ['iness', ['y']],
  ['ness', ['']],
  ['ments', ['']],
  ['ment', ['']],
  ['abilities', ['able']],
  ['ability', ['able']],
  ['ibility', ['ible']],
  ['ities', ['', 'e']],
  ['ity', ['', 'e']],
  ['ers', ['', 'e']],
  ['er', ['', 'e']],
  ['ors', ['', 'e']],
  ['or', ['', 'e']],
  ['iest', ['y']],
  ['ier', ['y']],
  ['est', ['', 'e']],
  ['able', ['', 'e']],
  ['ible', ['', 'e']],
  ['ful', ['']],
  ['ous', ['', 'e']],
  ['ive', ['', 'e']],
  ['ical', ['ic', 'y']],
  ['al', ['', 'e']],
  ['ise', ['']],
  ['ist', ['', 'e']],
  ['ism', ['', 'e']],
  ['ance', ['', 'e', 'ant']],
  ['ence', ['', 'e', 'ent']],
];

/**
 * Words a word may be built from: "compression" gives "compress",
 * "happily" "happy", "bigger" "big". Endings that turn the meaning round
 * ("-less") and all prefixes ("un-") are left alone: the root would mislead.
 */
export function rootsOf(form: string): string[] {
  const found: string[] = [];
  const add = (root: string) => {
    if (root.length >= SHORTEST_STEM && root !== form && !found.includes(root)) found.push(root);
  };
  for (const [ending, others] of DERIVED) {
    if (!form.endsWith(ending)) continue;
    const stem = form.slice(0, form.length - ending.length);
    for (const other of others) add(stem + other);
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) add(stem.slice(0, -1));
  }
  return found;
}

/** A written form as its dictionary form when the store can tell, else as written. */
function plain(form: string, lemmaOf: Map<string, string>, lemmas: Map<string, Sense[]>): string {
  return lemmaOf.get(form) ?? stemsOf(form).find((stem) => lemmas.has(stem)) ?? form;
}

let appLexicon: Lexicon | null = null;
const lexiconOf = (texts?: ReadingText[], prepared?: Prepared) =>
  texts
    ? build(texts, prepared ?? NOTHING_PREPARED)
    : (appLexicon ??= build(ALL_TEXTS, APP_PREPARED, APP_BOOKS));

const MAX_FORM_MEANINGS = 3;

/**
 * What a word form means in the store, the meaning met most often first.
 * A form never seen as written is tried without a regular ending and in the
 * other spelling; failing that, a word it is built from or the parts of a
 * hyphenated word are given, marked `related`. Empty when the store knows
 * nothing of it.
 */
export function peekByForm(text: string, texts?: ReadingText[], prepared?: Prepared): Peek[] {
  const lexicon = lexiconOf(texts, prepared);
  // "the image’s size": the possessive is the same word.
  const form = text.toLowerCase().replace(/[’']s?$/, '');
  const exact =
    sensesOf(lexicon, form) ??
    respell(form)
      .map((other) => sensesOf(lexicon, other))
      .find(Boolean);
  if (exact) return exact.slice(0, MAX_FORM_MEANINGS).map(toPeek);

  // Not known as it stands: a word it is built from, marked as such.
  const plainForms = [form, ...stemsOf(form), ...respell(form)];
  for (const candidate of plainForms.flatMap(rootsOf)) {
    const senses = lexicon.lemmas.get(candidate);
    if (senses)
      return senses
        .slice(0, MAX_ROOT_MEANINGS)
        .map((sense) => ({ ...toPeek(sense), related: true }));
  }
  // "long-term", "computer-generated": what its parts mean.
  const parts = form.split('-').filter((part) => part.length > 1);
  if (parts.length < 2) return [];
  return parts.flatMap((part) =>
    (sensesOf(lexicon, part) ?? [])
      .slice(0, 1)
      .map((sense) => ({ ...toPeek(sense), related: true })),
  );
}

const MAX_ROOT_MEANINGS = 2;
const toPeek = ({ word, meaning }: Sense): Peek => {
  const level = levelOf(word);
  return level ? { word, meaning, base: null, level } : { word, meaning, base: null };
};

/** The meanings of a form as written, as a dictionary form, or without a regular ending. */
function sensesOf(lexicon: Lexicon, form: string): Sense[] | undefined {
  const known =
    lexicon.forms.get(form) ??
    lexicon.lemmas.get(form) ??
    // A form only a book holds ("strode"): what its dictionary form means.
    lexicon.lemmas.get(lexicon.lemmaOf.get(form) ?? '');
  if (known) return known;
  const stem = stemsOf(form).find((candidate) => lexicon.lemmas.has(candidate));
  return stem ? lexicon.lemmas.get(stem) : undefined;
}

/**
 * The units of the store that stand in a sentence, given its words in
 * order: the longest one at each place, none overlapping. Inflected forms
 * count ("filled up with" for "fill up with").
 */
export function knownUnits(
  words: readonly string[],
  texts?: ReadingText[],
  prepared?: Prepared,
): KnownUnit[] {
  const lexicon = lexiconOf(texts, prepared);
  const plainWords = words.map((word) =>
    plain(word.toLowerCase(), lexicon.lemmaOf, lexicon.lemmas),
  );
  const found: KnownUnit[] = [];
  let at = 0;
  while (at < plainWords.length) {
    let taken = 0;
    for (let size = Math.min(lexicon.longestUnit, plainWords.length - at); size >= 2; size--) {
      const sense = lexicon.units.get(plainWords.slice(at, at + size).join(' '))?.[0];
      if (!sense) continue;
      found.push({
        words: Array.from({ length: size }, (_, n) => at + n),
        kind: sense.kind,
        base: sense.base,
        meaning: sense.meaning,
      });
      taken = size;
      break;
    }
    at += taken || 1;
  }
  return found;
}

/** How much the store holds: dictionary forms and units. */
export function lexiconSize(texts?: ReadingText[]): { words: number; units: number } {
  const lexicon = lexiconOf(texts);
  return { words: lexicon.lemmas.size, units: lexicon.units.size };
}

/**
 * What the texts alone know: dictionary forms of words, and units by their
 * words in dictionary form. For choosing what is still to be prepared.
 */
export function knownByTexts(texts: ReadingText[] = ALL_TEXTS): {
  words: string[];
  units: string[];
} {
  const lexicon = build(texts, NOTHING_PREPARED);
  return { words: [...lexicon.lemmas.keys()].sort(), units: [...lexicon.units.keys()].sort() };
}

/** A prepared entry's example sentence, with the place of the word in it. */
export interface StoreExample {
  /** Dictionary form of the word or unit the sentence was written for. */
  word: string;
  meaning: string;
  sentence: string;
  translation: string;
  spans: Span[];
}

/** Where the words of an entry stand in its example: one span a word, in order. */
function spansIn(sentence: string, word: string): Span[] | null {
  const tokens = tokenize(sentence).filter((token) => token.isWord);
  const spans: Span[] = [];
  let from = 0;
  for (const part of word.split(' ')) {
    const at = tokens.findIndex(
      (token, index) => index >= from && isFormOf(token.text.toLowerCase(), part),
    );
    if (at < 0) return null;
    spans.push([tokens[at].start, tokens[at].end]);
    from = at + 1;
  }
  return spans;
}

let examplesByWord: Map<string, StoreExample[]> | null = null;

function buildStoreExamples(prepared: Prepared): Map<string, StoreExample[]> {
  const index = new Map<string, StoreExample[]>();
  for (const entry of prepared.entries) {
    const meaning = prepared.meanings[storeKey(entry)];
    const spans = meaning ? spansIn(entry.example, entry.word) : null;
    if (!meaning || !spans) continue;
    const list = index.get(entry.word) ?? [];
    list.push({
      word: entry.word,
      meaning: meaning.meaning,
      sentence: entry.example,
      translation: meaning.example,
      spans,
    });
    index.set(entry.word, list);
  }
  return index;
}

/**
 * The prepared example sentences for a word or phrase as the user picked
 * it ("allocated", "carried … out"): found by its dictionary form, one per
 * kind the store has it as. They show the word in its first dictionary
 * meaning, which need not be the meaning in the user's own sentence.
 */
export function storeExamples(surface: string, prepared?: Prepared): StoreExample[] {
  const index = prepared
    ? buildStoreExamples(prepared)
    : (examplesByWord ??= buildStoreExamples(APP_PREPARED));
  const parts = tokenize(surface.toLowerCase())
    .filter((token) => token.isWord)
    .map((token) => token.text.replace(/[’']s?$/, ''));
  if (parts.length === 0) return [];
  // Every part as it stands, respelt, or without a regular ending.
  const choices = parts.map((part) => [part, ...respell(part), ...stemsOf(part)]);
  if (parts.length === 1) {
    for (const candidate of choices[0]) {
      const found = index.get(candidate);
      if (found) return found;
    }
    return [];
  }
  // A phrase: the first part may be inflected ("carried out"), the others as written first.
  for (const head of choices[0]) {
    const found = index.get([head, ...parts.slice(1)].join(' '));
    if (found) return found;
  }
  return [];
}
