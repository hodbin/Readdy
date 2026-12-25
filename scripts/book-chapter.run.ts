/**
 * Makes the text file of one chapter of a book whose copyright has run out.
 *
 *   SOURCE=/path/chapter.txt ID=the-selfish-giant TITLE="The Selfish Giant" \
 *     LEVEL=C1 BOOK=the-happy-prince-and-other-tales npm run book-chapter
 *
 * SOURCE holds the chapter alone, without its heading and without anything
 * of the transcription it was taken from (header, licence, notes). Lines
 * wrapped by hand are joined, pictures and emphasis marks dropped, and the
 * sentences split as for a text the user brings in. Run through Jest only
 * because Jest already knows how to load the project's TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { validateText, type ReadingText } from '../src/content/types';
import { countWords, toParagraphs } from '../src/import/plainText';

it('writes the chapter', () => {
  const SOURCE = process.env.SOURCE;
  const ID = process.env.ID;
  const TITLE = process.env.TITLE;
  const LEVEL = process.env.LEVEL;
  const BOOK = process.env.BOOK;
  if (!SOURCE || !ID || !TITLE || !LEVEL || !BOOK) {
    throw new Error('Set SOURCE, ID, TITLE, LEVEL and BOOK.');
  }
  const raw = fs
    .readFileSync(SOURCE, 'utf8')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    // A picture of the printed book, or a row of stars between parts.
    .filter((line) => !/^\s*\[(Picture|Illustration)[^\]]*\]\s*$/.test(line))
    .filter((line) => !/^\s*(\*\s*){3,}$/.test(line))
    .map((line) => line.trim())
    .join('\n')
    // Emphasis is marked with underscores in a plain transcription.
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');
  const paragraphs = toParagraphs(raw)
    .map((paragraph) => paragraph.map((sentence) => sentence.trim()).filter(Boolean))
    .filter((paragraph) => paragraph.length > 0);
  // The first word of a chapter is often set in capitals.
  const first = paragraphs[0]?.[0];
  if (first) {
    paragraphs[0][0] = first.replace(
      /^[A-Z]{2,}\b/,
      (word) => word[0] + word.slice(1).toLowerCase(),
    );
  }
  const text = {
    id: ID,
    title: TITLE,
    level: LEVEL,
    status: 'draft',
    genre: 'story',
    book: BOOK,
    paragraphs,
  } as ReadingText;
  const problems = validateText(text);
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  const file = path.join(__dirname, '../content/texts', `${ID}.json`);
  fs.writeFileSync(file, `${JSON.stringify(text, null, 2)}\n`);
  process.stdout.write(
    `Wrote ${file}: ${paragraphs.length} paragraphs, ${paragraphs.flat().length} sentences, ${countWords(paragraphs)} words.\n`,
  );
});
