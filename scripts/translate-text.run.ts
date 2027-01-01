/**
 * The meanings of a text (or a chapter of a book) in another language.
 *
 *   TEXT=<id> LANGUAGE_CODE=es OUT=/path/draft.txt npm run translate-text
 *       writes the text's explanations as a draft, with the meanings of the
 *       language they were first written in (FROM, tr by default) in place;
 *   TEXT=<id> LANGUAGE_CODE=es DRAFT=/path/draft.txt npm run translate-text
 *       puts the draft, rewritten in that language, into
 *       content/glossary/<LANGUAGE_CODE>/<id>.json (CHECK=1: only checks;
 *       a draft of some of the sentences may then be given).
 *
 * The draft has the layout of prompts/annotate.md (see
 * prompts/translate-text.md). The analysis in the text file is what is true
 * in any language and is never changed here: a draft must keep every word
 * and unit line, in order; only the meanings are taken from it. Keys are
 * "title", "<paragraph>.<sentence>" and "e<set>.<sentence>" for an example
 * sentence. Run through Jest only because Jest already loads the project's
 * TypeScript.
 */
import fs from 'fs';
import path from 'path';

import { parseDraft, type DraftSentence } from '../src/content/draft';
import {
  exampleTranslation,
  isContent,
  validateGlossaryFile,
  type ExampleMeaning,
  type GlossaryFile,
  type SentenceAnalysis,
  type SentenceMeanings,
  type TextAnalysis,
} from '../src/content/glossary';
import type { ReadingText } from '../src/content/types';

const ROOT = path.join(__dirname, '..');

function draftOf(
  key: string,
  sentence: string,
  analysis: SentenceAnalysis,
  meanings: SentenceMeanings,
) {
  const lines = [`## ${key}`, `% ${sentence}`, `= ${meanings.text}`];
  analysis.words.forEach(([text, pos, lemma], index) => {
    const [here, base] = meanings.words[index] ?? ['', undefined];
    lines.push(
      isContent(pos) && lemma
        ? `${text} | ${pos} | ${here} | ${lemma}: ${base ?? ''}`
        : `${text} | ${pos} | ${here}`,
    );
  });
  (analysis.units ?? []).forEach((unit, index) => {
    const phrase = unit.words
      .map((at, n) => (n > 0 && at !== unit.words[n - 1] + 1 ? '… ' : '') + analysis.words[at][0])
      .join(' ');
    lines.push(`+ ${unit.kind} | ${phrase} | ${unit.base} | ${meanings.units?.[index] ?? ''}`);
  });
  return lines.join('\n');
}

function meaningsOf(
  key: string,
  analysis: SentenceAnalysis,
  draft: DraftSentence,
  problems: string[],
): SentenceMeanings {
  if (!draft.translation) problems.push(`${key}: no translation ("= ...")`);
  if (draft.words.length !== analysis.words.length) {
    problems.push(`${key}: ${draft.words.length} word lines for ${analysis.words.length} words`);
  }
  const units = analysis.units ?? [];
  if (draft.units.length !== units.length) {
    problems.push(`${key}: ${draft.units.length} unit lines for ${units.length} units`);
  }
  const words = analysis.words.map(([text, pos, lemma], index): [string, string?] => {
    const line = draft.words[index];
    if (!line) return [''];
    if (line.text !== text) problems.push(`${key}: word ${index} is "${line.text}", not "${text}"`);
    if (!line.meaning) problems.push(`${key}: word ${index} ("${text}") has no meaning`);
    if (!(isContent(pos) && lemma)) return [line.meaning];
    const colon = line.base?.indexOf(':') ?? -1;
    const base = colon < 0 ? '' : (line.base as string).slice(colon + 1).trim();
    if (!base) problems.push(`${key}: word ${index} ("${text}") needs "${lemma}: meaning"`);
    return [line.meaning, base];
  });
  const meanings: SentenceMeanings = { text: draft.translation, words };
  if (units.length > 0) {
    meanings.units = units.map((unit, index) => {
      const meaning = draft.units[index]?.meaning ?? '';
      if (!meaning) problems.push(`${key}: unit ${index} ("${unit.base}") has no meaning`);
      return meaning;
    });
  }
  return meanings;
}

it('works on the meanings of a text in another language', () => {
  const TEXT = process.env.TEXT;
  const OUT = process.env.OUT;
  const DRAFT = process.env.DRAFT;
  const language = process.env.LANGUAGE_CODE;
  const from = process.env.FROM ?? 'tr';
  const CHECK = process.env.CHECK === '1';
  if (!TEXT || !language || (!OUT && !DRAFT)) {
    throw new Error('Set TEXT, LANGUAGE_CODE and OUT (write a draft) or DRAFT (put one in).');
  }
  const text = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'content/texts', `${TEXT}.json`), 'utf8'),
  ) as ReadingText;
  const analysis = text.analysis as TextAnalysis | undefined;
  if (!analysis) throw new Error(`${TEXT} has no analysis yet.`);
  const source = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'content/glossary', from, `${TEXT}.json`), 'utf8'),
  ) as GlossaryFile;
  const sets = text.examples ?? [];

  if (OUT) {
    const blocks = [draftOf('title', text.title, analysis.title, source.title)];
    text.paragraphs.forEach((paragraph, p) =>
      paragraph.forEach((sentence, s) =>
        blocks.push(
          draftOf(`${p}.${s}`, sentence, analysis.paragraphs[p][s], source.paragraphs[p][s]),
        ),
      ),
    );
    sets.forEach((set, e) =>
      set.sentences.forEach((sentence, s) => {
        const meaning = source.examples?.[e]?.[s];
        blocks.push(
          sentence.analysis && typeof meaning === 'object'
            ? draftOf(`e${e}.${s}`, sentence.text, sentence.analysis, meaning)
            : `## e${e}.${s}\n% ${sentence.text}\n= ${exampleTranslation(meaning)}`,
        );
      }),
    );
    fs.writeFileSync(OUT, `${blocks.join('\n\n')}\n`);
    process.stdout.write(`${blocks.length} sentences written to ${OUT}\n`);
    return;
  }

  const draft = parseDraft(fs.readFileSync(DRAFT as string, 'utf8'));
  const problems = [...draft.problems];
  const take = (key: string, of: SentenceAnalysis): SentenceMeanings => {
    const drafted = draft.sentences.get(key);
    draft.sentences.delete(key);
    if (!drafted) {
      if (!CHECK) problems.push(`${key}: missing`);
      return { text: '', words: [] };
    }
    return meaningsOf(key, of, drafted, problems);
  };
  const glossary: GlossaryFile = {
    id: text.id,
    language,
    title: take('title', analysis.title),
    paragraphs: text.paragraphs.map((paragraph, p) =>
      paragraph.map((_, s) => take(`${p}.${s}`, analysis.paragraphs[p][s])),
    ),
  };
  if (sets.length > 0) {
    glossary.examples = sets.map((set, e) =>
      set.sentences.map((sentence, s): ExampleMeaning => {
        const key = `e${e}.${s}`;
        if (sentence.analysis && typeof source.examples?.[e]?.[s] === 'object') {
          return take(key, sentence.analysis);
        }
        const drafted = draft.sentences.get(key);
        draft.sentences.delete(key);
        if (!drafted?.translation && !CHECK) problems.push(`${key}: missing`);
        return drafted?.translation ?? '';
      }),
    );
  }
  for (const key of draft.sentences.keys()) problems.push(`${key}: no such sentence`);
  if (CHECK) {
    if (problems.length > 0) throw new Error(`Problems:\n${problems.join('\n')}`);
    process.stdout.write('The drafted sentences are fine. Nothing written.\n');
    return;
  }
  if (problems.length === 0) problems.push(...validateGlossaryFile(text.id, analysis, glossary));
  if (problems.length > 0) throw new Error(`Nothing written:\n${problems.join('\n')}`);
  const target = path.join(ROOT, 'content/glossary', language, `${text.id}.json`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(glossary, null, 2)}\n`);
  process.stdout.write(`Wrote ${target}. Run "npm run format" next.\n`);
});
