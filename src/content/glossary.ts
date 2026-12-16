import { GAP } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

/** What kind of multiword unit a group of words forms. */
export const UNIT_KINDS = ['phrasal-verb', 'idiom', 'fixed-phrase', 'collocation'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

/** Words of one sentence that carry a meaning together ("gave … up"). */
export interface GlossUnit {
  /** Positions among the sentence's words (Token.wordIndex), ascending. */
  words: number[];
  kind: UnitKind;
  /** Turkish meaning of the unit in this sentence. */
  tr: string;
}

/**
 * The prepared explanation of one sentence: every word with its Turkish
 * meaning in this sentence, and the multiword units. The English word is
 * repeated so that a text edited later cannot drift from its explanations
 * unnoticed.
 */
export interface SentenceGloss {
  words: [word: string, tr: string][];
  units?: GlossUnit[];
}

/** Explanations of a whole text, in the shape of its paragraphs. */
export type Glossary = SentenceGloss[][];

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim();
}

/** Problems of one sentence's explanation; empty when it fits the sentence. */
export function validateSentenceGloss(sentence: string, value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return ['explanation is missing'];
  const gloss = value as Record<string, unknown>;
  const words = tokenize(sentence).filter((token) => token.isWord);
  if (!Array.isArray(gloss.words)) return ['words are missing'];

  const problems: string[] = [];
  if (gloss.words.length !== words.length) {
    problems.push(`has ${gloss.words.length} explained words for ${words.length} words`);
  }
  gloss.words.forEach((pair: unknown, index: number) => {
    if (!Array.isArray(pair) || pair.length !== 2) {
      problems.push(`word ${index} is not a [word, meaning] pair`);
      return;
    }
    const expected = words[index]?.text;
    if (expected !== undefined && pair[0] !== expected) {
      problems.push(`word ${index} is "${String(pair[0])}" but the sentence has "${expected}"`);
    }
    if (!isFilled(pair[1])) problems.push(`word ${index} ("${String(pair[0])}") has no meaning`);
  });

  if (gloss.units === undefined) return problems;
  if (!Array.isArray(gloss.units)) return [...problems, 'units must be a list'];
  const seen = new Set<string>();
  gloss.units.forEach((entry: unknown, index: number) => {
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
    if (!isFilled(unit.tr)) problems.push(`unit ${index} has no meaning`);
  });
  return problems;
}

/** Problems of a text's glossary against its paragraphs. */
export function validateGlossary(paragraphs: string[][], value: unknown): string[] {
  if (!Array.isArray(value) || value.length !== paragraphs.length) {
    return ['glossary does not have one entry per paragraph'];
  }
  const problems: string[] = [];
  paragraphs.forEach((paragraph, p) => {
    const entries: unknown = value[p];
    if (!Array.isArray(entries) || entries.length !== paragraph.length) {
      problems.push(`glossary paragraph ${p} does not have one entry per sentence`);
      return;
    }
    paragraph.forEach((sentence, s) => {
      for (const problem of validateSentenceGloss(sentence, entries[s])) {
        problems.push(`glossary ${p}.${s}: ${problem}`);
      }
    });
  });
  return problems;
}

/** A unit as shown to the user. */
export interface UnitInfo {
  words: number[];
  kind: UnitKind;
  tr: string;
  /** The unit's words as they stand in the sentence; gaps shown as " … ". */
  text: string;
}

export interface Piece {
  text: string;
  tr: string;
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
  | { kind: 'word'; tr: string; unit: UnitInfo | null }
  | { kind: 'unit'; unit: UnitInfo }
  | { kind: 'part'; unit: UnitInfo }
  | { kind: 'loose'; pieces: Piece[] };

function textOf(gloss: SentenceGloss, indexes: number[]): string {
  let text = '';
  indexes.forEach((word, at) => {
    if (at > 0) text += word === indexes[at - 1] + 1 ? ' ' : GAP;
    text += gloss.words[word][0];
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
  const units = [...(gloss.units ?? [])].sort((a, b) => a.words.length - b.words.length);
  const holding = units.find(
    (unit) =>
      unit.words.length > picked.length && picked.every((word) => unit.words.includes(word)),
  );

  if (picked.length === 1) {
    const word = picked[0];
    return { kind: 'word', tr: gloss.words[word][1], unit: holding ? info(gloss, holding) : null };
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
    pieces.push({ at: unit.words[0], piece: { text: textOf(gloss, unit.words), tr: unit.tr } });
  }
  for (const word of picked) {
    if (used.has(word)) continue;
    pieces.push({ at: word, piece: { text: gloss.words[word][0], tr: gloss.words[word][1] } });
  }
  pieces.sort((a, b) => a.at - b.at);
  return { kind: 'loose', pieces: pieces.map((entry) => entry.piece) };
}
