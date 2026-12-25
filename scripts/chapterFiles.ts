/**
 * The chapters of the books as they lie in the repository. Only for scripts
 * and tests: the app does not carry them, it fetches a chapter when the
 * user opens it (`src/device/bookFiles.ts`).
 */
import fs from 'fs';
import path from 'path';

import type { GlossaryFile } from '../src/content/glossary';
import { withExplanations, wordCount, type ReadingText } from '../src/content/types';
import type { ChapterInfo } from '../src/content/chapters';

const TEXT_DIR = path.join(__dirname, '../content/texts');
const GLOSSARY_DIR = path.join(__dirname, '../content/glossary');

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Every text file that names a book, as written (without its meanings). */
export function readChapterFiles(): ReadingText[] {
  return fs
    .readdirSync(TEXT_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => readJson(path.join(TEXT_DIR, name)) as ReadingText)
    .filter((text) => text.book !== undefined);
}

export function readChapterGlossary(id: string, language: string): GlossaryFile | undefined {
  const file = path.join(GLOSSARY_DIR, language, `${id}.json`);
  return fs.existsSync(file) ? (readJson(file) as GlossaryFile) : undefined;
}

/** The chapters joined with their meanings in one language, as the reader shows them. */
export function readChapters(language: string): ReadingText[] {
  return readChapterFiles().map((text) =>
    withExplanations(text, readChapterGlossary(text.id, language)),
  );
}

/** What the app carries of each chapter. */
export function chapterList(): ChapterInfo[] {
  return readChapterFiles().map((text) => ({
    id: text.id,
    book: text.book!,
    title: text.title,
    level: text.level!,
    status: text.status,
    words: wordCount(text),
  }));
}
