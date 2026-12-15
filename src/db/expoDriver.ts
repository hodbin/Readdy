import type { SQLiteDatabase } from 'expo-sqlite';

import type { DbDriver, SqlParam } from './driver';

export function createExpoDriver(db: SQLiteDatabase): DbDriver {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlParam[] = []) => {
      const result = await db.runAsync(sql, params);
      return { lastInsertRowId: result.lastInsertRowId, changes: result.changes };
    },
    getAll: <T>(sql: string, params: SqlParam[] = []) => db.getAllAsync<T>(sql, params),
    getFirst: <T>(sql: string, params: SqlParam[] = []) => db.getFirstAsync<T>(sql, params),
    transaction: (task) => db.withTransactionAsync(task),
  };
}
