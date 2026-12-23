/**
 * The prepared part of the word store (content/lexicon/).
 *
 *   OUT=/path/known.txt npm run lexicon      # what the store already knows, a word or unit a line
 *   DRAFT=/path/draft.txt npm run lexicon    # put drafted entries in
 *   CHECK=1 DRAFT=/path/draft.txt npm run lexicon   # only say what is wrong with a draft
 *
 * A draft line is "word | kind | meaning | example | translation"
 * (prompts/lexicon.md). A unit the texts already explain, or an entry that is
 * already in the files, is skipped and counted; a line with a problem is
 * named and left out, the others go in. LANGUAGE_CODE defaults to tr. Run
 * through Jest only because Jest already knows how to load the project's
 * TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { knownByTexts } from '../src/content/lexicon';
import {
  isUnitKind,
  parseStoreDraft,
  storeKey,
  validateStore,
  type StoreEntry,
  type StoreMeanings,
} from '../src/content/store';

const ROOT = path.join(__dirname, '../content/lexicon');

it('works on the word store', () => {
  const OUT = process.env.OUT;
  const DRAFT = process.env.DRAFT;
  const language = process.env.LANGUAGE_CODE ?? 'tr';
  if (!OUT && !DRAFT) throw new Error('Set OUT (list what is known) or DRAFT (put entries in).');
  const entriesFile = path.join(ROOT, 'en.json');
  const meaningsFile = path.join(ROOT, `${language}.json`);
  const entries = JSON.parse(fs.readFileSync(entriesFile, 'utf8')) as StoreEntry[];
  const meanings = JSON.parse(fs.readFileSync(meaningsFile, 'utf8')) as StoreMeanings;
  const known = knownByTexts();
  const words = new Set(known.words);
  const units = new Set(known.units);

  if (OUT) {
    const all = new Set([...words, ...units, ...entries.map((entry) => entry.word)]);
    fs.writeFileSync(OUT, [...all].sort().join('\n') + '\n');
    console.log(`${all.size} words and units written to ${OUT}`);
    return;
  }

  const draft = parseStoreDraft(fs.readFileSync(DRAFT as string, 'utf8'));
  if (process.env.CHECK) {
    console.log(
      `${draft.entries.length} lines fine, ${draft.problems.length} with a problem\n` +
        draft.problems.join('\n'),
    );
    return;
  }
  const have = new Set(entries.map(storeKey));
  let added = 0;
  let skipped = 0;
  for (const entry of draft.entries) {
    // A word the texts hold may come again as another kind ("record" as a verb):
    // its line is shown after the meanings the texts give. A unit is one thing.
    const inTexts = isUnitKind(entry.kind) && units.has(entry.word);
    if (inTexts || have.has(storeKey(entry))) {
      skipped += 1;
      continue;
    }
    have.add(storeKey(entry));
    entries.push({ word: entry.word, kind: entry.kind, example: entry.example });
    meanings[storeKey(entry)] = { meaning: entry.meaning, example: entry.translation };
    added += 1;
  }
  const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  entries.sort((a, b) => order(storeKey(a), storeKey(b)));
  const sorted = Object.fromEntries(Object.entries(meanings).sort(([a], [b]) => order(a, b)));
  const problems = validateStore(entries, sorted);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  // One entry a line keeps the files readable and their history small.
  const lines = (rows: string[], open: string, close: string) =>
    `${open}\n${rows.join(',\n')}\n${close}\n`;
  fs.writeFileSync(
    entriesFile,
    lines(
      entries.map((entry) => `  ${JSON.stringify(entry)}`),
      '[',
      ']',
    ),
  );
  fs.writeFileSync(
    meaningsFile,
    lines(
      Object.entries(sorted).map(
        ([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`,
      ),
      '{',
      '}',
    ),
  );
  console.log(
    `${added} added, ${skipped} already known, ${draft.problems.length} left out\n` +
      draft.problems.join('\n'),
  );
});
