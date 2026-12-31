/**
 * Reads the chapters of an EPUB book as plain paragraphs. An EPUB is a zip
 * of XHTML pages with a list of their reading order; pictures and styling
 * are left out. Pure functions: picking the file is in src/device.
 */
import { strFromU8, unzipSync } from 'fflate';

import { toPageText } from '@/capture/pageText';

import type { Book, Chapter } from './book';

/** `drm`: the book is locked by its seller; `invalid`: not a readable EPUB. */
export type EpubProblem = 'drm' | 'invalid';

export type EpubResult = { ok: true; book: Book } | { ok: false; problem: EpubProblem };

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ccedil: 'ç',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  copy: '©',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole;
    const code =
      name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : whole;
  });
}

/** The attributes of one tag, names in lower case. */
function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    found[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? '');
  }
  return found;
}

const stripTags = (markup: string) =>
  decodeEntities(markup.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

// Tags that end a paragraph; everything else is running text.
const BLOCK_END = /<\/(?:p|div|h[1-6]|li|blockquote|tr|section|article|dd|dt|pre)\s*>/gi;

/** One XHTML page as a chapter; null when it has no text (a cover, a blank page). */
export function chapterFromXhtml(xhtml: string): Chapter | null {
  const body = xhtml
    .replace(/<head[\s>][\s\S]*?<\/head\s*>/gi, '')
    .replace(/<(script|style|svg)[\s>][\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const heading = body.match(/<h[1-3][\s>][\s\S]*?<\/h[1-3]\s*>/i);
  const pageTitle = xhtml.match(/<title[\s>][\s\S]*?<\/title\s*>/i);
  const blocks = body
    // A line break inside a paragraph is only a space.
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(BLOCK_END, '\u0000')
    .split('\u0000')
    .map(stripTags)
    .filter(Boolean);
  const paragraphs = toPageText(blocks);
  if (paragraphs.length === 0) return null;
  const title = stripTags(heading?.[0] ?? '') || stripTags(pageTitle?.[0] ?? '');
  return { title, paragraphs };
}

/** Joins a path inside the zip with a link relative to it. */
function resolve(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1);
  for (const part of href.split('#')[0].split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  return parts.join('/');
}

function decodePath(href: string): string {
  try {
    return decodeURIComponent(href);
  } catch {
    return href;
  }
}

// Fonts may be scrambled in a book that is otherwise free to read.
const FONT_SCRAMBLING = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC'];

function isLocked(files: Record<string, Uint8Array>): boolean {
  if (files['META-INF/rights.xml']) return true;
  const encryption = files['META-INF/encryption.xml'];
  if (!encryption) return false;
  const methods = [...strFromU8(encryption).matchAll(/<(?:\w+:)?EncryptionMethod\b[^>]*>/g)];
  return methods.some((tag) => !FONT_SCRAMBLING.includes(attributes(tag[0]).algorithm ?? ''));
}

/**
 * The cover picture a book names: the item marked as cover (EPUB 3), the
 * one the old "cover" note points to (EPUB 2), else a picture called cover.
 * Only a JPEG or a PNG; nothing when the book names none.
 */
function readCover(
  bytes: Uint8Array,
  opf: string,
  opfPath: string,
): { bytes: Uint8Array; type: 'jpg' | 'png' } | null {
  const items = [...opf.matchAll(/<(?:\w+:)?item\b[^>]*>/g)]
    .map((tag) => attributes(tag[0]))
    .filter((item) => /^image\/(jpeg|jpg|png)$/i.test(item['media-type'] ?? '') && item.href);
  const noted = [...opf.matchAll(/<(?:\w+:)?meta\b[^>]*>/g)]
    .map((tag) => attributes(tag[0]))
    .find((meta) => meta.name === 'cover')?.content;
  const item =
    items.find((one) => /\bcover-image\b/.test(one.properties ?? '')) ??
    items.find((one) => noted !== undefined && one.id === noted) ??
    items.find((one) => /cover/i.test(one.id ?? '') || /cover/i.test(one.href));
  if (!item) return null;
  const path = resolve(opfPath, decodePath(item.href));
  try {
    const picture = unzipSync(bytes, { filter: (file) => file.name === path })[path];
    if (!picture || picture.length === 0) return null;
    return { bytes: picture, type: /png$/i.test(item['media-type']) ? 'png' : 'jpg' };
  } catch {
    return null;
  }
}

export function readEpub(bytes: Uint8Array): EpubResult {
  const invalid: EpubResult = { ok: false, problem: 'invalid' };
  let files: Record<string, Uint8Array>;
  try {
    // Pictures and fonts are not needed and can be large.
    files = unzipSync(bytes, {
      filter: (file) => /\.(xml|opf|x?html?|ncx)$/i.test(file.name) || !/\.\w+$/.test(file.name),
    });
  } catch {
    return invalid;
  }
  if (isLocked(files)) return { ok: false, problem: 'drm' };

  const container = files['META-INF/container.xml'];
  if (!container) return invalid;
  const rootTag = strFromU8(container).match(/<(?:\w+:)?rootfile\b[^>]*>/);
  const opfPath = rootTag ? attributes(rootTag[0])['full-path'] : undefined;
  if (!opfPath || !files[opfPath]) return invalid;
  const opf = strFromU8(files[opfPath]);

  const pages = new Map<string, string>();
  for (const tag of opf.matchAll(/<(?:\w+:)?item\b[^>]*>/g)) {
    const { id, href } = attributes(tag[0]);
    if (id && href) pages.set(id, resolve(opfPath, decodePath(href)));
  }
  const chapters: Chapter[] = [];
  for (const tag of opf.matchAll(/<(?:\w+:)?itemref\b[^>]*>/g)) {
    const path = pages.get(attributes(tag[0]).idref ?? '');
    const file = path ? files[path] : undefined;
    if (!file) continue;
    const chapter = chapterFromXhtml(strFromU8(file));
    if (chapter) chapters.push(chapter);
  }
  if (chapters.length === 0) return invalid;

  const titleTag = opf.match(/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title\s*>/i);
  const authorTag = opf.match(/<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator\s*>/i);
  const author = stripTags(authorTag?.[1] ?? '');
  const cover = readCover(bytes, opf, opfPath);
  return {
    ok: true,
    book: {
      title: stripTags(titleTag?.[1] ?? ''),
      chapters,
      ...(author ? { author } : {}),
      ...(cover ? { cover } : {}),
    },
  };
}
