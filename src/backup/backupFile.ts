import type { ImportedWord, SavedWord, SourceType } from '@/db/savedWords';
import { DIRECTIONS, type CardState, type Direction } from '@/review/cards';

/**
 * Bumped when the file shape changes. Older formats stay readable:
 * 1 = words and read texts; 2 = adds each word's review cards.
 */
export const BACKUP_FORMAT = 2;

export type BackupWord = ImportedWord;
export type BackupCard = { direction: Direction; state: CardState; suspended?: boolean };

export interface Backup {
  /** UTC milliseconds. */
  exportedAt: number;
  words: BackupWord[];
  readTextIds: string[];
}

export type BackupProblem = 'not-a-backup' | 'newer-version';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(`backup: ${problem}`);
  }
}

/** Serialises everything the user has created into the app's own backup file. */
export function createBackup(
  words: SavedWord[],
  readTextIds: string[],
  now: number,
  cardsByWordId: Map<number, BackupCard[]> = new Map(),
): string {
  return JSON.stringify(
    {
      app: 'readdy',
      format: BACKUP_FORMAT,
      exportedAt: now,
      words: words.map(({ id, ...word }) => ({ ...word, cards: cardsByWordId.get(id) ?? [] })),
      readTextIds,
    },
    null,
    1,
  );
}

const SOURCE_TYPES: SourceType[] = ['text', 'manual', 'camera'];

function optionalString(value: unknown): value is string | null | undefined {
  return value === null || value === undefined || typeof value === 'string';
}

const CARD_NUMBERS = [
  'due',
  'stability',
  'difficulty',
  'elapsedDays',
  'scheduledDays',
  'learningSteps',
  'reps',
  'lapses',
] as const;

function parseCard(value: unknown): BackupCard | null {
  if (typeof value !== 'object' || value === null) return null;
  const { direction, state, suspended } = value as Record<string, unknown>;
  if (!DIRECTIONS.includes(direction as Direction)) return null;
  if (typeof state !== 'object' || state === null) return null;
  const fields = state as Record<string, unknown>;
  for (const name of CARD_NUMBERS) {
    const n = fields[name];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  }
  if (![0, 1, 2, 3].includes(fields.phase as number)) return null;
  const { lastReview } = fields;
  if (lastReview !== null && (typeof lastReview !== 'number' || !Number.isFinite(lastReview))) {
    return null;
  }
  return {
    direction: direction as Direction,
    state: fields as unknown as CardState,
    suspended: suspended === true,
  };
}

/** Cards are optional (format 1 has none); a damaged card rejects the word. */
function parseCards(value: unknown): BackupCard[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const cards: BackupCard[] = [];
  for (const raw of value) {
    const card = parseCard(raw);
    if (!card || cards.some((other) => other.direction === card.direction)) return null;
    cards.push(card);
  }
  return cards;
}

function parseWord(value: unknown): BackupWord | null {
  if (typeof value !== 'object' || value === null) return null;
  const word = value as Record<string, unknown>;
  const { surface, normalized, sentence, spans, sourceType, createdAt } = word;
  if (typeof surface !== 'string' || !surface.trim()) return null;
  if (typeof normalized !== 'string' || !normalized.trim()) return null;
  if (typeof sentence !== 'string' || !sentence.trim()) return null;
  if (!SOURCE_TYPES.includes(sourceType as SourceType)) return null;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return null;
  if (!optionalString(word.sourceTextId) || !optionalString(word.sourceLabel)) return null;
  if (!optionalString(word.note)) return null;
  if (!Array.isArray(spans) || spans.length === 0) return null;
  for (const span of spans) {
    if (!Array.isArray(span) || span.length !== 2) return null;
    const [start, end] = span as unknown[];
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
    if ((start as number) < 0 || (end as number) <= (start as number)) return null;
    if ((end as number) > sentence.length) return null;
  }
  const cards = parseCards(word.cards);
  if (!cards) return null;
  return {
    cards,
    surface,
    normalized,
    sentence,
    spans: spans as BackupWord['spans'],
    sourceType: sourceType as SourceType,
    sourceTextId: word.sourceTextId ?? null,
    sourceLabel: word.sourceLabel ?? null,
    note: word.note ?? null,
    createdAt,
  };
}

/**
 * Reads a backup file. Throws BackupError if the file is not a Readdy backup
 * or comes from a newer version of the app. Entries that are damaged are
 * rejected as a whole file rather than silently dropped.
 */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('not-a-backup');
  }
  if (typeof data !== 'object' || data === null) throw new BackupError('not-a-backup');
  const file = data as Record<string, unknown>;
  if (file.app !== 'readdy' || typeof file.format !== 'number') {
    throw new BackupError('not-a-backup');
  }
  if (file.format > BACKUP_FORMAT) throw new BackupError('newer-version');
  if (!Array.isArray(file.words)) throw new BackupError('not-a-backup');

  const words: BackupWord[] = [];
  for (const raw of file.words) {
    const word = parseWord(raw);
    if (!word) throw new BackupError('not-a-backup');
    words.push(word);
  }
  const readTextIds = Array.isArray(file.readTextIds)
    ? file.readTextIds.filter((id): id is string => typeof id === 'string')
    : [];
  return {
    exportedAt: typeof file.exportedAt === 'number' ? file.exportedAt : 0,
    words,
    readTextIds,
  };
}
