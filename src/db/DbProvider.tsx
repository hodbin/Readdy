import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useMemo, type ReactNode } from 'react';

import type { DbDriver } from './driver';
import { createExpoDriver } from './expoDriver';
import { migrate } from './migrations';
import { loadOwnExplanations } from './ownTexts';
import { countWordsByText } from './savedWords';
import { loadSavedChapters } from '@/device/bookFiles';

const DATABASE_NAME = 'readdy.db';

async function initialise(db: SQLiteDatabase): Promise<void> {
  const driver = createExpoDriver(db);
  await migrate(driver);
  // Never keeps the app from starting: without them a word only lacks its meaning.
  await loadOwnExplanations(driver).catch(() => undefined);
  // The same for chapters of books kept on the device that a word was saved from.
  await countWordsByText(driver)
    .then((counts) => loadSavedChapters(Object.keys(counts)))
    .catch(() => undefined);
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
