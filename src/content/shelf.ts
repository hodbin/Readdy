import { LEVELS, type Level } from './types';

/** How far the user is with a text. */
export type ReadState = 'unread' | 'started' | 'read';
export const READ_STATES: ReadState[] = ['unread', 'started', 'read'];

/** What the list of texts is narrowed to; null means everything. */
export interface ShelfFilter {
  level: Level | null;
  state: ReadState | null;
}
export const NO_FILTER: ShelfFilter = { level: null, state: null };

/** Words a minute of a learner who reads carefully. */
const WORDS_A_MINUTE = 130;
/** How many started texts are offered at the top. */
export const CONTINUE_COUNT = 3;

export function readStateOf(read: boolean, fraction: number | undefined): ReadState {
  if (read) return 'read';
  // Any way in counts: the first page of a long book is a fraction of a percent.
  return (fraction ?? 0) > 0 ? 'started' : 'unread';
}

/** Whole minutes a text takes to read, at least one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}

/** The share read as a whole percentage, never 100: only the user says a text is read. */
export function percentRead(fraction: number): number {
  return Math.max(0, Math.min(99, Math.round(fraction * 100)));
}

/**
 * The texts of one filter, in the order given, the read ones last: what is
 * still to be read stands at the top of its level.
 */
export function shelve<T>(
  texts: readonly T[],
  filter: ShelfFilter,
  levelOf: (text: T) => Level | undefined,
  stateOf: (text: T) => ReadState,
): T[] {
  const kept = texts.filter(
    (text) =>
      (filter.level === null || levelOf(text) === filter.level) &&
      (filter.state === null || stateOf(text) === filter.state),
  );
  return [
    ...kept.filter((text) => stateOf(text) !== 'read'),
    ...kept.filter((text) => stateOf(text) === 'read'),
  ];
}

/** The texts opened last and not marked read, the last one first. */
export function toContinue(
  places: Readonly<Record<string, { fraction: number; updatedAt: number }>>,
  isRead: (textId: string) => boolean,
  exists: (textId: string) => boolean,
  count: number = CONTINUE_COUNT,
): string[] {
  return Object.keys(places)
    .filter((id) => exists(id) && !isRead(id))
    .sort((a, b) => places[b].updatedAt - places[a].updatedAt || a.localeCompare(b))
    .slice(0, count);
}

/**
 * The list with the suggested texts first, in their order: only those the
 * filter left in the list, so that a suggestion never brings back a text
 * the user filtered away.
 */
export function suggestedFirst<T>(shelf: readonly T[], suggested: readonly T[]): T[] {
  const first = suggested.filter((text) => shelf.includes(text));
  return [...first, ...shelf.filter((text) => !first.includes(text))];
}

export function parseShelfFilter(raw: string | null | undefined): ShelfFilter {
  if (!raw) return NO_FILTER;
  try {
    const value = JSON.parse(raw) as Partial<ShelfFilter> | null;
    return {
      level: LEVELS.includes(value?.level as Level) ? (value?.level as Level) : null,
      state: READ_STATES.includes(value?.state as ReadState) ? (value?.state as ReadState) : null,
    };
  } catch {
    return NO_FILTER;
  }
}
