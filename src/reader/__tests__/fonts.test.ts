import { FONT_FAMILIES, parseReaderFont, READER_FONTS } from '../fonts';

describe('reader typefaces', () => {
  it('accepts only known stored typefaces', () => {
    expect(parseReaderFont('inter')).toBe('inter');
    expect(parseReaderFont(null)).toBe('serif');
    expect(parseReaderFont('comic')).toBe('serif');
  });

  it('has a regular and a bold file for every typeface of its own', () => {
    for (const font of READER_FONTS) {
      const families = FONT_FAMILIES[font];
      if (font === 'serif') expect(families).toBeNull();
      else expect(families?.regular).not.toBe(families?.bold);
    }
  });
});
