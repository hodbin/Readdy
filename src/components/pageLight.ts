/**
 * The soft light behind the home tab's page: three gradients in the colours of
 * the book shown there, else in the look's own. Only the home tab has it; the
 * other tabs are plain paper (the owner, 2027-01-02).
 */
import { useMemo } from 'react';

import { isDarkHex, mixHex } from './mix';
import { useTheme, type Palette } from './theme';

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

/** @param tones the two colours of the book; without them the look's own light */
export function usePageLight(tones: readonly string[] | undefined): { backgroundImage: string } {
  const { colors } = useTheme();
  return useMemo(() => lightOf(colors, tones && tones.length > 1 ? tones : null), [colors, tones]);
}
