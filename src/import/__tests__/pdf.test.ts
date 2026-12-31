import { strFromU8, strToU8, zlibSync } from 'fflate';

import { pagesToBook } from '../book';
import { figureBlock, parseFigureBlock, parseToUnicode, readPdf, tidyPages, toLines } from '../pdf';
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

describe('toLines', () => {
  /** Runs of one line: each word at `size`, `gap` apart. */
  const words = (texts: string[], gap: number, x = 40, y = 500, size = 10) =>
    texts.map((text) => {
      const run = { text, x, y, endX: x + text.length * 5, size };
      x = run.endX + gap;
      return run;
    });

  it('finds the narrow spaces of a line set tight', () => {
    const tight = words(
      ['candidate', 'characters', 'in', 'the', 'screen', 'are', 'localized'],
      1.5,
    );
    expect(toLines(tight)[0].text).toBe('candidate characters in the screen are localized');
    // Pieces of words that only just do not touch stay together.
    const pieces = words(['inf', 'ormation', 'a', 'nd'], 0.3);
    expect(toLines(pieces)[0].text).toBe('informationand');
    // Letters spread out one by one are one word.
    expect(toLines(words([...'CONTENTS'], 1.2))[0].text).toBe('CONTENTS');
  });

  it('joins a drop capital to its word and starts the line after it', () => {
    const cap = { text: 'T', x: 300, y: 576, endX: 320, size: 30 };
    const lines = toLines([
      cap,
      ...words(['HE', 'cockpit', 'of', 'modern', 'airplanes'], 3.3, 323, 590),
      ...words(['screens', 'displaying', 'information'], 3.3, 323, 578),
    ]);
    expect(lines.map((line) => line.text)).toEqual([
      'THE cockpit of modern airplanes',
      'screens displaying information',
    ]);
    expect(lines.map((line) => [line.x, line.size])).toEqual([
      [323, 10],
      [323, 10],
    ]);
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

describe('tidyPages over asides', () => {
  const licence = `Authorized licensed use limited to: ${'SOME UNIVERSITY LIBRARY '.repeat(4)}Restrictions apply.`;
  const half = 'Finally, the complexity constraints of such applications make the design of';

  it('drops a long line that repeats and joins a paragraph past a footnote and a caption', () => {
    const pages = [
      ['Title', half, '© 2019 Somebody. Personal use is permitted.', licence],
      ['Fig. 1. Example of screens.', 'any scheme particularly challenging.', 'Next.', licence],
      ['The end.', licence],
    ];
    expect(tidyPages(pages)).toEqual([
      [
        'Title',
        `${half}\nany scheme particularly challenging.`,
        '© 2019 Somebody. Personal use is permitted.',
      ],
      ['Fig. 1. Example of screens.', 'Next.'],
      ['The end.'],
    ]);
  });

  it('does not join a short heading to a later page', () => {
    const pages = [
      ['Contents', 'A note.'],
      ['Fig. 2. A map.', 'and so on.'],
    ];
    expect(tidyPages(pages)).toEqual(pages);
  });
});

describe('figures and tables', () => {
  const read = (content: string) =>
    readPdf(
      pdf({
        1: '<< /Type /Catalog /Pages 2 0 R >>',
        2: '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 600 800] >>',
        3: page('4 0 R', '/F1 5 0 R'),
        4: stream('', content),
        5: HELVETICA,
      }),
    );

  it('takes a drawing with its labels out of the text and puts it before its caption', () => {
    const result = read(
      [
        'BT /F1 12 Tf 72 740 Td (The text before the figure runs here.) Tj ET',
        // A frame with a line in it, and a label inside the frame.
        '100 500 300 200 re S',
        '120 520 m 380 680 l S',
        'BT /F1 8 Tf 130 600 Td (speed) Tj ET',
        'BT /F1 10 Tf 100 480 Td (Fig. 1. Speed over time.) Tj ET',
        'BT /F1 12 Tf 72 420 Td (The text after the figure goes on.) Tj ET',
      ].join('\n'),
    );
    if (!result.ok) throw new Error(result.problem);
    const [before, figure, caption, after] = result.pages[0];
    expect([before, caption, after]).toEqual([
      'The text before the figure runs here.',
      'Fig. 1. Speed over time.',
      'The text after the figure goes on.',
    ]);
    const found = parseFigureBlock(figure);
    expect(found?.page).toBe(0);
    // The frame, a little wider: from 100 to 400 across, from 500 to 700 up a page of 600 by 800.
    const [left, top, right, bottom] = found?.box ?? [];
    expect(left).toBeCloseTo(97 / 600, 2);
    expect(right).toBeCloseTo(403 / 600, 2);
    expect(top).toBeCloseTo(97 / 800, 2);
    expect(bottom).toBeCloseTo(303 / 800, 2);
    expect(found?.aspect).toBeCloseTo(306 / 206, 1);
  });

  it('finds a table below its caption and leaves a drawing without a caption alone', () => {
    const table = read(
      [
        'BT /F1 10 Tf 100 700 Td (TABLE I) Tj ET',
        '100 690 m 400 690 l S',
        'BT /F1 9 Tf 110 670 Td (Name) Tj 150 0 Td (Value) Tj ET',
        'BT /F1 9 Tf 110 655 Td (first) Tj 150 0 Td (12) Tj ET',
        '100 645 m 400 645 l S',
        'BT /F1 12 Tf 72 560 Td (Text below the table.) Tj ET',
      ].join('\n'),
    );
    if (!table.ok) throw new Error(table.problem);
    expect(table.pages[0].map((block) => (parseFigureBlock(block) ? 'figure' : block))).toEqual([
      'TABLE I',
      'figure',
      'Text below the table.',
    ]);
    const plain = read(
      'BT /F1 12 Tf 72 700 Td (Fig. 3 shows a line under these words.) Tj ET\n72 690 m 300 690 l S',
    );
    expect(plain).toEqual({ ok: true, pages: [['Fig. 3 shows a line under these words.']] });
  });

  it('keeps a figure through the tidying of pages and counts the paragraphs before it', () => {
    const figure = figureBlock({ page: 1, box: [0.1, 0.2, 0.9, 0.5], aspect: 2 });
    expect(parseFigureBlock(figure)).toEqual({ page: 1, box: [0.1, 0.2, 0.9, 0.5], aspect: 2 });
    expect(parseFigureBlock('Plain text.')).toBeNull();
    const pages = tidyPages([['First page.'], ['A paragraph.', figure, 'Fig. 1. A caption.']]);
    expect(pages[1]).toEqual(['A paragraph.', figure, 'Fig. 1. A caption.']);
    const [chapter] = pagesToBook(pages).chapters;
    expect(chapter.paragraphs).toEqual([
      ['First page.'],
      ['A paragraph.'],
      ['Fig. 1.', 'A caption.'],
    ]);
    expect(chapter.figures).toEqual([
      { paragraph: 2, page: 1, box: [0.1, 0.2, 0.9, 0.5], aspect: 2 },
    ]);
  });
});

describe('the parts of an article', () => {
  const BOLD =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const body = (y: number, lines: string[]) =>
    `BT /F1 10 Tf 72 ${y} Td ${lines.map((line) => `(${line}) Tj 0 -12 Td`).join(' ')} ET`;

  it('tells title, headings, small print and references from running text', () => {
    const result = readPdf(
      pdf({
        1: '<< /Type /Catalog /Pages 2 0 R >>',
        2: '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 600 800] >>',
        3: page('4 0 R', '/F1 5 0 R /F2 6 0 R'),
        4: stream(
          '',
          [
            'BT /F1 20 Tf 150 760 Td (A Study of Slow) Tj -20 -24 Td (Rivers in Winter) Tj ET',
            'BT /F1 10 Tf 72 700 Td (I. INTRODUCTION) Tj ET',
            body(680, [
              'Rivers slow down when the cold comes, and the people who',
              'live beside them have always known it. This paper measures',
              'how much, over three winters and along four rivers.',
            ]),
            'BT /F2 10 Tf 72 620 Td (Method) Tj ET',
            body(600, [
              'Each river was measured at the same place every week, and',
              'the numbers were written down by hand before being typed.',
            ]),
            'BT /F1 7 Tf 72 540 Td (The work was paid for by the river board.) Tj ET',
            'BT /F1 10 Tf 72 500 Td (REFERENCES) Tj ET',
            body(480, ['[1] A. Writer, Rivers. A Publisher, 1990.']),
          ].join('\n'),
        ),
        5: HELVETICA,
        6: BOLD,
      }),
    );
    if (!result.ok) throw new Error(result.problem);
    const chapter = pagesToBook(result.pages).chapters[0];
    expect(chapter.paragraphs.map((paragraph) => paragraph[0])).toEqual([
      'A Study of Slow Rivers in Winter',
      'I. INTRODUCTION',
      'Rivers slow down when the cold comes, and the people who live beside them have always known it.',
      'Method',
      'Each river was measured at the same place every week, and the numbers were written down by hand before being typed.',
      'The work was paid for by the river board.',
      'REFERENCES',
      '[1] A. Writer, Rivers.',
    ]);
    expect(chapter.kinds).toBe('hhphpshs');
  });

  it('marks captions and leaves a plain text without kinds', () => {
    const plain = pagesToBook([['One paragraph here.', 'Another one.']]).chapters[0];
    expect(plain.kinds).toBeUndefined();
    const captioned = pagesToBook([['Some text.', 'Fig. 2. A map of the rivers.']]).chapters[0];
    expect(captioned.kinds).toBe('pc');
  });
});

describe('pagesToBook', () => {
  it('keeps a short file whole and cuts a long one into parts of whole pages', () => {
    const sentence = `${'word '.repeat(999)}end.`;
    expect(pagesToBook([[sentence], [], [sentence]]).chapters).toMatchObject([{ pages: [1, 3] }]);
    const long = pagesToBook(Array.from({ length: 46 }, () => [sentence]));
    expect(long.chapters.map((chapter) => chapter.pages)).toEqual([
      [1, 8],
      [9, 16],
      [17, 24],
      [25, 32],
      [33, 40],
      [41, 46],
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
