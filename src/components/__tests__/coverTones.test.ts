import {
  COVER_LABEL,
  COVER_LABEL_INK,
  COVER_TONES,
  coverInk,
  coverTone,
  seedOf,
} from '../coverTones';

describe('cover tones', () => {
  it('gives each next book the next colour and goes round', () => {
    expect(coverTone(0)).toBe(COVER_TONES[0]);
    expect(coverTone(1)).toBe(COVER_TONES[1]);
    expect(coverTone(20)).toBe(COVER_TONES[0]);
    expect(coverTone(-1)).toBe(COVER_TONES[19]);
  });

  it('gives a title the same number every time', () => {
    expect(seedOf('Dune')).toBe(seedOf('Dune'));
    expect(seedOf('Dune')).not.toBe(seedOf('Emma'));
  });

  it('keeps the lettering readable on its label and the frame seen on every colour', () => {
    const lum = (hex: string) =>
      [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (one: string, other: string) => {
      const a = lum(one);
      const b = lum(other);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    expect(contrast(COVER_LABEL, COVER_LABEL_INK)).toBeGreaterThan(7);
    for (const tone of COVER_TONES) expect(contrast(tone, coverInk(tone))).toBeGreaterThan(2);
  });
});
