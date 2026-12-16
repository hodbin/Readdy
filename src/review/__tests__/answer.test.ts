import { buildChoices, isTypedCorrect } from '../answer';

describe('isTypedCorrect', () => {
  it('ignores case, spacing and punctuation around the word', () => {
    expect(isTypedCorrect('  Week ', 'week')).toBe(true);
    expect(isTypedCorrect('week.', 'week')).toBe(true);
    expect(isTypedCorrect('weak', 'week')).toBe(false);
    expect(isTypedCorrect('', 'week')).toBe(false);
  });

  it('accepts a split phrase with or without the gap', () => {
    for (const typed of ['gave … up', 'gave ... up', 'gave up', 'Gave  Up']) {
      expect(isTypedCorrect(typed, 'gave … up')).toBe(true);
    }
    expect(isTypedCorrect('give up', 'gave … up')).toBe(false);
    expect(isTypedCorrect('gave', 'gave … up')).toBe(false);
  });

  it('treats typographic and plain apostrophes alike and keeps hyphens', () => {
    expect(isTypedCorrect("don't", 'don’t')).toBe(true);
    expect(isTypedCorrect('well-known', 'well-known')).toBe(true);
    expect(isTypedCorrect('well known', 'well-known')).toBe(false);
  });
});

describe('buildChoices', () => {
  const sequence = (values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };

  it('offers the right note among at most three others, without repeats', () => {
    const others = ['otobüs', 'Hafta', 'tamir', 'kahve', 'otobüs', 'yol', ''];
    const choices = buildChoices('hafta', others, sequence([0.1, 0.7, 0.4, 0.9]));
    expect(choices).toHaveLength(4);
    expect(choices).toContain('hafta');
    expect(new Set(choices).size).toBe(4);
    expect(choices).not.toContain('Hafta');
    expect(choices).not.toContain('');
  });

  it('does not always put the right note in the same place', () => {
    const others = ['a', 'b', 'c'];
    const positions = new Set(
      [0.05, 0.3, 0.55, 0.8, 0.99].map((r) => buildChoices('x', others, () => r)?.indexOf('x')),
    );
    expect(positions.size).toBeGreaterThan(1);
  });

  it('gives up when there are fewer than two other notes', () => {
    expect(buildChoices('hafta', ['otobüs'])).toBeNull();
    expect(buildChoices('hafta', ['otobüs', 'OTOBÜS', 'hafta'])).toBeNull();
    expect(buildChoices('hafta', ['otobüs', 'tamir'])).toHaveLength(3);
  });
});
