import { TEXT_FILES } from '../../content/texts';
import { LEVELS, type Level, type ReadingText } from './types';

export const ALL_TEXTS: ReadingText[] = TEXT_FILES as ReadingText[];

/**
 * Whether this build shows draft texts: always in development, and in test
 * APKs built with EXPO_PUBLIC_SHOW_DRAFTS=1. Store builds never set it.
 */
export const SHOW_DRAFTS: boolean = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DRAFTS === '1';

/** Drafts are hidden unless the build shows them; reviewed texts always show. */
export function isVisible(text: ReadingText, showDrafts: boolean): boolean {
  return text.status === 'reviewed' || showDrafts;
}

export function visibleTextsByLevel(
  showDrafts: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): { level: Level; texts: ReadingText[] }[] {
  return LEVELS.map((level) => ({
    level,
    texts: texts.filter((text) => text.level === level && isVisible(text, showDrafts)),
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
