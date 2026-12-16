/**
 * How long the reader's page took, at worst, to settle after its lines
 * changed: the time from the change to the last layout report that followed.
 * Measured on the device and kept in the settings. The page is hidden while
 * a change settles; this bounds how long it may stay hidden.
 */
export interface SettleTimes {
  /** After the phone was turned. */
  rotation: number;
  /** After the font size changed. */
  size: number;
}

export const SETTLE_SETTING = 'reader_settle_ms';
export const NO_SETTLE_TIMES: SettleTimes = { rotation: 0, size: 0 };

/** The page waits at least this long for its layout before it gives up and shows. */
export const MIN_SETTLE_WAIT_MS = 320;
/** One slow moment (a busy phone) must not make every change sluggish. */
export const MAX_SETTLE_WAIT_MS = 800;
/** The wait allows this much more than the slowest change seen. */
export const WAIT_MARGIN = 1.5;

export function parseSettleTimes(stored: string | null): SettleTimes {
  if (!stored) return NO_SETTLE_TIMES;
  try {
    const value = JSON.parse(stored) as Partial<SettleTimes>;
    const clean = (ms: unknown) =>
      typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0;
    return { rotation: clean(value.rotation), size: clean(value.size) };
  } catch {
    return NO_SETTLE_TIMES;
  }
}

/** The worst times after one more measurement; the same object when nothing got worse. */
export function withMeasurement(
  times: SettleTimes,
  kind: keyof SettleTimes,
  ms: number,
): SettleTimes {
  const rounded = Math.round(ms);
  return rounded > times[kind] ? { ...times, [kind]: rounded } : times;
}

/**
 * The longest the page stays hidden after a change, waiting for its layout
 * reports to stop: the slowest change seen plus a margin, within limits.
 * Normally the reports stop sooner and the page shows then.
 */
export function maxSettleWait(times: SettleTimes): number {
  const worst = Math.max(times.rotation, times.size);
  return Math.min(
    MAX_SETTLE_WAIT_MS,
    Math.max(MIN_SETTLE_WAIT_MS, Math.round(worst * WAIT_MARGIN)),
  );
}
