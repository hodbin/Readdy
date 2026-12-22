import { parseDraft, resolveDraft } from '../draft';
import {
  parseExamples,
  surfaceOf,
  validateExampleMeanings,
  validateExamples,
  type ExampleSet,
} from '../examples';
import { exampleTargets, splitGloss } from '../glossary';
import { examplesOf } from '../meaning';
import { validateText, withExplanations, type ReadingText } from '../types';

const SENTENCE = 'She did not want to wake him up.';
const parsed = parseDraft(`## 0.0
= Onu uyandırmak istemedi.
She | function | o
did | function | (did not want: istemedi)
not | function | değil
want | verb | istemek | want: istemek
to | function | (mastar eki: -mek)
wake | verb | uyandırmak | wake: uyandırmak
him | function | onu
up | function | (wake up: uyandırmak)
+ phrasal-verb | wake … up | wake up | uyandırmak`);
const { analysis, meanings } = splitGloss(
  resolveDraft(SENTENCE, parsed.sentences.get('0.0')!).gloss,
);

const DRAFT = `% a comment
## 0.0 | wake … up
> Please don't [wake] the baby [up].
= Lütfen bebeği uyandırma.
> The noise [woke] me [up] at five.
= Gürültü beni beşte uyandırdı.`;

describe('example drafts', () => {
  it('are read with the marked words as spans', () => {
    const { sets, problems } = parseExamples(DRAFT);
    expect(problems).toEqual([]);
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ key: '0.0', phrase: 'wake … up' });
    const [first, second] = sets[0].sentences;
    expect(first.text).toBe("Please don't wake the baby up.");
    expect(surfaceOf(first.text, first.spans)).toBe('wake … up');
    expect(surfaceOf(second.text, second.spans)).toBe('woke … up');
    expect(second.translation).toBe('Gürültü beni beşte uyandırdı.');
  });

  it('report what cannot be read', () => {
    const { problems } = parseExamples('> stray\n## 0.0\n> no marks here\n= a\n= b\nnonsense');
    expect(problems).toEqual([
      'line 1: text before the first heading',
      'line 2: a heading is "## sentence key | words"',
      'line 3: no [marked] words',
      'line 5: a translation without its example',
      'line 6: lines start with "##", ">" or "="',
    ]);
  });
});

describe('a text with examples', () => {
  const drafted = parseExamples(DRAFT).sets[0];
  const set: ExampleSet = {
    at: [0, 0],
    words: [5, 7],
    sentences: drafted.sentences.map(({ text, spans }) => ({ text, spans })),
  };
  const title = { words: [['Sample', 'noun', 'sample']] as [string, 'noun', string][] };
  const file: ReadingText = {
    id: 'sample',
    title: 'Sample',
    level: 'B1',
    status: 'draft',
    genre: 'story',
    paragraphs: [[SENTENCE]],
    analysis: { title, paragraphs: [[analysis]] },
    examples: [set],
  };
  const text = withExplanations(file, {
    id: 'sample',
    language: 'tr',
    title: { text: 'Örnek', words: [['örnek', 'örnek']] },
    paragraphs: [[meanings]],
    examples: [drafted.sentences.map((sentence) => sentence.translation)],
  });

  it('is checked', () => {
    expect(validateText(file)).toEqual([]);
    expect(validateExampleMeanings([set], text.exampleMeanings)).toEqual([]);
    expect(validateExampleMeanings([set], [['one']])).toEqual(['examples 0: needs 2 translations']);
    const bad = [
      { ...set, at: [3, 0] },
      { ...set, words: [0] },
      { ...set, words: [3], sentences: [{ text: SENTENCE, spans: [[0, 3]] }] },
      { ...set, words: [3], sentences: [{ text: 'I want tea.', spans: [[2, 40]] }] },
      { ...set, words: [3], sentences: [] },
    ];
    expect(validateExamples([[SENTENCE]], file.analysis!, bad)).toEqual([
      'examples 0: does not name a sentence of the text',
      'examples 1: is neither a content word nor a unit of its sentence',
      'examples 2.0: needs a sentence of its own',
      'examples 3: given twice',
      'examples 3.0: the marked words are not inside the sentence',
      'examples 4: given twice',
      'examples 4: has no sentences',
    ]);
  });

  it('gives a saved unit its examples, and nothing to other selections', () => {
    const entry = (spans: [number, number][]) => ({
      sentence: SENTENCE,
      spans,
      sourceTextId: 'sample',
    });
    const found = examplesOf(
      entry([
        [20, 24],
        [29, 31],
      ]),
      [text],
    );
    expect(found.map((example) => example.translation)).toEqual([
      'Lütfen bebeği uyandırma.',
      'Gürültü beni beşte uyandırdı.',
    ]);
    expect(examplesOf(entry([[20, 24]]), [text])).toEqual([]);
    expect(examplesOf({ ...entry([[20, 24]]), sourceTextId: null }, [text])).toEqual([]);
  });

  it('explains the words of an example once it has an analysis', () => {
    const example = "Please don't wake the baby up.";
    const explained = splitGloss(
      resolveDraft(
        example,
        parseDraft(`## e0.0
= Lütfen bebeği uyandırma.
Please | adverb | lütfen | please: lütfen
don't | function | (olumsuz emir: -me)
wake | verb | uyandır | wake: uyandırmak
the | function | (belirli tanımlık)
baby | noun | bebeği | baby: bebek
up | function | (wake up: uyandırmak)
+ phrasal-verb | wake … up | wake up | uyandırmak`).sentences.get('e0.0')!,
      ).gloss,
    );
    const analysed: ExampleSet = {
      ...set,
      sentences: [{ ...set.sentences[0], analysis: explained.analysis }, set.sentences[1]],
    };
    const translations = [[explained.meanings, 'Gürültü beni beşte uyandırdı.']];
    expect(validateExamples([[SENTENCE]], file.analysis!, [analysed])).toEqual([]);
    expect(validateExampleMeanings([analysed], translations)).toEqual([]);
    // Word meanings need an analysis to stand on, and must fit it.
    expect(validateExampleMeanings([set], translations)).toEqual([
      'examples 0.0: has word meanings but the sentence has no analysis',
    ]);
    expect(
      validateExampleMeanings([analysed], [[{ ...explained.meanings, words: [] }, 'x']]),
    ).not.toEqual([]);
    const broken = { ...analysed.sentences[0], analysis: { words: [] } };
    expect(
      validateExamples([[SENTENCE]], file.analysis!, [{ ...analysed, sentences: [broken] }]),
    ).not.toEqual([]);

    const joined = withExplanations(
      { ...file, examples: [analysed] },
      {
        id: 'sample',
        language: 'tr',
        title: { text: 'Örnek', words: [['örnek', 'örnek']] },
        paragraphs: [[meanings]],
        examples: translations,
      },
    );
    const [first, second] = examplesOf(
      {
        sentence: SENTENCE,
        spans: [
          [20, 24],
          [29, 31],
        ],
        sourceTextId: 'sample',
      },
      [joined],
    );
    expect(first.translation).toBe('Lütfen bebeği uyandırma.');
    expect(first.gloss?.words[4]).toMatchObject({ text: 'baby', lemma: 'baby', meaning: 'bebeği' });
    expect(second.gloss).toBeNull();
  });

  it('lists what examples can be written for: units and content words, once each', () => {
    expect(exampleTargets(file.analysis!)).toEqual([
      { key: '0.0', phrase: 'wake … up', kind: 'phrasal-verb', base: 'wake up' },
      { key: '0.0', phrase: 'want', kind: 'verb', base: 'want' },
      { key: '0.0', phrase: 'wake', kind: 'verb', base: 'wake' },
    ]);
  });
});
