import { TEXT_FILES } from '../../content/texts';
import { LEVELS, type Level, type ReadingText } from './types';

export const ALL_TEXTS: ReadingText[] = TEXT_FILES as ReadingText[];

/** Drafts are shown in development only; release builds show reviewed texts. */
export function isVisible(text: ReadingText, isDev: boolean): boolean {
  return text.status === 'reviewed' || isDev;
}

export function visibleTextsByLevel(
  isDev: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): { level: Level; texts: ReadingText[] }[] {
  return LEVELS.map((level) => ({
    level,
    texts: texts.filter((text) => text.level === level && isVisible(text, isDev)),
  })).filter((group) => group.texts.length > 0);
}

export function findText(
  id: string,
  isDev: boolean,
  texts: ReadingText[] = ALL_TEXTS,
): ReadingText | null {
  const text = texts.find((candidate) => candidate.id === id);
  return text && isVisible(text, isDev) ? text : null;
}
