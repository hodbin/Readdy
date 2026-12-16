import { useSyncExternalStore } from 'react';

/** How many cards are waiting now; shared by the review screen and the tab badge. */
let dueCount = 0;
const listeners = new Set<() => void>();

export function setDueCount(count: number): void {
  if (count === dueCount) return;
  dueCount = count;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDueCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => dueCount,
    () => dueCount,
  );
}
