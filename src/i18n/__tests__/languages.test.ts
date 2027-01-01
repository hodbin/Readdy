import en from '../en.json';
import i18n from '../index';
import tr from '../tr.json';

// The kept choice lives in the phone's key-value store.
jest.mock('@/db/languageStore', () => ({
  getInterfaceChoice: () => 'native',
  keepInterfaceChoice: () => undefined,
}));

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`),
  );
}

const placeholders = (text: string) => (text.match(/{{\s*[\w.]+\s*}}/g) ?? []).sort();

describe('the interface in English', () => {
  const turkish = flatten(tr as unknown as Tree);
  const english = new Map(flatten(en as unknown as Tree));

  it('has every string of the Turkish interface and no other', () => {
    expect([...english.keys()].sort()).toEqual(turkish.map(([key]) => key).sort());
  });

  it('keeps the placeholders of every string', () => {
    const differing = turkish
      .filter(
        ([key, value]) =>
          placeholders(value).join() !== placeholders(english.get(key) ?? '').join(),
      )
      .map(([key]) => key);
    expect(differing).toEqual([]);
  });

  it('leaves no string empty', () => {
    expect([...english].filter(([, value]) => value.trim() === '').map(([key]) => key)).toEqual([]);
  });
});

describe('English endings after a number', () => {
  it('are singular for one and plural otherwise', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('texts.chapters', { n: 1 })).toBe('1 chapter');
    expect(i18n.t('texts.chapters', { n: 12 })).toBe('12 chapters');
    expect(i18n.t('words.total', { n: 1 })).toBe('1 entry');
    expect(i18n.t('words.total', { n: 3 })).toBe('3 entries');
    await i18n.changeLanguage('tr');
  });
});
