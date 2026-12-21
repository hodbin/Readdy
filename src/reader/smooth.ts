/**
 * How smoothly the reader moved the last time it was used, measured on the
 * device: the gaps between frames while the page scrolled and while it was
 * turned. Kept in the settings and shown in test builds, so that a change to
 * the reader can be judged by numbers and not by feel alone.
 */
export interface FrameStats {
  /** Gaps between two frames that were looked at. */
  frames: number;
  /** Gaps longer than SLOW_FRAME_MS: a stutter the eye can see. */
  slow: number;
  /** The longest gap, ms. */
  worst: number;
}

export interface Smoothness {
  scroll: FrameStats;
  turn: FrameStats;
  /** Pages turned. */
  turns: number;
  /** The longest a page turn took from start to rest, ms. */
  turnWorst: number;
  /** The longest it took to draw the lines that came near while scrolling, ms. */
  drawWorst: number;
}

export const SMOOTH_SETTING = 'reader_smooth';
/** Two frames of a 60 Hz screen: one frame was missed. */
export const SLOW_FRAME_MS = 34;

const noFrames = (): FrameStats => ({ frames: 0, slow: 0, worst: 0 });
export const noSmoothness = (): Smoothness => ({
  scroll: noFrames(),
  turn: noFrames(),
  turns: 0,
  turnWorst: 0,
  drawWorst: 0,
});

/** Counts one more gap between frames. Changes `stats`: it is called every frame. */
export function addFrame(stats: FrameStats, gapMs: number): void {
  stats.frames += 1;
  if (gapMs > SLOW_FRAME_MS) stats.slow += 1;
  if (gapMs > stats.worst) stats.worst = Math.round(gapMs);
}

/** Slow gaps in a hundred, one decimal. */
export const slowShare = (stats: FrameStats): number =>
  stats.frames === 0 ? 0 : Math.round((1000 * stats.slow) / stats.frames) / 10;

export function parseSmoothness(stored: string | null): Smoothness | null {
  if (!stored) return null;
  try {
    const value = JSON.parse(stored) as Partial<Smoothness>;
    const count = (n: unknown) =>
      typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    const frames = (stats: Partial<FrameStats> | undefined): FrameStats => ({
      frames: count(stats?.frames),
      slow: count(stats?.slow),
      worst: count(stats?.worst),
    });
    return {
      scroll: frames(value.scroll),
      turn: frames(value.turn),
      turns: count(value.turns),
      turnWorst: count(value.turnWorst),
      drawWorst: count(value.drawWorst),
    };
  } catch {
    return null;
  }
}
