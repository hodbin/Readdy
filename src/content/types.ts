import { validateExamples, type ExampleSet } from './examples';
import {
  mergeGloss,
  validateTextAnalysis,
  type ExampleMeaning,
  type Glossary,
  type GlossaryFile,
  type SentenceGloss,
  type TextAnalysis,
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
   * What is true of the sentences in any language: kind of word, dictionary
   * form, multiword units. A draft may still lack it; a reviewed text never
   * does.
   */
  analysis?: TextAnalysis;
  /** Extra sentences for words and units of the text, used by review. */
  examples?: ExampleSet[];
  /** Their translations in the app's language; added when the texts are loaded. */
  exampleMeanings?: ExampleMeaning[][];
  /**
   * The analysis joined with the meanings in the app's language. Not in the
   * text file: `withExplanations` adds it when the texts are loaded.
   */
  glossary?: Glossary;
  /** The same for the title, which can be selected like any sentence. */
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
    if (text.analysis !== undefined) {
      const sound = text.paragraphs.every(
        (paragraph) =>
          Array.isArray(paragraph) && paragraph.every((sentence) => typeof sentence === 'string'),
      );
      if (sound && typeof text.title === 'string') {
        const paragraphs = text.paragraphs as string[][];
        const found = validateTextAnalysis(text.title, paragraphs, text.analysis);
        problems.push(...found);
        if (found.length === 0 && text.examples !== undefined) {
          problems.push(
            ...validateExamples(paragraphs, text.analysis as TextAnalysis, text.examples),
          );
        }
      }
    } else if (text.status === 'reviewed') {
      problems.push('a reviewed text needs an analysis');
    }
  }
  return problems;
}

export function wordCount(text: ReadingText): number {
  return text.paragraphs
    .flat()
    .reduce((total, sentence) => total + sentence.split(/\s+/).filter(Boolean).length, 0);
}

/** Joins a text with one language's meanings; the file is checked by the tests. */
export function withExplanations(text: ReadingText, file: GlossaryFile | undefined): ReadingText {
  const { analysis } = text;
  if (!analysis || !file) return text;
  return {
    ...text,
    exampleMeanings: file.examples,
    titleGloss: mergeGloss(analysis.title, file.title),
    glossary: analysis.paragraphs.map((paragraph, p) =>
      paragraph.map((sentence, s) => mergeGloss(sentence, file.paragraphs[p][s])),
    ),
  };
}
