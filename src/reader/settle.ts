/**
 * How long the reader's page took, at worst, to settle after its lines
 * changed: the time from the change to the last layout report that followed.
 * Measured on the device and kept in the settings, so the fade that covers
 * the change can last as long as the change itself.
 */
export interface SettleTimes {
  /** After the phone was turned. */
  rotation: number;
  /** After the font size changed. */
  size: number;
}

export const SETTLE_SETTING = 'reader_settle_ms';
export const NO_SETTLE_TIMES: SettleTimes = { rotation: 0, size: 0 };

/** The fade never gets shorter than this, however fast the phone is. */
export const MIN_FADE_IN_MS = 320;
/** The fade lasts this much longer than the slowest change, to be on the safe side. */
export const FADE_MARGIN = 1.5;
/** One slow moment (a busy phone) must not make every fade sluggish. */
export const MAX_FADE_IN_MS = 800;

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

/** How long the page takes to fade in: its slowest change plus a margin, within limits. */
export function fadeInDuration(times: SettleTimes): number {
  const worst = Math.max(times.rotation, times.size);
  return Math.min(MAX_FADE_IN_MS, Math.max(MIN_FADE_IN_MS, Math.round(worst * FADE_MARGIN)));
}
