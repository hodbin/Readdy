/**
 * The questions after a text (asked by the owner 2026-12-24): they ask
 * whether the text was understood, not single words. Written once when the
 * text is prepared (prompts/quiz.md) and kept in the text file; the user
 * opens them with a button after the text and may leave them alone.
 */
export type QuizItem =
  /** A statement about the text that is true or false. */
  | { kind: 'true-false'; statement: string; answer: boolean }
  /** A question with one right option. */
  | { kind: 'choice'; question: string; options: string[]; answer: number }
  /** What a word of one sentence of the text ("they", "this") stands for. */
  | { kind: 'reference'; sentence: string; word: string; options: string[]; answer: number };

export const QUIZ_KINDS = ['true-false', 'choice', 'reference'] as const;

const filled = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** Returns what is wrong with the questions of a text; `sentences` are the text's own. */
export function validateQuiz(value: unknown, sentences: string[]): string[] {
  if (!Array.isArray(value) || value.length === 0) return ['quiz must be a list of questions'];
  const problems: string[] = [];
  value.forEach((raw: unknown, index) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const at = `quiz ${index}`;
    if (item.kind === 'true-false') {
      if (!filled(item.statement)) problems.push(`${at}: the statement is missing`);
      if (typeof item.answer !== 'boolean') problems.push(`${at}: the answer is true or false`);
      return;
    }
    if (item.kind !== 'choice' && item.kind !== 'reference') {
      problems.push(`${at}: kind must be one of ${QUIZ_KINDS.join(', ')}`);
      return;
    }
    const options = item.options;
    if (!Array.isArray(options) || options.length < 3 || options.length > 4) {
      problems.push(`${at}: three or four options`);
    } else {
      if (!options.every(filled)) problems.push(`${at}: an option is empty`);
      if (new Set(options).size !== options.length) problems.push(`${at}: an option comes twice`);
      const answer = item.answer;
      if (typeof answer !== 'number' || !Number.isInteger(answer) || !(answer in options)) {
        problems.push(`${at}: the answer is the position of an option`);
      }
    }
    if (item.kind === 'choice') {
      if (!filled(item.question)) problems.push(`${at}: the question is missing`);
      return;
    }
    if (!filled(item.sentence) || !sentences.includes(item.sentence)) {
      problems.push(`${at}: the sentence is not a sentence of the text`);
    } else if (!filled(item.word) || placeOf(item.sentence, item.word) === null) {
      problems.push(`${at}: the word is not in the sentence`);
    }
  });
  return problems;
}

/** Where the asked word stands in its sentence: as a whole word, the first time. */
export function placeOf(sentence: string, word: string): [number, number] | null {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').exec(sentence);
  return found ? [found.index, found.index + word.length] : null;
}

/** The share of right answers as whole per cent. */
export function scoreOf(right: number, asked: number): number {
  return asked === 0 ? 0 : Math.round((right / asked) * 100);
}
