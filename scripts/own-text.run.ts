/**
 * Prepares a text of the user's own with explanations, as one file the app's
 * import screen reads. The text and the file are the user's: keep them out
 * of the repository.
 *
 *   OWN=/path/text.txt OUT=/path/sentences.txt npm run own-text
 *     lists the sentences under the keys the explanations are written to
 *     ("title", "<paragraph>.<sentence>"), split exactly as the phone does.
 *
 *   OWN=/path/text.txt DRAFT=/path/draft.txt OUT=/path/name.json npm run own-text
 *     checks the drafted explanations (prompts/annotate.md) and writes the file.
 *
 * TITLE names the text (default: the file's name); LANGUAGE_CODE defaults to
 * tr. Run through Jest only because Jest already loads the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { buildAnnotatedText } from '../src/content/annotated';
import { toParagraphs } from '../src/import/plainText';

it('prepares the own text', () => {
  const OWN = process.env.OWN;
  const DRAFT = process.env.DRAFT;
  const OUT = process.env.OUT;
  if (!OWN || !OUT) throw new Error('Set OWN (the text file) and OUT (the file to write).');
  const title = process.env.TITLE ?? path.basename(OWN).replace(/\.\w+$/, '');
  const paragraphs = toParagraphs(fs.readFileSync(OWN, 'utf8'));
  if (paragraphs.length === 0) throw new Error('The text is empty.');

  if (!DRAFT) {
    const lines = [`## title\n${title}`];
    paragraphs.forEach((paragraph, p) =>
      paragraph.forEach((sentence, s) => lines.push(`## ${p}.${s}\n${sentence}`)),
    );
    fs.writeFileSync(OUT, `${lines.join('\n\n')}\n`);
    process.stdout.write(`Wrote ${lines.length} sentences to ${OUT}\n`);
    return;
  }
  const language = process.env.LANGUAGE_CODE ?? 'tr';
  const built = buildAnnotatedText(title, paragraphs, fs.readFileSync(DRAFT, 'utf8'), language);
  if (built.problems.length > 0) {
    throw new Error(`Nothing written:\n${built.problems.join('\n')}`);
  }
  fs.writeFileSync(OUT, built.json);
  process.stdout.write(`Wrote ${OUT}\n`);
});
