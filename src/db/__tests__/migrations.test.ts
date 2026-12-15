import { getSchemaVersion, migrate, MIGRATIONS, type Migration } from '../migrations';
import { createMemoryDriver } from '../testing/memoryDriver';

describe('migrate', () => {
  it('brings an empty database to the latest version', async () => {
    const db = createMemoryDriver();
    const version = await migrate(db);
    expect(version).toBe(MIGRATIONS[MIGRATIONS.length - 1].version);
    expect(await getSchemaVersion(db)).toBe(version);
    const tables = await db.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    expect(tables.map((t) => t.name)).toContain('saved_words');
  });

  it('is safe to run twice and keeps existing data', async () => {
    const db = createMemoryDriver();
    await migrate(db);
    await db.run(
      `INSERT INTO saved_words (surface, normalized, sentence, spans, source_type, created_at)
       VALUES ('cat', 'cat', 'A cat.', '[[2,5]]', 'manual', 1)`,
    );
    await migrate(db);
    const row = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM saved_words');
    expect(row?.n).toBe(1);
  });

  it('applies only migrations newer than the current version, in order', async () => {
    const db = createMemoryDriver();
    const migrations: Migration[] = [
      { version: 2, sql: 'ALTER TABLE t ADD COLUMN b TEXT' },
      { version: 1, sql: 'CREATE TABLE t (a TEXT)' },
    ];
    expect(await migrate(db, [migrations[1]])).toBe(1);
    expect(await migrate(db, migrations)).toBe(2);
    await db.run("INSERT INTO t (a, b) VALUES ('x', 'y')");
  });

  it('rolls back a failing migration and leaves the version unchanged', async () => {
    const db = createMemoryDriver();
    const broken: Migration[] = [
      { version: 1, sql: 'CREATE TABLE t (a TEXT)' },
      { version: 2, sql: 'CREATE TABLE u (a TEXT); THIS IS NOT SQL;' },
    ];
    await expect(migrate(db, broken)).rejects.toThrow();
    expect(await getSchemaVersion(db)).toBe(1);
    const tables = await db.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    expect(tables.map((t) => t.name)).toEqual(['t']);
  });

  it('rejects an unknown source type', async () => {
    const db = createMemoryDriver();
    await migrate(db);
    await expect(
      db.run(
        `INSERT INTO saved_words (surface, normalized, sentence, spans, source_type, created_at)
         VALUES ('cat', 'cat', 'A cat.', '[[2,5]]', 'web', 1)`,
      ),
    ).rejects.toThrow();
  });
});
