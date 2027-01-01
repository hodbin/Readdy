import type { SentenceAnalysis, SentenceMeanings } from '../glossary';
import { knownUnits, lexiconSize, peekByForm, respell, stemsOf } from '../lexicon';
import { withExplanations, type ReadingText } from '../types';

type Line = [text: string, pos: SentenceAnalysis['words'][number][1], here: string, base?: string];

/** One explained sentence: its words, with lemma and meanings, and its units. */
function explained(
  translation: string,
  lines: [...Line, lemma?: string][],
  units: { words: number[]; base: string; meaning: string }[] = [],
): { analysis: SentenceAnalysis; meanings: SentenceMeanings } {
  return {
    analysis: {
      words: lines.map(([text, pos, , , lemma]) => (lemma ? [text, pos, lemma] : [text, pos])),
      units: units.map(({ words, base }) => ({ words, kind: 'phrasal-verb', base })),
    },
    meanings: {
      text: translation,
      words: lines.map(([, , here, base]) => (base ? [here, base] : [here])),
      units: units.map((unit) => unit.meaning),
    },
  };
}

function sample(): ReadingText {
  const sentences = [
    explained(
      'Salon insanlarla doluyor.',
      [
        ['The', 'function', '(belirli tanımlık)'],
        ['hall', 'noun', 'salon', 'salon', 'hall'],
        ['fills', 'verb', '(fills up with: -le dolar)', 'dolmak', 'fill'],
        ['up', 'function', '(fills up with: -le dolar)'],
        ['with', 'function', '(fills up with: -le dolar)'],
        ['people', 'noun', 'insanlar', 'insanlar', 'people'],
      ],
      [{ words: [2, 3, 4], base: 'fill up with', meaning: '-le dolmak' }],
    ),
    explained('Bardağı doldurdu ve kaynakları ayırdı.', [
      ['She', 'function', 'o'],
      ['filled', 'verb', 'doldurdu', 'doldurmak', 'fill'],
      ['the', 'function', '(belirli tanımlık)'],
      ['glass', 'noun', 'bardak', 'bardak', 'glass'],
      ['and', 'function', 've'],
      ['allocated', 'verb', 'ayırdı', 'ayırmak', 'allocate'],
      ['the', 'function', '(belirli tanımlık)'],
      ['resources', 'noun', 'kaynaklar', 'kaynak', 'resource'],
    ]),
    explained('Bardağı yine doldurdu.', [
      ['He', 'function', 'o'],
      ['filled', 'verb', 'doldurdu', 'doldurmak', 'fill'],
      ['it', 'function', 'onu'],
      ['again', 'adverb', 'yine', 'yine', 'again'],
    ]),
  ];
  const text = {
    id: 'sample',
    title: 'Sample',
    level: 'B1',
    status: 'draft',
    genre: 'story',
    paragraphs: [
      [
        'The hall fills up with people.',
        'She filled the glass and allocated the resources.',
        'He filled it again.',
      ],
    ],
    analysis: {
      title: { words: [['Sample', 'noun', 'sample']] },
      paragraphs: [sentences.map((one) => one.analysis)],
    },
  } as ReadingText;
  return withExplanations(text, {
    id: 'sample',
    language: 'tr',
    title: { text: 'Örnek', words: [['örnek', 'örnek']] },
    paragraphs: [sentences.map((one) => one.meanings)],
  });
}

describe('the word store', () => {
  const texts = [sample()];

  it('puts the meaning met most often first', () => {
    expect(peekByForm('filled', texts)).toMatchObject([
      { word: 'fill', meaning: 'doldurmak', base: null },
    ]);
    // Never seen as written: "fill" is known as a dictionary form.
    expect(peekByForm('filling', texts).map((peek) => peek.meaning)).toEqual([
      'doldurmak',
      'dolmak',
    ]);
  });

  it('knows a form it never saw by its dictionary form', () => {
    expect(peekByForm('allocates', texts)).toEqual([
      { word: 'allocate', meaning: 'ayırmak', base: null },
    ]);
    expect(peekByForm('allocating', texts)[0]?.word).toBe('allocate');
    expect(peekByForm('resource', texts)[0]?.meaning).toBe('kaynak');
    expect(peekByForm('umbrella', texts)).toEqual([]);
  });

  it('offers only stems long enough to be words', () => {
    expect(stemsOf('stopped')).toEqual(['stopp', 'stoppe', 'stop']);
    expect(stemsOf('studies')).toContain('study');
    expect(stemsOf('is')).toEqual([]);
    expect(stemsOf('arose')).toContain('arise');
    expect(stemsOf('undergone')).toContain('undergo');
    expect(stemsOf('wolves')).toContain('wolf');
    expect(stemsOf('policemen')).toContain('policeman');
    expect(peekByForm('dwelt')[0]?.related).toBeFalsy();
  });

  it('knows the plurals science keeps from Latin and Greek', () => {
    expect(stemsOf('spectra')).toContain('spectrum');
    expect(stemsOf('criteria')).toContain('criterion');
    expect(stemsOf('nuclei')).toContain('nucleus');
    expect(stemsOf('larvae')).toContain('larva');
    expect(stemsOf('matrices')).toContain('matrix');
    expect(stemsOf('indices')).toContain('index');
    expect(stemsOf('hypotheses')).toContain('hypothesis');
    expect(stemsOf('genera')).toContain('genus');
    expect(stemsOf('corpora')).toContain('corpus');
  });

  it('tries the other spelling of medical and chemical words', () => {
    expect(respell('ischemic')).toContain('ischaemic');
    expect(respell('anesthesia')).toContain('anaesthesia');
    expect(respell('hemoglobin')).toContain('haemoglobin');
    expect(respell('pediatric')).toContain('paediatric');
    expect(respell('edema')).toContain('oedema');
    expect(respell('diarrhea')).toContain('diarrhoea');
    expect(respell('sulfate')).toContain('sulphate');
    expect(respell('sulphide')).toContain('sulfide');
    expect(respell('aluminum')).toContain('aluminium');
    expect(respell('favorable')).toContain('favourable');
    expect(respell('decolorization')).toContain('decolourisation');
    expect(respell('table')).toEqual([]);
  });

  it('finds a unit in another sentence, inflected too', () => {
    const words = ['The', 'streets', 'filled', 'up', 'with', 'water'];
    expect(knownUnits(words, texts)).toEqual([
      { words: [2, 3, 4], kind: 'phrasal-verb', base: 'fill up with', meaning: '-le dolmak' },
    ]);
    expect(knownUnits(['He', 'filled', 'it', 'up'], texts)).toEqual([]);
  });

  it('holds the meanings of the app’s texts', () => {
    const size = lexiconSize();
    expect(size.words).toBeGreaterThan(3000);
    expect(size.units).toBeGreaterThan(1500);
  });
});
