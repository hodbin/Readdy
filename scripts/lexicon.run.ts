/**
 * The prepared part of the word store (content/lexicon/).
 *
 *   OUT=/path/known.txt npm run lexicon      # what the store already knows, a word or unit a line
 *   DRAFT=/path/draft.txt npm run lexicon    # put drafted entries in
 *   CHECK=1 DRAFT=/path/draft.txt npm run lexicon   # only say what is wrong with a draft
 *
 *   REPLACE=1 DRAFT=/path/fixes.txt npm run lexicon # corrected entries take the place of the old ones;
 *                                                   # a line "- word | kind" takes an entry out
 *   LANGUAGE_CODE=es DRAFT=/path/es.txt npm run lexicon      # meanings in another language (CHECK=1 too)
 *   LANGUAGE_CODE=es OUT=/path/todo.txt npm run lexicon      # the entries that language still lacks
 *
 * A draft line is "word | kind | meaning | example | translation"
 * (prompts/lexicon.md). A unit the texts already explain, or an entry that is
 * already in the files, is skipped and counted; a line with a problem is
 * named and left out, the others go in. LANGUAGE_CODE defaults to tr, the
language the entries are written with; for any other language a draft line
is "word | kind | meaning | translation of the example"
(prompts/lexicon-translate.md) and only that language's file is written.
A replaced or removed entry loses its meanings in the other languages,
so that they are written again for the new example. Run
 * through Jest only because Jest already knows how to load the project's
 * TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { knownByTexts } from '../src/content/lexicon';
import {
  isUnitKind,
  parseMeaningDraft,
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
  let entries = JSON.parse(fs.readFileSync(entriesFile, 'utf8')) as StoreEntry[];
  const read = (file: string) =>
    fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as StoreMeanings) : {};
  const meanings = read(meaningsFile);
  const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  // One entry a line keeps the files readable and their history small.
  const lines = (rows: string[], open: string, close: string) =>
    `${open}\n${rows.join(',\n')}\n${close}\n`;
  const writeMeanings = (file: string, all: StoreMeanings) =>
    fs.writeFileSync(
      file,
      lines(
        Object.entries(all)
          .sort(([a], [b]) => order(a, b))
          .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`),
        '{',
        '}',
      ),
    );

  if (language !== 'tr') {
    const base = read(path.join(ROOT, 'tr.json'));
    if (OUT) {
      const todo = entries.filter((entry) => !meanings[storeKey(entry)]);
      fs.writeFileSync(
        OUT,
        todo
          .map((entry) => {
            const hint = base[storeKey(entry)]?.meaning ?? '';
            return `${entry.word} | ${entry.kind} | ${entry.example} | ${hint}`;
          })
          .join('\n') + '\n',
      );
      console.log(`${todo.length} entries without a meaning in ${language} written to ${OUT}`);
      return;
    }
    const draft = parseMeaningDraft(
      fs.readFileSync(DRAFT as string, 'utf8'),
      new Set(entries.map(storeKey)),
    );
    if (!process.env.CHECK) {
      for (const { key, meaning, example } of draft.meanings) meanings[key] = { meaning, example };
      const problems = validateStore(entries, meanings, true);
      if (problems.length > 0) throw new Error(problems.join('\n'));
      writeMeanings(meaningsFile, meanings);
    }
    console.log(
      `${draft.meanings.length} lines fine, ${draft.problems.length} with a problem\n` +
        draft.problems.join('\n'),
    );
    return;
  }
  const known = knownByTexts();
  const words = new Set(known.words);
  const units = new Set(known.units);

  if (OUT) {
    const all = new Set([...words, ...units, ...entries.map((entry) => entry.word)]);
    fs.writeFileSync(OUT, [...all].sort().join('\n') + '\n');
    console.log(`${all.size} words and units written to ${OUT}`);
    return;
  }

  const source = fs.readFileSync(DRAFT as string, 'utf8');
  const removals = source
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) =>
      line
        .slice(2)
        .split('|')
        .map((part) => part.trim())
        .join('|'),
    );
  const draft = parseStoreDraft(
    source
      .split('\n')
      .map((line) => (line.startsWith('- ') ? '' : line))
      .join('\n'),
  );
  if (process.env.CHECK) {
    const keys = new Set(entries.map(storeKey));
    const old = draft.entries.filter(
      (entry) => keys.has(storeKey(entry)) || (isUnitKind(entry.kind) && units.has(entry.word)),
    );
    console.log(
      `${draft.entries.length} lines fine, ${draft.problems.length} with a problem, ` +
        `${old.length} already in the store\n` +
        [...draft.problems, ...old.map((entry) => `in the store: ${storeKey(entry)}`)].join('\n'),
    );
    return;
  }
  const have = new Set(entries.map(storeKey));
  let added = 0;
  let skipped = 0;
  if (process.env.REPLACE) {
    // Corrections: the new line takes the place of the entry with the same word and kind.
    const fixed = new Map(draft.entries.map((entry) => [storeKey(entry), entry]));
    const gone = new Set(removals.filter((key) => have.has(key)));
    const changed = new Set<string>(gone);
    entries = entries
      .filter((entry) => !gone.has(storeKey(entry)))
      .map((entry) => {
        const fix = fixed.get(storeKey(entry));
        if (!fix) return entry;
        if (fix.example !== entry.example) changed.add(storeKey(entry));
        else if (meanings[storeKey(entry)]?.meaning !== fix.meaning) changed.add(storeKey(entry));
        meanings[storeKey(entry)] = { meaning: fix.meaning, example: fix.translation };
        added += 1;
        return { word: entry.word, kind: entry.kind, example: fix.example };
      });
    for (const key of gone) delete meanings[key];
    skipped = draft.entries.filter((entry) => !have.has(storeKey(entry))).length;
    for (const file of fs.readdirSync(ROOT)) {
      if (!/^[a-z]{2}(-[A-Z]{2})?\.json$/.test(file) || file === 'en.json' || file === 'tr.json')
        continue;
      const other = read(path.join(ROOT, file));
      for (const key of changed) delete other[key];
      writeMeanings(path.join(ROOT, file), other);
    }
    const problems = validateStore(entries, meanings);
    if (problems.length > 0) throw new Error(problems.join('\n'));
    fs.writeFileSync(
      entriesFile,
      lines(
        entries.map((entry) => `  ${JSON.stringify(entry)}`),
        '[',
        ']',
      ),
    );
    writeMeanings(meaningsFile, meanings);
    console.log(
      `${added} replaced, ${gone.size} taken out, ${skipped} not in the store, ` +
        `${draft.problems.length} left out\n` +
        draft.problems.join('\n'),
    );
    return;
  }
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
  entries.sort((a, b) => order(storeKey(a), storeKey(b)));
  const problems = validateStore(entries, meanings);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  fs.writeFileSync(
    entriesFile,
    lines(
      entries.map((entry) => `  ${JSON.stringify(entry)}`),
      '[',
      ']',
    ),
  );
  writeMeanings(meaningsFile, meanings);
  console.log(
    `${added} added, ${skipped} already known, ${draft.problems.length} left out\n` +
      draft.problems.join('\n'),
  );
});
