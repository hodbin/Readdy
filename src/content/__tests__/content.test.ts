import fs from 'fs';
import path from 'path';

import { GLOSSARY_FILES } from '../../../content/glossary';
import { readChapters } from '../../../scripts/chapterFiles';
import { ALL_CHAPTERS } from '../chapters';
import { validateExampleMeanings } from '../examples';
import { validateGlossaryFile } from '../glossary';
import {
  ALL_TEXTS,
  EXPLANATION_LANGUAGE,
  findText,
  isVisible,
  visibleTextsByLevel,
} from '../index';
import { buildReviewPage } from '../reviewPage';
import { textStats, validateText, wordCount, type ReadingText } from '../types';

const TEXT_DIR = path.join(__dirname, '../../../content/texts');

describe('text files', () => {
  const files = fs.readdirSync(TEXT_DIR).filter((name) => name.endsWith('.json'));

  it('are all registered in content/texts/index.ts', () => {
    // A chapter of a book is not carried in the app: it is in the list of chapters.
    const ids = [...ALL_TEXTS, ...ALL_CHAPTERS].map((text) => text.id).sort();
    expect(ids).toEqual(files.map((name) => name.replace(/\.json$/, '')).sort());
  });

  it.each(files)('%s is well formed and named after its id', (name) => {
    const text = JSON.parse(fs.readFileSync(path.join(TEXT_DIR, name), 'utf8'));
    expect(validateText(text)).toEqual([]);
    expect(`${text.id}.json`).toBe(name);
  });

  it('have an up-to-date review page (npm run review-pages)', () => {
    for (const text of [...ALL_TEXTS, ...readChapters(EXPLANATION_LANGUAGE)]) {
      const page = path.join(__dirname, '../../../docs/review', `${text.id}.md`);
      expect(fs.readFileSync(page, 'utf8')).toBe(buildReviewPage(text, EXPLANATION_LANGUAGE));
    }
  });

  it('have their explanations in every language folder, registered and fitting', () => {
    const root = path.join(__dirname, '../../../content/glossary');
    const languages = fs.readdirSync(root).filter((name) => !name.includes('.'));
    expect(Object.keys(GLOSSARY_FILES).sort()).toEqual(languages.sort());
    for (const language of languages) {
      const names = fs.readdirSync(path.join(root, language)).sort();
      expect(names).toEqual(files.slice().sort());
      const registered = GLOSSARY_FILES[language] as { id: string; language: string }[];
      const chapters = new Set(ALL_CHAPTERS.map((chapter) => `${chapter.id}.json`));
      expect(registered.map((file) => `${file.id}.json`).sort()).toEqual(
        names.filter((name) => !chapters.has(name)),
      );
      for (const file of registered) {
        const text = ALL_TEXTS.find((candidate) => candidate.id === file.id);
        expect(file.language).toBe(language);
        expect(validateGlossaryFile(file.id, text!.analysis!, file)).toEqual([]);
        expect(validateExampleMeanings(text!.examples ?? [], text!.exampleMeanings ?? [])).toEqual(
          [],
        );
      }
    }
  });

  it('have unique ids', () => {
    const ids = ALL_TEXTS.map((text) => text.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('validateText', () => {
  it('reports problems', () => {
    expect(validateText(null)).toEqual(['not an object']);
    const problems = validateText({
      id: 'Bad Id',
      title: '',
      level: 'A1',
      status: 'published',
      paragraphs: [[], ['ok', ' padded ']],
    });
    expect(problems).toHaveLength(8);
  });

  it('checks the sources of a text', () => {
    const text = {
      id: 'a-text',
      title: 'A',
      level: 'B1',
      status: 'draft',
      genre: 'real',
      topic: 'history',
      paragraphs: [['One two three.', 'Four five.']],
    };
    const source = { title: 'A page', publisher: 'A paper', url: 'https://example.org/a' };
    expect(validateText({ ...text, sources: [source] })).toEqual([]);
    expect(validateText({ ...text, sources: [] })).toHaveLength(1);
    // What is real names its sources; what is made up has none.
    expect(validateText(text)).toHaveLength(1);
    const story = { ...text, genre: 'story', topic: undefined };
    expect(validateText(story)).toEqual([]);
    expect(validateText({ ...story, sources: [source] })).toHaveLength(1);
    // A story has no topic; anything else has one from the list.
    expect(validateText({ ...story, topic: 'history' })).toHaveLength(1);
    expect(validateText({ ...text, sources: [source], topic: 'sport' })).toHaveLength(1);
    expect(
      validateText({ ...text, sources: [{ ...source, publisher: ' ', url: 'example.org' }] }),
    ).toEqual(['source 0 needs a title and a publisher', 'source 0 needs an https address']);
  });

  it('measures a text', () => {
    expect(
      textStats({
        id: 'a-text',
        title: 'A',
        level: 'B1',
        status: 'draft',
        paragraphs: [['One two three.', 'Four five.'], ['Six seven eight nine ten.']],
      }),
    ).toEqual({ words: 10, sentences: 3, averageSentence: 3.3, longestSentence: 5 });
  });
});

describe('visibility', () => {
  const draft: ReadingText = {
    id: 'draft-text',
    title: 'Draft',
    level: 'B2',
    status: 'draft',
    paragraphs: [['One two three.']],
  };
  const reviewed: ReadingText = { ...draft, id: 'reviewed-text', status: 'reviewed', level: 'B1' };

  it('hides drafts outside development', () => {
    expect(isVisible(draft, false)).toBe(false);
    expect(isVisible(draft, true)).toBe(true);
    expect(isVisible(reviewed, false)).toBe(true);
  });

  it('groups visible texts by level and drops empty levels', () => {
    expect(visibleTextsByLevel(false, [draft, reviewed])).toEqual([
      { level: 'B1', texts: [reviewed] },
    ]);
    expect(visibleTextsByLevel(true, [draft, reviewed]).map((g) => g.level)).toEqual(['B1', 'B2']);
  });

  it('does not open a hidden draft by id', () => {
    expect(findText('draft-text', false, [draft])).toBeNull();
    expect(findText('draft-text', true, [draft])).toBe(draft);
    expect(findText('missing', true, [draft])).toBeNull();
  });

  it('counts words', () => {
    expect(wordCount(draft)).toBe(3);
  });
});
