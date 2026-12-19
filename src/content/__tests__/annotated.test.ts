import { buildAnnotatedText, readAnnotatedText } from '../annotated';

const TITLE = 'A short walk';
const PARAGRAPHS = [['She gave it up.'], ['Nobody asked.']];
const DRAFT = `
## title
= Kısa bir yürüyüş
A | function | bir
short | adjective | kısa | short: kısa
walk | noun | yürüyüş | walk: yürüyüş

## 0.0
= Onu bıraktı.
She | function | o (kadın)
gave | verb | (gave up: bıraktı) | give: vermek
it | function | onu
up | function | (gave up: bıraktı)
+ phrasal-verb | gave … up | give up | bırakmak

## 1.0
= Kimse sormadı.
Nobody | function | hiç kimse
asked | verb | sormadı | ask: sormak
`;

describe('annotated own text', () => {
  const built = buildAnnotatedText(TITLE, PARAGRAPHS, DRAFT, 'tr');

  it('is built from a draft and read back', () => {
    expect(built.problems).toEqual([]);
    const read = readAnnotatedText(built.json, 'tr');
    if (!read.ok) throw new Error(read.problem);
    expect(read.text.title).toBe(TITLE);
    expect(read.text.paragraphs).toEqual(PARAGRAPHS);
    expect(read.text.explanations.analysis.paragraphs[0][0].units?.[0].base).toBe('give up');
    expect(read.text.explanations.paragraphs[1][0].text).toBe('Kimse sormadı.');
  });

  it('reports a sentence without an explanation', () => {
    const short = buildAnnotatedText(TITLE, [...PARAGRAPHS, ['One more.']], DRAFT, 'tr');
    expect(short.problems.join('\n')).toContain('2.0: missing');
  });

  it('refuses other files, versions and languages', () => {
    expect(readAnnotatedText('not json', 'tr')).toEqual({ ok: false, problem: 'invalid' });
    expect(readAnnotatedText('{"title":"x"}', 'tr')).toEqual({ ok: false, problem: 'invalid' });
    const file = JSON.parse(built.json);
    expect(readAnnotatedText(JSON.stringify({ ...file, version: 2 }), 'tr')).toEqual({
      ok: false,
      problem: 'version',
    });
    expect(readAnnotatedText(built.json, 'es')).toEqual({ ok: false, problem: 'language' });
  });

  it('takes a sentence without its translation', () => {
    const file = JSON.parse(built.json);
    file.explanations.paragraphs[0][0].text = '';
    expect(readAnnotatedText(JSON.stringify(file), 'tr').ok).toBe(true);
  });

  it('refuses explanations that do not fit the sentences', () => {
    const file = JSON.parse(built.json);
    file.paragraphs[1][0] = 'Nobody asked why.';
    expect(readAnnotatedText(JSON.stringify(file), 'tr')).toEqual({
      ok: false,
      problem: 'invalid',
    });
    const other = JSON.parse(built.json);
    other.explanations.paragraphs[0][0].words.pop();
    expect(readAnnotatedText(JSON.stringify(other), 'tr')).toEqual({
      ok: false,
      problem: 'invalid',
    });
  });
});
