import { estimateAnalysis } from '../estimate';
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
