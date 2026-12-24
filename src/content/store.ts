import { UNIT_KINDS, type UnitKind } from './glossary';

/**
 * The prepared part of the word store (content/lexicon/): words and units
 * that no text of the app holds, each with a meaning in its dictionary form
 * and one example sentence. Unlike a text's explanations they belong to no
 * sentence of the user's: the screens show them as meanings that may differ.
 */
// "function" is every other single word: prepositions, conjunctions, pronouns, numbers.
const WORD_KINDS = ['noun', 'verb', 'adjective', 'adverb', 'function'] as const;
const STORE_UNIT_KINDS = UNIT_KINDS.filter((kind) => kind !== 'grammar');
export type StoreKind = (typeof WORD_KINDS)[number] | Exclude<UnitKind, 'grammar'>;
export const STORE_KINDS: StoreKind[] = [...WORD_KINDS, ...STORE_UNIT_KINDS] as StoreKind[];

export const isUnitKind = (kind: StoreKind): kind is Exclude<UnitKind, 'grammar'> =>
  !(WORD_KINDS as readonly string[]).includes(kind);

/** What is true in any language: kept in content/lexicon/en.json, sorted by word. */
export interface StoreEntry {
  /** Dictionary form, lower case: "allocate", "carry out". */
  word: string;
  kind: StoreKind;
  /** An original sentence with the word in this meaning. */
  example: string;
}

/** One language's side of an entry, under the key `storeKey`. */
export interface StoreMeaning {
  meaning: string;
  /** The example sentence translated. */
  example: string;
}
export type StoreMeanings = Record<string, StoreMeaning>;

export const storeKey = (entry: Pick<StoreEntry, 'word' | 'kind'>) => `${entry.word}|${entry.kind}`;

export type DraftedEntry = StoreEntry & { meaning: string; translation: string };

const WORD = /^[a-z]+(?:['-][a-z]+)*$/;

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z]+(?:['-][a-z]+)*/g) ?? [];

/** Whether a written form may be a form of a dictionary word: same word, or the same beginning. */
export function isFormOf(form: string, word: string): boolean {
  if (form === word) return true;
  // Regular endings change the last letters at most: "carried" and "carry", "bigger" and "big".
  const shared = Math.max(3, word.length - 2);
  return form.length >= word.length - 1 && form.slice(0, shared) === word.slice(0, shared);
}

function problemsOf(entry: DraftedEntry): string[] {
  const problems: string[] = [];
  if (!STORE_KINDS.includes(entry.kind)) problems.push(`unknown kind "${entry.kind}"`);
  const parts = entry.word.split(' ');
  if (!parts.every((part) => WORD.test(part)))
    problems.push('the word is not in lower-case letters');
  if (isUnitKind(entry.kind) ? parts.length < 2 : parts.length !== 1) {
    problems.push('a word is one word and a unit is several');
  }
  if (!entry.meaning || !entry.example || !entry.translation) problems.push('a part is empty');
  const inExample = wordsOf(entry.example);
  // A unit may be split in its example ("carried it out"): its words only have to be there.
  const missing = parts.filter(
    (part) => part.length > 2 && !inExample.some((form) => isFormOf(form, part)),
  );
  if (missing.length > 0) problems.push(`the example lacks "${missing.join(' ')}"`);
  return problems;
}

/**
 * Reads a draft, one entry a line:
 *
 *   allocate | verb | ayırmak, tahsis etmek | The council allocated more money to schools. | Belediye okullara daha çok para ayırdı.
 *
 * Empty lines and lines that start with % are skipped. A line with a
 * problem is left out and named.
 */
export function parseStoreDraft(source: string): { entries: DraftedEntry[]; problems: string[] } {
  const entries: DraftedEntry[] = [];
  const problems: string[] = [];
  source.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('%')) return;
    const parts = line.split('|').map((part) => part.trim());
    if (parts.length !== 5) {
      problems.push(`line ${index + 1}: ${parts.length} parts instead of 5`);
      return;
    }
    const [word, kind, meaning, example, translation] = parts;
    const entry: DraftedEntry = { word, kind: kind as StoreKind, meaning, example, translation };
    const found = problemsOf(entry);
    if (found.length > 0) problems.push(`line ${index + 1} (${word}): ${found.join('; ')}`);
    else entries.push(entry);
  });
  return { entries, problems };
}

/** A meaning in another language for an entry that exists: "word | kind | meaning | translation". */
export interface DraftedMeaning extends StoreMeaning {
  key: string;
}

/**
 * Reads a draft of meanings in one language (prompts/lexicon-translate.md):
 *
 *   allocate | verb | asignar, destinar | El ayuntamiento asignó más dinero a las escuelas.
 *
 * `known` holds the keys of the entries; a line for another key is a problem.
 */
export function parseMeaningDraft(
  source: string,
  known: Set<string>,
): { meanings: DraftedMeaning[]; problems: string[] } {
  const meanings: DraftedMeaning[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  source.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('%')) return;
    const parts = line.split('|').map((part) => part.trim());
    const at = `line ${index + 1} (${parts[0]})`;
    if (parts.length !== 4) {
      problems.push(`${at}: ${parts.length} parts instead of 4`);
      return;
    }
    const [word, kind, meaning, example] = parts;
    const key = `${word}|${kind}`;
    if (!known.has(key)) problems.push(`${at}: no entry "${key}"`);
    else if (seen.has(key)) problems.push(`${at}: twice`);
    else if (!meaning || !example) problems.push(`${at}: a part is empty`);
    else if (meaning.toLowerCase() === word && word.length > 3)
      problems.push(`${at}: the meaning is the English word`);
    else {
      seen.add(key);
      meanings.push({ key, meaning, example });
    }
  });
  return { meanings, problems };
}

/**
 * Checks the stored files against each other. A language that is still
 * being written (`partial`) may lack entries, but holds nothing else.
 */
export function validateStore(entries: unknown, meanings: unknown, partial = false): string[] {
  if (!Array.isArray(entries)) return ['the entries are not a list'];
  if (!meanings || typeof meanings !== 'object') return ['the meanings are not an object'];
  const byKey = meanings as Record<string, Partial<StoreMeaning> | undefined>;
  const problems: string[] = [];
  const seen = new Set<string>();
  let last = '';
  for (const entry of entries as StoreEntry[]) {
    const key = storeKey(entry);
    if (seen.has(key)) problems.push(`${key}: twice`);
    seen.add(key);
    if (key < last) problems.push(`${key}: out of order`);
    last = key;
    const meaning = byKey[key];
    if (!meaning && partial) continue;
    const found = problemsOf({
      ...entry,
      meaning: meaning?.meaning ?? '',
      translation: meaning?.example ?? '',
    });
    problems.push(...found.map((problem) => `${key}: ${problem}`));
  }
  for (const key of Object.keys(byKey)) if (!seen.has(key)) problems.push(`${key}: no entry`);
  return problems;
}

export const STORE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type StoreLevel = (typeof STORE_LEVELS)[number];

/** The lowest level a word has in a table keyed by "word|kind". */
export function lowestLevels(table: Record<string, string>): Map<string, StoreLevel> {
  const lowest = new Map<string, StoreLevel>();
  for (const [key, level] of Object.entries(table)) {
    const word = key.slice(0, key.lastIndexOf('|'));
    const at = STORE_LEVELS.indexOf(level as StoreLevel);
    const before = lowest.get(word);
    if (at >= 0 && (!before || at < STORE_LEVELS.indexOf(before))) {
      lowest.set(word, level as StoreLevel);
    }
  }
  return lowest;
}
