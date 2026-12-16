import type { DbDriver } from '@/db/driver';
import { migrate } from '@/db/migrations';
import { importWords, listWords, saveWord, updateNote } from '@/db/savedWords';
import { createMemoryDriver } from '@/db/testing/memoryDriver';

import { BACKUP_FORMAT, BackupError, createBackup, parseBackup } from '../backupFile';

async function seed(db: DbDriver) {
  await saveWord(
    db,
    {
      surface: 'gave … up',
      normalized: 'gave … up',
      sentence: 'She gave it up.',
      spans: [
        [4, 8],
        [12, 14],
      ],
      sourceType: 'text',
      sourceTextId: 'sample',
    },
    1000,
  );
  await saveWord(
    db,
    {
      surface: 'week',
      normalized: 'week',
      sentence: 'A long "week" & more.',
      spans: [[8, 12]],
      sourceType: 'manual',
      sourceLabel: 'My Book',
      note: 'hafta',
    },
    2000,
  );
}

function problemOf(text: string) {
  try {
    parseBackup(text);
  } catch (error) {
    return error instanceof BackupError ? error.problem : 'other';
  }
  return 'none';
}

describe('backup file', () => {
  let db: DbDriver;

  beforeEach(async () => {
    db = createMemoryDriver();
    await migrate(db);
    await seed(db);
  });

  it('restores everything into an empty database', async () => {
    const original = await listWords(db);
    const backup = parseBackup(createBackup(original, ['sample'], 5000));
    expect(backup.exportedAt).toBe(5000);
    expect(backup.readTextIds).toEqual(['sample']);

    const fresh = createMemoryDriver();
    await migrate(fresh);
    expect(await importWords(fresh, backup.words)).toEqual({ added: 2, alreadyThere: 0 });
    const strip = (words: Awaited<ReturnType<typeof listWords>>) =>
      words.map(({ id: _id, ...word }) => word);
    expect(strip(await listWords(fresh))).toEqual(strip(original));
  });

  it('merges without duplicating or overwriting', async () => {
    const backup = parseBackup(createBackup(await listWords(db), [], 0));
    const [week, phrase] = await listWords(db);
    await updateNote(db, week.id, 'my newer note');
    expect(await importWords(db, backup.words)).toEqual({ added: 0, alreadyThere: 2 });
    const after = await listWords(db);
    expect(after).toHaveLength(2);
    expect(after.find((w) => w.id === week.id)?.note).toBe('my newer note');
    expect(after.find((w) => w.id === phrase.id)?.note).toBeNull();
  });

  it('fills in a missing note from the backup', async () => {
    const backup = parseBackup(createBackup(await listWords(db), [], 0));
    const [week] = await listWords(db);
    await updateNote(db, week.id, null);
    await importWords(db, backup.words);
    expect((await listWords(db)).find((w) => w.id === week.id)?.note).toBe('hafta');
  });

  it('rejects files that are not Readdy backups', () => {
    expect(problemOf('not json')).toBe('not-a-backup');
    expect(problemOf('[]')).toBe('not-a-backup');
    expect(problemOf('{"app":"other","format":1,"words":[]}')).toBe('not-a-backup');
    expect(problemOf('{"app":"readdy","format":1}')).toBe('not-a-backup');
  });

  it('rejects a backup from a newer app version', () => {
    const text = JSON.stringify({ app: 'readdy', format: BACKUP_FORMAT + 1, words: [] });
    expect(problemOf(text)).toBe('newer-version');
  });

  it('rejects a file with a damaged entry instead of importing part of it', async () => {
    const good = JSON.parse(createBackup(await listWords(db), [], 0));
    const damage = (change: (word: Record<string, unknown>) => void) => {
      const copy = JSON.parse(JSON.stringify(good));
      change(copy.words[0]);
      return problemOf(JSON.stringify(copy));
    };
    expect(damage((w) => (w.sentence = ''))).toBe('not-a-backup');
    expect(damage((w) => (w.spans = [[3, 999]]))).toBe('not-a-backup');
    expect(damage((w) => (w.spans = []))).toBe('not-a-backup');
    expect(damage((w) => (w.sourceType = 'web'))).toBe('not-a-backup');
    expect(damage((w) => (w.createdAt = 'yesterday'))).toBe('not-a-backup');
    expect(damage((w) => (w.note = 5))).toBe('not-a-backup');
  });

  it('accepts an empty backup', () => {
    expect(parseBackup(createBackup([], [], 1)).words).toEqual([]);
  });
});
