/** Writes docs/review/<id>.md for every text: `npm run review-pages`. */
import fs from 'fs';
import path from 'path';

import { ALL_TEXTS, EXPLANATION_LANGUAGE } from '../src/content';
import { buildReviewPage } from '../src/content/reviewPage';
import { readChapters } from './chapterFiles';

it('writes the pages', () => {
  const dir = path.join(__dirname, '../docs/review');
  fs.mkdirSync(dir, { recursive: true });
  for (const text of [...ALL_TEXTS, ...readChapters(EXPLANATION_LANGUAGE)]) {
    fs.writeFileSync(path.join(dir, `${text.id}.md`), buildReviewPage(text, EXPLANATION_LANGUAGE));
  }
});
