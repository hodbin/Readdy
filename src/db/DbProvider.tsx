import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useMemo, type ReactNode } from 'react';

import type { DbDriver } from './driver';
import { createExpoDriver } from './expoDriver';
import { migrate } from './migrations';

const DATABASE_NAME = 'readdy.db';

async function initialise(db: SQLiteDatabase): Promise<void> {
  await migrate(createExpoDriver(db));
}

/** Opens the on-device database and applies migrations before rendering children. */
export function DbProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initialise}>
      {children}
    </SQLiteProvider>
  );
}

export function useDb(): DbDriver {
  const db = useSQLiteContext();
  return useMemo(() => createExpoDriver(db), [db]);
}
