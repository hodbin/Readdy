/**
 * Runs tasks one after another, in the order they were queued, even when
 * callers do not wait for each other. SQLite has one transaction per
 * connection, and two parts of the app (say the tab bar and a screen) may
 * start one at the same moment.
 */
export function createSerialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    // A failed task must not block the ones queued after it.
    tail = result.catch(() => undefined);
    return result;
  };
}
