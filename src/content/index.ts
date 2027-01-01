import { GLOSSARY_FILES } from '../../content/glossary';
import { TEXT_FILES } from '../../content/texts';
import { readExplanationLanguage } from '@/db/explanationStore';

import type { GlossaryFile } from './glossary';
import type { ExplanationLanguage } from './languages';
import { LEVELS, withExplanations, type Level, type ReadingText } from './types';

/**
 * The language words are explained in: the one the user chose in the
 * settings, Turkish by default. It is fixed for a run of the app (the texts
 * and the word store are put together for it when they are loaded), so a
 * change takes a restart. A text without meanings in that language is shown
 * without its prepared explanations; the word store then answers.
 */
export const EXPLANATION_LANGUAGE: ExplanationLanguage = readExplanationLanguage();

const meanings = (GLOSSARY_FILES[EXPLANATION_LANGUAGE] ?? []) as GlossaryFile[];

export const ALL_TEXTS: ReadingText[] = (TEXT_FILES as ReadingText[]).map((text) =>
  withExplanations(
    text,
    meanings.find((file) => file.id === text.id),
  ),
);

/**
 * Whether this build shows draft texts: always in development, and in test
 * APKs built with EXPO_PUBLIC_SHOW_DRAFTS=1. Store builds never set it.
 */
export const SHOW_DRAFTS: boolean = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DRAFTS === '1';

/** Drafts are hidden unless the build shows them; reviewed texts always show. */
export function isVisible(text: Pick<ReadingText, 'status'>, showDrafts: boolean): boolean {
  return text.status === 'reviewed' || showDrafts;
}

export function visibleTextsByLevel(
  showDrafts: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): { level: Level; texts: ReadingText[] }[] {
  return LEVELS.map((level) => ({
    level,
    // A chapter of a book is listed with its book.
    texts: texts.filter(
      (text) => text.level === level && text.book === undefined && isVisible(text, showDrafts),
    ),
  })).filter((group) => group.texts.length > 0);
}

export function findText(
  id: string,
  showDrafts: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): ReadingText | null {
  const text = texts.find((candidate) => candidate.id === id);
  return text && isVisible(text, showDrafts) ? text : null;
}
