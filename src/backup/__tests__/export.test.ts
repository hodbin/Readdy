import { strFromU8, unzipSync } from 'fflate';

import type { SavedWord } from '@/db/savedWords';

import { escapeHtml, wordsHtml } from '../html';
import { fileDate, formatDate, wordRows } from '../table';
import { buildXlsx, columnName, escapeXml } from '../xlsx';

const createdAt = new Date(2026, 11, 6, 15, 30).getTime();
const words: SavedWord[] = [
  {
    id: 1,
    surface: 'gave … up',
    normalized: 'gave … up',
    sentence: 'She gave it up <quickly> & "left".',
    spans: [
      [4, 8],
      [12, 14],
    ],
    sourceType: 'text',
    sourceTextId: 'cafe',
    sourceLabel: null,
    note: 'vazgeçmek',
    createdAt,
  },
  {
    id: 2,
    surface: 'week',
    normalized: 'week',
    sentence: 'A long week.',
    spans: [[7, 11]],
    sourceType: 'manual',
    sourceTextId: null,
    sourceLabel: null,
    note: null,
    createdAt,
  },
];
const titleOf = (id: string) => (id === 'cafe' ? 'The Café' : undefined);
const headers: [string, string, string, string, string] = [
  'Kelime',
  'Cümle',
  'Not',
  'Kaynak',
  'Tarih',
];

describe('dates', () => {
  it('formats for people and for file names', () => {
    expect(formatDate(createdAt)).toBe('06.12.2026');
    expect(fileDate(createdAt)).toBe('2026-12-06');
  });
});

describe('wordRows', () => {
  it('puts the header first and one row per entry', () => {
    expect(wordRows(words, headers, titleOf)).toEqual([
      headers,
      ['gave … up', 'She gave it up <quickly> & "left".', 'vazgeçmek', 'The Café', '06.12.2026'],
      ['week', 'A long week.', '', '', '06.12.2026'],
    ]);
  });
});

describe('buildXlsx', () => {
  const files = unzipSync(
    buildXlsx(wordRows(words, headers, titleOf), 'Kelimeler', [20, 60, 30, 25, 12]),
  );
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);

  it('contains the parts Excel requires', () => {
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="Kelimeler"');
  });

  it('writes every cell, escaped, with Turkish characters intact', () => {
    expect(sheet.match(/<row /g)).toHaveLength(3);
    expect(sheet.match(/<c /g)).toHaveLength(15);
    expect(sheet).toContain('She gave it up &lt;quickly&gt; &amp; &quot;left&quot;.');
    expect(sheet).toContain('vazgeçmek');
    expect(sheet).toContain('<c r="E3" t="inlineStr" s="0">');
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1">');
  });

  it('names columns past Z', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('drops characters XML does not allow', () => {
    expect(escapeXml('a\u0000b\u0008c\td\ne')).toBe('abc\td\ne');
  });
});

describe('wordsHtml', () => {
  const html = wordsHtml(words, { title: 'Kelimelerim', subtitle: '2 kayıt <test>' }, titleOf);

  it('escapes user text', () => {
    expect(html).toContain('2 kayıt &lt;test&gt;');
    expect(html).toContain('&lt;quickly&gt; &amp; &quot;left&quot;.');
    expect(html).not.toContain('<quickly>');
    expect(escapeHtml('<a href="x">')).toBe('&lt;a href=&quot;x&quot;&gt;');
  });

  it('marks the saved words in the sentence and shows note and source', () => {
    expect(html).toContain('She <b>gave</b> it <b>up</b> ');
    expect(html).toContain('<div class="note">vazgeçmek</div>');
    expect(html).toContain('The Café · 06.12.2026');
    expect(html.match(/class="entry"/g)).toHaveLength(2);
    expect(html.match(/class="note"/g)).toHaveLength(1);
  });
});
