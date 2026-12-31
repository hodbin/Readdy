import { strToU8, zipSync } from 'fflate';

import { chapterFromXhtml, decodeEntities, readEpub } from '../epub';

const CONTAINER = `<?xml version="1.0"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const OPF = `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Long &amp; Short</dc:title></metadata>
  <manifest>
    <item href="text/two.xhtml" id="two" media-type="application/xhtml+xml"/>
    <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
    <item id="one" href="text/chapter%20one.xhtml" media-type="application/xhtml+xml"/>
    <item id="pic" href="pic.jpg" media-type="image/jpeg"/>
  </manifest>
  <spine><itemref idref="cover"/><itemref idref="one"/><itemref idref="two"/></spine>
</package>`;

const page = (body: string, title = '') =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><style>p { color: red; }</style></head><body>${body}</body></html>`;

function book(extra: Record<string, string> = {}): Uint8Array {
  const files: Record<string, string> = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': CONTAINER,
    'OEBPS/book.opf': OPF,
    'OEBPS/cover.xhtml': page('<div><img src="pic.jpg"/></div>'),
    'OEBPS/text/chapter one.xhtml': page(
      '<h1>One: <i>Rain</i></h1><p>It rained&nbsp;all day. Nobody went&#8212;out.</p><p>The <b>boat</b><br/>stayed.</p>',
    ),
    'OEBPS/text/two.xhtml': page('<p>She came back.</p>', 'Second'),
    'OEBPS/pic.jpg': 'not really a picture',
    ...extra,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

describe('readEpub', () => {
  it('reads the chapters in reading order and skips pages without text', () => {
    expect(readEpub(book())).toEqual({
      ok: true,
      book: {
        title: 'The Long & Short',
        chapters: [
          {
            title: 'One: Rain',
            paragraphs: [
              ['One: Rain'],
              ['It rained all day.', 'Nobody went—out.'],
              ['The boat stayed.'],
            ],
          },
          { title: 'Second', paragraphs: [['She came back.']] },
        ],
      },
    });
  });

  it('refuses a locked book but not one with only scrambled fonts', () => {
    const encryption = (algorithm: string) =>
      `<encryption><enc:EncryptedData xmlns:enc="x"><enc:EncryptionMethod Algorithm="${algorithm}"/></enc:EncryptedData></encryption>`;
    expect(
      readEpub(
        book({
          'META-INF/encryption.xml': encryption('http://www.w3.org/2001/04/xmlenc#aes128-cbc'),
        }),
      ),
    ).toEqual({ ok: false, problem: 'drm' });
    expect(
      readEpub(
        book({ 'META-INF/encryption.xml': encryption('http://www.idpf.org/2008/embedding') }),
      ).ok,
    ).toBe(true);
  });

  it('reports a file that is not an EPUB', () => {
    expect(readEpub(strToU8('just some text'))).toEqual({ ok: false, problem: 'invalid' });
    expect(readEpub(zipSync({ 'a.txt': strToU8('hello') }))).toEqual({
      ok: false,
      problem: 'invalid',
    });
  });
});

describe('chapterFromXhtml and decodeEntities', () => {
  it('leaves scripts and comments out', () => {
    expect(
      chapterFromXhtml(
        page('<script>var a = "Hidden words.";</script><!-- Note here. --><p>Seen.</p>'),
      ),
    ).toEqual({ title: '', paragraphs: [['Seen.']] });
  });

  it('decodes named and numbered entities and keeps unknown ones', () => {
    expect(decodeEntities('&lt;a&gt; &#233;&#xE9; &rsquo; &unknown;')).toBe('<a> éé ’ &unknown;');
  });
});

describe('the cover of an EPUB', () => {
  it('is the picture of the cover page when the book marks none, and only a real picture', () => {
    const none = readEpub(book());
    expect(none.ok && none.book.cover).toBeUndefined();
    const found = readEpub(book({ 'OEBPS/pic.jpg': 'GIF89a picture' }));
    expect(found.ok && found.book.cover?.type).toBe('gif');
  });
});
