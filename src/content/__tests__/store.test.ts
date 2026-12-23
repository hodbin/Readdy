import { LEXICON_ENTRIES, LEXICON_MEANINGS } from '../../../content/lexicon';
import { knownUnits, peekByForm, type Prepared } from '../lexicon';
import { parseStoreDraft, validateStore } from '../store';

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
  });

  it('finds a prepared unit in a sentence', () => {
    const found = knownUnits(['they', 'carry', 'out', 'the', 'plan'], [], prepared);
    expect(found.map((unit) => unit.base)).toEqual(['carry out']);
  });
});
