import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

export type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/**
 * A bar above a list that moves with the finger: it leaves by as much as the
 * list is scrolled down and returns by as much as it is scrolled up again,
 * wherever in the list that happens. The list's movement drives it without
 * passing through JavaScript, so it cannot lag behind. `pinned` keeps it
 * shown. Hand `onScroll` to an `Animated.FlatList` or `Animated.ScrollView`.
 * `keep` is how much of its height never leaves (the room of the status
 * bar); `listener` is what the screen itself does with a scroll report.
 */
export function useHidingBar(
  pinned: boolean,
  { keep = 0, listener }: { keep?: number; listener?: (event: ScrollEvent) => void } = {},
) {
  const [height, setHeight] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [free] = useState(() => new Animated.Value(1));

  useEffect(() => {
    free.setValue(pinned ? 0 : 1);
  }, [free, pinned]);

  // `listener` should stay the same function between renders (`useCallback`).
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
        listener,
      }),
    [scrollY, listener],
  );

  // What the list was moved by without a finger; taken off, so the bar stays.
  const [base] = useState(() => new Animated.Value(0));
  const translateY = useMemo(() => {
    // Below zero the list only bounces (iOS): that must not count as a way up.
    const down = scrollY.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolateLeft: 'clamp',
    });
    const gone = Animated.diffClamp(Animated.subtract(down, base), 0, Math.max(1, height - keep));
    return Animated.multiply(Animated.multiply(gone, -1), free);
  }, [scrollY, base, free, height, keep]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setHeight(Math.ceil(event.nativeEvent.layout.height));
  }, []);

  /** For a list that starts again at its top (another list took its place). */
  const reset = useCallback(() => scrollY.setValue(0), [scrollY]);

  /** Brings the bar back with the list at `y` (after a jump the user did not scroll). */
  const show = useCallback((y: number) => base.setValue(Math.max(0, y)), [base]);
  return { height, onLayout, onScroll, translateY, reset, show };
}
