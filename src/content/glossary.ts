import { GAP } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

/** What kind of multiword unit a group of words forms. */
export const UNIT_KINDS = [
  'phrasal-verb',
  'idiom',
  'fixed-phrase',
  'collocation',
  /** A verb group or construction ("had been working", "used to"). */
  'grammar',
] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  /** Articles, prepositions, pronouns, conjunctions, auxiliaries, particles. */
  'function',
  'name',
  'number',
] as const;
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

/** Words that have a dictionary form worth showing. */
const CONTENT: PartOfSpeech[] = ['noun', 'verb', 'adjective', 'adverb'];
export const isContent = (pos: PartOfSpeech) => CONTENT.includes(pos);

// --- Stored forms -----------------------------------------------------------

/**
 * What is true of an English sentence whatever language it is explained in;
 * kept in the text file. The word is repeated so that a text edited later
 * cannot drift from its analysis unnoticed.
 */
export interface SentenceAnalysis {
  words: [text: string, pos: PartOfSpeech, lemma?: string][];
  units?: {
    /** Positions among the sentence's words (Token.wordIndex), ascending. */
    words: number[];
    kind: UnitKind;
    /** Dictionary form of the unit: "wake up", "miss the bus". */
    base: string;
  }[];
}

export interface TextAnalysis {
  title: SentenceAnalysis;
  paragraphs: SentenceAnalysis[][];
}

/** The meanings of one sentence in one language, aligned with its analysis. */
export interface SentenceMeanings {
  /** The whole sentence translated. */
  text: string;
  /** Per word: the meaning here, and of the dictionary form for content words. */
  words: [here: string, base?: string][];
  /** Per unit of the analysis, in the same order. */
  units?: string[];
}

/** One language's explanations of one text (content/glossary/<language>/<id>.json). */
/**
 * An example sentence in one language: its translation alone, or, once the
 * sentence has an analysis, the translation with the meaning of every word.
 */
export type ExampleMeaning = string | SentenceMeanings;

/** The translation of an example, whichever way it is stored. */
export const exampleTranslation = (meaning: ExampleMeaning | undefined): string =>
  typeof meaning === 'string' ? meaning : (meaning?.text ?? '');

export interface GlossaryFile {
  id: string;
  language: string;
  title: SentenceMeanings;
  paragraphs: SentenceMeanings[][];
  /** Translations of the text's example sentences, set by set (see examples.ts). */
  examples?: ExampleMeaning[][];
}

// --- What the app works with --------------------------------------------------

export interface GlossWord {
  text: string;
  pos: PartOfSpeech;
  /** Dictionary form; null for function words, names and numbers. */
  lemma: string | null;
  /** Meaning in this sentence. */
  meaning: string;
  /** Meaning of the dictionary form. */
  baseMeaning: string | null;
}

export interface GlossUnit {
  words: number[];
  kind: UnitKind;
  base: string;
  meaning: string;
}

/** Analysis and meanings of one sentence put together. */
export interface SentenceGloss {
  translation: string;
  words: GlossWord[];
  units: GlossUnit[];
}

export type Glossary = SentenceGloss[][];

export function mergeGloss(analysis: SentenceAnalysis, meanings: SentenceMeanings): SentenceGloss {
  return {
    translation: meanings.text,
    words: analysis.words.map(([text, pos, lemma], index) => ({
      text,
      pos,
      lemma: lemma ?? null,
      meaning: meanings.words[index]?.[0] ?? '',
      baseMeaning: meanings.words[index]?.[1] ?? null,
    })),
    units: (analysis.units ?? []).map((unit, index) => ({
      ...unit,
      meaning: meanings.units?.[index] ?? '',
    })),
  };
}

export function splitGloss(gloss: SentenceGloss): {
  analysis: SentenceAnalysis;
  meanings: SentenceMeanings;
} {
  const analysis: SentenceAnalysis = {
    words: gloss.words.map((word) =>
      word.lemma ? [word.text, word.pos, word.lemma] : [word.text, word.pos],
    ),
  };
  const meanings: SentenceMeanings = {
    text: gloss.translation,
    words: gloss.words.map((word) =>
      word.baseMeaning ? [word.meaning, word.baseMeaning] : [word.meaning],
    ),
  };
  if (gloss.units.length > 0) {
    analysis.units = gloss.units.map(({ words, kind, base }) => ({ words, kind, base }));
    meanings.units = gloss.units.map((unit) => unit.meaning);
  }
  return { analysis, meanings };
}

// --- Checks -------------------------------------------------------------------

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim();
}

/** Problems of one sentence's analysis; empty when it fits the sentence. */
export function validateAnalysis(sentence: string, value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return ['analysis is missing'];
  const analysis = value as Record<string, unknown>;
  const words = tokenize(sentence).filter((token) => token.isWord);
  if (!Array.isArray(analysis.words)) return ['words are missing'];

  const problems: string[] = [];
  if (analysis.words.length !== words.length) {
    problems.push(`has ${analysis.words.length} analysed words for ${words.length} words`);
  }
  analysis.words.forEach((entry: unknown, index: number) => {
    if (!Array.isArray(entry) || entry.length < 2 || entry.length > 3) {
      problems.push(`word ${index} is not [word, kind of word, dictionary form]`);
      return;
    }
    const [text, pos, lemma] = entry as unknown[];
    const expected = words[index]?.text;
    if (expected !== undefined && text !== expected) {
      problems.push(`word ${index} is "${String(text)}" but the sentence has "${expected}"`);
    }
    if (!PARTS_OF_SPEECH.includes(pos as PartOfSpeech)) {
      problems.push(`word ${index} ("${String(text)}") has no kind of word`);
    } else if (isContent(pos as PartOfSpeech) !== isFilled(lemma)) {
      problems.push(
        `word ${index} ("${String(text)}") ` +
          (isFilled(lemma) ? 'must not have a dictionary form' : 'needs a dictionary form'),
      );
    }
  });

  if (analysis.units === undefined) return problems;
  if (!Array.isArray(analysis.units)) return [...problems, 'units must be a list'];
  const seen = new Set<string>();
  analysis.units.forEach((entry: unknown, index: number) => {
    if (typeof entry !== 'object' || entry === null) {
      problems.push(`unit ${index} is not an object`);
      return;
    }
    const unit = entry as Record<string, unknown>;
    const indexes = unit.words;
    if (
      !Array.isArray(indexes) ||
      indexes.length < 2 ||
      !indexes.every(
        (word, at) =>
          Number.isInteger(word) &&
          word >= 0 &&
          word < words.length &&
          (at === 0 || word > indexes[at - 1]),
      )
    ) {
      problems.push(`unit ${index} needs two or more ascending word positions`);
    } else {
      const key = indexes.join(',');
      if (seen.has(key)) problems.push(`unit ${index} repeats an earlier unit`);
      seen.add(key);
    }
    if (!UNIT_KINDS.includes(unit.kind as UnitKind)) problems.push(`unit ${index} has no kind`);
    if (!isFilled(unit.base)) problems.push(`unit ${index} has no dictionary form`);
  });
  return problems;
}

/** Problems of one sentence's meanings against its analysis. */
export function validateMeanings(analysis: SentenceAnalysis, value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return ['meanings are missing'];
  const meanings = value as Record<string, unknown>;
  const problems: string[] = [];
  if (!isFilled(meanings.text)) problems.push('the sentence has no translation');
  if (!Array.isArray(meanings.words) || meanings.words.length !== analysis.words.length) {
    return [...problems, `needs ${analysis.words.length} word meanings`];
  }
  meanings.words.forEach((entry: unknown, index: number) => {
    const [text, pos] = analysis.words[index];
    if (!Array.isArray(entry) || !isFilled(entry[0]) || entry.length > 2) {
      problems.push(`word ${index} ("${text}") has no meaning`);
    } else if (isContent(pos) !== isFilled(entry[1])) {
      problems.push(
        `word ${index} ("${text}") ` +
          (isFilled(entry[1])
            ? 'must not have a dictionary meaning'
            : 'needs the meaning of its dictionary form'),
      );
    }
  });
  const units = analysis.units ?? [];
  const given: unknown[] = Array.isArray(meanings.units) ? meanings.units : [];
  if (given.length !== units.length || !given.every(isFilled)) {
    problems.push(`needs ${units.length} unit meanings`);
  }
  return problems;
}

/** Problems of a text's analysis against its title and paragraphs. */
export function validateTextAnalysis(
  title: string,
  paragraphs: string[][],
  value: unknown,
): string[] {
  if (typeof value !== 'object' || value === null) return ['analysis is not an object'];
  const analysis = value as Record<string, unknown>;
  const problems = validateAnalysis(title, analysis.title).map((problem) => `title: ${problem}`);
  if (!Array.isArray(analysis.paragraphs) || analysis.paragraphs.length !== paragraphs.length) {
    return [...problems, 'analysis does not have one entry per paragraph'];
  }
  paragraphs.forEach((paragraph, p) => {
    const entries: unknown = (analysis.paragraphs as unknown[])[p];
    if (!Array.isArray(entries) || entries.length !== paragraph.length) {
      problems.push(`analysis paragraph ${p} does not have one entry per sentence`);
      return;
    }
    paragraph.forEach((sentence, s) => {
      for (const problem of validateAnalysis(sentence, entries[s])) {
        problems.push(`${p}.${s}: ${problem}`);
      }
    });
  });
  return problems;
}

/** Problems of one language's glossary file against the text's analysis. */
export function validateGlossaryFile(id: string, analysis: TextAnalysis, value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return ['glossary is not an object'];
  const file = value as Record<string, unknown>;
  const problems: string[] = [];
  if (file.id !== id) problems.push(`glossary is for "${String(file.id)}", not "${id}"`);
  if (!isFilled(file.language)) problems.push('glossary has no language');
  problems.push(...validateMeanings(analysis.title, file.title).map((p) => `title: ${p}`));
  if (!Array.isArray(file.paragraphs) || file.paragraphs.length !== analysis.paragraphs.length) {
    return [...problems, 'glossary does not have one entry per paragraph'];
  }
  analysis.paragraphs.forEach((paragraph, p) => {
    const entries: unknown = (file.paragraphs as unknown[])[p];
    if (!Array.isArray(entries) || entries.length !== paragraph.length) {
      problems.push(`glossary paragraph ${p} does not have one entry per sentence`);
      return;
    }
    paragraph.forEach((sentence, s) => {
      for (const problem of validateMeanings(sentence, entries[s])) {
        problems.push(`${p}.${s}: ${problem}`);
      }
    });
  });
  return problems;
}

/** The words and units of a text that example sentences can be written for. */
export function exampleTargets(
  analysis: TextAnalysis,
): { key: string; phrase: string; kind: string; base: string }[] {
  const targets: { key: string; phrase: string; kind: string; base: string }[] = [];
  const seen = new Set<string>();
  analysis.paragraphs.forEach((paragraph, p) =>
    paragraph.forEach((sentence, s) => {
      const add = (phrase: string, kind: string, base: string) => {
        const id = `${kind}|${base.toLowerCase()}`;
        if (seen.has(id)) return;
        seen.add(id);
        targets.push({ key: `${p}.${s}`, phrase, kind, base });
      };
      for (const unit of sentence.units ?? []) {
        if (unit.kind === 'grammar') continue;
        const phrase = unit.words
          .map(
            (word, at) =>
              (at > 0 && word !== unit.words[at - 1] + 1 ? '… ' : '') + sentence.words[word][0],
          )
          .join(' ');
        add(phrase, unit.kind, unit.base);
      }
      for (const [text, pos, lemma] of sentence.words) {
        if (isContent(pos) && lemma) add(text, pos, lemma);
      }
    }),
  );
  return targets;
}

// --- Lookup -------------------------------------------------------------------

/** A unit as shown to the user. */
export interface UnitInfo extends GlossUnit {
  /** The unit's words as they stand in the sentence; gaps shown as " … ". */
  text: string;
}

export interface Piece {
  text: string;
  meaning: string;
}

/**
 * What the prepared explanations say about a selection:
 * - `word`: one word; `unit` is set when the word belongs to a unit.
 * - `unit`: exactly the words of a unit.
 * - `part`: two or more words that are only a part of a unit.
 * - `loose`: words that do not form a unit; each piece is explained on its
 *   own (a unit lying wholly inside the selection counts as one piece).
 */
export type Lookup =
  | { kind: 'word'; word: GlossWord; unit: UnitInfo | null }
  | { kind: 'unit'; unit: UnitInfo }
  | { kind: 'part'; unit: UnitInfo }
  | { kind: 'loose'; pieces: Piece[] };

function textOf(gloss: SentenceGloss, indexes: number[]): string {
  let text = '';
  indexes.forEach((word, at) => {
    if (at > 0) text += word === indexes[at - 1] + 1 ? ' ' : GAP;
    text += gloss.words[word].text;
  });
  return text;
}

function info(gloss: SentenceGloss, unit: GlossUnit): UnitInfo {
  return { ...unit, text: textOf(gloss, unit.words) };
}

/** Looks a selection up in its sentence's explanation; never guesses. */
export function lookupSelection(
  gloss: SentenceGloss,
  wordIndexes: Iterable<number>,
): Lookup | null {
  const picked = [...new Set(wordIndexes)].sort((a, b) => a - b);
  if (picked.length === 0 || picked.some((word) => !gloss.words[word])) return null;
  const pickedSet = new Set(picked);
  // Smallest first, so that a word inside two units is given the tighter one.
  const units = [...gloss.units].sort((a, b) => a.words.length - b.words.length);
  // A word in "had been waiting for" is offered "waiting for" before the verb group.
  const holding = [
    ...units.filter((unit) => unit.kind !== 'grammar'),
    ...units.filter((unit) => unit.kind === 'grammar'),
  ].find(
    (unit) =>
      unit.words.length > picked.length && picked.every((word) => unit.words.includes(word)),
  );

  if (picked.length === 1) {
    return {
      kind: 'word',
      word: gloss.words[picked[0]],
      unit: holding ? info(gloss, holding) : null,
    };
  }
  const exact = units.find(
    (unit) => unit.words.length === picked.length && unit.words.every((w) => pickedSet.has(w)),
  );
  if (exact) return { kind: 'unit', unit: info(gloss, exact) };
  if (holding) return { kind: 'part', unit: info(gloss, holding) };

  // Largest units first; a word is explained once.
  const used = new Set<number>();
  const pieces: { at: number; piece: Piece }[] = [];
  for (const unit of [...units].reverse()) {
    if (!unit.words.every((word) => pickedSet.has(word) && !used.has(word))) continue;
    unit.words.forEach((word) => used.add(word));
    pieces.push({
      at: unit.words[0],
      piece: { text: textOf(gloss, unit.words), meaning: unit.meaning },
    });
  }
  for (const word of picked) {
    if (used.has(word)) continue;
    const { text, meaning } = gloss.words[word];
    pieces.push({ at: word, piece: { text, meaning } });
  }
  pieces.sort((a, b) => a.at - b.at);
  return { kind: 'loose', pieces: pieces.map((entry) => entry.piece) };
}
