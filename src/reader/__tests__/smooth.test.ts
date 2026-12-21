import { addFrame, noSmoothness, parseSmoothness, slowShare } from '../smooth';

describe('reader smoothness', () => {
  it('counts frames, the slow ones and the longest gap', () => {
    const { scroll } = noSmoothness();
    for (const gap of [16, 17, 16, 50.4, 16, 35, 34, 16]) addFrame(scroll, gap);
    expect(scroll).toEqual({ frames: 8, slow: 2, worst: 50 });
    expect(slowShare(scroll)).toBe(25);
    expect(slowShare(noSmoothness().turn)).toBe(0);
  });

  it('reads what was stored and survives anything else', () => {
    const measured = noSmoothness();
    addFrame(measured.turn, 40);
    measured.turns = 3;
    measured.turnWorst = 410;
    expect(parseSmoothness(JSON.stringify(measured))).toEqual(measured);
    expect(parseSmoothness(null)).toBeNull();
    expect(parseSmoothness('not json')).toBeNull();
    expect(parseSmoothness('{"turns":"many"}')).toEqual(noSmoothness());
  });
});
