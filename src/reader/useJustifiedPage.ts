import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { justifyMargins, SLACK_PER_CHUNK, type Rect } from './layout';

interface Justified {
  /** Font size and screen width the gaps were worked out for. */
  key: string;
  /** Extra space after each chunk, per paragraph; undefined: not justified. */
  gaps: (number[] | undefined)[];
}
const NOT_JUSTIFIED: Justified = { key: '', gaps: [] };

/** Layout events arrive in bursts; a step runs once they have stopped for this long. */
const QUIET_MS = 40;
/** After a change, how long to wait for layout events before looking anyway. */
const NO_EVENT_MS = 150;
const POLL_MS = 60;
/** A paragraph that has not settled by then stays ragged. */
const MAX_SETTLE_MS = 700;
/** A line that overflows is tried again with more room, this many times. */
const MAX_RETRIES = 2;
/** How often a page already shown may be hidden and set again. */
const MAX_RESTARTS = 2;

const sameGaps = (a: number[], b: number[]) =>
  a.length === b.length && a.every((gap, i) => Math.abs(gap - b[i]) < 0.2);

/**
 * Justifies a page whose words are separate boxes.
 *
 * The boxes are laid out plainly and measured, the gaps are worked out
 * (`justifyMargins`), laid out and measured again, until a look at the
 * measurements changes nothing. Only then is the page `visible`, so the reader
 * never sees words moving. A new `layoutKey` (font size, screen width) starts
 * over. Block 0 (the title) is left alone.
 *
 * Call `noteLayout` whenever a box reports a new layout.
 */
export function useJustifiedPage(
  layoutKey: string,
  fontSize: number,
  counts: number[],
  chunkRects: RefObject<(Rect | undefined)[][]>,
  paragraphWidths: RefObject<number[]>,
) {
  const [justified, setJustified] = useState(NOT_JUSTIFIED);
  const [visibleKey, setVisibleKey] = useState('');
  const work = useRef({
    layoutKey,
    fontSize,
    counts,
    current: NOT_JUSTIFIED,
    tries: [] as number[],
    shown: false,
    since: 0,
    restarts: 0,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepRef = useRef(() => {});

  const arm = useCallback((delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      stepRef.current();
    }, delay);
  }, []);

  const step = useCallback(() => {
    const w = work.current;
    const now = Date.now();
    const fresh = w.current.key !== w.layoutKey;
    const current = fresh ? [] : w.current.gaps;
    const next = [...current];
    let changed = fresh;
    let waiting = false;
    const timedOut = now - w.since > MAX_SETTLE_MS;
    for (let p = 1; p < w.counts.length; p++) {
      const tries = w.tries[p] ?? 0;
      const old = current[p];
      if (tries > MAX_RETRIES) {
        if (old !== undefined) {
          next[p] = undefined;
          changed = true;
        }
        continue;
      }
      const width = paragraphWidths.current[p];
      const result = width
        ? justifyMargins(
            chunkRects.current[p] ?? [],
            w.counts[p],
            width,
            w.fontSize,
            SLACK_PER_CHUNK * 3 ** tries,
          )
        : null;
      if (old !== undefined) {
        if (result === 'reflow') {
          // A line overflowed: lay the paragraph out plainly, then try with more room.
          w.tries[p] = tries + 1;
          next[p] = undefined;
          changed = true;
        } else if (result && !sameGaps(old, result)) {
          next[p] = result;
          changed = true;
        }
      } else if (result === null || result === 'reflow') {
        // Not measured yet, or still the layout of the previous gaps.
        if (timedOut) w.tries[p] = MAX_RETRIES + 1;
        else waiting = true;
      } else {
        next[p] = result;
        changed = true;
      }
    }
    if (changed) {
      if (w.shown) {
        if (w.restarts >= MAX_RESTARTS) return;
        w.restarts += 1;
        w.shown = false;
        w.since = now;
        setVisibleKey('');
      }
      w.current = { key: w.layoutKey, gaps: next };
      setJustified(w.current);
      arm(NO_EVENT_MS);
    } else if (waiting) {
      arm(POLL_MS);
    } else if (!w.shown) {
      w.shown = true;
      setVisibleKey(w.layoutKey);
    }
  }, [arm, chunkRects, paragraphWidths]);

  useLayoutEffect(() => {
    stepRef.current = step;
  }, [step]);

  useLayoutEffect(() => {
    work.current = {
      ...work.current,
      layoutKey,
      fontSize,
      counts,
      tries: [],
      shown: false,
      since: Date.now(),
      restarts: 0,
    };
    arm(NO_EVENT_MS);
  }, [layoutKey, fontSize, counts, arm]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  const noteLayout = useCallback(() => arm(QUIET_MS), [arm]);

  return {
    gaps: justified.key === layoutKey ? justified.gaps : NOT_JUSTIFIED.gaps,
    visible: visibleKey === layoutKey,
    noteLayout,
  };
}
