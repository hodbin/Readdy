import { parseDraft, resolveDraft } from './draft';
import {
  splitGloss,
  validateGlossaryFile,
  validateTextAnalysis,
  type SentenceAnalysis,
  type SentenceMeanings,
  type TextAnalysis,
} from './glossary';
import { withExplanations, type ReadingText } from './types';

/**
 * A text of the user's own together with its explanations, as one file: what
 * an analysis hands back to the phone. The explanations were written by a
 * model and read by nobody, so the app labels them as automatic.
 */
export const ANNOTATED_FORMAT = 'readdy-annotated-text';
export const ANNOTATED_VERSION = 1;

const NO_TRANSLATION = 'the sentence has no translation';

/** The explanations of an own text in one language; kept beside the text. */
export interface OwnExplanations {
  language: string;
  analysis: TextAnalysis;
  title: SentenceMeanings;
  paragraphs: SentenceMeanings[][];
}

export interface AnnotatedText {
  title: string;
  paragraphs: string[][];
  explanations: OwnExplanations;
}

interface AnnotatedFile extends AnnotatedText {
  format: typeof ANNOTATED_FORMAT;
  version: number;
}

/** Problems of explanations against the title and sentences they belong to. */
export function validateExplanations(
  title: string,
  paragraphs: string[][],
  value: unknown,
): string[] {
  if (typeof value !== 'object' || value === null) return ['explanations are not an object'];
  const { analysis } = value as Record<string, unknown>;
  const problems = validateTextAnalysis(title, paragraphs, analysis);
  if (problems.length > 0) return problems;
  // A sentence may come without its translation: the phone then translates it on request.
  return validateGlossaryFile('own', analysis as TextAnalysis, { ...value, id: 'own' }).filter(
    (problem) => !problem.endsWith(NO_TRANSLATION),
  );
}

/** Joins a text with its explanations, like an in-app text with its glossary file. */
export function explained(text: ReadingText, explanations: OwnExplanations): ReadingText {
  return withExplanations(
    { ...text, analysis: explanations.analysis },
    { ...explanations, id: text.id },
  );
}

export type AnnotatedResult =
  { ok: true; text: AnnotatedText } | { ok: false; problem: 'invalid' | 'version' | 'language' };

/** Reads an annotated text file; nothing is taken from a file that fails a check. */
export function readAnnotatedText(raw: string, language: string): AnnotatedResult {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, problem: 'invalid' };
  }
  if (typeof value !== 'object' || value === null) return { ok: false, problem: 'invalid' };
  const file = value as Partial<AnnotatedFile>;
  if (file.format !== ANNOTATED_FORMAT) return { ok: false, problem: 'invalid' };
  if (file.version !== ANNOTATED_VERSION) return { ok: false, problem: 'version' };
  const { title, paragraphs, explanations } = file;
  const sound =
    typeof title === 'string' &&
    title.trim() !== '' &&
    Array.isArray(paragraphs) &&
    paragraphs.length > 0 &&
    paragraphs.every(
      (paragraph) =>
        Array.isArray(paragraph) &&
        paragraph.length > 0 &&
        paragraph.every((sentence) => typeof sentence === 'string' && sentence.trim() !== ''),
    );
  if (!sound || !title || !paragraphs) return { ok: false, problem: 'invalid' };
  if (validateExplanations(title, paragraphs, explanations).length > 0 || !explanations) {
    return { ok: false, problem: 'invalid' };
  }
  if (explanations.language !== language) return { ok: false, problem: 'language' };
  return {
    ok: true,
    text: {
      title,
      paragraphs,
      explanations: {
        language: explanations.language,
        analysis: explanations.analysis,
        title: explanations.title,
        paragraphs: explanations.paragraphs,
      },
    },
  };
}

/**
 * Builds the file from a text and a draft in the line format of
 * prompts/annotate.md (keys "title" and "<paragraph>.<sentence>").
 */
export function buildAnnotatedText(
  title: string,
  paragraphs: string[][],
  draftSource: string,
  language: string,
): { json: string; problems: string[] } {
  const draft = parseDraft(draftSource);
  const problems = [...draft.problems];
  const take = (key: string, sentence: string) => {
    const drafted = draft.sentences.get(key);
    if (!drafted) {
      problems.push(`${key}: missing ("${sentence}")`);
      const empty: { analysis: SentenceAnalysis; meanings: SentenceMeanings } = {
        analysis: { words: [] },
        meanings: { text: '', words: [] },
      };
      return empty;
    }
    draft.sentences.delete(key);
    const resolved = resolveDraft(sentence, drafted);
    problems.push(...resolved.problems.map((problem) => `${key}: ${problem}`));
    return splitGloss(resolved.gloss);
  };
  const head = take('title', title);
  const body = paragraphs.map((paragraph, p) =>
    paragraph.map((sentence, s) => take(`${p}.${s}`, sentence)),
  );
  for (const key of draft.sentences.keys()) problems.push(`${key}: no such sentence`);
  const explanations: OwnExplanations = {
    language,
    analysis: {
      title: head.analysis,
      paragraphs: body.map((paragraph) => paragraph.map((sentence) => sentence.analysis)),
    },
    title: head.meanings,
    paragraphs: body.map((paragraph) => paragraph.map((sentence) => sentence.meanings)),
  };
  if (problems.length === 0)
    problems.push(...validateExplanations(title, paragraphs, explanations));
  const file: AnnotatedFile = {
    format: ANNOTATED_FORMAT,
    version: ANNOTATED_VERSION,
    title,
    paragraphs,
    explanations,
  };
  return { json: JSON.stringify(file), problems };
}
