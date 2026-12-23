import { GAP, type Span } from '@/reader/selection';

import {
  isContent,
  validateAnalysis,
  validateMeanings,
  type SentenceAnalysis,
  type SentenceGloss,
  type TextAnalysis,
} from './glossary';

/**
 * Extra sentences for one word or unit of a text, written when the text is
 * prepared, so that review does not always show the sentence from the text.
 * The English is kept in the text file; the translations are in each
 * language's glossary file, in the same order.
 */
export interface ExampleSet {
  /** The sentence of the text the word or unit is taken from. */
  at: [paragraph: number, sentence: number];
  /** Its word positions there: one content word, or exactly a unit. */
  words: number[];
  sentences: ExampleSentence[];
}

export interface ExampleSentence {
  text: string;
  spans: Span[];
  /**
   * Kind and dictionary form of every word, and the units, as for a sentence
   * of the text; with it the words of the example can be explained too.
   */
  analysis?: SentenceAnalysis;
}

/** An example as review shows it. */
export interface Example {
  sentence: string;
  spans: Span[];
  translation: string;
  /** The explanation of every word, when the example has been analysed. */
  gloss: SentenceGloss | null;
  /**
   * Set for an example from the word store: written for the dictionary
   * meaning of the word, not for the meaning in the user's sentence.
   */
  loose?: true;
}

/** The marked words of an example as one string: "woke … up". */
export function surfaceOf(sentence: string, spans: Span[]): string {
  return spans.map(([start, end]) => sentence.slice(start, end)).join(GAP);
}

/**
 * The line format examples are written in (see prompts/examples.md):
 *
 *   ## 1.3 | wake … up
 *   > Please don't [wake] the baby [up].
 *   = Lütfen bebeği uyandırma.
 *
 * The heading names a sentence of the text and the word or unit in it; the
 * words it stands for are put in square brackets in each example.
 */
export interface DraftExamples {
  key: string;
  phrase: string;
  sentences: { text: string; spans: Span[]; translation: string }[];
}

export function parseExamples(source: string): { sets: DraftExamples[]; problems: string[] } {
  const sets: DraftExamples[] = [];
  const problems: string[] = [];
  let current: DraftExamples | null = null;
  source.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('%')) return;
    const where = `line ${index + 1}`;
    if (line.startsWith('##')) {
      const [key, phrase] = line
        .slice(2)
        .split('|')
        .map((cell) => cell.trim());
      if (!key || !phrase) problems.push(`${where}: a heading is "## sentence key | words"`);
      current = { key: key ?? '', phrase: phrase ?? '', sentences: [] };
      sets.push(current);
    } else if (!current) {
      problems.push(`${where}: text before the first heading`);
    } else if (line.startsWith('>')) {
      const marked = line.slice(1).trim();
      const spans: Span[] = [];
      let text = '';
      let open = -1;
      for (const char of marked) {
        if (char === '[') open = text.length;
        else if (char === ']') {
          if (open >= 0 && text.length > open) spans.push([open, text.length]);
          open = -1;
        } else text += char;
      }
      if (spans.length === 0) problems.push(`${where}: no [marked] words`);
      current.sentences.push({ text, spans, translation: '' });
    } else if (line.startsWith('=')) {
      const last = current.sentences[current.sentences.length - 1];
      if (!last || last.translation) problems.push(`${where}: a translation without its example`);
      else last.translation = line.slice(1).trim();
    } else {
      problems.push(`${where}: lines start with "##", ">" or "="`);
    }
  });
  return { sets, problems };
}

/** Problems of a text's example sets against its sentences and analysis. */
export function validateExamples(
  paragraphs: string[][],
  analysis: TextAnalysis,
  value: unknown,
): string[] {
  if (!Array.isArray(value)) return ['examples must be a list'];
  const problems: string[] = [];
  const seen = new Set<string>();
  value.forEach((entry: unknown, index: number) => {
    const set = entry as Partial<ExampleSet> | null;
    const where = `examples ${index}`;
    const sentence = Array.isArray(set?.at) ? analysis.paragraphs[set.at[0]]?.[set.at[1]] : null;
    if (!set || !sentence || !Array.isArray(set.words) || !Array.isArray(set.sentences)) {
      problems.push(`${where}: does not name a sentence of the text`);
      return;
    }
    const key = `${set.at?.join('.')}:${set.words.join(',')}`;
    if (seen.has(key)) problems.push(`${where}: given twice`);
    seen.add(key);
    const single = set.words.length === 1 ? sentence.words[set.words[0]] : null;
    const isUnit = (sentence.units ?? []).some(
      (unit) => unit.kind !== 'grammar' && unit.words.join(',') === set.words?.join(','),
    );
    if (!(single && isContent(single[1])) && !isUnit) {
      problems.push(`${where}: is neither a content word nor a unit of its sentence`);
    }
    if (set.sentences.length === 0) problems.push(`${where}: has no sentences`);
    const original = paragraphs[set.at![0]][set.at![1]];
    set.sentences.forEach((example, at) => {
      const text = example?.text;
      const spans = example?.spans;
      if (typeof text !== 'string' || !text.trim() || text !== text.trim() || text === original) {
        problems.push(`${where}.${at}: needs a sentence of its own`);
        return;
      }
      let cursor = 0;
      const sound =
        Array.isArray(spans) &&
        spans.length > 0 &&
        spans.every(([start, end]) => {
          const fine = Number.isInteger(start) && start >= cursor && end > start;
          cursor = end;
          return fine && end <= text.length && text.slice(start, end).trim() !== '';
        });
      if (!sound) problems.push(`${where}.${at}: the marked words are not inside the sentence`);
      if (example.analysis !== undefined) {
        for (const problem of validateAnalysis(text, example.analysis)) {
          problems.push(`${where}.${at}: ${problem}`);
        }
      }
    });
  });
  return problems;
}

/** Problems of one language's example translations against the text's sets. */
export function validateExampleMeanings(sets: ExampleSet[], value: unknown): string[] {
  if (!Array.isArray(value) || value.length !== sets.length) {
    return [`needs the translations of ${sets.length} example sets`];
  }
  const problems: string[] = [];
  sets.forEach((set, index) => {
    const given: unknown = value[index];
    if (!Array.isArray(given) || given.length !== set.sentences.length) {
      problems.push(`examples ${index}: needs ${set.sentences.length} translations`);
      return;
    }
    given.forEach((meaning: unknown, at) => {
      if (typeof meaning === 'string') {
        if (!meaning.trim()) problems.push(`examples ${index}.${at}: needs a translation`);
        return;
      }
      // Word meanings can only be checked against an analysis of the sentence.
      const { analysis } = set.sentences[at];
      const found = analysis
        ? validateMeanings(analysis, meaning)
        : ['has word meanings but the sentence has no analysis'];
      found.forEach((problem) => problems.push(`examples ${index}.${at}: ${problem}`));
    });
  });
  return problems;
}
