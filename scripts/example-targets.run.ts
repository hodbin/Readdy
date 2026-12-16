/**
 * Lists the words and units of a text that example sentences can be written
 * for, with their meanings, as input for prompts/examples.md:
 *
 *   TEXT=the-last-bus-home OUT=/path/to/targets.txt npm run example-targets
 */
import fs from 'fs';

import { ALL_TEXTS } from '../src/content';
import { exampleTargets, lookupSelection } from '../src/content/glossary';
import { selectedWords } from '../src/content/evaluation';

it('lists the targets', () => {
  const text = ALL_TEXTS.find((candidate) => candidate.id === process.env.TEXT);
  const out = process.env.OUT;
  if (!text?.analysis || !text.glossary || !out) throw new Error('Set TEXT (annotated) and OUT.');
  const lines = exampleTargets(text.analysis).map((target) => {
    const [p, s] = target.key.split('.').map(Number);
    const sentence = text.paragraphs[p][s];
    const found = lookupSelection(
      text.glossary![p][s],
      selectedWords(sentence, target.phrase) ?? [],
    );
    const meaning =
      found?.kind === 'unit'
        ? found.unit.meaning
        : found?.kind === 'word'
          ? (found.word.baseMeaning ?? found.word.meaning)
          : '?';
    return `${target.key} | ${target.phrase} | ${target.kind} | ${target.base}: ${meaning} | ${sentence}`;
  });
  fs.writeFileSync(out, `${lines.join('\n')}\n`);
  process.stdout.write(`${lines.length} targets written to ${out}\n`);
});
