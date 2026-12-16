import { parseDraft, resolveDraft } from '../draft';
import { lookupSelection, validateGlossary, validateSentenceGloss } from '../glossary';
import { meaningOf, preparedMeaning, quizMeaning, withoutAnswer } from '../meaning';
import type { ReadingText } from '../types';
import { validateText } from '../types';

const SENTENCE = 'In spite of the rain, she gave the plan up.';
const DRAFT = `
## 0.0
In | (in spite of: -e rağmen)
spite | (in spite of: -e rağmen)
of | (in spite of: -e rağmen)
the | (belirli tanımlık)
rain | yağmur
she | o
gave | (gave up: vazgeçti)
the | (belirli tanımlık)
plan | plan
up | (gave up: vazgeçti)
+ fixed-phrase | in spite of | -e rağmen
+ phrasal-verb | gave … up | vazgeçmek
`;

function gloss() {
  const parsed = parseDraft(DRAFT);
  expect(parsed.problems).toEqual([]);
  const resolved = resolveDraft(SENTENCE, parsed.sentences.get('0.0')!);
  expect(resolved.problems).toEqual([]);
  return resolved.gloss;
}

describe('draft format', () => {
  it('finds the words of a unit, also when they are apart', () => {
    expect(gloss().units).toEqual([
      { words: [0, 1, 2], kind: 'fixed-phrase', tr: '-e rağmen' },
      { words: [6, 9], kind: 'phrasal-verb', tr: 'vazgeçmek' },
    ]);
  });

  it('reports malformed lines', () => {
    const parsed = parseDraft('stray | line\n## a\nno separator\n+ idiom | only two\n## a');
    expect(parsed.problems).toHaveLength(4);
  });

  it('reports a unit that is not in the sentence, an unknown kind and a wrong word', () => {
    const parsed = parseDraft(
      '## x\nShe | o\nran | koştu\n+ idiom | run away | kaçmak\n+ verb | she ran | koştu',
    );
    const { problems } = resolveDraft('She sang.', parsed.sentences.get('x')!);
    expect(problems).toEqual([
      'unit "run away" is not in the sentence',
      'unit "she ran" is not in the sentence',
      'word 1 is "ran" but the sentence has "sang"',
    ]);
  });
});

describe('validateSentenceGloss', () => {
  it('accepts a matching explanation', () => {
    expect(validateSentenceGloss(SENTENCE, gloss())).toEqual([]);
  });

  it('reports a wrong word count, empty meanings and bad units', () => {
    expect(validateSentenceGloss('Go home.', null)).toEqual(['explanation is missing']);
    expect(validateSentenceGloss('Go home.', { words: [['Go', 'git']] })).toEqual([
      'has 1 explained words for 2 words',
    ]);
    const problems = validateSentenceGloss('Go home now.', {
      words: [['Go', 'git'], ['home', ' '], 'now'],
      units: [
        { words: [1, 0], kind: 'idiom', tr: 'x' },
        { words: [0, 1], kind: 'verb', tr: '' },
        { words: [0, 1], kind: 'idiom', tr: 'eve git' },
        { words: [0, 5], kind: 'idiom', tr: 'x' },
      ],
    });
    expect(problems).toEqual([
      'word 1 ("home") has no meaning',
      'word 2 is not a [word, meaning] pair',
      'unit 0 needs two or more ascending word positions',
      'unit 1 has no kind',
      'unit 1 has no meaning',
      'unit 2 repeats an earlier unit',
      'unit 3 needs two or more ascending word positions',
    ]);
  });

  it('checks the shape of a whole glossary', () => {
    expect(validateGlossary([['Go home.']], [])).toHaveLength(1);
    expect(validateGlossary([['Go home.']], [[]])).toHaveLength(1);
    expect(validateGlossary([['Go.']], [[{ words: [['Go', 'git']] }]])).toEqual([]);
  });
});

describe('lookupSelection', () => {
  it('explains a single word', () => {
    expect(lookupSelection(gloss(), [4])).toEqual({ kind: 'word', tr: 'yağmur', unit: null });
  });

  it('tells that a single word belongs to a unit', () => {
    const found = lookupSelection(gloss(), [1]);
    expect(found).toMatchObject({ kind: 'word', unit: { text: 'In spite of', tr: '-e rağmen' } });
  });

  it('recognises a unit, also a split one', () => {
    expect(lookupSelection(gloss(), [2, 0, 1])).toMatchObject({
      kind: 'unit',
      unit: { kind: 'fixed-phrase', text: 'In spite of' },
    });
    expect(lookupSelection(gloss(), [6, 9])).toMatchObject({
      kind: 'unit',
      unit: { text: 'gave … up', tr: 'vazgeçmek' },
    });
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
        { text: 'the', tr: '(belirli tanımlık)' },
        { text: 'rain', tr: 'yağmur' },
        { text: 'she', tr: 'o' },
      ],
    });
    expect(lookupSelection(gloss(), [0, 1, 2, 3, 4])).toEqual({
      kind: 'loose',
      pieces: [
        { text: 'In spite of', tr: '-e rağmen' },
        { text: 'the', tr: '(belirli tanımlık)' },
        { text: 'rain', tr: 'yağmur' },
      ],
    });
    // A part of a unit together with a word outside it is not a unit either.
    expect(lookupSelection(gloss(), [2, 3])).toMatchObject({ kind: 'loose' });
  });

  it('prefers the tighter of two units around a word', () => {
    const nested = {
      words: [
        ['turns', 'a'],
        ['out', 'b'],
        ['to', 'c'],
        ['be', 'd'],
      ] as [string, string][],
      units: [
        { words: [0, 1, 2, 3], kind: 'fixed-phrase' as const, tr: 'wide' },
        { words: [0, 1], kind: 'phrasal-verb' as const, tr: 'tight' },
      ],
    };
    expect(lookupSelection(nested, [1])).toMatchObject({ unit: { tr: 'tight' } });
    expect(lookupSelection(nested, [0, 1, 2])).toMatchObject({
      kind: 'part',
      unit: { tr: 'wide' },
    });
  });

  it('returns null for nothing or for a position outside the sentence', () => {
    expect(lookupSelection(gloss(), [])).toBeNull();
    expect(lookupSelection(gloss(), [40])).toBeNull();
  });
});

describe('prepared meanings of saved entries', () => {
  const text: ReadingText = {
    id: 'sample',
    title: 'Sample',
    level: 'B1',
    status: 'draft',
    paragraphs: [[SENTENCE]],
    glossary: [[gloss()]],
    titleGloss: { words: [['Sample', 'örnek']] },
  };
  const entry = (spans: [number, number][], sourceTextId: string | null = 'sample') => ({
    sentence: SENTENCE,
    spans,
    sourceTextId,
    note: null,
  });

  it('accepts a text with a glossary and wants one for a reviewed text', () => {
    expect(validateText(text)).toEqual([]);
    expect(validateText({ ...text, status: 'reviewed', glossary: undefined })).toEqual([
      'a reviewed text needs a glossary',
    ]);
    expect(validateText({ ...text, paragraphs: [['Another sentence.']] })).not.toEqual([]);
    expect(validateText({ ...text, titleGloss: undefined })).toEqual([
      'title: explanation is missing',
    ]);
  });

  it('gives the meaning of a word and of a unit', () => {
    expect(preparedMeaning(entry([[16, 20]]), [text])).toBe('yağmur');
    expect(
      preparedMeaning(
        entry([
          [26, 30],
          [40, 42],
        ]),
        [text],
      ),
    ).toBe('vazgeçmek');
  });

  it('gives nothing for a part, for loose words or for another source', () => {
    expect(preparedMeaning(entry([[3, 11]]), [text])).toBeNull();
    expect(preparedMeaning(entry([[12, 20]]), [text])).toBeNull();
    expect(preparedMeaning(entry([[16, 20]], null), [text])).toBeNull();
    expect(preparedMeaning(entry([[16, 20]], 'other'), [text])).toBeNull();
  });

  it("puts the user's own note first", () => {
    expect(meaningOf({ ...entry([[16, 20]], null), note: 'kendi notum' })).toBe('kendi notum');
    expect(meaningOf({ ...entry([[16, 20]], null), note: '  ' })).toBeNull();
    expect(quizMeaning({ ...entry([[16, 20]], null), note: 'yağmur (rain)' })).toBe(
      'yağmur (rain)',
    );
  });

  it('does not give the answer away while the word is being asked', () => {
    expect(withoutAnswer('durdu, ayakta bekledi (stand)', 'She stood there.')).toBe(
      'durdu, ayakta bekledi',
    );
    expect(withoutAnswer('(telefonla) aramak', 'Call me.')).toBe('aramak');
    expect(withoutAnswer('(wake up: uyandırmak)', 'Wake him up.')).toBe('(… …: uyandırmak)');
    expect(withoutAnswer('(belirli tanımlık)', 'The end.')).toBe('(belirli tanımlık)');
  });
});
