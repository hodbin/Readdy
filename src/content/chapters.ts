import CHAPTER_LIST from '../../content/books/chapters.json';
import { validateGlossaryFile, type GlossaryFile } from './glossary';
import {
  validateText,
  withExplanations,
  type Level,
  type ReadingText,
  type TextStatus,
} from './types';

/**
 * A chapter of a book as the app carries it: enough to list it. Its text and
 * explanations are not in the app (a whole book is several megabytes); they
 * are fetched when the chapter is first opened and then kept on the device.
 */
export interface ChapterInfo {
  id: string;
  /** The book it belongs to. */
  book: string;
  title: string;
  level: Level;
  status: TextStatus;
  words: number;
}

export const ALL_CHAPTERS = CHAPTER_LIST as ChapterInfo[];

export function findChapter(
  id: string | null | undefined,
  chapters: ChapterInfo[] = ALL_CHAPTERS,
): ChapterInfo | null {
  return chapters.find((chapter) => chapter.id === id) ?? null;
}

/**
 * Where the chapters are fetched from, tried in order: our own address at
 * Cloudflare (a small Worker on the free plan that hands the repository's
 * content files on, `server/content-worker.js`), then a content network over
 * the public repository, then the repository itself. No key, nothing about
 * the user is sent. If the files move, the Worker's origin changes and the
 * app keeps its first address.
 */
export const CONTENT_BASES = [
  'https://readdy-content.readdy-app.workers.dev/content',
  'https://cdn.jsdelivr.net/gh/hodbin/Readdy@claude/focused-franklin-j7siwu/content',
  'https://raw.githubusercontent.com/hodbin/Readdy/claude/focused-franklin-j7siwu/content',
];

/** The two files of a chapter under one base: what is true in any language, and the meanings. */
export function chapterUrls(base: string, id: string, language: string): [string, string] {
  return [`${base}/texts/${id}.json`, `${base}/glossary/${language}/${id}.json`];
}

/** A fetched chapter as it is kept on the device. */
export interface ChapterFiles {
  text: unknown;
  glossary: unknown;
}

/**
 * The chapter of the two fetched files, or null when they are not what the
 * app expects (another text, a broken file, explanations that do not fit):
 * the same checks the in-app texts pass before they are shipped.
 */
export function toChapter(info: ChapterInfo, files: ChapterFiles): ReadingText | null {
  if (validateText(files.text).length > 0) return null;
  const text = files.text as ReadingText;
  if (text.id !== info.id || text.book !== info.book || !text.analysis) return null;
  if (validateGlossaryFile(text.id, text.analysis, files.glossary).length > 0) return null;
  return withExplanations(text, files.glossary as GlossaryFile);
}

/** What a text the app knows by id is called: one of its own texts or a chapter of a book. */
export function titleOfChapter(id: string | null | undefined): string | undefined {
  return findChapter(id)?.title;
}
