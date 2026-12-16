import { findPhrase } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

import {
  PARTS_OF_SPEECH,
  UNIT_KINDS,
  type GlossUnit,
  type GlossWord,
  type PartOfSpeech,
  type SentenceGloss,
  type UnitKind,
} from './glossary';

/**
 * The line format explanations are written in (see prompts/annotate.md):
 *
 *   ## 3.1
 *   = Planı bir hafta sonra bıraktı.
 *   She | function | o (kadın)
 *   gave | verb | (gave up: bıraktı) | give: vermek
 *   + phrasal-verb | gave … up | give up | bırakmak, vazgeçmek
 *
 * `=` is the sentence translated; then one line per word, in sentence order;
 * `+` lines name the units by their words, so nobody has to count positions.
 * Lines starting with `%` are comments. Runs written with version 1 of the
 * prompt (`word | meaning`, `+ kind | words | meaning`) are still read.
 */
export interface DraftSentence {
  translation: string;
  words: { text: string; pos: string | null; meaning: string; base: string | null }[];
  units: { kind: string; phrase: string; base: string | null; meaning: string }[];
}

export interface ParsedDraft {
  sentences: Map<string, DraftSentence>;
  problems: string[];
}

export function parseDraft(source: string): ParsedDraft {
  const sentences = new Map<string, DraftSentence>();
  const problems: string[] = [];
  let current: DraftSentence | null = null;
  source.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('%')) return;
    const where = `line ${index + 1}`;
    if (line.startsWith('##')) {
      const key = line.slice(2).trim();
      if (!key || sentences.has(key)) problems.push(`${where}: missing or repeated key "${key}"`);
      current = { translation: '', words: [], units: [] };
      sentences.set(key, current);
      return;
    }
    if (!current) {
      problems.push(`${where}: text before the first "## key" line`);
      return;
    }
    if (line.startsWith('=')) {
      current.translation = line.slice(1).trim();
      return;
    }
    const cells = line.split('|').map((cell) => cell.trim());
    if (line.startsWith('+')) {
      const kind = cells[0].slice(1).trim();
      if (cells.length === 4) {
        current.units.push({ kind, phrase: cells[1], base: cells[2], meaning: cells[3] });
      } else if (cells.length === 3) {
        current.units.push({ kind, phrase: cells[1], base: null, meaning: cells[2] });
      } else {
        problems.push(`${where}: a unit is "+ kind | words | dictionary form | meaning"`);
      }
    } else if (cells.length === 2) {
      current.words.push({ text: cells[0], pos: null, meaning: cells[1], base: null });
    } else if (cells.length === 3 || cells.length === 4) {
      current.words.push({
        text: cells[0],
        pos: cells[1],
        meaning: cells[2],
        base: cells[3] ?? null,
      });
    } else {
      problems.push(`${where}: a word is "word | kind | meaning | dictionary form: meaning"`);
    }
  });
  return { sentences, problems };
}

/**
 * Turns one drafted sentence into the form the app works with. Reports what
 * cannot be read at all; whether everything a text needs is there is checked
 * by the validators in glossary.ts when the draft is applied.
 */
export function resolveDraft(
  sentence: string,
  draft: DraftSentence,
): { gloss: SentenceGloss; problems: string[] } {
  const problems: string[] = [];
  const tokens = tokenize(sentence);
  const sentenceWords = tokens.filter((token) => token.isWord);
  if (draft.words.length !== sentenceWords.length) {
    problems.push(`has ${draft.words.length} explained words for ${sentenceWords.length} words`);
  }
  const words: GlossWord[] = draft.words.map((word, index) => {
    const expected = sentenceWords[index]?.text;
    if (expected !== undefined && word.text !== expected) {
      problems.push(`word ${index} is "${word.text}" but the sentence has "${expected}"`);
    }
    if (!word.meaning) problems.push(`word ${index} ("${word.text}") has no meaning`);
    if (word.pos !== null && !PARTS_OF_SPEECH.includes(word.pos as PartOfSpeech)) {
      problems.push(`word ${index} ("${word.text}") has unknown kind "${word.pos}"`);
    }
    let lemma: string | null = null;
    let baseMeaning: string | null = null;
    if (word.base !== null) {
      const colon = word.base.indexOf(':');
      lemma = colon < 0 ? '' : word.base.slice(0, colon).trim();
      baseMeaning = colon < 0 ? '' : word.base.slice(colon + 1).trim();
      if (!lemma || !baseMeaning) {
        problems.push(`word ${index} ("${word.text}") needs "dictionary form: meaning"`);
      }
    }
    return {
      text: word.text,
      pos: PARTS_OF_SPEECH.includes(word.pos as PartOfSpeech)
        ? (word.pos as PartOfSpeech)
        : 'function',
      lemma: lemma || null,
      meaning: word.meaning,
      baseMeaning: baseMeaning || null,
    };
  });

  const units: GlossUnit[] = [];
  const seen = new Set<string>();
  for (const unit of draft.units) {
    const found = findPhrase(sentence, unit.phrase);
    if (!found) {
      problems.push(`unit "${unit.phrase}" is not in the sentence`);
      continue;
    }
    if (!UNIT_KINDS.includes(unit.kind as UnitKind)) {
      problems.push(`unit "${unit.phrase}" has unknown kind "${unit.kind}"`);
      continue;
    }
    const indexes = tokens
      .filter(
        (token) =>
          token.isWord &&
          found.spans.some(([start, end]) => token.start >= start && token.end <= end),
      )
      .map((token) => token.wordIndex);
    if (indexes.length < 2) problems.push(`unit "${unit.phrase}" is a single word`);
    if (seen.has(indexes.join(','))) problems.push(`unit "${unit.phrase}" is given twice`);
    seen.add(indexes.join(','));
    if (!unit.meaning) problems.push(`unit "${unit.phrase}" has no meaning`);
    units.push({
      words: indexes,
      kind: unit.kind as UnitKind,
      base: unit.base ?? unit.phrase,
      meaning: unit.meaning,
    });
  }
  return { gloss: { translation: draft.translation, words, units }, problems };
}
