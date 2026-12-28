import { useMemo, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Touch = ComponentProps<typeof View>['onTouchStart'];

const SHADE_STEP = 4;
const SHADES = [0.3, 0.18, 0.09, 0.04];

/**
 * One page of the reader's pager. Plain, it lies beside its neighbours and
 * slides with them. With `over` it waits under the page before it and does
 * not move while that page slides away over it, a thin shadow at its edge;
 * then it slides away itself over the next one. Everything follows the
 * pager's offset on the native side: no JavaScript runs per frame.
 */
export function PageSheet(props: {
  index: number;
  /** How many pages there are: an earlier page lies over a later one. */
  count: number;
  width: number;
  /** The pager's offset. */
  offset: Animated.Value;
  over: boolean;
  /** The paper: pages that lie over each other must not show through. */
  background: string;
  /** The colour of the shadow at the edge. */
  shade: string;
  style: StyleProp<ViewStyle>;
  /** The page's own view, for a picture of it. */
  onView: (view: ComponentRef<typeof View> | null) => void;
  onTouchStart: Touch;
  onTouchMove: Touch;
  onTouchEnd: Touch;
  onTouchCancel: Touch;
  children: ReactNode;
}) {
  const { index, width, offset, over, onView, style, background, shade, count } = props;
  const { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel, children } = props;
  const waiting = useMemo(() => {
    if (!over || width <= 0 || index === 0) return null;
    const at = index * width;
    return {
      transform: [
        {
          translateX: offset.interpolate({
            inputRange: [at - width, at],
            outputRange: [-width, 0],
            extrapolate: 'clamp',
          }),
        },
      ],
    };
  }, [index, width, offset, over]);
  // The shadow is there only while this page is on its way: at rest, turned
  // away, its edge would lie on the page that is read.
  const shadow = useMemo(() => {
    if (!over || width <= 0) return null;
    const at = index * width;
    return offset.interpolate({
      inputRange: [at, at + 0.08 * width, at + 0.92 * width, at + width],
      outputRange: [0, 1, 1, 0],
      extrapolate: 'clamp',
    });
  }, [index, width, offset, over]);
  return (
    <Animated.View style={[{ width }, over && { zIndex: count - index }, waiting]}>
      <View
        ref={onView}
        collapsable={false}
        style={[style, styles.sheet, { backgroundColor: background }]}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      >
        {children}
      </View>
      {shadow && (
        <Animated.View style={[styles.shadow, { left: width, opacity: shadow }]}>
          {SHADES.map((opacity, step) => (
            <View key={step} style={[styles.shade, { backgroundColor: shade, opacity }]} />
          ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  shadow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    pointerEvents: 'none',
  },
  shade: { width: SHADE_STEP },
});
