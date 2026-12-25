/**
 * Puts a drafted explanation file into a text, after checking it.
 *
 *   TEXT=the-last-bus-home DRAFT=/path/to/draft.txt npm run annotate
 *
 * Keys in the draft are "title" and "<paragraph>.<sentence>" (from 0). The
 * analysis goes into content/texts/<id>.json, the meanings into
 * content/glossary/<LANGUAGE>/<id>.json (LANGUAGE defaults to tr). Nothing is
 * written while there is a problem. With CHECK=1 a draft of only some of the
 * sentences is checked and nothing is written. Run through Jest only because Jest
 * already knows how to load the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { parseDraft, resolveDraft } from '../src/content/draft';
import {
  splitGloss,
  validateGlossaryFile,
  type GlossaryFile,
  type SentenceAnalysis,
  type SentenceMeanings,
} from '../src/content/glossary';
import { validateText, type ReadingText } from '../src/content/types';

it('applies the draft', () => {
  const TEXT = process.env.TEXT;
  const DRAFT = process.env.DRAFT;
  const language = process.env.LANGUAGE_CODE ?? 'tr';
  const CHECK = process.env.CHECK === '1';
  if (!TEXT || !DRAFT) throw new Error('Set TEXT (text id) and DRAFT (path of the draft file).');
  const file = path.join(__dirname, '../content/texts', `${TEXT}.json`);
  const text = JSON.parse(fs.readFileSync(file, 'utf8')) as ReadingText;
  // Explanations used to live in the text file itself.
  delete text.glossary;
  delete text.titleGloss;
  const draft = parseDraft(fs.readFileSync(DRAFT, 'utf8'));
  const problems = [...draft.problems];

  const take = (key: string, sentence: string) => {
    const drafted = draft.sentences.get(key);
    if (!drafted) {
      if (!CHECK) problems.push(`${key}: missing ("${sentence}")`);
      const empty: { analysis: SentenceAnalysis; meanings: SentenceMeanings } = {
        analysis: { words: [] },
        meanings: { text: '', words: [] },
      };
      return empty;
    }
    draft.sentences.delete(key);
    const resolved = resolveDraft(sentence, drafted);
    problems.push(...resolved.problems.map((problem) => `${key}: ${problem}`));
    return splitGloss(resolved.gloss);
  };
  const title = take('title', text.title);
  const paragraphs = text.paragraphs.map((paragraph, p) =>
    paragraph.map((sentence, s) => take(`${p}.${s}`, sentence)),
  );
  for (const key of draft.sentences.keys()) problems.push(`${key}: no such sentence`);

  const analysis = {
    title: title.analysis,
    paragraphs: paragraphs.map((paragraph) => paragraph.map((sentence) => sentence.analysis)),
  };
  const result: ReadingText = { ...text, analysis };
  const glossary: GlossaryFile = {
    id: text.id,
    language,
    title: title.meanings,
    paragraphs: paragraphs.map((paragraph) => paragraph.map((sentence) => sentence.meanings)),
  };
  if (CHECK) {
    if (problems.length > 0) throw new Error(`Problems:\n${problems.join('\n')}`);
    process.stdout.write('The drafted sentences are fine. Nothing written.\n');
    return;
  }
  if (problems.length === 0) {
    problems.push(...validateText(result), ...validateGlossaryFile(text.id, analysis, glossary));
  }
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  const target = path.join(__dirname, '../content/glossary', language, `${text.id}.json`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  fs.writeFileSync(target, `${JSON.stringify(glossary, null, 2)}\n`);
  process.stdout.write(`Wrote ${file}\nand ${target}. Run "npm run format" next.\n`);
});
