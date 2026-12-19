/**
 * How the simple fonts of a PDF name their glyphs: the three built-in code
 * tables and the glyph names ("quoteright", "eacute") that a font may list
 * instead. Only what running text needs; symbols a table lacks read as "".
 */

const ascii = (): string[] => {
  const table = new Array<string>(256).fill('');
  for (let code = 32; code < 127; code++) table[code] = String.fromCharCode(code);
  return table;
};

const withCodes = (table: string[], codes: Record<number, string>): string[] => {
  for (const [code, text] of Object.entries(codes)) table[Number(code)] = text;
  return table;
};

/** Windows Latin 1 (code page 1252). */
export const WIN_ANSI: string[] = (() => {
  const table = ascii();
  for (let code = 160; code < 256; code++) table[code] = String.fromCharCode(code);
  table[160] = ' ';
  table[173] = '-';
  return withCodes(table, {
    128: '€',
    130: '‚',
    131: 'ƒ',
    132: '„',
    133: '…',
    134: '†',
    135: '‡',
    136: 'ˆ',
    137: '‰',
    138: 'Š',
    139: '‹',
    140: 'Œ',
    142: 'Ž',
    145: '‘',
    146: '’',
    147: '“',
    148: '”',
    149: '•',
    150: '–',
    151: '—',
    152: '˜',
    153: '™',
    154: 'š',
    155: '›',
    156: 'œ',
    158: 'ž',
    159: 'Ÿ',
  });
})();

/** Mac OS Roman, codes 128–255. */
const MAC_HIGH =
  'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uF8FFÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
export const MAC_ROMAN: string[] = (() => {
  const table = ascii();
  [...MAC_HIGH].forEach((char, index) => {
    table[128 + index] = char === '\uF8FF' ? '' : char;
  });
  return table;
})();

/** Adobe's standard encoding: ASCII with typographic quotes and its own upper half. */
export const STANDARD: string[] = withCodes(ascii(), {
  39: '’',
  96: '‘',
  161: '¡',
  162: '¢',
  163: '£',
  164: '⁄',
  165: '¥',
  166: 'ƒ',
  167: '§',
  168: '¤',
  169: "'",
  170: '“',
  171: '«',
  172: '‹',
  173: '›',
  174: 'ﬁ',
  175: 'ﬂ',
  177: '–',
  178: '†',
  179: '‡',
  180: '·',
  182: '¶',
  183: '•',
  184: '‚',
  185: '„',
  186: '”',
  187: '»',
  188: '…',
  189: '‰',
  191: '¿',
  193: '`',
  194: '´',
  195: 'ˆ',
  196: '˜',
  197: '¯',
  198: '˘',
  199: '˙',
  200: '¨',
  202: '˚',
  203: '¸',
  205: '˝',
  206: '˛',
  207: 'ˇ',
  208: '—',
  225: 'Æ',
  227: 'ª',
  232: 'Ł',
  233: 'Ø',
  234: 'Œ',
  235: 'º',
  241: 'æ',
  245: 'ı',
  248: 'ł',
  249: 'ø',
  250: 'œ',
  251: 'ß',
});

const NAMES: Record<string, string> = {
  space: ' ',
  exclam: '!',
  quotedbl: '"',
  numbersign: '#',
  dollar: '$',
  percent: '%',
  ampersand: '&',
  quotesingle: "'",
  parenleft: '(',
  parenright: ')',
  asterisk: '*',
  plus: '+',
  comma: ',',
  hyphen: '-',
  minus: '−',
  period: '.',
  slash: '/',
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  colon: ':',
  semicolon: ';',
  less: '<',
  equal: '=',
  greater: '>',
  question: '?',
  at: '@',
  bracketleft: '[',
  backslash: '\\',
  bracketright: ']',
  asciicircum: '^',
  underscore: '_',
  grave: '`',
  braceleft: '{',
  bar: '|',
  braceright: '}',
  asciitilde: '~',
  quoteleft: '‘',
  quoteright: '’',
  quotedblleft: '“',
  quotedblright: '”',
  quotesinglbase: '‚',
  quotedblbase: '„',
  guillemotleft: '«',
  guillemotright: '»',
  guilsinglleft: '‹',
  guilsinglright: '›',
  endash: '–',
  emdash: '—',
  ellipsis: '…',
  bullet: '•',
  periodcentered: '·',
  dagger: '†',
  daggerdbl: '‡',
  section: '§',
  paragraph: '¶',
  degree: '°',
  copyright: '©',
  registered: '®',
  trademark: '™',
  sterling: '£',
  Euro: '€',
  yen: '¥',
  cent: '¢',
  multiply: '×',
  divide: '÷',
  plusminus: '±',
  fraction: '⁄',
  exclamdown: '¡',
  questiondown: '¿',
  nbspace: ' ',
  sfthyphen: '-',
  ff: 'ff',
  fi: 'fi',
  fl: 'fl',
  ffi: 'ffi',
  ffl: 'ffl',
  germandbls: 'ß',
  ae: 'æ',
  AE: 'Æ',
  oe: 'œ',
  OE: 'Œ',
  oslash: 'ø',
  Oslash: 'Ø',
  lslash: 'ł',
  Lslash: 'Ł',
  dotlessi: 'ı',
  Idotaccent: 'İ',
  eth: 'ð',
  Eth: 'Ð',
  thorn: 'þ',
  Thorn: 'Þ',
  mu: 'µ',
};

// "eacute" is "e" with the combining acute accent, and so on.
const ACCENTS: Record<string, string> = {
  acute: '\u0301',
  grave: '\u0300',
  circumflex: '\u0302',
  dieresis: '\u0308',
  tilde: '\u0303',
  cedilla: '\u0327',
  caron: '\u030C',
  ring: '\u030A',
  breve: '\u0306',
  macron: '\u0304',
  ogonek: '\u0328',
  dotaccent: '\u0307',
};

/** The characters a glyph name stands for; null when the name is not known. */
export function glyphToText(name: string): string | null {
  if (name in NAMES) return NAMES[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  const uni = /^uni([0-9A-Fa-f]{4})$/.exec(name) ?? /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (uni) {
    const code = parseInt(uni[1], 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
  }
  const accented = /^([A-Za-z])([a-z]+)$/.exec(name);
  if (accented && accented[2] in ACCENTS) {
    return (accented[1] + ACCENTS[accented[2]]).normalize('NFC');
  }
  // "f_i" and "a.sc" are variants of plainer names.
  const plain = name.split('.')[0];
  if (plain !== name && plain) return glyphToText(plain);
  if (name.includes('_')) {
    const parts = name.split('_').map(glyphToText);
    return parts.every((part) => part !== null) ? parts.join('') : null;
  }
  return null;
}
