/**
 * The arithmetic of a page curled by a finger. `edge` is where the paper's
 * right edge is seen: at the page's width the page lies flat, at minus the
 * width it is turned away whole (see `curlShader.ts`). `by` is 1 for the
 * next page and -1 for the page before.
 *
 * Every function runs on the interface thread while the finger moves.
 */

/** The radius of the curl as a share of the page's width. */
export const CURL_RADIUS = 0.065;
/** The most the fold leans with the finger, in radians. */
const MAX_TILT = 0.3;

/**
 * Where the edge is for a finger that went from `fromX` to `x`. Forwards the
 * edge keeps pace with the finger, so that it is in the middle of its way
 * when the finger reaches the left side; backwards the page comes in from
 * beyond the left side, faster than the finger.
 */
export function edgeFor(by: number, width: number, fromX: number, x: number): number {
  'worklet';
  const moved = x - fromX;
  if (by > 0) {
    const gain = width / Math.max(fromX, 0.4 * width);
    return Math.max(-width, Math.min(width, width + moved * gain));
  }
  const gain = (1.6 * width) / Math.max(width - fromX, 0.4 * width);
  return Math.max(-width, Math.min(width, -width + moved * gain));
}

/** How far the fold leans: with a finger that also goes up or down. */
export function tiltFor(by: number, width: number, movedX: number, movedY: number): number {
  'worklet';
  const lean = ((by > 0 ? -movedY : movedY) / Math.max(Math.abs(movedX), 0.35 * width)) * 0.5;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, lean));
}

/** Whether a finger lifted after `movedX`, at `speedX` a second, turns the page. */
export function turnsOver(by: number, width: number, movedX: number, speedX: number): boolean {
  'worklet';
  const along = by > 0 ? -movedX : movedX;
  const speed = by > 0 ? -speedX : speedX;
  if (speed < -500) return false; // flung back
  return speed > 500 || along > 0.28 * width;
}

/** How long the page takes from where it was let go to its rest. */
export function settleMs(width: number, from: number, to: number): number {
  'worklet';
  return Math.round(140 + 300 * Math.min(1, Math.abs(to - from) / (2 * width)));
}
