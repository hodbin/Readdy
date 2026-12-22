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

/** A text counts as started once this share of it has been passed. */
const STARTED_FROM = 0.02;
/** Words a minute of a learner who reads carefully. */
const WORDS_A_MINUTE = 130;
/** How many started texts are offered at the top. */
export const CONTINUE_COUNT = 3;

export function readStateOf(read: boolean, fraction: number | undefined): ReadState {
  if (read) return 'read';
  return (fraction ?? 0) > STARTED_FROM ? 'started' : 'unread';
}

/** Whole minutes a text takes to read, at least one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}

/** The share read as a whole percentage, never 0 or 100 for a started text. */
export function percentRead(fraction: number): number {
  return Math.max(1, Math.min(99, Math.round(fraction * 100)));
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

/** The started texts, the one read last first. */
export function toContinue(
  places: Readonly<Record<string, { fraction: number; updatedAt: number }>>,
  isRead: (textId: string) => boolean,
  exists: (textId: string) => boolean,
  count: number = CONTINUE_COUNT,
): string[] {
  return Object.keys(places)
    .filter((id) => exists(id) && readStateOf(isRead(id), places[id].fraction) === 'started')
    .sort((a, b) => places[b].updatedAt - places[a].updatedAt || a.localeCompare(b))
    .slice(0, count);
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
