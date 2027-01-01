import { BlurView } from 'expo-blur';
import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, useThemed, type Palette } from './theme';

interface Props {
  /**
   * What lies under the glass, a `BlurTargetView`: Android blurs that view,
   * the other platforms whatever is behind.
   */
  target: RefObject<ComponentRef<typeof View> | null>;
  style?: StyleProp<ViewStyle>;
}

/**
 * Frosted glass in the page's colour, for a bar that lies over what scrolls
 * under it. The only place `expo-blur` is used. On Android before 12 it is a
 * half clear sheet without the blur (the blur is slow there).
 */
export function Glass({ target, style }: Props) {
  const { styles } = useThemed(makeStyles);
  const { dark } = useTheme();
  return (
    <BlurView
      pointerEvents="none"
      blurTarget={target}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={45}
      tint={dark ? 'dark' : 'light'}
      style={[styles.glass, style]}
    >
      <View style={styles.tint} />
    </BlurView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    glass: { overflow: 'hidden' },
    tint: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.glassBar,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.glassEdge,
    },
  });
