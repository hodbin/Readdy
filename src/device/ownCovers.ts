/**
 * The cover pictures of the user's own books, as their files held them.
 * They stay on the device, in the app's own folder, like the books.
 */
import { Directory, File, Paths } from 'expo-file-system';

import type { CoverType } from '@/import/book';

const folder = () => new Directory(Paths.document, 'own-covers');

/** Keeps a cover picture; returns the name of its file, or null when it could not be kept. Never throws. */
export async function saveOwnCover(bytes: Uint8Array, type: CoverType): Promise<string | null> {
  try {
    const directory = folder();
    directory.create({ intermediates: true, idempotent: true });
    const name = `${Date.now()}-${Math.floor(Math.random() * 1e6)}.${type}`;
    await new File(directory, name).write(bytes);
    return name;
  } catch {
    return null;
  }
}

/** Where a kept cover is. */
export const ownCoverUri = (name: string): string => new File(folder(), name).uri;

/** Removes a kept cover. Never throws. */
export function deleteOwnCover(name: string | null): void {
  if (!name) return;
  try {
    const file = new File(folder(), name);
    if (file.exists) file.delete();
  } catch {
    // It stays behind.
  }
}
