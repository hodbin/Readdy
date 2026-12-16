import Database from 'better-sqlite3';

import type { DbDriver, SqlParam } from '../driver';
import { createSerialQueue } from '../serialize';

/** In-memory SQLite driver for unit tests (Node only, never bundled in the app). */
export function createMemoryDriver(): DbDriver & { close(): void } {
  const db = new Database(':memory:');
  const queue = createSerialQueue();
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params: SqlParam[] = []) => {
      const result = db.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: result.changes };
    },
    getAll: async <T>(sql: string, params: SqlParam[] = []) =>
      db.prepare(sql).all(...params) as T[],
    getFirst: async <T>(sql: string, params: SqlParam[] = []) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    transaction: (task) =>
      queue(async () => {
        db.exec('BEGIN');
        try {
          await task();
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }),
    close: () => db.close(),
  };
}
