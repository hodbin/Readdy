import { GLOSSARY_FILES } from '../../content/glossary';
import { TEXT_FILES } from '../../content/texts';
import type { GlossaryFile } from './glossary';
import { LEVELS, withExplanations, type Level, type ReadingText } from './types';

/**
 * The language words are explained in. One for now; other native languages
 * (M7) add a folder under content/glossary/ and a choice in the settings.
 */
export const EXPLANATION_LANGUAGE = 'tr';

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
