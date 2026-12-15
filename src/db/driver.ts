export type SqlParam = string | number | null;

export interface RunResult {
  lastInsertRowId: number;
  changes: number;
}

/**
 * Minimal database interface used by migrations and repositories.
 * The app implements it with expo-sqlite; tests use better-sqlite3.
 */
export interface DbDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<RunResult>;
  getAll<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  getFirst<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
  /** Runs the task atomically: everything is rolled back if it throws. */
  transaction(task: () => Promise<void>): Promise<void>;
}
