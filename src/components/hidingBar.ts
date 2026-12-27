import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

/** How far the list must move one way before the bar follows. */
export const HIDING_BAR_SLACK = 24;

export interface BarState {
  hidden: boolean;
  /** Where the list last turned round. */
  turn: number;
  last: number;
}

export const BAR_SHOWN: BarState = { hidden: false, turn: 0, last: 0 };

/**
 * A bar above a list that goes away while the user reads on and comes back
 * as soon as they scroll a little up again. At the top of the list it is
 * always there.
 */
export function barAfterScroll(state: BarState, y: number, height: number): BarState {
  if (y <= height) return { hidden: false, turn: y, last: y };
  const down = y > state.last;
  const wasDown = state.last > state.turn;
  const turn = y === state.last || down === wasDown ? state.turn : state.last;
  let hidden = state.hidden;
  if (y - turn > HIDING_BAR_SLACK) hidden = true;
  else if (turn - y > HIDING_BAR_SLACK) hidden = false;
  return { hidden, turn, last: y };
}

/** The bar's height, its place and the list's scroll handler. `pinned` keeps it shown. */
export function useHidingBar(pinned: boolean) {
  const [height, setHeight] = useState(0);
  const state = useRef(BAR_SHOWN);
  const [shift] = useState(() => new Animated.Value(0));
  const shown = useRef(true);

  const show = useCallback(
    (visible: boolean) => {
      if (shown.current === visible) return;
      shown.current = visible;
      Animated.timing(shift, {
        toValue: visible ? 0 : 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
    },
    [shift],
  );

  useEffect(() => {
    if (pinned) show(true);
    else show(!state.current.hidden);
  }, [pinned, show]);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      state.current = barAfterScroll(state.current, event.nativeEvent.contentOffset.y, height);
      if (!pinned) show(!state.current.hidden);
    },
    [height, pinned, show],
  );

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setHeight(Math.ceil(event.nativeEvent.layout.height));
  }, []);

  const translateY = shift.interpolate({ inputRange: [0, 1], outputRange: [0, -height] });
  return { height, onLayout, onScroll, translateY };
}
