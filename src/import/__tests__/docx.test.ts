import { strToU8, zipSync } from 'fflate';

import { readDocx } from '../docx';

const p = (text: string, style = '') =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${text}</w:p>`;
const r = (text: string) =>
  `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;

const docx = (body: string, extra: Record<string, string> = {}) =>
  zipSync(
    Object.fromEntries(
      Object.entries({
        '[Content_Types].xml': '<Types/>',
        'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}<w:sectPr/></w:body></w:document>`,
        ...extra,
      }).map(([name, text]) => [name, strToU8(text)]),
    ),
  );

describe('readDocx', () => {
  it('reads paragraphs, joining runs and leaving deleted text out', () => {
    const body =
      p(r('The Long Road'), 'Title') +
      p(
        `${r('She said &quot;no&quot; &amp; ')}${r('left.')}<w:del><w:r><w:delText>Gone.</w:delText></w:r></w:del>${r(' Nobody')}<w:r><w:tab/></w:r>${r('asked.')}`,
      ) +
      p('') +
      `<w:tbl><w:tr><w:tc>${p(r('In a table.'))}</w:tc></w:tr></w:tbl>`;
    expect(readDocx(docx(body))).toEqual({
      ok: true,
      book: {
        title: 'The Long Road',
        chapters: [
          {
            title: '',
            paragraphs: [
              ['The Long Road'],
              ['She said "no" & left.', 'Nobody asked.'],
              ['In a table.'],
            ],
          },
        ],
      },
    });
  });

  it('offers a document with several top headings part by part', () => {
    const body =
      p(r('Before the first heading.')) +
      p(r('One'), 'Heading1') +
      p(r('First part.')) +
      p(r('A smaller heading'), 'Heading2') +
      p(r('Still the first part.')) +
      p(r('Two'), 'Balk1') +
      p(r('Second part.'));
    const result = readDocx(
      docx(body, {
        'docProps/core.xml':
          '<cp:coreProperties><dc:title>My  Notes</dc:title></cp:coreProperties>',
      }),
    );
    expect(result.ok && result.book.title).toBe('My Notes');
    expect(
      result.ok &&
        result.book.chapters.map((chapter) => [chapter.title, chapter.paragraphs.length]),
    ).toEqual([
      ['', 1],
      ['One', 4],
      ['Two', 2],
    ]);
  });

  it('reports a file that is not a Word document', () => {
    expect(readDocx(strToU8('plain text'))).toEqual({ ok: false, problem: 'invalid' });
    expect(readDocx(zipSync({ 'a.txt': strToU8('hello') }))).toEqual({
      ok: false,
      problem: 'invalid',
    });
    expect(readDocx(docx(p('')))).toEqual({ ok: false, problem: 'invalid' });
  });
});
