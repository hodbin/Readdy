/**
 * Puts a drafted examples file into a text, after checking it:
 *
 *   TEXT=the-last-bus-home DRAFT=/path/to/examples.txt npm run examples
 *
 * The sentences go into content/texts/<id>.json, their translations into
 * content/glossary/<LANGUAGE_CODE>/<id>.json (tr by default). Existing
 * examples of the text are replaced. Nothing is written while there is a
 * problem.
 */
import fs from 'fs';
import path from 'path';

import { selectedWords } from '../src/content/evaluation';
import {
  parseExamples,
  validateExampleMeanings,
  validateExamples,
  type ExampleSet,
} from '../src/content/examples';
import type { GlossaryFile } from '../src/content/glossary';
import type { ReadingText } from '../src/content/types';

it('applies the examples', () => {
  const TEXT = process.env.TEXT;
  const DRAFT = process.env.DRAFT;
  const language = process.env.LANGUAGE_CODE ?? 'tr';
  if (!TEXT || !DRAFT) throw new Error('Set TEXT (text id) and DRAFT (path of the draft file).');
  const file = path.join(__dirname, '../content/texts', `${TEXT}.json`);
  const target = path.join(__dirname, '../content/glossary', language, `${TEXT}.json`);
  const text = JSON.parse(fs.readFileSync(file, 'utf8')) as ReadingText;
  const glossary = JSON.parse(fs.readFileSync(target, 'utf8')) as GlossaryFile;
  if (!text.analysis) throw new Error('The text has no analysis yet.');
  const draft = parseExamples(fs.readFileSync(DRAFT, 'utf8'));
  const problems = [...draft.problems];

  const sets: ExampleSet[] = [];
  const translations: string[][] = [];
  for (const set of draft.sets) {
    const [p, s] = set.key.split('.').map(Number);
    const sentence = text.paragraphs[p]?.[s];
    const words = sentence ? selectedWords(sentence, set.phrase) : null;
    if (!sentence || !words) {
      problems.push(`${set.key} | ${set.phrase}: not found in the text`);
      continue;
    }
    sets.push({
      at: [p, s],
      words,
      sentences: set.sentences.map(({ text: example, spans }) => ({ text: example, spans })),
    });
    translations.push(set.sentences.map((example) => example.translation));
  }
  if (problems.length === 0) {
    const names = sets.map(
      (set, index) => `${draft.sets[index].key} | ${draft.sets[index].phrase}`,
    );
    const named = (problem: string) =>
      problem.replace(/^examples (\d+)/, (_, index: string) => names[Number(index)]);
    problems.push(
      ...validateExamples(text.paragraphs, text.analysis, sets).map(named),
      ...validateExampleMeanings(sets, translations).map(named),
    );
  }
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  fs.writeFileSync(file, `${JSON.stringify({ ...text, examples: sets }, null, 2)}\n`);
  fs.writeFileSync(target, `${JSON.stringify({ ...glossary, examples: translations }, null, 2)}\n`);
  const count = sets.reduce((total, set) => total + set.sentences.length, 0);
  process.stdout.write(`Wrote ${count} sentences for ${sets.length} words and units.\n`);
});
