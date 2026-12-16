import { findPhrase } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

import {
  UNIT_KINDS,
  validateSentenceGloss,
  type GlossUnit,
  type SentenceGloss,
  type UnitKind,
} from './glossary';

/**
 * The line format explanations are written in (see prompts/annotate.md):
 *
 *   ## 3.1
 *   She | o (kadın)
 *   gave | (gave up: bıraktı)
 *   + phrasal-verb | gave … up | bırakmak, vazgeçmek
 *
 * One `word | meaning` line per word, in sentence order; `+` lines name the
 * units by their words, so nobody has to count positions. Lines starting with
 * `%` are comments.
 */
export interface DraftSentence {
  words: [string, string][];
  units: { kind: string; phrase: string; tr: string }[];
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
      current = { words: [], units: [] };
      sentences.set(key, current);
      return;
    }
    if (!current) {
      problems.push(`${where}: text before the first "## key" line`);
      return;
    }
    const cells = line.split('|').map((cell) => cell.trim());
    if (line.startsWith('+')) {
      if (cells.length !== 3) problems.push(`${where}: a unit is "+ kind | words | meaning"`);
      else current.units.push({ kind: cells[0].slice(1).trim(), phrase: cells[1], tr: cells[2] });
    } else if (cells.length !== 2) {
      problems.push(`${where}: a word is "word | meaning"`);
    } else {
      current.words.push([cells[0], cells[1]]);
    }
  });
  return { sentences, problems };
}

/** Turns one drafted sentence into its stored form and checks it. */
export function resolveDraft(
  sentence: string,
  draft: DraftSentence,
): { gloss: SentenceGloss; problems: string[] } {
  const problems: string[] = [];
  const tokens = tokenize(sentence);
  const units: GlossUnit[] = [];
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
    const words = tokens
      .filter(
        (token) =>
          token.isWord &&
          found.spans.some(([start, end]) => token.start >= start && token.end <= end),
      )
      .map((token) => token.wordIndex);
    units.push({ words, kind: unit.kind as UnitKind, tr: unit.tr });
  }
  const gloss: SentenceGloss = { words: draft.words };
  if (units.length > 0) gloss.units = units;
  problems.push(...validateSentenceGloss(sentence, gloss));
  return { gloss, problems };
}
