import type { DbDriver } from './driver';

export interface Migration {
  version: number;
  sql: string;
}

/**
 * Ordered schema migrations. Never edit one that has shipped; append a new one.
 * The current version is stored in PRAGMA user_version.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE saved_words (
        id             INTEGER PRIMARY KEY,
        surface        TEXT NOT NULL,
        normalized     TEXT NOT NULL,
        sentence       TEXT NOT NULL,
        spans          TEXT NOT NULL,
        source_type    TEXT NOT NULL CHECK (source_type IN ('text', 'manual', 'camera')),
        source_text_id TEXT,
        source_label   TEXT,
        note           TEXT,
        created_at     INTEGER NOT NULL,
        UNIQUE (normalized, sentence)
      );
      CREATE INDEX idx_saved_words_created_at ON saved_words (created_at);
      CREATE INDEX idx_saved_words_source_text ON saved_words (source_text_id);
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE text_progress (
        text_id TEXT PRIMARY KEY,
        read_at INTEGER NOT NULL
      );
    `,
  },
];

export async function getSchemaVersion(db: DbDriver): Promise<number> {
  const row = await db.getFirst<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Applies every migration newer than the database's version. Returns the new version. */
export async function migrate(db: DbDriver, migrations: Migration[] = MIGRATIONS): Promise<number> {
  let current = await getSchemaVersion(db);
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (migration.version <= current) continue;
    await db.transaction(async () => {
      await db.exec(migration.sql);
      // PRAGMA does not accept bound parameters; version is a trusted integer.
      await db.exec(`PRAGMA user_version = ${Math.trunc(migration.version)}`);
    });
    current = migration.version;
  }
  return current;
}
