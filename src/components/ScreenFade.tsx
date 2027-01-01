import { useEffect, useState, type ReactElement } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

/** How long a screen's content takes to appear. */
export const SCREEN_FADE_MS = 200;

interface Props {
  navigation: { addListener: (event: 'focus' | 'blur', heard: () => void) => () => void };
  children: ReactElement;
}

/**
 * The app's own change of screens, the same on Android and iOS (the owner,
 * 2027-01-01): the stack changes at once and the content of the screen that
 * comes, opened or returned to, appears on the paper in `SCREEN_FADE_MS`. The
 * stack's own fade has a length only the phone sets on Android.
 *
 * A screen that is left is emptied then, so that it is already empty when it
 * is shown again and never stands whole for a frame before it fades in.
 */
export function ScreenFade({ navigation, children }: Props) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const show = () => {
      Animated.timing(opacity, {
        toValue: 1,
        duration: SCREEN_FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    };
    show();
    const onFocus = navigation.addListener('focus', show);
    const onBlur = navigation.addListener('blur', () => {
      opacity.stopAnimation();
      opacity.setValue(0);
    });
    return () => {
      onFocus();
      onBlur();
    };
  }, [navigation, opacity]);
  return <Animated.View style={[styles.fill, { opacity }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
