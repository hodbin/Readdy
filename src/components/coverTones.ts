/**
 * The twenty colours of a cover set in type (chosen by the owner from
 * palettes of earth tones, 2027-01-01). They are a book's own colours, like
 * a cover picture: the same in every look of the app.
 */
export const COVER_TONES: readonly string[] = [
  '#4A2530',
  '#6B1F27',
  '#7A3B45',
  '#755151',
  '#B58F8A',
  '#B85C38',
  '#C98262',
  '#B5794E',
  '#C9973E',
  '#B08A4D',
  '#7A8450',
  '#556149',
  '#44422D',
  '#A8B89F',
  '#2F4A48',
  '#8A7890',
  '#8C7B6A',
  '#A08670',
  '#6B4A32',
  '#3B2419',
];

/** Light gilt for a dark cloth, dark bronze for a light one. */
export const GILT = '#EBD6A4';
const BRONZE = '#4A3212';

/** The paper label on a cover, and the lettering on it. */
export const COVER_LABEL = '#F3E8DA';
export const COVER_LABEL_INK = '#3B2419';

/** The colour of a book: by its number, each new book the next colour. */
export function coverTone(seed: number): string {
  const count = COVER_TONES.length;
  return COVER_TONES[((Math.trunc(seed) % count) + count) % count];
}

/** A number for a book without one, from its title. */
export function seedOf(title: string): number {
  let sum = 0;
  for (let i = 0; i < title.length; i++) sum = (sum * 31 + title.charCodeAt(i)) % 100003;
  return sum;
}

function luminance(hex: string): number {
  const part = (at: number) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}

/** The colour of the frame on a cover of this colour. */
export function coverInk(tone: string): string {
  return luminance(tone) > 0.27 ? BRONZE : GILT;
}
