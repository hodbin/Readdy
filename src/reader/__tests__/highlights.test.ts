import {
  highlightAt,
  markedWords,
  planStroke,
  strokeAcross,
  strokeRuns,
  type Highlight,
} from '../highlights';

const one = (id: number, sentence: number, from: number, to: number, note: string | null = null) =>
  ({ id, paragraph: 2, sentence, from, to, color: 'yellow', note }) as Highlight;

describe('strokeRuns', () => {
  it('covers the words between the two ends, in either direction', () => {
    const runs = [{ sentence: 0, from: 2, to: 5 }];
    expect(strokeRuns({ sentence: 0, word: 2 }, { sentence: 0, word: 5 }, [8])).toEqual(runs);
    expect(strokeRuns({ sentence: 0, word: 5 }, { sentence: 0, word: 2 }, [8])).toEqual(runs);
  });

  it('runs over the sentences of a paragraph, one run each', () => {
    expect(strokeRuns({ sentence: 2, word: 1 }, { sentence: 0, word: 3 }, [5, 4, 6])).toEqual([
      { sentence: 0, from: 3, to: 4 },
      { sentence: 1, from: 0, to: 3 },
      { sentence: 2, from: 0, to: 1 },
    ]);
  });
});

describe('strokeAcross', () => {
  it('takes the paragraphs between the two ends whole', () => {
    const runs = strokeAcross(
      { paragraph: 3, sentence: 0, word: 1 },
      { paragraph: 1, sentence: 1, word: 2 },
      [[4], [3, 5], [6], [4, 2]],
    );
    expect(runs).toEqual([
      { paragraph: 1, sentence: 1, from: 2, to: 4 },
      { paragraph: 2, sentence: 0, from: 0, to: 5 },
      { paragraph: 3, sentence: 0, from: 0, to: 1 },
    ]);
  });
});

describe('planStroke', () => {
  it('takes in what the new run touches and keeps a note', () => {
    const existing = [one(1, 0, 0, 1), one(2, 0, 5, 6, 'why?'), one(3, 0, 9, 9), one(4, 1, 0, 3)];
    expect(planStroke(existing, 2, { sentence: 0, from: 2, to: 5 })).toEqual({
      remove: [1, 2],
      from: 0,
      to: 6,
      note: 'why?',
    });
  });

  it('leaves another paragraph alone', () => {
    expect(planStroke([one(1, 0, 0, 4)], 3, { sentence: 0, from: 1, to: 2 }).remove).toEqual([]);
  });
});

describe('markedWords', () => {
  it('lays the colours out like the text and finds the highlight of a word', () => {
    const all = [one(1, 0, 1, 2), { ...one(2, 1, 0, 0), color: 'pink' as const }];
    const marked = markedWords(all, [1, 1, 2]);
    expect(marked[0][0].size).toBe(0);
    expect([...marked[2][0]]).toEqual([
      [1, 'yellow'],
      [2, 'yellow'],
    ]);
    expect(marked[2][1].get(0)).toBe('pink');
    expect(highlightAt(all, 2, { sentence: 0, word: 2 })?.id).toBe(1);
    expect(highlightAt(all, 2, { sentence: 0, word: 3 })).toBeUndefined();
  });

  it('keeps the array of a paragraph whose marks did not change', () => {
    const before = markedWords([one(1, 0, 1, 2)], [1, 1, 2]);
    const after = markedWords(
      [one(1, 0, 1, 2), { ...one(2, 0, 0, 0), paragraph: 1 }],
      [1, 1, 2],
      before,
    );
    expect(after[2]).toBe(before[2]);
    expect(after[1]).not.toBe(before[1]);
  });
});
