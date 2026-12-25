import { validateExamples, type ExampleSet } from './examples';
import { validateQuiz, type QuizItem } from './quiz';
import {
  mergeGloss,
  validateTextAnalysis,
  type ExampleMeaning,
  type Glossary,
  type GlossaryFile,
  type SentenceGloss,
  type TextAnalysis,
} from './glossary';

export type Level = 'B1' | 'B2' | 'C1' | 'C2';
export const LEVELS: Level[] = ['B1', 'B2', 'C1', 'C2'];

export type TextStatus = 'draft' | 'reviewed';

/** Where the facts of a text come from. The wording of a text is always our own. */
/**
 * What kind of text it is: an invented story, something real retold from
 * its sources, or a piece that explains or describes without sources.
 */
export type Genre = 'story' | 'real' | 'article';
export const GENRES: Genre[] = ['story', 'real', 'article'];

/** What a text is about; a story has none. The list is fixed so that texts can be told apart. */
export type Topic = 'technology' | 'science' | 'history' | 'geography' | 'nature' | 'society';
export const TOPICS: Topic[] = [
  'technology',
  'science',
  'history',
  'geography',
  'nature',
  'society',
];

export interface TextSource {
  title: string;
  publisher: string;
  url: string;
}

export interface ReadingText {
  /** Stable id; saved words refer to it, so never rename a published text. */
  id: string;
  title: string;
  /** An in-app text always has one; a text the user brought in has none. */
  level?: Level;
  /** Texts start as drafts; only the owner marks them reviewed. */
  status: TextStatus;
  /** An in-app text always has one; a text the user brought in has none. */
  genre?: Genre;
  /** Every in-app text that is not a story has one. */
  topic?: Topic;
  /**
   * The book this text is a chapter of (`content/books`): a work whose
   * copyright has run out, in its author's words. Listed with its book, not
   * among the texts.
   */
  book?: string;
  /** Paragraphs, each a list of sentences. */
  paragraphs: string[][];
  /**
   * The pages the facts were taken from, for a text that retells something
   * real; shown under the text. A made-up story has none.
   */
  sources?: TextSource[];
  /**
   * What is true of the sentences in any language: kind of word, dictionary
   * form, multiword units. A draft may still lack it; a reviewed text never
   * does.
   */
  analysis?: TextAnalysis;
  /** Questions on the text, opened with a button after it; a text may have none. */
  quiz?: QuizItem[];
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
  if (!LEVELS.includes(text.level as Level)) problems.push('level must be B1, B2, C1 or C2');
  if (text.status !== 'draft' && text.status !== 'reviewed') {
    problems.push('status must be draft or reviewed');
  }
  if (!GENRES.includes(text.genre as Genre)) {
    problems.push('genre must be story, real or article');
  } else if ((text.genre === 'real') !== (text.sources !== undefined)) {
    problems.push('a real text names its sources; a story or an article has none');
  }
  if (text.genre === 'story' ? text.topic !== undefined : !TOPICS.includes(text.topic as Topic)) {
    problems.push(
      `a text that is not a story has a topic (${TOPICS.join(', ')}); a story has none`,
    );
  }
  if (text.sources !== undefined) {
    if (!Array.isArray(text.sources) || text.sources.length === 0) {
      problems.push('sources must be a list with at least one source');
    } else {
      text.sources.forEach((source: unknown, index) => {
        const { title, publisher, url } = (source ?? {}) as Record<string, unknown>;
        const filled = (value: unknown) => typeof value === 'string' && value.trim() !== '';
        if (!filled(title) || !filled(publisher)) {
          problems.push(`source ${index} needs a title and a publisher`);
        }
        if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url)) {
          problems.push(`source ${index} needs an https address`);
        }
      });
    }
  }
  if (!Array.isArray(text.paragraphs) || text.paragraphs.length === 0) {
    problems.push('paragraphs are missing');
  } else {
    if (text.quiz !== undefined) {
      const sentences = (text.paragraphs as unknown[]).flatMap((paragraph) =>
        Array.isArray(paragraph) ? (paragraph as string[]) : [],
      );
      problems.push(...validateQuiz(text.quiz, sentences));
    }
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

export interface TextStats {
  words: number;
  sentences: number;
  /** Words per sentence, to one decimal. */
  averageSentence: number;
  longestSentence: number;
}

/** Plain measures of how hard a text is to read, for whoever sets its level. */
export function textStats(text: ReadingText): TextStats {
  const lengths = text.paragraphs
    .flat()
    .map((sentence) => sentence.split(/\s+/).filter(Boolean).length);
  const words = lengths.reduce((total, length) => total + length, 0);
  return {
    words,
    sentences: lengths.length,
    averageSentence: lengths.length ? Math.round((10 * words) / lengths.length) / 10 : 0,
    longestSentence: Math.max(0, ...lengths),
  };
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
