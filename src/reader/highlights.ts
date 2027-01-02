/** The colours of the highlighter pens, in the order they are offered. */
export const MARK_COLORS = ['yellow', 'green', 'pink', 'blue'] as const;
export type MarkColor = (typeof MARK_COLORS)[number];

export function parseMarkColor(stored: string | null | undefined): MarkColor {
  return MARK_COLORS.find((one) => one === stored) ?? 'yellow';
}

/** A run of words of one sentence that the user marked, with a note if there is one. */
export interface Highlight {
  id: number;
  paragraph: number;
  sentence: number;
  /** The first and the last marked word of the sentence. */
  from: number;
  to: number;
  color: MarkColor;
  note: string | null;
}

/** A word of a paragraph: its sentence and its place among the sentence's words. */
export interface WordPlace {
  sentence: number;
  word: number;
}

/**
 * The runs a stroke of the pen covers, one a sentence, from the word it began
 * on to the word it has reached, in either direction. `wordCounts` is the
 * number of words of each sentence of the paragraph.
 */
export function strokeRuns(
  start: WordPlace,
  end: WordPlace,
  wordCounts: number[],
): { sentence: number; from: number; to: number }[] {
  const forward =
    start.sentence < end.sentence || (start.sentence === end.sentence && start.word <= end.word);
  const [first, last] = forward ? [start, end] : [end, start];
  const runs = [];
  for (let s = first.sentence; s <= last.sentence; s++) {
    const count = wordCounts[s] ?? 0;
    if (count === 0) continue;
    const from = s === first.sentence ? first.word : 0;
    const to = s === last.sentence ? last.word : count - 1;
    if (from <= to) runs.push({ sentence: s, from, to: Math.min(to, count - 1) });
  }
  return runs;
}

/**
 * What putting a new run into a paragraph does to the highlights already
 * there: those of the same sentence that it touches or overlaps are taken
 * out and the new one covers them too, keeping the first note among them.
 */
export function planStroke(
  existing: Highlight[],
  paragraph: number,
  run: { sentence: number; from: number; to: number },
): { remove: number[]; from: number; to: number; note: string | null } {
  let { from, to } = run;
  let note: string | null = null;
  const remove: number[] = [];
  const same = existing
    .filter((one) => one.paragraph === paragraph && one.sentence === run.sentence)
    .sort((a, b) => a.from - b.from);
  for (const one of same) {
    if (one.to < run.from - 1 || one.from > run.to + 1) continue;
    remove.push(one.id);
    from = Math.min(from, one.from);
    to = Math.max(to, one.to);
    note ??= one.note;
  }
  return { remove, from, to, note };
}

/** The highlight a word lies in, if any. */
export function highlightAt(
  highlights: Highlight[],
  paragraph: number,
  place: WordPlace,
): Highlight | undefined {
  return highlights.find(
    (one) =>
      one.paragraph === paragraph &&
      one.sentence === place.sentence &&
      one.from <= place.word &&
      place.word <= one.to,
  );
}

/** The colour of every marked word: by paragraph, then sentence, then word. */
export type MarkedWords = ReadonlyMap<number, MarkColor>[][];

const NONE: ReadonlyMap<number, MarkColor> = new Map();

/**
 * The marked words of a text laid out like the text: `shape` gives the number
 * of sentences of each paragraph. A sentence without a mark shares one empty
 * map, and a paragraph whose marks did not change keeps its array from
 * `before`, so that its lines are not drawn again.
 */
export function markedWords(
  highlights: Highlight[],
  shape: number[],
  before?: MarkedWords,
): MarkedWords {
  const byParagraph = new Map<number, Highlight[]>();
  for (const one of highlights) {
    const list = byParagraph.get(one.paragraph);
    if (list) list.push(one);
    else byParagraph.set(one.paragraph, [one]);
  }
  return shape.map((sentences, p) => {
    const list = byParagraph.get(p);
    const row: ReadonlyMap<number, MarkColor>[] = [];
    for (let s = 0; s < sentences; s++) {
      const here = list?.filter((one) => one.sentence === s);
      if (!here || here.length === 0) {
        row.push(NONE);
        continue;
      }
      const words = new Map<number, MarkColor>();
      for (const one of here) for (let w = one.from; w <= one.to; w++) words.set(w, one.color);
      row.push(words);
    }
    const old = before?.[p];
    return old && sameRow(old, row) ? old : row;
  });
}

function sameRow(a: ReadonlyMap<number, MarkColor>[], b: ReadonlyMap<number, MarkColor>[]) {
  if (a.length !== b.length) return false;
  return a.every((one, s) => {
    const other = b[s];
    if (one === other) return true;
    if (one.size !== other.size) return false;
    for (const [word, color] of one) if (other.get(word) !== color) return false;
    return true;
  });
}

/** A word of the text. */
export interface TextPlace extends WordPlace {
  paragraph: number;
}

/**
 * The runs of a stroke that may go over several paragraphs. `counts` gives,
 * for every paragraph, the number of words of each of its sentences.
 */
export function strokeAcross(
  start: TextPlace,
  end: TextPlace,
  counts: number[][],
): { paragraph: number; sentence: number; from: number; to: number }[] {
  const forward =
    start.paragraph < end.paragraph ||
    (start.paragraph === end.paragraph &&
      (start.sentence < end.sentence ||
        (start.sentence === end.sentence && start.word <= end.word)));
  const [first, last] = forward ? [start, end] : [end, start];
  const runs = [];
  for (let p = first.paragraph; p <= last.paragraph; p++) {
    const words = counts[p] ?? [];
    if (words.length === 0) continue;
    const from = p === first.paragraph ? first : { sentence: 0, word: 0 };
    const to =
      p === last.paragraph
        ? last
        : { sentence: words.length - 1, word: (words[words.length - 1] ?? 1) - 1 };
    for (const run of strokeRuns(from, to, words)) runs.push({ paragraph: p, ...run });
  }
  return runs;
}

/** Hands back the marked words, keeping what did not change from the time before. */
export function markedKeeper(): (highlights: Highlight[], shape: number[]) => MarkedWords {
  let before: MarkedWords | undefined;
  return (highlights, shape) => {
    before = markedWords(highlights, shape, before);
    return before;
  };
}
