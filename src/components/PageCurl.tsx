import {
  Canvas,
  Fill,
  Image as SkiaImage,
  ImageShader,
  makeImageFromView,
  Shader,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { CURL_RADIUS, edgeFor, settleMs, tiltFor, turnsOver } from '@/reader/curl';
import { CURL_SHADER } from '@/reader/curlShader';

export const CURL_AVAILABLE = true;

type PageView = ComponentRef<typeof View>;

/** What the curl needs of the pager it lies over. */
export type CurlHost = {
  /** The view of the page on the screen. */
  view: () => PageView | null;
  /** Whether there is a page after (1) or before (-1) this one. */
  has: (by: 1 | -1) => boolean;
  /** Puts the pager a page on or back at once; false when there is none. */
  step: (by: 1 | -1) => boolean;
  /** The finger has taken the page: this touch is no tap and no hold. */
  taken: () => void;
};

/** The pictures on the canvas: the page that curls, and for a turn back the page under it. */
type Sheet = { top: SkImage | null; under: SkImage | null };

const effect = Skia.RuntimeEffect.Make(CURL_SHADER);

function frames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(count);
  });
}

async function shoot(view: PageView | null): Promise<SkImage | null> {
  if (!view) return null;
  try {
    // Skia looks the view's tag up itself; its types only know class components.
    return await makeImageFromView({ current: view } as unknown as RefObject<number>);
  } catch {
    return null;
  }
}

/**
 * Turns the pages of the pager inside it like paper: a sideways pull lifts
 * the page at its edge, the edge follows the finger, and the page beneath
 * shows where the paper has gone.
 *
 * The page on the screen is drawn once into a picture, which a shader curls
 * on a canvas over the pager (`curlShader.ts`); the pager itself is put on
 * the other page at once, under the picture. For a turn back the page before
 * is the picture and a picture of this page lies under it. The finger is
 * followed on the interface thread, so the reader may build pages meanwhile.
 * Without a picture the page simply changes.
 */
export function PageCurl(props: {
  enabled: boolean;
  /** The colour of the paper: the back of a page. */
  paper: string;
  host: CurlHost;
  children: ReactNode;
}) {
  const { enabled, host } = props;
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const run = useRef(0);
  const shots = useRef<SkImage[]>([]);

  const width = useSharedValue(0);
  const edge = useSharedValue(0);
  const tilt = useSharedValue(0);
  const fingerY = useSharedValue(0);
  /** 1 or -1 while a turn is under way. */
  const by = useSharedValue(0);
  /** The finger that began the turn is still down. */
  const held = useSharedValue(false);
  /** The pictures are up: the edge may follow the finger. */
  const armed = useSharedValue(false);
  /** Where the finger was when the pictures came up. */
  const from = useSharedValue<{ x: number; y: number } | null>(null);
  /** Counts the turns: what a turn left behind is not done once the next has begun. */
  const turnId = useSharedValue(0);
  /** Where a page that was let go is on its way to: 1 turned, -1 back; 0 while held. */
  const goal = useSharedValue(0);
  /** The last turn whose end was seen to here. */
  const ended = useRef(-1);
  /** Where the finger came down: which way it went is told from there. */
  const downX = useSharedValue(0);
  /** The finger left before the pictures came up: 1 to turn, -1 to stay. */
  const letGo = useSharedValue(0);

  const finish = useCallback(
    (turned: boolean, direction: number, id: number) => {
      if (turnId.get() !== id) return;
      ended.current = id;
      const close = () => {
        if (turnId.get() !== id) return;
        setSheet(null);
        by.set(0);
        armed.set(false);
        const old = shots.current;
        shots.current = [];
        // The canvas may still draw them in this frame.
        setTimeout(() => old.forEach((image) => image.dispose()), 500);
      };
      if (turned) {
        close();
        return;
      }
      // Not turned after all: the pager goes back under the flat picture.
      host.step(direction > 0 ? -1 : 1);
      frames(3).then(close, close);
    },
    [host, by, armed, turnId],
  );

  const settle = useCallback(
    (turned: boolean) => {
      'worklet';
      const direction = by.get();
      const id = turnId.get();
      const target = direction > 0 === turned ? -width.get() : width.get();
      const duration = settleMs(width.get(), edge.get(), target);
      goal.set(turned ? 1 : -1);
      tilt.set(withTiming(0, { duration }));
      edge.set(
        withTiming(target, { duration, easing: Easing.out(Easing.cubic) }, (finished) => {
          'worklet';
          // A new pull may have taken over: it sees to this turn's end itself.
          if (finished && turnId.get() === id) scheduleOnRN(finish, turned, direction, id);
        }),
      );
    },
    [by, width, edge, tilt, goal, turnId, finish],
  );

  const begin = useCallback(
    async (direction: 1 | -1) => {
      const mine = ++run.current;
      const old = shots.current;
      shots.current = [];
      if (old.length > 0) setTimeout(() => old.forEach((image) => image.dispose()), 500);
      edge.set(direction > 0 ? width.get() : -width.get());
      const drop = () => {
        setSheet(null);
        by.set(0);
        armed.set(false);
      };
      host.taken();
      if (!host.has(direction)) {
        drop();
        return;
      }
      const first = await shoot(host.view());
      if (run.current !== mine) return;
      if (!first) {
        host.step(direction);
        drop();
        return;
      }
      shots.current.push(first);
      if (direction > 0) {
        setSheet({ top: first, under: null });
        await frames(2);
        host.step(1);
        await frames(2);
      } else {
        setSheet({ top: null, under: first });
        await frames(2);
        host.step(-1);
        await frames(2);
        const second = await shoot(host.view());
        if (run.current !== mine) return;
        if (!second) {
          drop();
          return;
        }
        shots.current.push(second);
        setSheet({ top: second, under: first });
        await frames(2);
      }
      if (run.current !== mine) return;
      scheduleOnUI(() => {
        'worklet';
        armed.set(true);
        if (letGo.get() !== 0) settle(letGo.get() > 0);
      });
    },
    [host, by, armed, letGo, settle, edge, width],
  );

  /**
   * A new pull while the page before was still coming to rest: that turn is
   * ended at once (its picture goes, the pager is put right) and the next
   * begins.
   */
  const restart = useCallback(
    async (turned: boolean, before: number, id: number, direction: 1 | -1) => {
      if (!turned && ended.current !== id) host.step(before > 0 ? -1 : 1);
      ended.current = id;
      setSheet(null);
      await frames(2);
      await begin(direction);
    },
    [host, begin],
  );

  const pan = usePanGesture({
    enabled: enabled && effect !== null && box.width > 0,
    maxPointers: 1,
    activeOffsetX: [-12, 12],
    failOffsetY: [-22, 22],
    onBegin: (event) => {
      'worklet';
      downX.set(event.x);
    },
    onActivate: (event) => {
      'worklet';
      // A page still held, or still waiting for its picture, is not interrupted;
      // one that was let go and is coming to rest is.
      const before = by.get();
      if (before !== 0 && (held.get() || !armed.get() || goal.get() === 0)) return;
      // The distance gone starts at nothing when the pull is recognised, so
      // the way is read from where the finger came down, or from its speed.
      const gone = event.x - downX.get() || event.velocityX || event.translationX;
      const direction = gone < 0 ? 1 : -1;
      const id = turnId.get();
      const turned = goal.get() > 0;
      turnId.set(id + 1);
      by.set(direction);
      held.set(true);
      armed.set(false);
      from.set(null);
      letGo.set(0);
      goal.set(0);
      tilt.set(0);
      fingerY.set(event.y);
      if (before !== 0) {
        // The page that was on its way is put where it was going.
        edge.set(before > 0 === turned ? -width.get() : width.get());
        scheduleOnRN(restart, turned, before, id, direction);
        return;
      }
      edge.set(direction > 0 ? width.get() : -width.get());
      scheduleOnRN(begin, direction);
    },
    onUpdate: (event) => {
      'worklet';
      if (!held.get() || !armed.get()) return;
      const start = from.get() ?? { x: event.x, y: event.y };
      if (from.get() === null) from.set(start);
      edge.set(edgeFor(by.get(), width.get(), start.x, event.x));
      tilt.set(tiltFor(by.get(), width.get(), event.x - start.x, event.y - start.y));
      fingerY.set(event.y);
    },
    onDeactivate: (event) => {
      'worklet';
      if (!held.get()) return;
      held.set(false);
      const turned =
        !event.canceled && turnsOver(by.get(), width.get(), event.x - downX.get(), event.velocityX);
      if (armed.get()) settle(turned);
      else letGo.set(turned ? 1 : -1);
    },
  });

  const paper = useMemo(() => Array.from(Skia.Color(props.paper)), [props.paper]);
  const uniforms = useDerivedValue(() => ({
    size: [box.width, box.height],
    edge: edge.get(),
    tilt: tilt.get(),
    fy: fingerY.get(),
    radius: Math.max(1, box.width * CURL_RADIUS),
    paper,
  }));

  return (
    <GestureHandlerRootView style={styles.fill}>
      <GestureDetector gesture={pan}>
        <View
          style={styles.fill}
          collapsable={false}
          onLayout={(event) => {
            const { width: w, height: h } = event.nativeEvent.layout;
            width.set(w);
            setBox((old) => (old.width === w && old.height === h ? old : { width: w, height: h }));
          }}
        >
          {props.children}
          {enabled && effect && box.width > 0 && (
            <View style={styles.canvas}>
              <Canvas style={styles.fill}>
                {sheet?.under && (
                  <SkiaImage
                    image={sheet.under}
                    x={0}
                    y={0}
                    width={box.width}
                    height={box.height}
                    fit="fill"
                  />
                )}
                {sheet?.top && (
                  <Fill>
                    <Shader source={effect} uniforms={uniforms}>
                      <ImageShader
                        image={sheet.top}
                        fit="fill"
                        rect={{ x: 0, y: 0, width: box.width, height: box.height }}
                      />
                    </Shader>
                  </Fill>
                )}
              </Canvas>
            </View>
          )}
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  canvas: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none' },
});
