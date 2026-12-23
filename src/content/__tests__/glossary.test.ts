import { parseDraft, resolveDraft } from '../draft';
import {
  lookupSelection,
  mergeGloss,
  splitGloss,
  validateAnalysis,
  validateGlossaryFile,
  validateMeanings,
  validateTextAnalysis,
} from '../glossary';
import {
  explainEntry,
  meaningOf,
  meaningPool,
  peekByForm,
  peekInGloss,
  preparedMeaning,
  quizMeaning,
  withoutAnswer,
} from '../meaning';
import { validateText, withExplanations, type ReadingText } from '../types';

const SENTENCE = 'In spite of the rain, she had given the plan up.';
const DRAFT = `
## 0.0
= Yağmura rağmen plandan vazgeçmişti.
In | function | (in spite of: -e rağmen)
spite | function | (in spite of: -e rağmen)
of | function | (in spite of: -e rağmen)
the | function | (belirli tanımlık)
rain | noun | yağmur | rain: yağmur
she | function | o
had | function | (had given up: vazgeçmişti)
given | verb | (given up: vazgeçmiş) | give: vermek
the | function | (belirli tanımlık)
plan | noun | plan | plan: plan
up | function | (given up: vazgeçmiş)
+ fixed-phrase | in spite of | in spite of | -e rağmen
+ phrasal-verb | given … up | give up | vazgeçmek
+ grammar | had given | had + past participle | -mişti
`;

function gloss() {
  const parsed = parseDraft(DRAFT);
  expect(parsed.problems).toEqual([]);
  const resolved = resolveDraft(SENTENCE, parsed.sentences.get('0.0')!);
  expect(resolved.problems).toEqual([]);
  return resolved.gloss;
}

describe('draft format', () => {
  it('reads the translation, the words and the units, also when their words are apart', () => {
    const read = gloss();
    expect(read.translation).toBe('Yağmura rağmen plandan vazgeçmişti.');
    expect(read.words[7]).toEqual({
      text: 'given',
      pos: 'verb',
      lemma: 'give',
      meaning: '(given up: vazgeçmiş)',
      baseMeaning: 'vermek',
    });
    expect(read.words[0]).toMatchObject({ pos: 'function', lemma: null, baseMeaning: null });
    expect(read.units).toEqual([
      { words: [0, 1, 2], kind: 'fixed-phrase', base: 'in spite of', meaning: '-e rağmen' },
      { words: [7, 10], kind: 'phrasal-verb', base: 'give up', meaning: 'vazgeçmek' },
      { words: [6, 7], kind: 'grammar', base: 'had + past participle', meaning: '-mişti' },
    ]);
  });

  it('still reads a run written with version 1 of the prompt', () => {
    const parsed = parseDraft(
      '## x\nShe | o\nran | koştu\naway | uzağa\n+ phrasal-verb | ran away | kaçmak',
    );
    const { gloss: old, problems } = resolveDraft('She ran away.', parsed.sentences.get('x')!);
    expect(problems).toEqual([]);
    expect(old.units).toEqual([
      { words: [1, 2], kind: 'phrasal-verb', base: 'ran away', meaning: 'kaçmak' },
    ]);
  });

  it('reports malformed lines', () => {
    const parsed = parseDraft('stray | line\n## a\nno separator\n+ idiom | only two\n## a');
    expect(parsed.problems).toHaveLength(4);
  });

  it('reports what does not fit the sentence', () => {
    const parsed = parseDraft(
      [
        '## x',
        'She | function | o',
        'ran | verp | koştu | run',
        '+ idiom | run away | run away | kaçmak',
        '+ verb | she ran | x | koştu',
        '+ idiom | She | she | o',
      ].join('\n'),
    );
    const { problems } = resolveDraft('She sang.', parsed.sentences.get('x')!);
    expect(problems).toEqual([
      'word 1 is "ran" but the sentence has "sang"',
      'word 1 ("ran") has unknown kind "verp"',
      'word 1 ("ran") needs "dictionary form: meaning"',
      'unit "run away" is not in the sentence',
      'unit "she ran" is not in the sentence',
      'unit "She" is a single word',
    ]);
  });
});

describe('stored forms', () => {
  it('split into analysis and meanings and join again', () => {
    const { analysis, meanings } = splitGloss(gloss());
    expect(analysis.words[4]).toEqual(['rain', 'noun', 'rain']);
    expect(analysis.words[5]).toEqual(['she', 'function']);
    expect(analysis.units?.[1]).toEqual({ words: [7, 10], kind: 'phrasal-verb', base: 'give up' });
    expect(meanings.words[7]).toEqual(['(given up: vazgeçmiş)', 'vermek']);
    expect(meanings.units).toEqual(['-e rağmen', 'vazgeçmek', '-mişti']);
    expect(validateAnalysis(SENTENCE, analysis)).toEqual([]);
    expect(validateMeanings(analysis, meanings)).toEqual([]);
    expect(mergeGloss(analysis, meanings)).toEqual(gloss());
  });

  it('report a bad analysis', () => {
    expect(validateAnalysis('Go home.', null)).toEqual(['analysis is missing']);
    expect(validateAnalysis('Go home.', { words: [['Go', 'verb', 'go']] })).toEqual([
      'has 1 analysed words for 2 words',
    ]);
    const problems = validateAnalysis('Go home now.', {
      words: [['Go', 'verb'], ['home', 'function', 'home'], 'now'],
      units: [
        { words: [1, 0], kind: 'idiom', base: 'x' },
        { words: [0, 1], kind: 'verb', base: '' },
        { words: [0, 1], kind: 'idiom', base: 'go home' },
        { words: [0, 5], kind: 'idiom', base: 'x' },
      ],
    });
    expect(problems).toEqual([
      'word 0 ("Go") needs a dictionary form',
      'word 1 ("home") must not have a dictionary form',
      'word 2 is not [word, kind of word, dictionary form]',
      'unit 0 needs two or more ascending word positions',
      'unit 1 has no kind',
      'unit 1 has no dictionary form',
      'unit 2 repeats an earlier unit',
      'unit 3 needs two or more ascending word positions',
    ]);
  });

  it('report meanings that do not fit the analysis', () => {
    const { analysis } = splitGloss(gloss());
    expect(validateMeanings(analysis, { text: 'x', words: [['a']] })).toEqual([
      'needs 11 word meanings',
    ]);
    const { meanings } = splitGloss(gloss());
    const broken = {
      text: ' ',
      words: meanings.words.map((word, index) => (index === 4 ? ['yağmur'] : word)),
      units: ['a'],
    };
    expect(validateMeanings(analysis, broken)).toEqual([
      'the sentence has no translation',
      'word 4 ("rain") needs the meaning of its dictionary form',
      'needs 3 unit meanings',
    ]);
  });
});

describe('lookupSelection', () => {
  it('explains a single word', () => {
    expect(lookupSelection(gloss(), [4])).toMatchObject({
      kind: 'word',
      word: { meaning: 'yağmur', lemma: 'rain' },
      unit: null,
    });
  });

  it('tells that a single word belongs to a unit, a lexical one before a grammar one', () => {
    expect(lookupSelection(gloss(), [1])).toMatchObject({
      kind: 'word',
      unit: { text: 'In spite of', meaning: '-e rağmen' },
    });
    expect(lookupSelection(gloss(), [7])).toMatchObject({ unit: { base: 'give up' } });
    expect(lookupSelection(gloss(), [6])).toMatchObject({ unit: { kind: 'grammar' } });
  });

  it('recognises a unit, also a split one and a grammar one', () => {
    expect(lookupSelection(gloss(), [2, 0, 1])).toMatchObject({
      kind: 'unit',
      unit: { kind: 'fixed-phrase', text: 'In spite of' },
    });
    expect(lookupSelection(gloss(), [7, 10])).toMatchObject({
      kind: 'unit',
      unit: { text: 'given … up', meaning: 'vazgeçmek' },
    });
    expect(lookupSelection(gloss(), [6, 7])).toMatchObject({ unit: { text: 'had given' } });
  });

  it('offers the whole unit for a part of it', () => {
    expect(lookupSelection(gloss(), [1, 2])).toMatchObject({
      kind: 'part',
      unit: { words: [0, 1, 2] },
    });
  });

  it('explains unrelated words one by one, keeping a contained unit whole', () => {
    expect(lookupSelection(gloss(), [3, 4, 5])).toEqual({
      kind: 'loose',
      pieces: [
        { text: 'the', meaning: '(belirli tanımlık)' },
        { text: 'rain', meaning: 'yağmur' },
        { text: 'she', meaning: 'o' },
      ],
    });
    expect(lookupSelection(gloss(), [0, 1, 2, 3, 4])).toMatchObject({
      pieces: [{ text: 'In spite of', meaning: '-e rağmen' }, { text: 'the' }, { text: 'rain' }],
    });
    // A part of a unit together with a word outside it is not a unit either.
    expect(lookupSelection(gloss(), [2, 3])).toMatchObject({ kind: 'loose' });
  });

  it('returns null for nothing or for a position outside the sentence', () => {
    expect(lookupSelection(gloss(), [])).toBeNull();
    expect(lookupSelection(gloss(), [40])).toBeNull();
  });
});

describe('a text with explanations', () => {
  const split = splitGloss(gloss());
  const title = { words: [['Sample', 'noun', 'sample']] as [string, 'noun', string][] };
  const file: ReadingText = {
    id: 'sample',
    title: 'Sample',
    level: 'B1',
    status: 'draft',
    genre: 'story',
    paragraphs: [[SENTENCE]],
    analysis: { title, paragraphs: [[split.analysis]] },
  };
  const meanings = {
    id: 'sample',
    language: 'tr',
    title: { text: 'Örnek', words: [['örnek', 'örnek']] as [string, string][] },
    paragraphs: [[split.meanings]],
  };
  const text = withExplanations(file, meanings);
  const entry = (spans: [number, number][], sourceTextId: string | null = 'sample') => ({
    sentence: SENTENCE,
    spans,
    sourceTextId,
    note: null,
  });
  const RAIN: [number, number][] = [[16, 20]];
  const GIVEN_UP: [number, number][] = [
    [30, 35],
    [45, 47],
  ];

  it('is checked against its sentences, and a reviewed text needs an analysis', () => {
    expect(validateText(file)).toEqual([]);
    expect(validateText({ ...file, status: 'reviewed', analysis: undefined })).toEqual([
      'a reviewed text needs an analysis',
    ]);
    expect(validateText({ ...file, paragraphs: [['Another sentence.']] })).not.toEqual([]);
    expect(validateTextAnalysis('Sample', [[SENTENCE]], { title })).toEqual([
      'analysis does not have one entry per paragraph',
    ]);
  });

  it('has its glossary file checked against the analysis', () => {
    expect(validateGlossaryFile('sample', file.analysis!, meanings)).toEqual([]);
    expect(
      validateGlossaryFile('other', file.analysis!, { ...meanings, language: '', paragraphs: [] }),
    ).toEqual([
      'glossary is for "sample", not "other"',
      'glossary has no language',
      'glossary does not have one entry per paragraph',
    ]);
  });

  it('is joined with its meanings when loaded', () => {
    expect(text.glossary?.[0][0]).toEqual(gloss());
    expect(text.titleGloss?.translation).toBe('Örnek');
    expect(withExplanations(file, undefined).glossary).toBeUndefined();
  });

  it('explains a saved word by its dictionary form and a unit as a whole', () => {
    expect(explainEntry(entry(RAIN), [text])).toEqual({
      headword: 'rain',
      meaning: 'yağmur',
      here: null,
      category: 'noun',
    });
    expect(explainEntry(entry([[30, 35]]), [text])).toEqual({
      headword: 'give',
      meaning: 'vermek',
      here: '(given up: vazgeçmiş)',
      category: 'verb',
    });
    expect(explainEntry(entry(GIVEN_UP), [text])).toMatchObject({
      headword: 'give up',
      meaning: 'vazgeçmek',
      category: 'unit:verb',
    });
    expect(explainEntry(entry([[26, 35]]), [text])).toMatchObject({ category: 'grammar' });
  });

  it('gives nothing for a part, for loose words or for another source', () => {
    expect(preparedMeaning(entry([[3, 11]]), [text])).toBeNull();
    expect(preparedMeaning(entry([[12, 20]]), [text])).toBeNull();
    expect(preparedMeaning(entry(RAIN, null), [text])).toBeNull();
    expect(preparedMeaning(entry(RAIN, 'other'), [text])).toBeNull();
  });

  it("puts the user's own note first", () => {
    expect(meaningOf({ ...entry(RAIN, null), note: 'kendi notum' })).toBe('kendi notum');
    expect(meaningOf({ ...entry(RAIN, null), note: '  ' })).toBeNull();
    expect(quizMeaning({ ...entry(RAIN, null), note: 'yağmur (rain)' })).toBe('yağmur (rain)');
  });

  it('does not give the answer away while the word is being asked', () => {
    expect(withoutAnswer('(wake up: uyandırmak)', 'Wake him up.')).toBe('(… …: uyandırmak)');
    expect(withoutAnswer('(belirli tanımlık)', 'The end.')).toBe('(belirli tanımlık)');
  });

  it('collects the meanings of one category as wrong answers', () => {
    expect(meaningPool('noun', [text]).sort()).toEqual(['plan', 'yağmur', 'örnek']);
    expect(meaningPool('unit:verb', [text])).toEqual(['vazgeçmek']);
    expect(meaningPool('unit:other', [text])).toEqual(['-e rağmen']);
    expect(meaningPool('grammar', [text])).toEqual(['-mişti']);
    expect(meaningPool('adverb', [text])).toEqual([]);
  });

  it('explains a tapped word of its sentence', () => {
    expect(peekInGloss(gloss(), 4, null)).toEqual({ word: 'rain', meaning: 'yağmur', base: null });
    expect(peekInGloss(gloss(), 7, null)).toEqual({
      word: 'given',
      meaning: '(given up: vazgeçmiş)',
      base: 'give: vermek',
    });
  });

  it('keeps the answer back while the word is being asked', () => {
    // "given … up" is asked: its own words and "had", which shares "had given", stay shut.
    const asked = [7, 10];
    expect(peekInGloss(gloss(), 7, asked)).toBeNull();
    expect(peekInGloss(gloss(), 10, asked)).toBeNull();
    expect(peekInGloss(gloss(), 6, asked)).toBeNull();
    expect(peekInGloss(gloss(), 4, asked)?.meaning).toBe('yağmur');
    // "rain" is asked: other words are open.
    expect(peekInGloss(gloss(), 7, [4])?.meaning).toBe('(given up: vazgeçmiş)');
  });

  it('finds what a word form means elsewhere in the texts', () => {
    expect(peekByForm('Rain', [text])).toMatchObject([
      { word: 'rain', meaning: 'yağmur', base: null },
    ]);
    expect(peekByForm('given', [text])).toMatchObject([
      { word: 'give', meaning: 'vermek', base: null },
    ]);
    // Only a pointer to its phrase: says nothing on its own.
    expect(peekByForm('spite', [text])).toEqual([]);
    expect(peekByForm('umbrella', [text])).toEqual([]);
  });
});
