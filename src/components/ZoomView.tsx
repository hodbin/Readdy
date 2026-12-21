import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { NO_ZOOM, clampZoom, doubleTap, pinch, type Zoom, type ZoomFrame } from '@/reader/zoom';

const DOUBLE_TAP_MS = 280;
const TAP_SLOP_PX = 12;

interface Touches {
  count: number;
  x: number;
  y: number;
  distance: number;
}

/**
 * What one opened picture is held by: the values its view is drawn with and
 * the handlers of its touches. Made once per picture; `setFrame` tells it
 * the sizes it works with.
 */
function createZoomer(first: ZoomFrame) {
  let frame = first;
  let zoom: Zoom = NO_ZOOM;
  /** The view and the fingers when the number of fingers last changed. */
  let base: { zoom: Zoom; touches: Touches } | null = null;
  const tap = { downAt: 0, moved: false, lastTapAt: 0 };
  const scale = new Animated.Value(1);
  const offset = new Animated.ValueXY({ x: 0, y: 0 });

  const show = (next: Zoom) => {
    zoom = next;
    scale.setValue(next.scale);
    offset.setValue({ x: next.x, y: next.y });
  };
  const read = (touches: readonly { pageX: number; pageY: number }[]): Touches => {
    const [a, b] = touches;
    const centreX = frame.areaWidth / 2;
    const centreY = frame.areaHeight / 2;
    if (!b) return { count: 1, x: a.pageX - centreX, y: a.pageY - centreY, distance: 0 };
    return {
      count: 2,
      x: (a.pageX + b.pageX) / 2 - centreX,
      y: (a.pageY + b.pageY) / 2 - centreY,
      distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
    };
  };
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      if (event.nativeEvent.touches.length === 0) return;
      const touches = read(event.nativeEvent.touches);
      base = { zoom, touches };
      tap.downAt = Date.now();
      tap.moved = touches.count > 1;
    },
    onPanResponderMove: (event) => {
      if (event.nativeEvent.touches.length === 0) return;
      const touches = read(event.nativeEvent.touches);
      // A finger came or went: what follows is measured from here.
      if (!base || base.touches.count !== touches.count) {
        base = { zoom, touches };
        tap.moved = true;
        return;
      }
      if (Math.hypot(touches.x - base.touches.x, touches.y - base.touches.y) > TAP_SLOP_PX) {
        tap.moved = true;
      }
      const ratio =
        touches.count === 2 && base.touches.distance > 0
          ? touches.distance / base.touches.distance
          : 1;
      show(pinch(base.zoom, base.touches, touches, ratio, frame));
    },
    onPanResponderRelease: (event) => {
      base = null;
      const now = Date.now();
      const wasTap = !tap.moved && now - tap.downAt < DOUBLE_TAP_MS;
      if (!wasTap) {
        tap.lastTapAt = 0;
        return;
      }
      if (now - tap.lastTapAt < DOUBLE_TAP_MS * 1.5) {
        const at = {
          x: event.nativeEvent.pageX - frame.areaWidth / 2,
          y: event.nativeEvent.pageY - frame.areaHeight / 2,
        };
        show(doubleTap(zoom, at, frame));
        tap.lastTapAt = 0;
      } else tap.lastTapAt = now;
    },
    onPanResponderTerminate: () => {
      base = null;
      show(clampZoom(zoom, frame));
    },
  });
  return {
    scale,
    offset,
    handlers: responder.panHandlers,
    setFrame: (next: ZoomFrame) => {
      frame = next;
      show(clampZoom(zoom, frame));
    },
  };
}

/**
 * A picture that can be looked at closely: two fingers make it larger or
 * smaller, one finger moves it, a double tap goes closer and back. It fills
 * the area it is given; `width` and `height` are the picture fitted into it.
 */
export function ZoomView(props: {
  width: number;
  height: number;
  areaWidth: number;
  areaHeight: number;
  maxScale?: number;
  children: ReactNode;
}) {
  const { width, height, areaWidth, areaHeight, maxScale = 6 } = props;
  const frame = useMemo<ZoomFrame>(
    () => ({ width, height, areaWidth, areaHeight, maxScale }),
    [width, height, areaWidth, areaHeight, maxScale],
  );
  const [zoomer] = useState(() => createZoomer(frame));
  useLayoutEffect(() => zoomer.setFrame(frame), [zoomer, frame]);

  return (
    <View style={[styles.area, { width: areaWidth, height: areaHeight }]} {...zoomer.handlers}>
      <Animated.View
        style={{
          width,
          height,
          transform: [
            { translateX: zoomer.offset.x },
            { translateY: zoomer.offset.y },
            { scale: zoomer.scale },
          ],
        }}
      >
        {props.children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
