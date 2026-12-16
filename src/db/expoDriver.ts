import type { SQLiteDatabase } from 'expo-sqlite';

import type { DbDriver, SqlParam } from './driver';
import { createSerialQueue } from './serialize';

/** One queue per connection: every screen makes its own driver around the same database. */
const queues = new WeakMap<SQLiteDatabase, ReturnType<typeof createSerialQueue>>();

export function createExpoDriver(db: SQLiteDatabase): DbDriver {
  let inTurn = queues.get(db);
  if (!inTurn) {
    inTurn = createSerialQueue();
    queues.set(db, inTurn);
  }
  const queue = inTurn;
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlParam[] = []) => {
      const result = await db.runAsync(sql, params);
      return { lastInsertRowId: result.lastInsertRowId, changes: result.changes };
    },
    getAll: <T>(sql: string, params: SqlParam[] = []) => db.getAllAsync<T>(sql, params),
    getFirst: <T>(sql: string, params: SqlParam[] = []) => db.getFirstAsync<T>(sql, params),
    transaction: (task) => queue(() => db.withTransactionAsync(task)),
  };
}
