/** Channels of a `#RRGGBB` colour. */
function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
}

/** A colour between two `#RRGGBB` colours: `share` 0 is the first, 1 the second. */
export function mixHex(from: string, to: string, share: number): string {
  const a = channels(from);
  const b = channels(to);
  return (
    '#' +
    a
      .map((value, at) =>
        Math.round(value + (b[at] - value) * share)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  );
}

/** Whether a `#RRGGBB` colour is a dark one. */
export function isDarkHex(hex: string): boolean {
  const [r, g, b] = channels(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}
