import { useMemo, type ComponentProps, type ReactNode } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

type Touch = ComponentProps<typeof View>['onTouchStart'];

/**
 * One page of the reader's pager. Plain, it lies beside its neighbours and
 * slides with them. As a leaf it stays on the screen while the pager moves
 * and turns about its left edge like the page of a book, over the next page,
 * which lies still beneath it. Everything follows the pager's offset on the
 * native side: no JavaScript runs per frame.
 */
export function PageLeaf(props: {
  index: number;
  /** How many pages there are: an earlier page lies over a later one. */
  count: number;
  width: number;
  /** The pager's offset. */
  offset: Animated.Value;
  leaf: boolean;
  background: string;
  edge: string;
  style: StyleProp<ViewStyle>;
  onTouchStart: Touch;
  onTouchMove: Touch;
  onTouchEnd: Touch;
  onTouchCancel: Touch;
  children: ReactNode;
}) {
  const { index, width, offset, leaf } = props;
  const turning = useMemo(() => {
    if (!leaf || width <= 0) return null;
    const at = index * width;
    return {
      opacity: offset.interpolate({
        // Edge on, a leaf is put away.
        inputRange: [at + 0.97 * width, at + width],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
      transform: [
        {
          translateX: offset.interpolate({
            inputRange: [at - width, at, at + width],
            outputRange: [-width, 0, width],
            extrapolate: 'clamp',
          }),
        },
        { perspective: 8 * width },
        {
          rotateY: offset.interpolate({
            inputRange: [at, at + width],
            outputRange: ['0deg', '-90deg'],
            extrapolate: 'clamp',
          }),
        },
      ],
    };
  }, [index, width, offset, leaf]);
  return (
    <Animated.View
      style={[
        props.style,
        { width },
        turning && {
          zIndex: props.count - index,
          backgroundColor: props.background,
          borderRightWidth: 1,
          borderRightColor: props.edge,
          transformOrigin: 'left center',
          ...turning,
        },
      ]}
      onTouchStart={props.onTouchStart}
      onTouchMove={props.onTouchMove}
      onTouchEnd={props.onTouchEnd}
      onTouchCancel={props.onTouchCancel}
    >
      {props.children}
    </Animated.View>
  );
}
