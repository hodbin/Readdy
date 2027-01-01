import { coverPalette } from '../coverPalette';

const fill = (parts: [number, [number, number, number, number?]][]): Uint8Array => {
  const out: number[] = [];
  for (const [count, [r, g, b, a = 255]] of parts) {
    for (let i = 0; i < count; i++) out.push(r, g, b, a);
  }
  return new Uint8Array(out);
};

describe('coverPalette', () => {
  it('finds the two colours a cover is mostly made of', () => {
    const tones = coverPalette(
      fill([
        [600, [30, 50, 90]],
        [250, [220, 180, 70]],
        [50, [120, 120, 120]],
      ]),
    );
    expect(tones).toEqual(['#1E325A', '#DCB446']);
  });

  it('lets white paper and black ink count for little', () => {
    const tones = coverPalette(
      fill([
        [700, [255, 255, 255]],
        [100, [0, 0, 0]],
        [200, [170, 40, 50]],
      ]),
    );
    expect(tones?.[0]).toBe('#AA2832');
  });

  it('gives one colour twice for a cover of one colour', () => {
    expect(coverPalette(fill([[100, [40, 90, 60]]]))).toEqual(['#285A3C', '#285A3C']);
  });

  it('has nothing to say of no pixels or clear ones', () => {
    expect(coverPalette(new Uint8Array())).toBeNull();
    expect(coverPalette(fill([[10, [200, 0, 0, 0]]]))).toBeNull();
  });
});
