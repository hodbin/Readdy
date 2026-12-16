import { meaningOf } from '@/content/meaning';
import type { SavedWord } from '@/db/savedWords';
import { splitBySpans } from '@/reader/selection';

import { formatDate, sourceOf } from './table';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A printable page of the saved words, used to produce the PDF. */
export function wordsHtml(
  words: SavedWord[],
  labels: { title: string; subtitle: string },
  titleOf: (textId: string) => string | undefined,
): string {
  const entries = words
    .map((word) => {
      const sentence = splitBySpans(word.sentence, word.spans)
        .map((piece) =>
          piece.highlighted ? `<b>${escapeHtml(piece.text)}</b>` : escapeHtml(piece.text),
        )
        .join('');
      const meta = [sourceOf(word, titleOf), formatDate(word.createdAt)]
        .filter(Boolean)
        .join(' · ');
      const meaning = meaningOf(word);
      return (
        `<div class="entry"><div class="word">${escapeHtml(word.surface)}</div>` +
        `<div class="sentence">${sentence}</div>` +
        (meaning ? `<div class="note">${escapeHtml(meaning)}</div>` : '') +
        `<div class="meta">${escapeHtml(meta)}</div></div>`
      );
    })
    .join('\n');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { font-family: sans-serif; color: #1f2328; margin: 32px; }
  h1 { font-size: 22px; margin: 0; }
  .subtitle { color: #6b7280; font-size: 12px; margin: 4px 0 20px; }
  .entry { padding: 10px 0; border-bottom: 1px solid #e5e1d8; page-break-inside: avoid; }
  .word { font-size: 15px; font-weight: bold; }
  .sentence { font-size: 13px; margin-top: 3px; line-height: 1.45; }
  .sentence b { background: #fde68a; }
  .note { font-size: 13px; margin-top: 3px; color: #1d4ed8; }
  .meta { font-size: 10px; margin-top: 4px; color: #6b7280; }
</style></head><body>
<h1>${escapeHtml(labels.title)}</h1>
<div class="subtitle">${escapeHtml(labels.subtitle)}</div>
${entries}
</body></html>`;
}
