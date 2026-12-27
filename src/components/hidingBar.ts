import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';

/**
 * A bar above a list that moves with the finger: it leaves by as much as the
 * list is scrolled down and returns by as much as it is scrolled up again,
 * wherever in the list that happens. The list's movement drives it without
 * passing through JavaScript, so it cannot lag behind. `pinned` keeps it
 * shown. Hand `onScroll` to an `Animated.FlatList` or `Animated.ScrollView`.
 */
export function useHidingBar(pinned: boolean) {
  const [height, setHeight] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [free] = useState(() => new Animated.Value(1));

  useEffect(() => {
    free.setValue(pinned ? 0 : 1);
  }, [free, pinned]);

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  );

  const translateY = useMemo(() => {
    // Below zero the list only bounces (iOS): that must not count as a way up.
    const down = scrollY.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolateLeft: 'clamp',
    });
    const gone = Animated.diffClamp(down, 0, Math.max(1, height));
    return Animated.multiply(Animated.multiply(gone, -1), free);
  }, [scrollY, free, height]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setHeight(Math.ceil(event.nativeEvent.layout.height));
  }, []);

  /** For a list that starts again at its top (another list took its place). */
  const reset = useCallback(() => scrollY.setValue(0), [scrollY]);

  return { height, onLayout, onScroll, translateY, reset };
}
