import { splitBySpans, type Span } from '@/reader/selection';

export const BLANK = '_____';

/** The sentence with the saved word replaced by blanks, and where the blanks are. */
export function clozeSentence(
  sentence: string,
  spans: Span[],
): { sentence: string; spans: Span[] } {
  let text = '';
  const blanks: Span[] = [];
  for (const piece of splitBySpans(sentence, spans)) {
    if (piece.highlighted) {
      blanks.push([text.length, text.length + BLANK.length]);
      text += BLANK;
    } else {
      text += piece.text;
    }
  }
  return { sentence: text, spans: blanks };
}

export type IntervalUnit = 'minute' | 'hour' | 'day' | 'month' | 'year';

/** A waiting time in the largest unit that reads naturally, e.g. 10 minutes, 3 days. */
export function describeInterval(ms: number): { n: number; unit: IntervalUnit } {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return { n: minutes, unit: 'minute' };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { n: hours, unit: 'hour' };
  const days = Math.round(hours / 24);
  if (days < 31) return { n: days, unit: 'day' };
  if (days < 365) return { n: Math.round(days / 30), unit: 'month' };
  return { n: Math.round((days / 365) * 10) / 10, unit: 'year' };
}
