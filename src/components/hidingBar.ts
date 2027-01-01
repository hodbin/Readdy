import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
 * bar); `listener` is what the screen itself does with a scroll report;
 * `startHeight` is the bar's height when it is known before it is laid out.
 */
export function useHidingBar(
  pinned: boolean,
  {
    keep = 0,
    listener,
    startHeight = 0,
  }: { keep?: number; listener?: (event: ScrollEvent) => void; startHeight?: number } = {},
) {
  const [height, setHeight] = useState(startHeight);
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

  // The bar fades as it leaves: what is left of it under a clear cover of the
  // status bar must not be seen through it.
  const opacity = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [-Math.max(1, height - keep), 0],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    [translateY, height, keep],
  );

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setHeight(Math.ceil(event.nativeEvent.layout.height));
  }, []);

  /** For a list that starts again at its top (another list took its place). */
  const reset = useCallback(() => scrollY.setValue(0), [scrollY]);

  /**
   * Brings the bar back after a move the user did not make. The bar only
   * knows by how much the list moved since the last report, so it is told of
   * a way up as long as the bar is high; `base` therefore only ever grows
   * (setting it back to a smaller value would count as a way down and hide
   * the bar again).
   */
  const shift = useRef(0);
  const show = useCallback(() => {
    shift.current += Math.max(1, height) + 1;
    base.setValue(shift.current);
  }, [base, height]);
  return { height, onLayout, onScroll, translateY, opacity, reset, show };
}
