import fs from 'fs';
import path from 'path';

import { LEXICON_ENTRIES, LEXICON_LEVELS, LEXICON_MEANINGS } from '../../../content/lexicon';
import {
  knownUnits,
  levelOf,
  peekByForm,
  respell,
  rootsOf,
  storeExamples,
  type Prepared,
} from '../lexicon';
import { examplesOf } from '../meaning';
import {
  lowestLevels,
  parseMeaningDraft,
  parseStoreDraft,
  STORE_LEVELS,
  validateStore,
} from '../store';

const DRAFT = `% a comment
allocate | verb | ayırmak, tahsis etmek | The council allocated more money to schools. | Belediye okullara daha çok para ayırdı.
carry out | phrasal-verb | yürütmek | The team carried the survey out in spring. | Ekip anketi ilkbaharda yürüttü.
`;

describe('parseStoreDraft', () => {
  it('reads words and units', () => {
    const { entries, problems } = parseStoreDraft(DRAFT);
    expect(problems).toEqual([]);
    expect(entries.map((entry) => `${entry.word}/${entry.kind}`)).toEqual([
      'allocate/verb',
      'carry out/phrasal-verb',
    ]);
    expect(entries[0].translation).toBe('Belediye okullara daha çok para ayırdı.');
  });

  it('names a line with a problem and leaves it out', () => {
    const { entries, problems } = parseStoreDraft(
      [
        'allocate | verb | ayırmak | They gave more money to schools. | Okullara para verdiler.',
        'Allocate | verb | ayırmak | They allocate money. | Para ayırırlar.',
        'carry out | verb | yürütmek | They carry out a plan. | Bir plan yürütürler.',
        'vivid | colour | canlı | A vivid dream. | Canlı bir rüya.',
        'vivid | adjective | canlı | A vivid dream.',
        'vivid | adjective | canlı | She had a vivid dream. | Canlı bir rüya gördü.',
      ].join('\n'),
    );
    expect(entries.map((entry) => entry.word)).toEqual(['vivid']);
    expect(problems).toHaveLength(5);
    expect(problems[0]).toContain('lacks "allocate"');
  });
});

describe('validateStore', () => {
  const entries = [
    { word: 'allocate', kind: 'verb', example: 'They allocate money to schools.' },
    { word: 'vivid', kind: 'adjective', example: 'She had a vivid dream.' },
  ];
  const meanings = {
    'allocate|verb': { meaning: 'ayırmak', example: 'Okullara para ayırırlar.' },
    'vivid|adjective': { meaning: 'canlı', example: 'Canlı bir rüya gördü.' },
  };

  it('accepts files that fit each other', () => {
    expect(validateStore(entries, meanings)).toEqual([]);
  });

  it('finds an entry without a meaning, a meaning without an entry, and a wrong order', () => {
    expect(validateStore(entries, { 'vivid|adjective': meanings['vivid|adjective'] })).toEqual([
      'allocate|verb: a part is empty',
    ]);
    expect(validateStore([entries[1]], meanings)).toEqual(['allocate|verb: no entry']);
    expect(validateStore([entries[1], entries[0]], meanings)).toEqual([
      'allocate|verb: out of order',
    ]);
  });

  it("holds for the app's own files", () => {
    for (const meaningsOf of Object.values(LEXICON_MEANINGS)) {
      expect(validateStore(LEXICON_ENTRIES, meaningsOf)).toEqual([]);
    }
  });
});

describe('the prepared entries in the store', () => {
  const draft = parseStoreDraft(DRAFT).entries;
  const prepared: Prepared = {
    entries: draft,
    meanings: Object.fromEntries(
      draft.map((entry) => [
        `${entry.word}|${entry.kind}`,
        { meaning: entry.meaning, example: entry.translation },
      ]),
    ),
  };

  it('explains a word no text holds, in an inflected form too', () => {
    expect(peekByForm('allocate', [], prepared)).toEqual([
      { word: 'allocate', meaning: 'ayırmak, tahsis etmek', base: null },
    ]);
    expect(peekByForm('allocated', [], prepared)[0]?.word).toBe('allocate');
    expect(peekByForm('allocating', [], prepared)[0]?.word).toBe('allocate');
    expect(peekByForm('Allocate’s', [], prepared)[0]?.related).toBeUndefined();
  });

  it('knows the other spelling as the same word', () => {
    const british: Prepared = {
      entries: [{ word: 'standardise', kind: 'verb', example: 'They standardise the sizes.' }],
      meanings: { 'standardise|verb': { meaning: 'standartlaştırmak', example: 'x' } },
    };
    expect(peekByForm('standardized', [], british)).toEqual([
      { word: 'standardise', meaning: 'standartlaştırmak', base: null },
    ]);
  });

  it('gives the word a word is built from, marked as related', () => {
    expect(peekByForm('allocation', [], prepared)).toEqual([
      { word: 'allocate', meaning: 'ayırmak, tahsis etmek', base: null, related: true },
    ]);
    expect(peekByForm('allocations', [], prepared)[0]?.related).toBe(true);
    // A prefix turns the meaning round: nothing is better than the wrong thing.
    expect(peekByForm('unallocated', [], prepared)).toEqual([]);
  });

  it('gives the parts of a hyphenated word', () => {
    const peeks = peekByForm('carry-allocate', [], {
      entries: [...prepared.entries, { word: 'carry', kind: 'verb', example: 'I carry a bag.' }],
      meanings: { ...prepared.meanings, 'carry|verb': { meaning: 'taşımak', example: 'x' } },
    });
    expect(peeks.map((peek) => `${peek.word}:${peek.related}`)).toEqual([
      'carry:true',
      'allocate:true',
    ]);
  });

  it('gives the example of a picked word with the place of the word in it', () => {
    const [example] = storeExamples('Allocated', prepared);
    expect(example.sentence).toBe('The council allocated more money to schools.');
    expect(example.sentence.slice(...example.spans[0])).toBe('allocated');
    expect(example.translation).toBe('Belediye okullara daha çok para ayırdı.');
    expect(storeExamples('unknown', prepared)).toEqual([]);
  });

  it('gives the example of a picked phrase, split or not', () => {
    const [example] = storeExamples('carried … out', prepared);
    expect(example.spans.map(([start, end]) => example.sentence.slice(start, end))).toEqual([
      'carried',
      'out',
    ]);
  });

  it("finds the word in nearly every example of the app's store", () => {
    const entries = LEXICON_ENTRIES as { word: string }[];
    const found = entries.filter((entry) => storeExamples(entry.word).length > 0);
    expect(found.length).toBeGreaterThan(entries.length * 0.97);
  });

  it('finds a prepared unit in a sentence', () => {
    const found = knownUnits(['they', 'carry', 'out', 'the', 'plan'], [], prepared);
    expect(found.map((unit) => unit.base)).toEqual(['carry out']);
  });
});

describe('rootsOf and respell', () => {
  it('offers the words a word may be built from', () => {
    expect(rootsOf('compression')).toContain('compress');
    expect(rootsOf('classification')).toContain('classify');
    expect(rootsOf('happily')).toContain('happy');
    expect(rootsOf('bigger')).toContain('big');
    expect(rootsOf('reduction')).toContain('reduce');
    expect(rootsOf('careless')).toEqual([]);
  });

  it('offers the British spelling', () => {
    expect(respell('color')).toContain('colour');
    expect(respell('analyzed')).toContain('analysed');
    expect(respell('traveling')).toContain('travelling');
  });
});

describe('levels', () => {
  it('keeps the lowest level of a word', () => {
    const lowest = lowestLevels({ 'record|noun': 'A2', 'record|verb': 'B1', 'odd|noun': 'X9' });
    expect(lowest.get('record')).toBe('A2');
    expect(lowest.has('odd')).toBe(false);
  });

  it("reads the app's table", () => {
    for (const [key, level] of Object.entries(LEXICON_LEVELS)) {
      expect(key).toMatch(/^[a-z][a-z.' -]*\|(noun|verb|adjective|adverb|function)$/);
      expect(STORE_LEVELS).toContain(level);
    }
    expect(levelOf('abandon')).toBe('B1');
    expect(levelOf('Abandon')).toBe('B1');
    expect(levelOf('zzz')).toBeUndefined();
  });
});

describe('a saved word without an explanation', () => {
  it("is asked in the store's sentence too, marked as loose", () => {
    const sentence = 'They allege that nobody warned them.';
    const examples = examplesOf({ sentence, spans: [[5, 11]], sourceTextId: 'own-1' });
    expect(examples).toHaveLength(1);
    expect(examples[0].loose).toBe(true);
    expect(examples[0].gloss).toBeNull();
    expect(examples[0].sentence.slice(...examples[0].spans[0])).toMatch(/^alleg/);
  });
});

describe('the meanings in other languages', () => {
  const root = path.join(__dirname, '../../../content/lexicon');
  const others = fs
    .readdirSync(root)
    .filter(
      (file) => /^[a-z]{2}(-[A-Z]{2})?\.json$/.test(file) && !['en.json', 'tr.json'].includes(file),
    );

  for (const file of others) {
    it(`${file} holds meanings of known entries only`, () => {
      const meanings: unknown = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      expect(validateStore(LEXICON_ENTRIES, meanings, true)).toEqual([]);
    });
  }

  it('reads a draft of meanings and names what is wrong', () => {
    const known = new Set(['allocate|verb', 'spa|noun']);
    const draft = parseMeaningDraft(
      [
        'allocate | verb | asignar, destinar | El ayuntamiento asignó más dinero.',
        'allocate | verb | asignar | Otra vez.',
        'allege | verb | alegar | Alegan que nadie les avisó.',
        'spa | noun | spa | Fuimos a un spa.',
        'allocate | verb | asignar',
      ].join('\n'),
      known,
    );
    expect(draft.meanings).toEqual([
      {
        key: 'allocate|verb',
        meaning: 'asignar, destinar',
        example: 'El ayuntamiento asignó más dinero.',
      },
      { key: 'spa|noun', meaning: 'spa', example: 'Fuimos a un spa.' },
    ]);
    expect(draft.problems).toHaveLength(3);
  });
});
