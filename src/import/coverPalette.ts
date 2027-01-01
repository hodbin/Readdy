/**
 * The two colours a cover picture is mostly made of, worked out roughly from
 * a small copy of it: the home tab's light takes them (pure; the pixels come
 * from `src/device/coverPixels.ts`).
 */

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

interface Bucket {
  weight: number;
  r: number;
  g: number;
  b: number;
}

/** How far two colours are apart, 0 to about 441. */
const apart = (a: Bucket, b: Bucket): number =>
  Math.hypot(
    a.r / a.weight - b.r / b.weight,
    a.g / a.weight - b.g / b.weight,
    a.b / a.weight - b.b / b.weight,
  );

/**
 * `pixels` is RGBA, four bytes a pixel. The colours are gathered in coarse
 * boxes (four steps a channel); a coloured pixel counts for more than a grey
 * one, and near white and near black count for little, since a cover's paper
 * and ink say least about its look. The first tone is the heaviest box, the
 * second the heaviest one clearly apart from it. Null when there is nothing
 * to go by (no pixels, or all of them clear).
 */
export function coverPalette(pixels: Uint8Array): [string, string] | null {
  const buckets = new Map<number, Bucket>();
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    if (pixels[at + 3] < 128) continue;
    const r = pixels[at];
    const g = pixels[at + 1];
    const b = pixels[at + 2];
    const high = Math.max(r, g, b);
    const low = Math.min(r, g, b);
    const light = (high + low) / 510;
    const colour = high === 0 ? 0 : (high - low) / high;
    const weight = (0.25 + colour) * (light > 0.93 || light < 0.07 ? 0.15 : 1);
    const key = (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
    const bucket = buckets.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
    bucket.weight += weight;
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()].sort((one, other) => other.weight - one.weight);
  const first = ranked[0];
  if (!first) return null;
  const second =
    ranked.find((bucket) => bucket.weight >= first.weight * 0.08 && apart(bucket, first) > 70) ??
    ranked.find((bucket) => apart(bucket, first) > 40) ??
    first;
  const tone = (bucket: Bucket) =>
    hex(bucket.r / bucket.weight, bucket.g / bucket.weight, bucket.b / bucket.weight);
  return [tone(first), tone(second)];
}
