import { GAP } from '@/reader/selection';

import type { SentenceGloss } from './glossary';
import type { ReadingText } from './types';

function block(key: string, sentence: string, gloss: SentenceGloss | undefined): string[] {
  const lines = [`**${key}** ${sentence}`, ''];
  if (!gloss) return [...lines, '_No explanation yet._', ''];
  lines.push(gloss.words.map(([word, tr]) => `${word}: ${tr}`).join(' · '), '');
  for (const unit of gloss.units ?? []) {
    const words = unit.words
      .map(
        (word, at) =>
          (at > 0 && word !== unit.words[at - 1] + 1 ? GAP.trim() + ' ' : '') +
          gloss.words[word][0],
      )
      .join(' ');
    lines.push(`- **${words}** (${unit.kind}): ${unit.tr}`);
  }
  if (gloss.units?.length) lines.push('');
  return lines;
}

/** A text and its explanations as one page the owner can read through. */
export function buildReviewPage(text: ReadingText): string {
  const lines = [
    `# ${text.title}`,
    '',
    `Level ${text.level}, status: ${text.status}. Generated from content/texts/${text.id}.json`,
    'by `npm run review-pages`; correct the JSON, not this page.',
    '',
    ...block('Title', text.title, text.titleGloss),
  ];
  text.paragraphs.forEach((paragraph, p) =>
    paragraph.forEach((sentence, s) =>
      lines.push(...block(`${p + 1}.${s + 1}`, sentence, text.glossary?.[p]?.[s])),
    ),
  );
  return `${lines.join('\n').trimEnd()}\n`;
}
