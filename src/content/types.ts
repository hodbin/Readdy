import {
  validateGlossary,
  validateSentenceGloss,
  type Glossary,
  type SentenceGloss,
} from './glossary';

export type Level = 'B1' | 'B2';
export const LEVELS: Level[] = ['B1', 'B2'];

export type TextStatus = 'draft' | 'reviewed';

export interface ReadingText {
  /** Stable id; saved words refer to it, so never rename a published text. */
  id: string;
  title: string;
  level: Level;
  /** Texts start as drafts; only the owner marks them reviewed. */
  status: TextStatus;
  /** Paragraphs, each a list of sentences. */
  paragraphs: string[][];
  /**
   * Prepared explanations, one per sentence. A draft may still lack them; a
   * reviewed text never does.
   */
  glossary?: Glossary;
  /** Explanation of the title, which can be selected like any sentence. */
  titleGloss?: SentenceGloss;
}

/** Returns a list of problems; empty when the text is well formed. */
export function validateText(value: unknown): string[] {
  const problems: string[] = [];
  if (typeof value !== 'object' || value === null) return ['not an object'];
  const text = value as Record<string, unknown>;

  if (typeof text.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text.id)) {
    problems.push('id must be kebab-case');
  }
  if (typeof text.title !== 'string' || !text.title.trim()) problems.push('title is missing');
  if (!LEVELS.includes(text.level as Level)) problems.push('level must be B1 or B2');
  if (text.status !== 'draft' && text.status !== 'reviewed') {
    problems.push('status must be draft or reviewed');
  }
  if (!Array.isArray(text.paragraphs) || text.paragraphs.length === 0) {
    problems.push('paragraphs are missing');
  } else {
    text.paragraphs.forEach((paragraph, p) => {
      if (!Array.isArray(paragraph) || paragraph.length === 0) {
        problems.push(`paragraph ${p} is empty`);
        return;
      }
      paragraph.forEach((sentence, s) => {
        if (typeof sentence !== 'string' || !sentence.trim()) {
          problems.push(`paragraph ${p} sentence ${s} is empty`);
        } else if (sentence !== sentence.trim()) {
          problems.push(`paragraph ${p} sentence ${s} has surrounding whitespace`);
        }
      });
    });
    if (text.glossary !== undefined) {
      const sound = text.paragraphs.every(
        (paragraph) =>
          Array.isArray(paragraph) && paragraph.every((sentence) => typeof sentence === 'string'),
      );
      if (sound) problems.push(...validateGlossary(text.paragraphs as string[][], text.glossary));
      if (typeof text.title === 'string') {
        for (const problem of validateSentenceGloss(text.title, text.titleGloss)) {
          problems.push(`title: ${problem}`);
        }
      }
    } else if (text.status === 'reviewed') {
      problems.push('a reviewed text needs a glossary');
    }
  }
  return problems;
}

export function wordCount(text: ReadingText): number {
  return text.paragraphs
    .flat()
    .reduce((total, sentence) => total + sentence.split(/\s+/).filter(Boolean).length, 0);
}
