import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';

/** The floating tab bar: its height, its corners and how far it stands from the screen's edges. */
export const FLOAT_BAR = { height: 62, radius: 22, side: 14, gap: 6 };

/** How far the floating bar stands from the foot of the screen. */
export function floatBarFoot(insetBottom: number): number {
  return Math.max(insetBottom, 12);
}

/**
 * The room a tab's content leaves at its foot so that its end can be
 * scrolled clear of the floating tab bar, which lies over the page. Zero
 * in a design whose tab bar keeps its own room.
 */
export function useTabBarRoom(): number {
  const { mono, forest } = useTheme();
  const insets = useSafeAreaInsets();
  return mono || forest ? FLOAT_BAR.height + FLOAT_BAR.gap + floatBarFoot(insets.bottom) : 0;
}
