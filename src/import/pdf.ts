/**
 * Reads the text of a PDF as paragraphs, page by page. A PDF does not hold
 * paragraphs: it places runs of glyphs at positions, so the lines and
 * paragraphs are rebuilt from where the runs sit. Pictures, scanned pages
 * (no text inside) and password-protected files are not read.
 *
 * Deliberately small: no rendering, only what is needed to follow the text
 * operators and to turn glyph codes into characters. Pure functions.
 */
import { inflateSync, unzlibSync } from 'fflate';

import { glyphToText, MAC_ROMAN, STANDARD, WIN_ANSI } from './pdfEncodings';

/**
 * `encrypted`: needs a password or is protected; `noText`: only pictures
 * (a scan) or text that cannot be turned into characters; `invalid`: not a
 * readable PDF.
 */
export type PdfProblem = 'encrypted' | 'noText' | 'invalid';

/** Per page, its paragraphs; the lines of a paragraph are separated by "\n". */
export type PdfResult = { ok: true; pages: string[][] } | { ok: false; problem: PdfProblem };

/** A rectangle on a page, in the page's own units; y grows upwards. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * A figure or a table of a page: the part of the page to show as a picture.
 * It travels among the page's blocks as one block of its own (`figureBlock`).
 */
export interface PdfFigure {
  /** The page, counted from 0. */
  page: number;
  /** Left, top, right and bottom as shares of the page as it is drawn. */
  box: [number, number, number, number];
  /** Width over height. */
  aspect: number;
}

const FIGURE_MARK = '\u0001';

export const figureBlock = (figure: PdfFigure): string =>
  FIGURE_MARK + JSON.stringify([figure.page, ...figure.box, figure.aspect]);

/** The figure a block stands for; null for a block of text. */
export function parseFigureBlock(block: string): PdfFigure | null {
  if (!block.startsWith(FIGURE_MARK)) return null;
  try {
    const values: unknown = JSON.parse(block.slice(1));
    if (!Array.isArray(values) || values.length !== 6) return null;
    if (!values.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
    const [page, left, top, right, bottom, aspect] = values as number[];
    return { page, box: [left, top, right, bottom], aspect };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- objects

class Name {
  constructor(readonly name: string) {}
}
class Ref {
  constructor(readonly num: number) {}
}
/** A string as its bytes, one character per byte. */
class Str {
  constructor(readonly bytes: string) {}
}
class Op {
  constructor(readonly op: string) {}
}
type Dict = Map<string, Obj>;
class Stream {
  constructor(
    readonly dict: Dict,
    readonly start: number,
    readonly end: number,
  ) {}
}
type Obj = number | boolean | null | Name | Ref | Str | Op | Stream | Dict | Obj[];

const WHITE = ' \t\r\n\f\0';
const DELIMITERS = '()<>[]{}/%';
const isRegular = (ch: string) => ch !== '' && !WHITE.includes(ch) && !DELIMITERS.includes(ch);

/** Reads PDF objects, or the operands and operators of a content stream, from a string of bytes. */
class Lexer {
  constructor(
    readonly s: string,
    public i = 0,
  ) {}

  skipSpace(): void {
    const { s } = this;
    for (;;) {
      while (this.i < s.length && WHITE.includes(s[this.i])) this.i++;
      if (s[this.i] !== '%') return;
      while (this.i < s.length && s[this.i] !== '\n' && s[this.i] !== '\r') this.i++;
    }
  }

  get done(): boolean {
    this.skipSpace();
    return this.i >= this.s.length;
  }

  read(): Obj {
    this.skipSpace();
    const { s } = this;
    const ch = s[this.i];
    if (ch === undefined) return null;
    if (ch === '<' && s[this.i + 1] === '<') return this.readDict();
    if (ch === '<') return this.readHex();
    if (ch === '(') return this.readLiteral();
    if (ch === '[') {
      this.i++;
      const items: Obj[] = [];
      for (;;) {
        this.skipSpace();
        if (this.i >= s.length) return items;
        if (s[this.i] === ']') {
          this.i++;
          return items;
        }
        items.push(this.read());
      }
    }
    if (ch === '/') {
      this.i++;
      const start = this.i;
      while (isRegular(s[this.i] ?? '')) this.i++;
      const raw = s.slice(start, this.i);
      return new Name(
        raw.includes('#')
          ? raw.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) =>
              String.fromCharCode(parseInt(hex, 16)),
            )
          : raw,
      );
    }
    if (!isRegular(ch)) {
      // A stray delimiter: step over it so reading always moves on.
      this.i++;
      return new Op(ch);
    }
    const start = this.i;
    while (isRegular(s[this.i] ?? '')) this.i++;
    const word = s.slice(start, this.i);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      if (/^\d+$/.test(word)) {
        // "12 0 R" is a reference to object 12.
        const ref = /^[ \t\r\n\f\0]+\d+[ \t\r\n\f\0]+R(?![^\s()<>[\]{}/%])/.exec(
          s.slice(this.i, this.i + 24),
        );
        if (ref) {
          this.i += ref[0].length;
          return new Ref(Number(word));
        }
      }
      return Number(word);
    }
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    return new Op(word);
  }

  private readDict(): Dict {
    const { s } = this;
    this.i += 2;
    const dict: Dict = new Map();
    for (;;) {
      this.skipSpace();
      if (this.i >= s.length) return dict;
      if (s[this.i] === '>' && s[this.i + 1] === '>') {
        this.i += 2;
        return dict;
      }
      const key = this.read();
      if (!(key instanceof Name)) continue;
      dict.set(key.name, this.read());
    }
  }

  private readHex(): Str {
    const { s } = this;
    const end = s.indexOf('>', this.i);
    const stop = end < 0 ? s.length : end;
    let hex = s.slice(this.i + 1, stop).replace(/[^0-9a-fA-F]/g, '');
    if (hex.length % 2) hex += '0';
    this.i = stop + 1;
    let bytes = '';
    for (let k = 0; k < hex.length; k += 2) {
      bytes += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16));
    }
    return new Str(bytes);
  }

  private readLiteral(): Str {
    const { s } = this;
    this.i++;
    let depth = 1;
    let out = '';
    while (this.i < s.length) {
      const ch = s[this.i++];
      if (ch === '\\') {
        const next = s[this.i++];
        if (next === 'n') out += '\n';
        else if (next === 'r') out += '\r';
        else if (next === 't') out += '\t';
        else if (next === 'b') out += '\b';
        else if (next === 'f') out += '\f';
        else if (next === '\r') {
          if (s[this.i] === '\n') this.i++;
        } else if (next === '\n') {
          // A backslash at the end of a line joins the lines.
        } else if (next >= '0' && next <= '7') {
          let octal = next;
          while (octal.length < 3 && s[this.i] >= '0' && s[this.i] <= '7') octal += s[this.i++];
          out += String.fromCharCode(parseInt(octal, 8) & 0xff);
        } else if (next !== undefined) out += next;
      } else if (ch === '(') {
        depth++;
        out += ch;
      } else if (ch === ')') {
        if (--depth === 0) break;
        out += ch;
      } else out += ch;
    }
    return new Str(out);
  }
}

function toLatin1(bytes: Uint8Array): string {
  let out = '';
  const CHUNK = 0x4000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return out;
}

// ---------------------------------------------------------------- the file

class Unreadable extends Error {}

function ascii85(data: string): Uint8Array {
  const out: number[] = [];
  let group: number[] = [];
  const flush = (count: number) => {
    let value = 0;
    for (let k = 0; k < 5; k++) value = value * 85 + (group[k] ?? 84);
    for (let k = 0; k < count; k++) out.push((value >>> (24 - 8 * k)) & 0xff);
    group = [];
  };
  for (const ch of data) {
    if (ch === '~') break;
    if (WHITE.includes(ch)) continue;
    if (ch === 'z' && group.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    group.push(ch.charCodeAt(0) - 33);
    if (group.length === 5) flush(4);
  }
  if (group.length > 1) flush(group.length - 1);
  return Uint8Array.from(out);
}

/** Undoes the PNG row filters some writers put on compressed tables. */
function unpredict(data: Uint8Array, columns: number): Uint8Array {
  const row = columns + 1;
  const rows = Math.floor(data.length / row);
  const out = new Uint8Array(rows * columns);
  for (let r = 0; r < rows; r++) {
    const filter = data[r * row];
    for (let c = 0; c < columns; c++) {
      const raw = data[r * row + 1 + c];
      const left = c > 0 ? out[r * columns + c - 1] : 0;
      const up = r > 0 ? out[(r - 1) * columns + c] : 0;
      const upLeft = r > 0 && c > 0 ? out[(r - 1) * columns + c - 1] : 0;
      let value = raw;
      if (filter === 1) value = raw + left;
      else if (filter === 2) value = raw + up;
      else if (filter === 3) value = raw + ((left + up) >> 1);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value = raw + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
      }
      out[r * columns + c] = value & 0xff;
    }
  }
  return out;
}

class PdfFile {
  private readonly raw: string;
  private readonly offsets = new Map<number, number>();
  private readonly cache = new Map<number, Obj>();
  /** Dictionaries at the end of the file's tables; they name the first object and the lock. */
  readonly trailers: Dict[] = [];

  constructor(private readonly bytes: Uint8Array) {
    this.raw = toLatin1(bytes);
    // The table of contents of a PDF is often damaged or compressed; finding
    // every "12 0 obj" in the file is slower but always works.
    for (const match of this.raw.matchAll(
      /(?:^|[\s>])(\d+)[ \t\r\n]+\d+[ \t\r\n]+obj(?![a-zA-Z])/g,
    )) {
      this.offsets.set(Number(match[1]), match.index + match[0].length);
    }
    for (const match of this.raw.matchAll(/trailer\s*(?=<<)/g)) {
      const dict = new Lexer(this.raw, match.index + match[0].length).read();
      if (dict instanceof Map) this.trailers.push(dict);
    }
    // Objects packed into compressed streams.
    for (const num of [...this.offsets.keys()]) {
      const object = this.object(num);
      if (!(object instanceof Stream)) continue;
      const type = object.dict.get('Type');
      if (type instanceof Name && type.name === 'XRef') this.trailers.push(object.dict);
      if (!(type instanceof Name) || type.name !== 'ObjStm') continue;
      let text: string;
      try {
        text = toLatin1(this.data(object));
      } catch {
        continue;
      }
      const count = this.number(object.dict.get('N'));
      const first = this.number(object.dict.get('First'));
      const header = new Lexer(text.slice(0, first));
      for (let k = 0; k < count; k++) {
        const inner = header.read();
        const offset = header.read();
        if (typeof inner !== 'number' || typeof offset !== 'number') break;
        // An object written directly in the file is the newer one.
        if (!this.offsets.has(inner)) this.cache.set(inner, new Lexer(text, first + offset).read());
      }
    }
  }

  private object(num: number): Obj {
    const cached = this.cache.get(num);
    if (cached !== undefined) return cached;
    const offset = this.offsets.get(num);
    if (offset === undefined) return null;
    const lexer = new Lexer(this.raw, offset);
    let value = lexer.read();
    if (value instanceof Map) {
      lexer.skipSpace();
      if (this.raw.startsWith('stream', lexer.i)) {
        let start = lexer.i + 6;
        if (this.raw[start] === '\r') start++;
        if (this.raw[start] === '\n') start++;
        const length = value.get('Length');
        let end = -1;
        const stated = typeof length === 'number' ? length : -1;
        if (
          stated >= 0 &&
          /^\s*endstream/.test(this.raw.slice(start + stated, start + stated + 20))
        ) {
          end = start + stated;
        } else {
          end = this.raw.indexOf('endstream', start);
          if (end < 0) end = this.raw.length;
          else if (this.raw[end - 1] === '\n') end -= this.raw[end - 2] === '\r' ? 2 : 1;
        }
        value = new Stream(value, start, end);
      }
    }
    this.cache.set(num, value);
    return value;
  }

  /** Follows references until a real object. */
  get(value: Obj | undefined): Obj {
    let current = value ?? null;
    for (let hops = 0; current instanceof Ref && hops < 20; hops++)
      current = this.object(current.num);
    return current instanceof Ref ? null : current;
  }

  number(value: Obj | undefined, fallback = 0): number {
    const resolved = this.get(value);
    return typeof resolved === 'number' ? resolved : fallback;
  }

  dict(value: Obj | undefined): Dict | null {
    const resolved = this.get(value);
    if (resolved instanceof Stream) return resolved.dict;
    return resolved instanceof Map ? resolved : null;
  }

  array(value: Obj | undefined): Obj[] {
    const resolved = this.get(value);
    return Array.isArray(resolved) ? resolved : resolved === null ? [] : [resolved];
  }

  name(value: Obj | undefined): string {
    const resolved = this.get(value);
    return resolved instanceof Name ? resolved.name : '';
  }

  /** The bytes of a stream with its compression undone. */
  data(stream: Stream): Uint8Array {
    let data = this.bytes.subarray(stream.start, stream.end);
    const filters = this.array(stream.dict.get('Filter')).map((filter) => this.name(filter));
    const parms = this.array(stream.dict.get('DecodeParms'));
    filters.forEach((filter, index) => {
      if (filter === 'FlateDecode' || filter === 'Fl') {
        try {
          data = unzlibSync(data);
        } catch {
          try {
            data = inflateSync(data.subarray(2));
          } catch {
            throw new Unreadable();
          }
        }
        const parm = this.dict(parms[index]);
        if (parm && this.number(parm.get('Predictor'), 1) >= 10) {
          data = unpredict(data, this.number(parm.get('Columns'), 1));
        }
      } else if (filter === 'ASCII85Decode' || filter === 'A85') {
        data = ascii85(toLatin1(data).replace(/^\s*<~/, ''));
      } else if (filter === 'ASCIIHexDecode' || filter === 'AHx') {
        const hex = toLatin1(data).replace(/[^0-9a-fA-F]/g, '');
        data = Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
      } else throw new Unreadable();
    });
    return data;
  }

  text(value: Obj | undefined): string {
    const resolved = this.get(value);
    if (!(resolved instanceof Stream)) return '';
    try {
      return toLatin1(this.data(resolved));
    } catch {
      return '';
    }
  }

  /** Every object that is a dictionary of the given type; used when the file's own index is broken. */
  findType(type: string): Dict | null {
    for (const num of this.offsets.keys()) {
      const dict = this.dict(new Ref(num));
      if (dict && this.name(dict.get('Type')) === type) return dict;
    }
    for (const value of this.cache.values()) {
      if (value instanceof Map && this.name(value.get('Type')) === type) return value;
    }
    return null;
  }
}

// ---------------------------------------------------------------- fonts

interface Font {
  /** Bytes per glyph code. */
  codeBytes: 1 | 2;
  /** The characters of a glyph; null when the font does not say. */
  text(code: number): string | null;
  /** Width in thousandths of the font size. */
  width(code: number): number;
}

const utf16 = (bytes: string): string => {
  let out = '';
  for (let k = 0; k + 1 < bytes.length; k += 2) {
    out += String.fromCharCode((bytes.charCodeAt(k) << 8) | bytes.charCodeAt(k + 1));
  }
  return out;
};
const codeOf = (bytes: string): number => {
  let code = 0;
  for (let k = 0; k < bytes.length; k++) code = code * 256 + bytes.charCodeAt(k);
  return code;
};

/** The table inside a font that says which characters each glyph code stands for. */
export function parseToUnicode(cmap: string): { map: Map<number, string>; codeBytes: 1 | 2 } {
  const map = new Map<number, string>();
  let codeBytes: 1 | 2 = 1;
  const space = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(cmap);
  if (space && /<[0-9a-fA-F]{4}>/.test(space[1])) codeBytes = 2;
  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const lexer = new Lexer(block[1]);
    while (!lexer.done) {
      const source = lexer.read();
      const target = lexer.read();
      if (source instanceof Str && target instanceof Str) {
        map.set(codeOf(source.bytes), utf16(target.bytes));
        if (source.bytes.length === 2) codeBytes = 2;
      }
    }
  }
  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const lexer = new Lexer(block[1]);
    while (!lexer.done) {
      const low = lexer.read();
      const high = lexer.read();
      const target = lexer.read();
      if (!(low instanceof Str) || !(high instanceof Str)) continue;
      if (low.bytes.length === 2) codeBytes = 2;
      const from = codeOf(low.bytes);
      const to = Math.min(codeOf(high.bytes), from + 0xffff);
      if (Array.isArray(target)) {
        target.forEach((item, index) => {
          if (item instanceof Str) map.set(from + index, utf16(item.bytes));
        });
      } else if (target instanceof Str) {
        const text = utf16(target.bytes);
        const head = text.slice(0, -1);
        const last = text.charCodeAt(text.length - 1);
        for (let code = from; code <= to; code++) {
          map.set(code, head + String.fromCharCode(last + code - from));
        }
      }
    }
  }
  return { map, codeBytes };
}

function buildFont(file: PdfFile, font: Dict): Font {
  const subtype = file.name(font.get('Subtype'));
  const toUnicode = file.text(font.get('ToUnicode'));
  const unicode = toUnicode ? parseToUnicode(toUnicode) : null;

  if (subtype === 'Type0') {
    const descendant = file.dict(file.array(font.get('DescendantFonts'))[0]);
    const defaultWidth = descendant ? file.number(descendant.get('DW'), 1000) : 1000;
    const widths = new Map<number, number>();
    const table = descendant ? file.array(descendant.get('W')) : [];
    for (let k = 0; k < table.length;) {
      const first = file.number(table[k]);
      const next = file.get(table[k + 1]);
      if (Array.isArray(next)) {
        next.forEach((width, index) => widths.set(first + index, file.number(width)));
        k += 2;
      } else {
        const last = Math.min(file.number(next), first + 0xffff);
        const width = file.number(table[k + 2]);
        for (let code = first; code <= last; code++) widths.set(code, width);
        k += 3;
      }
    }
    return {
      codeBytes: 2,
      text: (code) => unicode?.map.get(code) ?? null,
      width: (code) => widths.get(code) ?? defaultWidth,
    };
  }

  // A simple font: one byte per glyph, named through an encoding.
  const encoding = file.get(font.get('Encoding'));
  const baseName =
    encoding instanceof Name
      ? encoding.name
      : encoding instanceof Map
        ? file.name(encoding.get('BaseEncoding'))
        : '';
  const base =
    baseName === 'MacRomanEncoding'
      ? MAC_ROMAN
      : baseName === 'WinAnsiEncoding'
        ? WIN_ANSI
        : STANDARD;
  const table = base.slice();
  // Without any encoding, text in a font with its own glyph table is not readable this way.
  const named = encoding !== null || !unicode;
  if (encoding instanceof Map) {
    let code = 0;
    for (const item of file.array(encoding.get('Differences'))) {
      const value = file.get(item);
      if (typeof value === 'number') code = value;
      else if (value instanceof Name) table[code++] = glyphToText(value.name) ?? '';
    }
  }
  const firstChar = file.number(font.get('FirstChar'));
  const widths = file.array(font.get('Widths')).map((width) => file.number(width));
  const descriptor = file.dict(font.get('FontDescriptor'));
  const missing = descriptor ? file.number(descriptor.get('MissingWidth'), 0) : 0;
  return {
    codeBytes: 1,
    text: (code) => unicode?.map.get(code) ?? (named ? (table[code] ?? null) : null),
    width: (code) => widths[code - firstChar] || missing || (code === 32 ? 250 : 500),
  };
}

// ---------------------------------------------------------------- text on a page

/** A piece of text and where it sits on the page. */
interface Run {
  text: string;
  x: number;
  y: number;
  endX: number;
  size: number;
  /** The font's name, and whether it is a bold one. */
  face?: string;
  strong?: boolean;
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
/** `first` applied before `second`. */
const multiply = (first: Matrix, second: Matrix): Matrix => [
  first[0] * second[0] + first[1] * second[2],
  first[0] * second[1] + first[1] * second[3],
  first[2] * second[0] + first[3] * second[2],
  first[2] * second[1] + first[3] * second[3],
  first[4] * second[0] + first[5] * second[2] + second[4],
  first[4] * second[1] + first[5] * second[3] + second[5],
];

/** Names of bold fonts: "Times-Bold", "Arial,Bold", "NimbusRomNo9L-Medi", LaTeX's "CMBX10". */
const BOLD_FACE = /bold|black|heavy|demi|medi(?![a-z])|cmbx|[-,]bd/i;

interface Counts {
  shown: number;
  unknown: number;
}

function runsOf(
  file: PdfFile,
  content: string,
  resources: Dict | null,
  start: Matrix,
  fonts: Map<Dict, Font>,
  counts: Counts,
  depth: number,
  runs: Run[],
  marks: Box[],
): void {
  const fontDicts = resources ? file.dict(resources.get('Font')) : null;
  const xObjects = resources ? file.dict(resources.get('XObject')) : null;
  let ctm = start;
  const saved: Matrix[] = [];
  let tm: Matrix = IDENTITY;
  let lineStart: Matrix = IDENTITY;
  let font: Font | null = null;
  let face = '';
  let size = 0;
  let charSpace = 0;
  let wordSpace = 0;
  let scale = 1;
  let leading = 0;

  const show = (bytes: string) => {
    if (!font) return;
    const whole = multiply(tm, ctm);
    // Text that is turned (a watermark, a sideways page number) is not part of the reading.
    const upright = Math.abs(whole[1]) < 0.3 * Math.abs(whole[0]) && whole[0] > 0;
    const xScale = whole[0];
    let text = '';
    let advance = 0;
    for (let k = 0; k + font.codeBytes <= bytes.length; k += font.codeBytes) {
      const code =
        font.codeBytes === 2
          ? (bytes.charCodeAt(k) << 8) | bytes.charCodeAt(k + 1)
          : bytes.charCodeAt(k);
      const chars = font.text(code);
      counts.shown++;
      if (chars === null) counts.unknown++;
      else text += chars;
      const isSpace = font.codeBytes === 1 && code === 32;
      advance += ((font.width(code) / 1000) * size + charSpace + (isSpace ? wordSpace : 0)) * scale;
    }
    if (upright && text) {
      runs.push({
        text,
        x: whole[4],
        y: whole[5],
        endX: whole[4] + advance * xScale,
        size: Math.abs(size * Math.hypot(whole[2], whole[3])),
        face,
        strong: BOLD_FACE.test(face),
      });
    }
    if (!upright && text.trim() && marks.length < 200_000) {
      // Turned text is not read, but it is part of a drawing (the labels of an axis).
      const endX = whole[4] + advance * whole[0];
      const endY = whole[5] + advance * whole[1];
      const high = Math.abs(size * Math.hypot(whole[2], whole[3])) * 0.5;
      marks.push({
        x0: Math.min(whole[4], endX) - high,
        y0: Math.min(whole[5], endY) - high,
        x1: Math.max(whole[4], endX) + high,
        y1: Math.max(whole[5], endY) + high,
      });
    }
    tm = multiply([1, 0, 0, 1, advance, 0], tm);
  };
  const newLine = (tx: number, ty: number) => {
    lineStart = multiply([1, 0, 0, 1, tx, ty], lineStart);
    tm = lineStart;
  };

  // What is drawn besides text: the box around each painted path and picture.
  let path: Box | null = null;
  const point = (x: number, y: number) => {
    const px = x * ctm[0] + y * ctm[2] + ctm[4];
    const py = x * ctm[1] + y * ctm[3] + ctm[5];
    if (!path) path = { x0: px, y0: py, x1: px, y1: py };
    else {
      path.x0 = Math.min(path.x0, px);
      path.y0 = Math.min(path.y0, py);
      path.x1 = Math.max(path.x1, px);
      path.y1 = Math.max(path.y1, py);
    }
  };
  const paint = () => {
    if (path && marks.length < 200_000) marks.push(path);
    path = null;
  };
  const picture = () => {
    point(0, 0);
    point(1, 0);
    point(0, 1);
    point(1, 1);
    paint();
  };

  const lexer = new Lexer(content);
  let operands: Obj[] = [];
  const num = (index: number) => {
    const value = operands[index];
    return typeof value === 'number' ? value : 0;
  };
  let guard = 0;
  while (!lexer.done && guard++ < 5_000_000) {
    const token = lexer.read();
    if (!(token instanceof Op)) {
      operands.push(token);
      continue;
    }
    switch (token.op) {
      case 'q':
        saved.push(ctm);
        break;
      case 'Q':
        ctm = saved.pop() ?? ctm;
        break;
      case 'cm':
        ctm = multiply([num(0), num(1), num(2), num(3), num(4), num(5)], ctm);
        break;
      case 'm':
      case 'l':
        point(num(0), num(1));
        break;
      case 'c':
        point(num(0), num(1));
        point(num(2), num(3));
        point(num(4), num(5));
        break;
      case 'v':
      case 'y':
        point(num(0), num(1));
        point(num(2), num(3));
        break;
      case 're':
        point(num(0), num(1));
        point(num(0) + num(2), num(1) + num(3));
        break;
      case 'S':
      case 's':
      case 'f':
      case 'F':
      case 'f*':
      case 'B':
      case 'B*':
      case 'b':
      case 'b*':
        paint();
        break;
      case 'n':
        path = null;
        break;
      case 'BT':
        tm = IDENTITY;
        lineStart = IDENTITY;
        break;
      case 'Tf': {
        const name = operands[0];
        const dict = name instanceof Name && fontDicts ? file.dict(fontDicts.get(name.name)) : null;
        if (dict) {
          let built = fonts.get(dict);
          if (!built) fonts.set(dict, (built = buildFont(file, dict)));
          font = built;
          // Without the six letters that mark a part of a font ("ABCDEF+Times-Bold").
          face = file.name(dict.get('BaseFont')).replace(/^[A-Z]{6}\+/, '');
        } else font = null;
        size = num(1);
        break;
      }
      case 'Tc':
        charSpace = num(0);
        break;
      case 'Tw':
        wordSpace = num(0);
        break;
      case 'Tz':
        scale = num(0) / 100;
        break;
      case 'TL':
        leading = num(0);
        break;
      case 'Td':
        newLine(num(0), num(1));
        break;
      case 'TD':
        leading = -num(1);
        newLine(num(0), num(1));
        break;
      case 'Tm':
        lineStart = [num(0), num(1), num(2), num(3), num(4), num(5)];
        tm = lineStart;
        break;
      case 'T*':
        newLine(0, -leading);
        break;
      case 'Tj':
        if (operands[0] instanceof Str) show(operands[0].bytes);
        break;
      case "'":
        newLine(0, -leading);
        if (operands[0] instanceof Str) show(operands[0].bytes);
        break;
      case '"':
        wordSpace = num(0);
        charSpace = num(1);
        newLine(0, -leading);
        if (operands[2] instanceof Str) show(operands[2].bytes);
        break;
      case 'TJ':
        for (const item of Array.isArray(operands[0]) ? operands[0] : []) {
          if (item instanceof Str) show(item.bytes);
          else if (typeof item === 'number') {
            tm = multiply([1, 0, 0, 1, (-item / 1000) * size * scale, 0], tm);
          }
        }
        break;
      case 'Do': {
        // A drawing kept apart from the page (a "form") may hold text too.
        const name = operands[0];
        const form = name instanceof Name && xObjects ? file.get(xObjects.get(name.name)) : null;
        if (form instanceof Stream && file.name(form.dict.get('Subtype')) === 'Form' && depth < 6) {
          const matrix = file.array(form.dict.get('Matrix')).map((value) => file.number(value));
          const placed = matrix.length === 6 ? multiply(matrix as Matrix, ctm) : ctm;
          const own = file.dict(form.dict.get('Resources')) ?? resources;
          runsOf(file, file.text(form), own, placed, fonts, counts, depth + 1, runs, marks);
        } else if (form instanceof Stream && file.name(form.dict.get('Subtype')) === 'Image') {
          path = null;
          picture();
        }
        break;
      }
      case 'BI': {
        // A picture written into the content: step over its bytes.
        const end = /[\s]EI(?=[\s]|$)/.exec(content.slice(lexer.i));
        lexer.i = end ? lexer.i + end.index + end[0].length : content.length;
        path = null;
        picture();
        break;
      }
      default:
        break;
    }
    operands = [];
  }
}

// ---------------------------------------------------------------- lines and paragraphs

interface Line {
  text: string;
  x: number;
  y: number;
  endX: number;
  size: number;
  /** Font of its first piece, and whether that is a bold one. */
  face?: string;
  strong?: boolean;
}

/** The gap, in ems, from which two runs of a line are two words. */
const WORD_GAP = 0.16;

/**
 * The same for one line. A line set tight to fit its column has narrower
 * spaces than that: there the gap is taken from the line's own spaces. Text
 * set letter by letter is left alone, its letters may simply be spread out.
 */
function wordGapOf(runs: Run[], size: number): number {
  const gaps: number[] = [];
  let letters = 0;
  runs.forEach((run, k) => {
    letters += run.text.trim().length;
    if (k > 0) gaps.push((run.x - runs[k - 1].endX) / size);
  });
  const wide = gaps.filter((gap) => gap > 0.08).sort((a, b) => a - b);
  if (wide.length < 3 || letters < 2.5 * runs.length) return WORD_GAP;
  return Math.max(0.08, Math.min(WORD_GAP, 0.6 * wide[Math.floor(wide.length / 2)]));
}

export function toLines(runs: Run[]): Line[] {
  const groups: { runs: Run[]; y: number; endX: number; size: number; dropCap: boolean }[] = [];
  let line: (typeof groups)[number] | null = null;
  for (const run of runs) {
    const size = Math.max(run.size, 1);
    const sameHeight = line !== null && Math.abs(run.y - line.y) < 0.4 * Math.max(size, line.size);
    // A small raised or lowered piece (a note number) belongs to its line.
    const raised =
      line !== null && run.size < 0.85 * line.size && Math.abs(run.y - line.y) < 0.7 * line.size;
    if (line && (sameHeight || raised) && run.x > line.endX - 1.5 * line.size) {
      // A large first letter (a drop capital): the line is the text after it.
      const first = line.runs[0];
      if (line.runs.length === 1 && first.text.trim().length === 1 && size < 0.6 * line.size) {
        line.size = size;
        line.y = run.y;
        line.dropCap = true;
      }
      line.runs.push(run);
      line.endX = Math.max(line.endX, run.endX);
      continue;
    }
    line = { runs: [run], y: run.y, endX: run.endX, size, dropCap: false };
    groups.push(line);
  }
  return groups
    .map((group) => {
      // The capital belongs to the word that follows it, and the lines beside
      // it start where that word does.
      const body = group.dropCap ? group.runs.slice(1) : group.runs;
      const wordGap = wordGapOf(body, group.size) * group.size;
      let text = group.dropCap ? group.runs[0].text.trim() : '';
      let endX = body[0].x;
      for (const run of body) {
        const spaced = text.endsWith(' ') || run.text.startsWith(' ');
        if (run !== body[0] && run.x - endX > wordGap && !spaced) text += ' ';
        text += run.text;
        endX = Math.max(endX, run.endX);
      }
      return {
        text: text.replace(/\s+/g, ' ').trim(),
        x: body[0].x,
        y: group.y,
        endX: group.endX,
        size: group.size,
        face: body[0].face,
        strong: body[0].strong,
      };
    })
    .filter((one) => one.text !== '');
}

const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** Groups the lines of a page into paragraphs; lines stay apart with "\n". */
export function toParagraphBlocks(lines: Line[]): string[] {
  return groupLines(lines).map((block) => block.map((line) => line.text).join('\n'));
}

function groupLines(lines: Line[]): Line[][] {
  if (lines.length === 0) return [];
  const steps: number[] = [];
  for (let k = 1; k < lines.length; k++) {
    const step = lines[k - 1].y - lines[k].y;
    if (Math.abs(lines[k].size - lines[k - 1].size) < 0.1 * lines[k].size) steps.push(step);
  }
  // Which way the page runs: in most files a lower line has a smaller y.
  const down = steps.filter((step) => step > 0).length >= steps.filter((step) => step < 0).length;
  const usual =
    median(steps.map((step) => (down ? step : -step)).filter((step) => step > 0)) ||
    1.2 * lines[0].size;

  const typical = median(lines.map((line) => line.size));
  const blocks: Line[][] = [[lines[0]]];
  for (let k = 1; k < lines.length; k++) {
    const before = lines[k - 1];
    const line = lines[k];
    const step = down ? before.y - line.y : line.y - before.y;
    const otherSize = Math.abs(line.size - before.size) > 0.12 * Math.max(line.size, before.size);
    // Large type (a title) has its lines further apart than the text has.
    const farApart = step > 1.45 * Math.max(usual, line.size);
    // Going back up the page is a new column or a box of its own.
    const jumpedBack = step < -0.5 * line.size;
    // The second line of a numbered or bulleted item starts further in: not a new paragraph.
    const listItem = /^(\(?\d{1,3}[.)]|[•◦▪–-])\s/.test(before.text);
    // Large type is often centred: its second line starts further in too.
    const large = line.size > 1.25 * typical;
    const indented = line.x > before.x + 0.9 * line.size && step > 0 && !listItem && !large;
    // A sentence that stops at the foot of a column goes on at the top of the next.
    const goesOn =
      jumpedBack && !otherSize && /[\p{L},;-]$/u.test(before.text) && /^\p{Ll}/u.test(line.text);
    if (!goesOn && (otherSize || farApart || jumpedBack || indented)) blocks.push([line]);
    else blocks[blocks.length - 1].push(line);
  }
  return blocks;
}

// ---------------------------------------------------------------- headings

const HEADING_MARK = '\u0002';
const SMALL_MARK = '\u0003';
const marked = (block: string) => block.startsWith(HEADING_MARK) || block.startsWith(SMALL_MARK);

/** A block's text and what it is: a heading (h), small print (s) or running text (p). */
export function styleOf(block: string): { kind: 'h' | 's' | 'p'; text: string } {
  if (block.startsWith(HEADING_MARK)) return { kind: 'h', text: block.slice(1) };
  if (block.startsWith(SMALL_MARK)) return { kind: 's', text: block.slice(1) };
  return { kind: 'p', text: block };
}
const plain = (block: string) => (marked(block) ? block.slice(1) : block);

/** "II. RELATED WORKS", "A. Character Coding", "3.2 Attention", "4 Results". */
const NUMBERED = /^(?:[IVXL]{1,5}\.|[A-Z]\.|\d{1,2}(?:\.\d{1,2}){0,3}\.?)\s+\p{Lu}/u;
const NAMED =
  /^(?:abstract|references|bibliography|acknowledge?ments?|appendix(?: [a-z\d]+)?|conclusions?|introduction)$/i;

interface Styled {
  lines: Line[];
  heading: boolean;
  small?: boolean;
}

/**
 * Tells the headings among the blocks: a short line with a number or a
 * well-known name, standing alone or set apart from the text below it by
 * its font or its length; and a short line in bold standing alone.
 */
function withHeadings(blocks: Line[][]): Styled[] {
  const out: Styled[] = [];
  // The size most of the page is set in, by the letters set in it.
  const letters = new Map<number, number>();
  for (const line of blocks.flat()) {
    const size = Math.round(line.size * 2) / 2;
    letters.set(size, (letters.get(size) ?? 0) + line.text.length);
  }
  const usual = [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  for (const block of blocks) {
    const size = median(block.map((line) => line.size));
    const length = block.reduce((sum, line) => sum + line.text.length, 0);
    // Large type: a title. Small type: a note, a caption, the references.
    if (usual > 0 && size > 1.25 * usual && length <= 200) {
      out.push({ lines: block, heading: true });
      continue;
    }
    const small = usual > 0 && size < 0.92 * usual;
    const first = block[0];
    const text = first.text;
    const words = text.split(' ').length;
    const titled =
      text.length <= 80 &&
      words <= 12 &&
      !/[.,;:]$/.test(text) &&
      (NUMBERED.test(text) || NAMED.test(text.replace(/^[IVXL\d.]+\s+/, '')));
    const bold =
      first.strong === true && words <= 8 && /^\p{Lu}/u.test(text) && !/[.,;:]$/.test(text);
    if (block.length === 1) {
      out.push({ lines: block, heading: titled || bold, small });
      continue;
    }
    const next = block[1];
    const right = Math.max(...block.map((line) => line.endX));
    const left = Math.min(...block.map((line) => line.x));
    const apart =
      first.face !== next.face ||
      Math.abs(first.size - next.size) > 0.5 ||
      first.endX < right - 0.25 * (right - left);
    // A short bold line right above lines that are not bold is a heading too.
    if ((titled && apart) || (bold && next.strong !== true && first.face !== next.face)) {
      out.push({ lines: [first], heading: true }, { lines: block.slice(1), heading: false, small });
    } else out.push({ lines: block, heading: false, small });
  }
  return out;
}

function textOf(block: Styled): string {
  const text = block.lines.map((line) => line.text).join('\n');
  // A caption is told by its words, wherever it is looked for: it carries no mark.
  if (CAPTION.test(text)) return text;
  return (block.heading ? HEADING_MARK : block.small ? SMALL_MARK : '') + text;
}

/** The blocks of a page, a heading marked as one (`headingOf`). */
export function toStyledBlocks(lines: Line[]): string[] {
  return withHeadings(groupLines(lines)).map(textOf);
}

// ---------------------------------------------------------------- figures and tables

/** "Fig. 3.", "Figure 3:", "TABLE II" on a line of its own: the start of a caption, not of a sentence. */
const CAPTION =
  /^(Fig(?:ure|\.)?|FIG(?:URE|\.)?|Table|TABLE)\s?(?:\d+(?:[-.–]\d+)*|[IVXLC]+)(?:\s?[.:]|$)/;

/** Whether a block of text is the caption of a figure or a table. */
export const isCaption = (block: string): boolean => CAPTION.test(block);

/** How far from its caption a figure may start. */
const CAPTION_REACH = 60;
/** Drawn things this close together are one figure. */
const DRAWN_GAP = 14;
/** A label this close to a figure is part of it. */
const LABEL_GAP = 8;
/** A block of at least this many characters is running text, never a label. */
const RUNNING_TEXT = 200;

const boxOfLine = (line: Line): Box => ({
  x0: line.x,
  y0: line.y - 0.25 * line.size,
  x1: line.endX,
  y1: line.y + 0.8 * line.size,
});
const around = (boxes: Box[]): Box => ({
  x0: Math.min(...boxes.map((box) => box.x0)),
  y0: Math.min(...boxes.map((box) => box.y0)),
  x1: Math.max(...boxes.map((box) => box.x1)),
  y1: Math.max(...boxes.map((box) => box.y1)),
});
/** The distance between two boxes; 0 when they touch or overlap. */
const gapBetween = (a: Box, b: Box): number =>
  Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
const overlapsAcross = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1;

export interface FigureRegion {
  box: Box;
  /** First line of the caption it belongs to. */
  caption: Line;
  /** The figure stands above its caption (a table usually below). */
  above: boolean;
}

/**
 * Finds the figures and tables of a page (y grows upwards): for every caption
 * the things drawn next to it, with the labels that belong to them. Running
 * text is never taken in, and a figure stays within the column of its caption.
 */
export function findFigures(lines: Line[], marks: Box[], page: Box): FigureRegion[] {
  const pageArea = (page.x1 - page.x0) * (page.y1 - page.y0);
  const drawn = marks.filter(
    (mark) =>
      (mark.x1 - mark.x0) * (mark.y1 - mark.y0) < 0.6 * pageArea &&
      mark.x1 > page.x0 &&
      mark.x0 < page.x1 &&
      mark.y1 > page.y0 &&
      mark.y0 < page.y1,
  );
  if (drawn.length === 0) return [];
  const blocks = groupLines(lines).map((block) => ({
    lines: block,
    box: around(block.map(boxOfLine)),
    caption: CAPTION.test(block[0].text),
    running: block.reduce((sum, line) => sum + line.text.length, 0) >= RUNNING_TEXT,
  }));
  const captions = blocks.filter((block) => block.caption);
  if (captions.length === 0) return [];
  const blockOf = new Map<Line, (typeof blocks)[number]>();
  for (const block of blocks) for (const line of block.lines) blockOf.set(line, block);
  const running = lines.filter((line) => blockOf.get(line)?.running && !blockOf.get(line)?.caption);

  const regions: FigureRegion[] = [];
  for (const caption of captions) {
    const centre = (caption.box.x0 + caption.box.x1) / 2;
    // The column the caption stands in: the running text above and below it.
    const column = running.filter((line) => line.x < centre && line.endX > centre);
    const left = column.length ? Math.min(...column.map((line) => line.x)) - 4 : -Infinity;
    const right = column.length ? Math.max(...column.map((line) => line.endX)) + 4 : Infinity;
    const inColumn = (box: Box) => box.x0 >= left && box.x1 <= right;

    const grow = (above: boolean): Box | null => {
      const beyond = (box: Box) =>
        above ? box.y0 >= caption.box.y1 - 2 : box.y1 <= caption.box.y0 + 2;
      const distance = (box: Box) => (above ? box.y0 - caption.box.y1 : caption.box.y0 - box.y1);
      const candidates = drawn.filter(
        (mark) => beyond(mark) && inColumn(mark) && overlapsAcross(mark, caption.box),
      );
      let seed: Box | null = null;
      for (const mark of candidates) {
        if (distance(mark) < CAPTION_REACH && (!seed || distance(mark) < distance(seed))) {
          seed = mark;
        }
      }
      if (!seed) return null;
      const reach = distance(seed);
      // Text or another caption between the two: the drawing belongs elsewhere.
      const blocked = blocks.some(
        (block) =>
          block !== caption &&
          (block.running || block.caption) &&
          beyond(block.box) &&
          distance(block.box) < reach &&
          overlapsAcross(block.box, caption.box),
      );
      if (blocked) return null;
      let box: Box = { ...seed };
      const open = new Set(drawn.filter((mark) => beyond(mark) && inColumn(mark)));
      const labels = new Set(
        lines.filter((line) => {
          const block = blockOf.get(line);
          return block !== caption && beyond(boxOfLine(line)) && inColumn(boxOfLine(line));
        }),
      );
      for (let changed = true; changed;) {
        changed = false;
        for (const mark of open) {
          // A table often has only rules across, far apart: the next rule of the
          // same width belongs to it when no running text stands between.
          const current = box;
          const rule =
            mark.y1 - mark.y0 < 2 &&
            Math.abs(mark.x0 - current.x0) < 6 &&
            Math.abs(mark.x1 - current.x1) < 6 &&
            !blocks.some(
              (block) =>
                (block.running || block.caption) &&
                overlapsAcross(block.box, mark) &&
                block.box.y0 < Math.max(mark.y1, current.y1) &&
                block.box.y1 > Math.min(mark.y0, current.y0),
            );
          if (rule || gapBetween(mark, box) < DRAWN_GAP) {
            box = around([box, mark]);
            open.delete(mark);
            changed = true;
          }
        }
        for (const line of labels) {
          const block = blockOf.get(line);
          const lineBox = boxOfLine(line);
          const inside =
            (lineBox.x0 + lineBox.x1) / 2 > box.x0 &&
            (lineBox.x0 + lineBox.x1) / 2 < box.x1 &&
            (lineBox.y0 + lineBox.y1) / 2 > box.y0 &&
            (lineBox.y0 + lineBox.y1) / 2 < box.y1;
          const label = !block?.running && !block?.caption && gapBetween(lineBox, box) < LABEL_GAP;
          if (inside || label) {
            box = around([box, lineBox]);
            labels.delete(line);
            changed = true;
          }
        }
      }
      return box;
    };

    const table = /^t/i.test(caption.lines[0].text);
    let above = !table;
    let box = grow(above);
    if (!box) {
      above = !above;
      box = grow(above);
    }
    if (!box) continue;
    const padded: Box = {
      x0: Math.max(page.x0, box.x0 - 3),
      y0: Math.max(page.y0, above ? Math.max(box.y0 - 3, caption.box.y1) : box.y0 - 3),
      x1: Math.min(page.x1, box.x1 + 3),
      y1: Math.min(page.y1, above ? box.y1 + 3 : Math.min(box.y1 + 3, caption.box.y0)),
    };
    if (padded.x1 - padded.x0 < 40 || padded.y1 - padded.y0 < 20) continue;
    const taken = regions.some(
      (other) =>
        overlapsAcross(other.box, padded) && other.box.y0 < padded.y1 && padded.y0 < other.box.y1,
    );
    if (!taken) regions.push({ box: padded, caption: caption.lines[0], above });
  }
  return regions;
}

/**
 * The blocks of a page with its figures and tables: what stands inside one is
 * left out of the text, and the figure takes its place beside its caption.
 */
export function pageBlocks(lines: Line[], marks: Box[], page: Box, pageIndex: number): string[] {
  const regions = findFigures(lines, marks, page);
  if (regions.length === 0) return toStyledBlocks(lines);
  const inside = (line: Line, box: Box) => {
    const x = (line.x + line.endX) / 2;
    const y = line.y + 0.3 * line.size;
    return x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1;
  };
  const kept = lines.filter((line) => !regions.some((region) => inside(line, region.box)));
  const width = page.x1 - page.x0;
  const height = page.y1 - page.y0;
  const blocks: string[] = [];
  for (const styled of withHeadings(groupLines(kept))) {
    const block = styled.lines;
    const text = textOf(styled);
    const own = regions
      .filter((region) => region.caption === block[0])
      .map((region) =>
        figureBlock({
          page: pageIndex,
          box: [
            (region.box.x0 - page.x0) / width,
            (page.y1 - region.box.y1) / height,
            (region.box.x1 - page.x0) / width,
            (page.y1 - region.box.y0) / height,
          ],
          aspect: (region.box.x1 - region.box.x0) / (region.box.y1 - region.box.y0),
        }),
      );
    const above = regions.some((region) => region.caption === block[0] && region.above);
    if (above) blocks.push(...own, text);
    else blocks.push(text, ...own);
  }
  return blocks;
}

/** A block that repeats on the pages is dropped when it is shorter than this (a licence line is long). */
const REPEAT = 240;
/** How many blocks at the end and the start of a page may stand between the halves of a paragraph. */
const ASIDE = 3;

/** What a running title keeps from page to page: its letters ("2158 JOURNAL, VOL. 21" and "JOURNAL, VOL. 21 2157"). */
const digitless = (text: string) =>
  plain(text)
    .replace(/[^\p{L}]+/gu, '')
    .toLowerCase();

/**
 * Drops what repeats on the pages (running titles, "Page 3 of 9") and bare
 * page numbers, and joins a paragraph that runs over a page break.
 */
export function tidyPages(pages: string[][]): string[][] {
  const seen = new Map<string, number>();
  for (const page of pages) {
    const texts = page.filter((block) => !block.startsWith(FIGURE_MARK) && block.length < REPEAT);
    for (const key of new Set(texts.map(digitless))) {
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  const often = Math.max(3, Math.ceil(pages.length * 0.4));
  const kept = pages.map((page) =>
    page.filter(
      (block) =>
        block.startsWith(FIGURE_MARK) ||
        (!/^[^\p{L}]*$/u.test(plain(block)) &&
          !(block.length < REPEAT && (seen.get(digitless(block)) ?? 0) >= often)),
    ),
  );
  for (let p = 1; p < kept.length; p++) {
    let from = p - 1;
    while (from >= 0 && kept[from].length === 0) from--;
    if (from < 0 || kept[p].length === 0) continue;
    // A footnote under the first half or a caption above the second may stand
    // between them: then the first half must be a real piece of text.
    const before = kept[from];
    const after = kept[p];
    const head = after.slice(0, ASIDE).findIndex((block) => /^\p{Ll}/u.test(block));
    if (head < 0) continue;
    let tail = -1;
    for (let k = before.length - 1; k >= Math.max(0, before.length - ASIDE); k--) {
      const adjacent = k === before.length - 1 && head === 0;
      if (marked(before[k])) continue;
      if (/[\p{L},;-]$/u.test(before[k]) && (adjacent || before[k].length > 60)) {
        tail = k;
        break;
      }
    }
    if (tail < 0) continue;
    before[tail] = `${before[tail]}\n${after[head]}`;
    after.splice(head, 1);
  }
  return kept;
}

// ---------------------------------------------------------------- the whole file

interface Page {
  content: string;
  resources: Dict | null;
  /** The part of the page that is drawn; null when the page is turned or gives none. */
  box: Box | null;
}

function pagesOf(file: PdfFile): Page[] {
  const trailerRoot = file.trailers.map((trailer) => file.dict(trailer.get('Root'))).find(Boolean);
  const root = trailerRoot ?? file.findType('Catalog');
  const pages: Page[] = [];
  const visited = new Set<Dict>();
  type Inherited = { resources: Dict | null; media: Obj | undefined; turned: boolean };
  const walk = (node: Dict | null, inherited: Inherited) => {
    if (!node || visited.has(node) || pages.length > 5000) return;
    visited.add(node);
    const resources = file.dict(node.get('Resources')) ?? inherited.resources;
    const media = node.get('MediaBox') ?? inherited.media;
    const turned = node.has('Rotate')
      ? file.number(node.get('Rotate')) % 360 !== 0
      : inherited.turned;
    const kids = node.get('Kids');
    if (kids !== undefined) {
      for (const kid of file.array(kids)) walk(file.dict(kid), { resources, media, turned });
      return;
    }
    const corners = file.array(node.get('CropBox') ?? media).map((value) => file.number(value));
    const box: Box | null =
      !turned && corners.length === 4
        ? {
            x0: Math.min(corners[0], corners[2]),
            y0: Math.min(corners[1], corners[3]),
            x1: Math.max(corners[0], corners[2]),
            y1: Math.max(corners[1], corners[3]),
          }
        : null;
    const content = file
      .array(node.get('Contents'))
      .map((part) => file.text(part))
      .join('\n');
    pages.push({ content, resources, box: box && box.x1 > box.x0 && box.y1 > box.y0 ? box : null });
  };
  walk(root ? file.dict(root.get('Pages')) : null, {
    resources: null,
    media: undefined,
    turned: false,
  });
  return pages;
}

export function readPdf(bytes: Uint8Array): PdfResult {
  const invalid: PdfResult = { ok: false, problem: 'invalid' };
  // The header may sit a little way in, after bytes a mail program added.
  if (!toLatin1(bytes.subarray(0, 1024)).includes('%PDF-')) return invalid;
  try {
    const file = new PdfFile(bytes);
    if (file.trailers.some((trailer) => trailer.has('Encrypt'))) {
      return { ok: false, problem: 'encrypted' };
    }
    const pages = pagesOf(file);
    if (pages.length === 0) return invalid;
    const fonts = new Map<Dict, Font>();
    const counts: Counts = { shown: 0, unknown: 0 };
    const blocks = pages.map((page, index) => {
      const runs: Run[] = [];
      const marks: Box[] = [];
      runsOf(file, page.content, page.resources, IDENTITY, fonts, counts, 0, runs, marks);
      const lines = toLines(runs);
      return page.box ? pageBlocks(lines, marks, page.box, index) : toStyledBlocks(lines);
    });
    const tidy = tidyPages(blocks);
    const letters = tidy
      .flat()
      .filter((block) => !block.startsWith(FIGURE_MARK))
      .join('')
      .replace(/[^\p{L}]/gu, '').length;
    // Nothing to read, or most glyphs could not be named.
    if (letters < 20 || counts.unknown > 0.3 * counts.shown)
      return { ok: false, problem: 'noText' };
    return { ok: true, pages: tidy };
  } catch {
    return invalid;
  }
}
