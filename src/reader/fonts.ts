/**
 * The typefaces the reader's text can be set in (the owner chose them from
 * numbered samples, 2027-01-01). `serif` is the phone's own serif face, as
 * before; the others are files of the app (assets/fonts, SIL Open Font
 * License), loaded the first time they are asked for.
 */
export const READER_FONTS = ['serif', 'inter', 'garamond', 'raleway', 'courier'] as const;
export type ReaderFont = (typeof READER_FONTS)[number];
export const DEFAULT_READER_FONT: ReaderFont = 'serif';
export const READER_FONT_SETTING = 'reader.font';

/** The stored typeface if it is one of ours, otherwise the default. */
export function parseReaderFont(stored: string | null): ReaderFont {
  return READER_FONTS.find((one) => one === stored) ?? DEFAULT_READER_FONT;
}

/**
 * The families of a typeface of our own: a file per weight, because a
 * weight asked of a one-weight file is only smeared bold by the phone.
 * Null for the phone's serif, which has its weights.
 */
export const FONT_FAMILIES: Record<ReaderFont, { regular: string; bold: string } | null> = {
  serif: null,
  inter: { regular: 'Inter_400Regular', bold: 'Inter_700Bold' },
  garamond: { regular: 'EBGaramond_400Regular', bold: 'EBGaramond_700Bold' },
  raleway: { regular: 'Raleway_400Regular', bold: 'Raleway_700Bold' },
  courier: { regular: 'CourierPrime_400Regular', bold: 'CourierPrime_700Bold' },
};
