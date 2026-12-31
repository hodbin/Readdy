import { estimateAnalysis } from '../estimate';
import { splitLong } from '../book';
import { countWords, suggestTitle, toBlocks, toParagraphs } from '../plainText';

describe('toParagraphs', () => {
  it('takes every line as a paragraph when lines are long or nothing separates them', () => {
    expect(toParagraphs('First one. Second one.\nA new paragraph.')).toEqual([
      ['First one.', 'Second one.'],
      ['A new paragraph.'],
    ]);
    const long = `${'A long line goes on. '.repeat(8).trim()}\n\nShort.`;
    expect(toBlocks(long)).toHaveLength(3);
    expect(toParagraphs(long)).toHaveLength(2);
  });

  it('joins lines wrapped by hand and splits at empty lines', () => {
    const raw =
      'She walked to the har-\nbour in the rain.\r\nNobody was there.\r\n\r\nThe boat had gone.';
    expect(toParagraphs(raw)).toEqual([
      ['She walked to the harbour in the rain.', 'Nobody was there.'],
      ['The boat had gone.'],
    ]);
  });

  it('drops invisible marks and lines without words', () => {
    expect(toParagraphs('co\u00ADoperate now.\n***\n12\nThe end.')).toEqual([
      ['cooperate now.'],
      ['The end.'],
    ]);
  });

  it('gives nothing for empty input', () => {
    expect(toParagraphs('  \n\n ')).toEqual([]);
  });
});

describe('countWords and suggestTitle', () => {
  it('counts the words of all sentences', () => {
    expect(countWords([['One two three.', 'Four.'], ['Five six.']])).toBe(6);
  });

  it('suggests the first words as a title', () => {
    expect(suggestTitle([['A short one.']])).toBe('A short one');
    expect(suggestTitle([['The boat had gone before anyone reached the harbour.']])).toBe(
      'The boat had gone before anyone…',
    );
    expect(suggestTitle([])).toBe('');
  });
});

describe('estimateAnalysis', () => {
  const rates = {
    usdPer1000Words: 0.5,
    wordsPerRequest: 500,
    parallelRequests: 2,
    minutesPerRequest: 2.5,
  };

  it('rounds minutes up by rounds of parallel requests and money up to a cent', () => {
    expect(estimateAnalysis(400, rates)).toEqual({ minutes: 3, usd: 0.2 });
    expect(estimateAnalysis(1001, rates)).toEqual({ minutes: 5, usd: 0.51 });
    expect(estimateAnalysis(0, rates)).toEqual({ minutes: 0, usd: 0 });
  });
});

describe('splitLong', () => {
  const sentence = (n: number) => Array.from({ length: n }, () => 'word').join(' ') + '.';
  it('leaves a chapter within the limit as it is', () => {
    const book = { title: 'B', chapters: [{ title: 'One', paragraphs: [[sentence(50)]] }] };
    expect(splitLong(book, 100)).toBe(book);
  });

  it('cuts a longer chapter into parts of whole paragraphs, none over the limit', () => {
    const paragraphs = Array.from({ length: 25 }, () => [sentence(10)]);
    const { chapters } = splitLong(
      { title: 'B', chapters: [{ title: 'One', paragraphs, kinds: 'h' + 'p'.repeat(24) }] },
      100,
    );
    expect(chapters.map((one) => one.part)).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(chapters.flatMap((one) => one.paragraphs)).toEqual(paragraphs);
    for (const one of chapters) expect(countWords(one.paragraphs)).toBeLessThanOrEqual(100);
    expect(chapters[0].kinds?.[0]).toBe('h');
    expect(chapters[1].kinds).toBeUndefined();
  });

  it('cuts a single paragraph over the limit at its sentences and moves the figures along', () => {
    const figure = { page: 0, box: [0, 0, 1, 1] as [number, number, number, number], aspect: 1 };
    const { chapters } = splitLong(
      {
        title: '',
        chapters: [
          {
            title: '',
            paragraphs: [Array.from({ length: 30 }, () => sentence(10)), [sentence(10)]],
            figures: [{ ...figure, paragraph: 1 }],
          },
        ],
      },
      100,
    );
    expect(chapters.length).toBeGreaterThan(2);
    for (const one of chapters) expect(countWords(one.paragraphs)).toBeLessThanOrEqual(100);
    const last = chapters[chapters.length - 1];
    expect(last.figures).toEqual([{ ...figure, paragraph: last.paragraphs.length - 1 }]);
  });
});
