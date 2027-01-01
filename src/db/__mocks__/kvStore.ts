/** The phone's key-value store as the tests and the scripts see it: kept in memory. */
const kept = new Map<string, string>();

export const Storage = {
  getItemSync: (key: string): string | null => kept.get(key) ?? null,
  setItemSync: (key: string, value: string): void => {
    kept.set(key, value);
  },
  removeItemSync: (key: string): void => {
    kept.delete(key);
  },
};
