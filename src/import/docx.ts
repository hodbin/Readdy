/**
 * Reads a Word document (.docx): a zip whose `word/document.xml` lists the
 * paragraphs. Pictures, footnotes, headers and tracked deletions are left
 * out. A document with several top-level headings is offered heading by
 * heading, like the chapters of a book. Pure functions.
 */
import { strFromU8, unzipSync } from 'fflate';

import { toPageText } from '@/capture/pageText';

import type { Book, Chapter } from './book';
import { decodeEntities } from './epub';

export type DocxResult = { ok: true; book: Book } | { ok: false; problem: 'invalid' };

interface Paragraph {
  text: string;
  /** 1 for a top-level heading, 2–9 for lower headings, 0 for running text, -1 for the document's title. */
  heading: number;
}

function headingLevel(paragraph: string): number {
  const style = /<w:pStyle\b[^>]*w:val="([^"]*)"/.exec(paragraph)?.[1] ?? '';
  if (/^title$/i.test(style)) return -1;
  // "Heading1", "heading 2", and the names Word uses in other languages ("Balk1").
  const level = /^(?:heading|balk|berschrift|titre|ttulo)\s*(\d)$/i.exec(
    style.replace(/[^\w\s]/g, ''),
  );
  if (level) return Number(level[1]);
  const outline = /<w:outlineLvl\b[^>]*w:val="(\d)"/.exec(paragraph);
  return outline ? Number(outline[1]) + 1 : 0;
}

/** The paragraphs of a document.xml, in order. */
export function paragraphsOfDocumentXml(xml: string): Paragraph[] {
  const body = /<w:body\b[^>]*>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const found: Paragraph[] = [];
  for (const match of body.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const text = match[1]
      // Text marked as deleted or as a field's instruction is not on the page.
      .replace(/<w:del\b[\s\S]*?<\/w:del>/g, '')
      .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/g, '')
      .replace(/<w:(?:tab|br|cr)\b[^>]*\/>/g, ' ')
      .replace(/<w:noBreakHyphen\b[^>]*\/>/g, '-')
      .replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<[^>]+>/g, (_, shown?: string) => shown ?? '');
    const clean = decodeEntities(text).replace(/\s+/g, ' ').trim();
    if (clean) found.push({ text: clean, heading: headingLevel(match[1]) });
  }
  return found;
}

export function readDocx(bytes: Uint8Array): DocxResult {
  const invalid: DocxResult = { ok: false, problem: 'invalid' };
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (file) => file.name === 'word/document.xml' || file.name === 'docProps/core.xml',
    });
  } catch {
    return invalid;
  }
  const document = files['word/document.xml'];
  if (!document) return invalid;
  const paragraphs = paragraphsOfDocumentXml(strFromU8(document));

  // Cut at top-level headings only when there are several: one heading is just the title.
  const tops = paragraphs.filter((paragraph) => paragraph.heading === 1).length;
  const groups: { title: string; blocks: string[] }[] = [];
  for (const paragraph of paragraphs) {
    if (groups.length === 0 || (tops > 1 && paragraph.heading === 1)) {
      groups.push({ title: paragraph.heading === 1 ? paragraph.text : '', blocks: [] });
    }
    groups[groups.length - 1].blocks.push(paragraph.text);
  }
  const chapters: Chapter[] = groups
    .map((group) => ({ title: group.title, paragraphs: toPageText(group.blocks) }))
    .filter((chapter) => chapter.paragraphs.length > 0);
  if (chapters.length === 0) return invalid;

  const core = files['docProps/core.xml'] ? strFromU8(files['docProps/core.xml']) : '';
  const stated = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/.exec(core)?.[1] ?? '';
  const title = decodeEntities(stated).replace(/\s+/g, ' ').trim();
  const shown = paragraphs.find((paragraph) => paragraph.heading === -1)?.text;
  return {
    ok: true,
    book: { title: title || shown || (tops === 1 ? chapters[0].title : ''), chapters },
  };
}
