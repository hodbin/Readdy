/**
 * The soft light behind a tab's page: three gradients in the colours of the
 * book on the home tab, else in the look's own. The home tab says which
 * colours; every tab's scene takes the same light (the owner, 2027-01-02).
 */
import { useMemo, useSyncExternalStore } from 'react';

import { isDarkHex, mixHex } from './mix';
import { useTheme, type Palette } from './theme';

let tones: readonly string[] | null = null;
const listeners = new Set<() => void>();

/** The two colours of the book shown on the home tab; null for the look's own light. */
export function setLightTones(next: readonly string[] | null | undefined): void {
  const value = next && next.length > 1 ? next : null;
  if (value?.join() === tones?.join()) return;
  tones = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The light as a style: book colours are mixed into the page colour, less in a dark look. */
export function lightOf(
  colors: Palette,
  book: readonly string[] | null,
): { backgroundImage: string } {
  const share = isDarkHex(colors.background) ? 0.34 : 0.5;
  const [a, b] = book
    ? [mixHex(colors.background, book[0], share), mixHex(colors.background, book[1], share)]
    : [colors.glowA, colors.glowB];
  return {
    backgroundImage: [
      `radial-gradient(ellipse 130% 55% at 10% 5%, ${a} 0%, ${a}00 70%)`,
      `radial-gradient(ellipse 110% 50% at 100% 50%, ${b} 0%, ${b}00 70%)`,
      `radial-gradient(ellipse 120% 50% at 15% 100%, ${colors.glowC} 0%, ${colors.glowC}00 75%)`,
    ].join(', '),
  };
}

export function usePageLight(): { backgroundImage: string } {
  const { colors } = useTheme();
  const book = useSyncExternalStore(
    subscribe,
    () => tones,
    () => tones,
  );
  return useMemo(() => lightOf(colors, book), [colors, book]);
}
