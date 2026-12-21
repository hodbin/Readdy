/**
 * The arithmetic of looking closely at a picture: two fingers pull it larger
 * around the place between them, one finger moves it, and it never leaves
 * the screen further than its own edge.
 */

/** How large the picture is shown and how far its middle is from the middle of the screen. */
export interface Zoom {
  scale: number;
  x: number;
  y: number;
}

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };

/** The picture at a scale of 1 and the screen it is shown on. */
export interface ZoomFrame {
  width: number;
  height: number;
  areaWidth: number;
  areaHeight: number;
  maxScale: number;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The same view kept inside its limits: no smaller than fitted, no edge pulled into the screen. */
export function clampZoom(zoom: Zoom, frame: ZoomFrame): Zoom {
  const scale = clamp(zoom.scale, 1, frame.maxScale);
  const overX = Math.max(0, (frame.width * scale - frame.areaWidth) / 2);
  const overY = Math.max(0, (frame.height * scale - frame.areaHeight) / 2);
  return { scale, x: clamp(zoom.x, 0 - overX, overX), y: clamp(zoom.y, 0 - overY, overY) };
}

/**
 * The view after a pinch: `from` is the view when the fingers came down with
 * their middle at `startAt` (measured from the middle of the screen); now
 * they are `ratio` times as far apart with their middle at `at`. The place
 * of the picture that was between the fingers stays between them.
 */
export function pinch(
  from: Zoom,
  startAt: { x: number; y: number },
  at: { x: number; y: number },
  ratio: number,
  frame: ZoomFrame,
): Zoom {
  const scale = clamp(from.scale * ratio, 1, frame.maxScale);
  const grown = scale / from.scale;
  return clampZoom(
    {
      scale,
      x: at.x - (startAt.x - from.x) * grown,
      y: at.y - (startAt.y - from.y) * grown,
    },
    frame,
  );
}

/** A double tap: closer around the tapped place, or back to the whole picture. */
export function doubleTap(from: Zoom, at: { x: number; y: number }, frame: ZoomFrame): Zoom {
  if (from.scale > 1.05) return NO_ZOOM;
  return pinch(from, at, at, Math.min(2.5, frame.maxScale), frame);
}
