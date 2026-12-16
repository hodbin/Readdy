import { findPhrase } from '@/reader/selection';
import { normalize, tokenize } from '@/reader/tokenize';

import { parseDraft, resolveDraft } from './draft';
import { lookupSelection, type Lookup } from './glossary';

/** One fixed case of the evaluation set (eval/items.json). */
export interface EvalItem {
  id: string;
  sentence: string;
  /** The words the user would select; a gap is written " … ". */
  select: string;
  /** What the app should say about the selection. */
  expect: Lookup['kind'];
  /** The unit the selection is (a part of), when one is expected. */
  unit?: string;
  /** A meaning written by hand, to read the output against. */
  reference?: string;
}

export interface EvalResult {
  item: EvalItem;
  /** What the app would show for the selection; null when it has nothing. */
  output: string | null;
  /** Empty when the outcome is the expected one. */
  problems: string[];
}

/** The words of a selection as positions in the sentence. */
export function selectedWords(sentence: string, phrase: string): number[] | null {
  const found = findPhrase(sentence, phrase);
  if (!found) return null;
  return tokenize(sentence)
    .filter(
      (token) =>
        token.isWord &&
        found.spans.some(([start, end]) => token.start >= start && token.end <= end),
    )
    .map((token) => token.wordIndex);
}

/** The text the reader shows for a lookup, on one line. */
export function describeLookup(found: Lookup): string {
  switch (found.kind) {
    case 'word':
      return found.unit
        ? `${found.word.meaning} [${found.unit.text}: ${found.unit.meaning}]`
        : found.word.meaning;
    case 'unit':
      return `${found.unit.meaning} (${found.unit.kind})`;
    case 'part':
      return `part of "${found.unit.text}": ${found.unit.meaning}`;
    case 'loose':
      return found.pieces.map((piece) => `${piece.text}: ${piece.meaning}`).join('; ');
  }
}

/**
 * Runs every item through the same lookup the app uses, on the explanations
 * of one run (a draft file keyed by item id).
 */
export function evaluate(items: EvalItem[], runSource: string): EvalResult[] {
  const run = parseDraft(runSource);
  return items.map((item) => {
    const drafted = run.sentences.get(item.id);
    if (!drafted) return { item, output: null, problems: ['sentence is not in the run'] };
    const { gloss, problems } = resolveDraft(item.sentence, drafted);
    if (problems.length > 0) return { item, output: null, problems };
    const words = selectedWords(item.sentence, item.select);
    const found = words && lookupSelection(gloss, words);
    if (!found) return { item, output: null, problems: ['selection is not in the sentence'] };

    const result: EvalResult = { item, output: describeLookup(found), problems: [] };
    if (found.kind !== item.expect) {
      result.problems.push(`expected ${item.expect}, got ${found.kind}`);
    } else if (item.unit && found.kind !== 'loose') {
      const unit = found.unit?.text ?? '';
      if (normalize(unit) !== normalize(item.unit)) {
        result.problems.push(`expected the unit "${item.unit}", got "${unit || 'none'}"`);
      }
    }
    return result;
  });
}

const cell = (text: string | null | undefined) => (text ?? '—').replace(/\|/g, '/');

/** The comparison page: this run beside the previous one and the references. */
export function buildReport(
  current: { name: string; results: EvalResult[] },
  previous: { name: string; results: EvalResult[] } | null,
): string {
  const passed = current.results.filter((result) => result.problems.length === 0).length;
  const lines = [
    `# Evaluation: run ${current.name}`,
    '',
    `Expected outcome in ${passed} of ${current.results.length} items` +
      (previous
        ? ` (run ${previous.name}: ${previous.results.filter((r) => r.problems.length === 0).length}).`
        : '.'),
    'The automatic check covers only what kind of thing the selection is found to be;',
    'whether a meaning is right is read by a person against the reference column.',
    '',
  ];
  const failed = current.results.filter((result) => result.problems.length > 0);
  if (failed.length > 0) {
    lines.push('## Not as expected', '');
    for (const result of failed) {
      lines.push(`- ${result.item.id} "${result.item.select}": ${result.problems.join('; ')}`);
    }
    lines.push('');
  }
  const before = new Map(previous?.results.map((result) => [result.item.id, result]) ?? []);
  const head = ['Item', 'Sentence', 'Selection', 'Expected', 'Reference'];
  if (previous) head.push(`Run ${previous.name}`);
  head.push(`Run ${current.name}`, 'OK');
  if (previous) head.push('Changed');
  lines.push(
    '## Side by side',
    '',
    `| ${head.join(' | ')} |`,
    `|${head.map(() => ' --- ').join('|')}|`,
  );
  for (const result of current.results) {
    const { item } = result;
    const row = [
      item.id,
      cell(item.sentence),
      cell(item.select),
      item.unit ? `${item.expect} of "${cell(item.unit)}"` : item.expect,
      cell(item.reference),
    ];
    const old = before.get(item.id);
    if (previous) row.push(cell(old?.output));
    row.push(cell(result.output), result.problems.length === 0 ? 'yes' : '**no**');
    if (previous) row.push(old && old.output !== result.output ? 'changed' : '');
    lines.push(`| ${row.join(' | ')} |`);
  }
  return `${lines.join('\n')}\n`;
}
