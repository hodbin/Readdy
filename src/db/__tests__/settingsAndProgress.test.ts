import type { DbDriver } from '../driver';
import { migrate, MIGRATIONS } from '../migrations';
import { getSetting, setSetting } from '../settings';
import { createMemoryDriver } from '../testing/memoryDriver';
import { isTextRead, listReadTextIds, setTextRead } from '../textProgress';

let db: DbDriver;

beforeEach(async () => {
  db = createMemoryDriver();
  await migrate(db);
});

describe('settings', () => {
  it('returns null for an unknown key', async () => {
    expect(await getSetting(db, 'missing')).toBeNull();
  });

  it('stores and overwrites a value', async () => {
    await setSetting(db, 'reader.fontSize', '19');
    await setSetting(db, 'reader.fontSize', '22');
    expect(await getSetting(db, 'reader.fontSize')).toBe('22');
  });
});

describe('text progress', () => {
  it('marks and unmarks texts as read', async () => {
    await setTextRead(db, 'a', true);
    await setTextRead(db, 'b', true);
    await setTextRead(db, 'a', true);
    expect(await listReadTextIds(db)).toEqual(new Set(['a', 'b']));
    expect(await isTextRead(db, 'a')).toBe(true);
    await setTextRead(db, 'a', false);
    await setTextRead(db, 'never-read', false);
    expect(await listReadTextIds(db)).toEqual(new Set(['b']));
    expect(await isTextRead(db, 'a')).toBe(false);
  });

  it('keeps the first read date', async () => {
    await setTextRead(db, 'a', true, 100);
    await setTextRead(db, 'a', true, 200);
    const row = await db.getFirst<{ read_at: number }>('SELECT read_at FROM text_progress');
    expect(row?.read_at).toBe(100);
  });
});

describe('upgrading an existing database', () => {
  it('adds the new tables and keeps saved words', async () => {
    const old = createMemoryDriver();
    await migrate(
      old,
      MIGRATIONS.filter((migration) => migration.version === 1),
    );
    await old.run(
      `INSERT INTO saved_words (surface, normalized, sentence, spans, source_type, created_at)
       VALUES ('cat', 'cat', 'A cat.', '[[2,5]]', 'manual', 1)`,
    );
    await migrate(old);
    await setSetting(old, 'k', 'v');
    const row = await old.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM saved_words');
    expect(row?.n).toBe(1);
  });
});
