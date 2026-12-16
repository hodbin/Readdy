/**
 * Reruns the evaluation set: `npm run eval`.
 *
 * Takes the newest file in eval/runs/ as the current run and the one before
 * it as the previous run, writes eval/report.md and prints the summary. Run
 * through Jest only because Jest already loads the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { buildReport, evaluate, type EvalItem } from '../src/content/evaluation';

it('writes the report', () => {
  const dir = path.join(__dirname, '../eval');
  const items = JSON.parse(fs.readFileSync(path.join(dir, 'items.json'), 'utf8')) as EvalItem[];
  const runs = fs
    .readdirSync(path.join(dir, 'runs'))
    .filter((name) => name.endsWith('.txt'))
    .sort();
  if (runs.length === 0) throw new Error('No run in eval/runs/.');
  const load = (name: string) => ({
    name: name.replace(/\.txt$/, ''),
    results: evaluate(items, fs.readFileSync(path.join(dir, 'runs', name), 'utf8')),
  });
  const current = load(runs[runs.length - 1]);
  const previous = runs.length > 1 ? load(runs[runs.length - 2]) : null;
  const report = buildReport(current, previous);
  fs.writeFileSync(path.join(dir, 'report.md'), report);
  process.stdout.write(`${report.split('## Side by side')[0]}Full table: eval/report.md\n`);
});
