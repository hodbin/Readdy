/** Writes content/books/chapters.json, the list of chapters the app carries: `npm run book-index`. */
import fs from 'fs';
import path from 'path';

import { chapterList } from './chapterFiles';

it('writes the list of chapters', () => {
  const file = path.join(__dirname, '../content/books/chapters.json');
  fs.writeFileSync(file, `${JSON.stringify(chapterList(), null, 2)}\n`);
});
