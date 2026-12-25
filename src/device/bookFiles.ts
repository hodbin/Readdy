/**
 * The chapters of the books: fetched when first opened, then kept on the
 * device (the app's own folder), so that a chapter read once is there
 * without a connection. Nothing about the user is sent: the request is a
 * plain download of a public file. Never throws.
 */
import { Directory, File, Paths } from 'expo-file-system';

import { EXPLANATION_LANGUAGE } from '@/content';
import {
  chapterUrls,
  CONTENT_BASES,
  findChapter,
  toChapter,
  type ChapterFiles,
  type ChapterInfo,
} from '@/content/chapters';
import { registerOwnText } from '@/content/meaning';
import type { ReadingText } from '@/content/types';

const FETCH_TIMEOUT_MS = 30000;

/** Chapters read in this run of the app: parsing a megabyte is done once. */
const loaded = new Map<string, ReadingText>();

const folder = () => new Directory(Paths.document, 'books', EXPLANATION_LANGUAGE);
const fileOf = (id: string) => new File(folder(), `${id}.json`);

/** Whether the chapter is on the device (or was fetched in this run where files cannot be kept). */
export function hasChapter(id: string): boolean {
  if (loaded.has(id)) return true;
  try {
    return fileOf(id).exists;
  } catch {
    return false;
  }
}

function keep(info: ChapterInfo, files: ChapterFiles): ReadingText | null {
  const text = toChapter(info, files);
  if (!text) return null;
  loaded.set(info.id, text);
  // Words saved from the chapter find their meanings through this.
  registerOwnText(text);
  return text;
}

/** The chapter as kept on the device, or null when it is not there. */
export async function readChapter(id: string): Promise<ReadingText | null> {
  const known = loaded.get(id);
  if (known) return known;
  const info = findChapter(id);
  if (!info) return null;
  try {
    const file = fileOf(id);
    if (!file.exists) return null;
    const text = keep(info, JSON.parse(await file.text()) as ChapterFiles);
    // A file that no longer fits is fetched again.
    if (!text) file.delete();
    return text;
  } catch {
    return null;
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The chapter, from the device when it is there, else fetched and kept.
 * Null when it could not be had: no connection, or files that do not fit.
 */
export async function loadChapter(id: string): Promise<ReadingText | null> {
  const kept = await readChapter(id);
  if (kept) return kept;
  const info = findChapter(id);
  if (!info) return null;
  for (const base of CONTENT_BASES) {
    try {
      const [textUrl, glossaryUrl] = chapterUrls(base, id, EXPLANATION_LANGUAGE);
      const [text, glossary] = await Promise.all([fetchJson(textUrl), fetchJson(glossaryUrl)]);
      const files: ChapterFiles = { text, glossary };
      const chapter = keep(info, files);
      if (!chapter) continue;
      try {
        folder().create({ intermediates: true, idempotent: true });
        await fileOf(id).write(JSON.stringify(files));
      } catch {
        // Where files cannot be kept (the browser) the chapter lives for this run only.
      }
      return chapter;
    } catch {
      // The next place is tried.
    }
  }
  return null;
}

/** Removes the kept chapters given; they are fetched again when opened. Never throws. */
export function deleteChapters(ids: string[]): void {
  for (const id of ids) {
    loaded.delete(id);
    try {
      const file = fileOf(id);
      if (file.exists) file.delete();
    } catch {
      // Nothing to remove.
    }
  }
}

/**
 * Makes the explanations of the kept chapters known to review and the word
 * list: only of chapters a word was saved from.
 */
export async function loadSavedChapters(sourceTextIds: string[]): Promise<void> {
  for (const id of sourceTextIds) {
    if (findChapter(id)) await readChapter(id);
  }
}
