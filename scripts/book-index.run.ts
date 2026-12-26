/**
 * Writes what the app carries of the books: content/books/chapters.json, the
 * list of chapters, and content/books/words/<language>.json, what their
 * chapters add to the word store. `npm run book-index`.
 */
import fs from 'fs';
import path from 'path';

import { BOOK_WORDS } from '../content/books/words';
import { summariseBooks } from '../src/content/lexicon';
import { chapterList, readChapters } from './chapterFiles';

const BOOKS = path.join(__dirname, '../content/books');

it('writes the list of chapters', () => {
  fs.writeFileSync(
    path.join(BOOKS, 'chapters.json'),
    `${JSON.stringify(chapterList(), null, 2)}\n`,
  );
});

it('writes what the books add to the word store', () => {
  for (const language of Object.keys(BOOK_WORDS)) {
    const summary = summariseBooks(readChapters(language));
    fs.writeFileSync(path.join(BOOKS, 'words', `${language}.json`), `${JSON.stringify(summary)}\n`);
    console.log(
      `${language}: ${summary.words.length} meanings, ${Object.keys(summary.forms).length} forms, ${summary.units.length} units`,
    );
  }
});
