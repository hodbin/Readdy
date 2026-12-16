/**
 * Puts a drafted explanation file into a text's JSON, after checking it.
 *
 *   TEXT=the-last-bus-home DRAFT=/path/to/draft.txt npm run annotate
 *
 * Keys in the draft are "title" and "<paragraph>.<sentence>" (from 0). Nothing
 * is written while there is a problem. Run through Jest only because Jest
 * already knows how to load the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { parseDraft, resolveDraft } from '../src/content/draft';
import type { SentenceGloss } from '../src/content/glossary';
import { validateText, type ReadingText } from '../src/content/types';

it('applies the draft', () => {
  const TEXT = process.env.TEXT;
  const DRAFT = process.env.DRAFT;
  if (!TEXT || !DRAFT) throw new Error('Set TEXT (text id) and DRAFT (path of the draft file).');
  const file = path.join(__dirname, '../content/texts', `${TEXT}.json`);
  const text = JSON.parse(fs.readFileSync(file, 'utf8')) as ReadingText;
  const draft = parseDraft(fs.readFileSync(DRAFT, 'utf8'));
  const problems = [...draft.problems];

  const take = (key: string, sentence: string): SentenceGloss => {
    const drafted = draft.sentences.get(key);
    if (!drafted) {
      problems.push(`${key}: missing ("${sentence}")`);
      return { words: [] };
    }
    draft.sentences.delete(key);
    const resolved = resolveDraft(sentence, drafted);
    problems.push(...resolved.problems.map((problem) => `${key}: ${problem}`));
    return resolved.gloss;
  };
  const titleGloss = take('title', text.title);
  const glossary = text.paragraphs.map((paragraph, p) =>
    paragraph.map((sentence, s) => take(`${p}.${s}`, sentence)),
  );
  for (const key of draft.sentences.keys()) problems.push(`${key}: no such sentence`);

  const result: ReadingText = { ...text, titleGloss, glossary };
  if (problems.length === 0) problems.push(...validateText(result));
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`Wrote ${file}. Run "npm run format" next.\n`);
});
