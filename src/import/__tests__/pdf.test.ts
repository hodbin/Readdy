import { strFromU8, strToU8, zlibSync } from 'fflate';

import { pagesToBook } from '../book';
import { parseToUnicode, readPdf, tidyPages } from '../pdf';
import { glyphToText, MAC_ROMAN, STANDARD, WIN_ANSI } from '../pdfEncodings';

/** Bytes of a string that has one character per byte. */
const bytesOf = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const binary = (data: Uint8Array) => strFromU8(data, true);

const stream = (dict: string, data: string) =>
  `<< ${dict} /Length ${data.length} >>\nstream\n${data}\nendstream`;
const packed = (dict: string, data: string) =>
  stream(`${dict} /Filter /FlateDecode`, binary(zlibSync(strToU8(data, true))));

function pdf(objects: Record<number, string>, trailer = '/Root 1 0 R'): Uint8Array {
  const body = Object.entries(objects)
    .map(([num, text]) => `${num} 0 obj\n${text}\nendobj\n`)
    .join('');
  return bytesOf(`%PDF-1.5\n${body}trailer\n<< ${trailer} >>\n%%EOF\n`);
}

const page = (contents: string, fonts: string) =>
  `<< /Type /Page /Parent 2 0 R /Resources << /Font << ${fonts} >> >> /Contents ${contents} >>`;
const HELVETICA =
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';

describe('readPdf', () => {
  it('rebuilds lines, word spaces and paragraphs from positioned text', () => {
    const content = [
      'BT /F1 12 Tf 72 700 Td',
      '[(The har) -20 (bour) -300 (was)] TJ',
      '0 -14 Td (empty when we ar-) Tj',
      '0 -14 Td (rived. It isn\\222t far.) Tj',
      '0 -40 Td (A new paragraph \\(the last\\).) Tj',
      'ET',
    ].join('\n');
    const result = readPdf(
      pdf({
        1: '<< /Type /Catalog /Pages 2 0 R >>',
        2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        3: page('4 0 R', '/F1 5 0 R'),
        4: stream('', content),
        5: HELVETICA,
      }),
    );
    expect(result).toEqual({
      ok: true,
      pages: [
        ['The harbour was\nempty when we ar-\nrived. It isn’t far.', 'A new paragraph (the last).'],
      ],
    });
    expect(result.ok && pagesToBook(result.pages).chapters[0].paragraphs).toEqual([
      ['The harbour was empty when we arrived.', 'It isn’t far.'],
      ['A new paragraph (the last).'],
    ]);
  });

  it('reads compressed content, packed objects and a font with its own character table', () => {
    const cmap = [
      'begincodespacerange <0000> <FFFF> endcodespacerange',
      '2 beginbfchar <0001> <0053> <0002> <00660069> endbfchar',
      '1 beginbfrange <0010> <0012> <0061> endbfrange',
    ].join('\n');
    // Objects 5 (the font) and 7 (its descendant) live inside object stream 8.
    const inner = [
      '<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [7 0 R] /ToUnicode 6 0 R >>',
      '<< /Type /Font /Subtype /CIDFontType2 /DW 500 /W [1 [600 550]] >>',
    ];
    const header = `5 0 7 ${inner[0].length + 1} `;
    // "S" "fi" "a" "b" "c", then a move to the right: a second word on the line.
    const result = readPdf(
      pdf({
        1: '<< /Type /Catalog /Pages 2 0 R >>',
        2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        3: page('[4 0 R]', '/F1 5 0 R'),
        4: packed(
          '',
          'BT /F1 10 Tf 1 0 0 1 50 500 Tm <00010002001000110012> Tj 40 0 Td <0010001100120010001100120010> Tj -40 -12 Td <001000110012001000110012001000110012> Tj ET',
        ),
        6: packed('', cmap),
        8: packed(`/Type /ObjStm /N 2 /First ${header.length}`, `${header}${inner.join('\n')}`),
      }),
    );
    expect(result).toEqual({ ok: true, pages: [['Sfiabc abcabca\nabcabcabc']] });
  });

  it('refuses a protected file, a file without text and a file that is not a PDF', () => {
    const objects = {
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      3: page('4 0 R', '/F1 5 0 R'),
      4: stream('', 'q 100 0 0 100 0 0 cm /Im1 Do Q'),
      5: HELVETICA,
    };
    expect(readPdf(pdf(objects, '/Root 1 0 R /Encrypt 9 0 R'))).toEqual({
      ok: false,
      problem: 'encrypted',
    });
    expect(readPdf(pdf(objects))).toEqual({ ok: false, problem: 'noText' });
    expect(readPdf(bytesOf('PK\u0003\u0004 not a pdf'))).toEqual({ ok: false, problem: 'invalid' });
    expect(readPdf(bytesOf('%PDF-1.4\nnothing else'))).toEqual({ ok: false, problem: 'invalid' });
  });
});

describe('tidyPages', () => {
  it('drops running titles and page numbers and joins a paragraph over a page break', () => {
    const pages = [
      ['My Book', 'The boat left the harbour and', '1'],
      ['My Book', 'sailed north.', 'Nobody waved.', 'Page 2 of 3'],
      ['My Book', 'The end.', 'Page 3 of 3'],
    ];
    expect(tidyPages(pages)).toEqual([
      ['The boat left the harbour and\nsailed north.'],
      ['Nobody waved.', 'Page 2 of 3'],
      ['The end.', 'Page 3 of 3'],
    ]);
    const longer = [...pages, ['My Book', 'More.', 'Page 4 of 4']];
    expect(tidyPages(longer)[3]).toEqual(['More.']);
  });
});

describe('pagesToBook', () => {
  it('keeps a short file whole and cuts a long one into parts of whole pages', () => {
    const sentence = `${'word '.repeat(999)}end.`;
    expect(pagesToBook([[sentence], [], [sentence]]).chapters).toMatchObject([{ pages: [1, 3] }]);
    const long = pagesToBook(Array.from({ length: 30 }, () => [sentence]));
    expect(long.chapters.map((chapter) => chapter.pages)).toEqual([
      [1, 8],
      [9, 16],
      [17, 24],
      [25, 30],
    ]);
  });
});

describe('fonts', () => {
  it('reads character tables with ranges and lists', () => {
    const { map, codeBytes } = parseToUnicode(
      '1 beginbfrange <41> <43> [<0061> <0062> <00660066>] endbfrange 1 beginbfchar <20> <0020> endbfchar',
    );
    expect(codeBytes).toBe(1);
    expect([0x41, 0x42, 0x43, 0x20].map((code) => map.get(code))).toEqual(['a', 'b', 'ff', ' ']);
  });

  it('knows the built-in code tables and glyph names', () => {
    expect([WIN_ANSI, MAC_ROMAN, STANDARD].map((table) => table.length)).toEqual([256, 256, 256]);
    expect(WIN_ANSI[0x92]).toBe('’');
    expect(MAC_ROMAN[0xd5]).toBe('’');
    expect(MAC_ROMAN[0x8e]).toBe('é');
    expect(STANDARD[0xae]).toBe('ﬁ');
    expect(
      ['eacute', 'Ccedilla', 'quotedblleft', 'fi', 'uni20AC', 'f_f_i', 'a.sc', 'B'].map(
        glyphToText,
      ),
    ).toEqual(['é', 'Ç', '“', 'fi', '€', 'ffi', 'a', 'B']);
    expect(glyphToText('g123')).toBeNull();
  });
});
