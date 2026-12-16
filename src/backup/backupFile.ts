import type { SavedWord, SourceType } from '@/db/savedWords';

/** Bumped only when an older app could no longer read the file. */
export const BACKUP_FORMAT = 1;

export type BackupWord = Omit<SavedWord, 'id'>;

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
export function createBackup(words: SavedWord[], readTextIds: string[], now: number): string {
  return JSON.stringify(
    {
      app: 'readdy',
      format: BACKUP_FORMAT,
      exportedAt: now,
      words: words.map(({ id: _id, ...word }) => word),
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
  return {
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
