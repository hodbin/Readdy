import { suggestSources } from '../suggest';

const names = ['The Repair Café', 'My Book', 'The Last Bus Home', 'Repairs at Home', 'my book'];

describe('suggestSources', () => {
  it('offers the first candidates when nothing is typed, without duplicates', () => {
    expect(suggestSources('', names, 3)).toEqual([
      'The Repair Café',
      'my book',
      'The Last Bus Home',
    ]);
  });

  it('puts names starting with the typed text before names containing it', () => {
    expect(suggestSources('rep', names)).toEqual(['Repairs at Home', 'The Repair Café']);
  });

  it('ignores case and surrounding spaces', () => {
    expect(suggestSources('  THE l', names)).toEqual(['The Last Bus Home']);
  });

  it('leaves out an exact match and returns nothing when no name fits', () => {
    expect(suggestSources('the last bus home', names)).toEqual([]);
    expect(suggestSources('xyz', names)).toEqual([]);
  });

  it('respects the limit', () => {
    expect(suggestSources('e', names, 2)).toHaveLength(2);
  });
});
