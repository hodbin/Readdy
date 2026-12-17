/**
 * Explains the example sentences of a text word by word, like its own
 * sentences (same prompt and line format, prompts/annotate.md).
 *
 *   TEXT=the-last-bus-home OUT=/path/to/list.txt npm run annotate-examples
 *   TEXT=the-last-bus-home DRAFT=/path/to/draft.txt npm run annotate-examples
 *
 * With OUT it lists the examples that have no explanation yet, one per line:
 * key, tab, sentence, tab, the translation it already has. With DRAFT it puts
 * a drafted file in: the analysis goes into content/texts/<id>.json, the
 * word meanings into content/glossary/<LANGUAGE>/<id>.json (LANGUAGE defaults
 * to tr). The key is "e<set>.<sentence>" (from 0). A draft may cover only
 * some of the examples; the translation an example already has is kept.
 * Nothing is written while there is a problem. Run through Jest only because
 * Jest already knows how to load the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { parseDraft, resolveDraft } from '../src/content/draft';
import { validateExampleMeanings, validateExamples } from '../src/content/examples';
import { exampleTranslation, splitGloss, type GlossaryFile } from '../src/content/glossary';
import type { ReadingText } from '../src/content/types';

it('lists or applies example explanations', () => {
  const TEXT = process.env.TEXT;
  const DRAFT = process.env.DRAFT;
  const OUT = process.env.OUT;
  const language = process.env.LANGUAGE_CODE ?? 'tr';
  if (!TEXT || (!DRAFT && !OUT)) {
    throw new Error('Set TEXT (text id) and OUT (list to write) or DRAFT (draft to apply).');
  }
  const file = path.join(__dirname, '../content/texts', `${TEXT}.json`);
  const target = path.join(__dirname, '../content/glossary', language, `${TEXT}.json`);
  const text = JSON.parse(fs.readFileSync(file, 'utf8')) as ReadingText;
  const glossary = JSON.parse(fs.readFileSync(target, 'utf8')) as GlossaryFile;
  const sets = text.examples ?? [];
  const meanings = glossary.examples ?? [];
  if (!text.analysis || sets.length === 0) throw new Error('The text has no examples yet.');

  if (OUT) {
    const lines: string[] = [];
    sets.forEach((set, i) =>
      set.sentences.forEach((example, n) => {
        if (example.analysis && typeof meanings[i]?.[n] === 'object') return;
        lines.push(`e${i}.${n}\t${example.text}\t${exampleTranslation(meanings[i]?.[n])}`);
      }),
    );
    fs.writeFileSync(OUT, `${lines.join('\n')}\n`);
    process.stdout.write(`${lines.length} examples without an explanation written to ${OUT}\n`);
    return;
  }

  const draft = parseDraft(fs.readFileSync(DRAFT ?? '', 'utf8'));
  const problems = [...draft.problems];
  let count = 0;
  const nextSets = sets.map((set, i) => ({
    ...set,
    sentences: set.sentences.map((example, n) => {
      const key = `e${i}.${n}`;
      const drafted = draft.sentences.get(key);
      if (!drafted) return example;
      draft.sentences.delete(key);
      const resolved = resolveDraft(example.text, drafted);
      problems.push(...resolved.problems.map((problem) => `${key}: ${problem}`));
      const { analysis, meanings: words } = splitGloss(resolved.gloss);
      const kept = exampleTranslation(meanings[i]?.[n]);
      meanings[i][n] = { ...words, text: kept || words.text };
      count += 1;
      return { ...example, analysis };
    }),
  }));
  for (const key of draft.sentences.keys()) problems.push(`${key}: no such example`);
  if (problems.length === 0) {
    const named = (problem: string) =>
      problem.replace(/^examples (\d+)\.(\d+)/, (_, i: string, n: string) => `e${i}.${n}`);
    problems.push(
      ...validateExamples(text.paragraphs, text.analysis, nextSets).map(named),
      ...validateExampleMeanings(nextSets, meanings).map(named),
    );
  }
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  fs.writeFileSync(file, `${JSON.stringify({ ...text, examples: nextSets }, null, 2)}\n`);
  fs.writeFileSync(target, `${JSON.stringify({ ...glossary, examples: meanings }, null, 2)}\n`);
  process.stdout.write(`Explained ${count} examples. Run "npm run format" next.\n`);
});
