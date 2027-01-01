import { isDarkHex, mixHex } from '../mix';

describe('mixHex', () => {
  it('goes from the first colour to the second', () => {
    expect(mixHex('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mixHex('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mixHex('#102030', '#304050', 0.5)).toBe('#203040');
  });

  it('tells a dark colour from a light one', () => {
    expect(isDarkHex('#0E0E0E')).toBe(true);
    expect(isDarkHex('#F8F4EA')).toBe(false);
  });
});
