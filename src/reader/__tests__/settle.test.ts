import {
  maxSettleWait,
  MAX_SETTLE_WAIT_MS,
  MIN_SETTLE_WAIT_MS,
  NO_SETTLE_TIMES,
  parseSettleTimes,
  withMeasurement,
} from '../settle';

describe('settle times', () => {
  it('reads stored times and ignores anything else', () => {
    expect(parseSettleTimes('{"rotation":410.4,"size":120}')).toEqual({ rotation: 410, size: 120 });
    expect(parseSettleTimes(null)).toEqual(NO_SETTLE_TIMES);
    expect(parseSettleTimes('nonsense')).toEqual(NO_SETTLE_TIMES);
    expect(parseSettleTimes('{"rotation":-5,"size":"x"}')).toEqual(NO_SETTLE_TIMES);
  });

  it('keeps the worst time of each kind', () => {
    const first = withMeasurement(NO_SETTLE_TIMES, 'rotation', 250.6);
    expect(first).toEqual({ rotation: 251, size: 0 });
    expect(withMeasurement(first, 'rotation', 100)).toBe(first);
    expect(withMeasurement(first, 'size', 90)).toEqual({ rotation: 251, size: 90 });
  });

  it('waits for the slowest change plus a margin, within limits', () => {
    expect(maxSettleWait(NO_SETTLE_TIMES)).toBe(MIN_SETTLE_WAIT_MS);
    expect(maxSettleWait({ rotation: 100, size: 80 })).toBe(MIN_SETTLE_WAIT_MS);
    expect(maxSettleWait({ rotation: 258, size: 248 })).toBe(387);
    expect(maxSettleWait({ rotation: 5000, size: 0 })).toBe(MAX_SETTLE_WAIT_MS);
  });
});
