/** Where the top of the screen is in a text: a chunk of a block, so that it survives new lines. */
export interface Anchor {
  /** Block of the reader: 0 is the title, the paragraphs follow; past the last one is the end. */
  paragraph: number;
  /** First chunk of the line at the top. */
  chunk: number;
}

export const TEXT_START: Anchor = { paragraph: 0, chunk: 0 };

/** Every line of the text, top to bottom. */
export interface LineMap {
  /** Top of each line within the scrolled content. */
  tops: number[];
  /** The block each line belongs to. */
  paragraphs: number[];
  /**
   * Its number within the block. A picture above the block's text counts as
   * a line too, numbered below zero: the last one is -1.
   */
  lines: number[];
  /** How high each line is. */
  heights: number[];
  /** Bottom of the last block. */
  end: number;
}

/**
 * Lays the blocks out below each other. `lineCounts` holds the lines of each
 * block (an estimate for one that is not measured yet); the title, block 0,
 * has none here: it sits above `firstTop`. `leads` holds, per block, the
 * heights of the pictures that stand above its text; `blockLineHeights` the
 * line height of a block set in another size than the rest (a caption).
 */
export function mapLines(
  lineCounts: number[],
  lineHeight: number,
  firstTop: number,
  gap: number,
  leads: number[][] = [],
  blockLineHeights: (number | undefined)[] = [],
): LineMap {
  const map: LineMap = { tops: [], paragraphs: [], lines: [], heights: [], end: firstTop };
  let top = firstTop;
  for (let p = 1; p < lineCounts.length; p++) {
    const lead = leads[p] ?? [];
    lead.forEach((height, k) => {
      map.tops.push(top);
      map.paragraphs.push(p);
      map.lines.push(k - lead.length);
      map.heights.push(height);
      top += height;
    });
    const height = blockLineHeights[p] ?? lineHeight;
    for (let l = 0; l < lineCounts[p]; l++) {
      map.tops.push(top + l * height);
      map.paragraphs.push(p);
      map.lines.push(l);
      map.heights.push(height);
    }
    map.end = top + lineCounts[p] * height;
    top = map.end + gap;
  }
  return map;
}

/** Index of the first line whose top is at or below `y`; the number of lines when there is none. */
export function lineAt(map: LineMap, y: number): number {
  let low = 0;
  let high = map.tops.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (map.tops[middle] < y) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Index of line `line` of block `paragraph`; the number of lines when the block is past the end. */
export function lineIndex(map: LineMap, paragraph: number, line: number): number {
  let low = 0;
  let high = map.paragraphs.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (map.paragraphs[middle] < paragraph) low = middle + 1;
    else high = middle;
  }
  if (map.paragraphs[low] !== paragraph) return low;
  let index = low;
  while (map.paragraphs[index + 1] === paragraph && map.lines[index] < line) index++;
  return index;
}

/** Where a line (or, past the last one, the end of the text) is. */
export const topOf = (map: LineMap, index: number): number =>
  index < map.tops.length ? map.tops[index] : map.end;

/**
 * Cuts the text into pages of whole lines. Returns where each page starts:
 * the first at the top (with the title), every other at a line, `pad` above
 * it. What follows the text (`tail` high: sources, the "read" button) gets a
 * page of its own when the last page has no room for it.
 */
export function pageStarts(
  map: LineMap,
  lineHeight: number,
  viewport: number,
  tail = 0,
  pad = 0,
  headings: ReadonlySet<number> = new Set(),
  overhang = 0,
): number[] {
  const starts = [0];
  if (viewport <= 0) return starts;
  let start = 0;
  map.tops.forEach((top, index) => {
    // A line taller than the screen still gets its page.
    // The last line may reach `overhang` under the foot: that much of a
    // line's height is empty.
    const reach = map.lines[index] < 0 ? 0 : overhang;
    if (top + (map.heights[index] ?? lineHeight) - reach > start + viewport && top - pad > start) {
      // A heading is not left alone at the foot of a page: it goes over with
      // the block it stands above.
      let first = index;
      const above = map.paragraphs[index - 1];
      if (above !== map.paragraphs[index] && headings.has(above)) {
        while (first > 0 && map.paragraphs[first - 1] === above) first--;
      }
      start = map.tops[first] - pad > start ? map.tops[first] - pad : top - pad;
      starts.push(start);
    }
  });
  if (tail > 0 && map.end + tail > start + viewport && map.end > start) starts.push(map.end);
  return starts;
}

/** The page that shows `y`. */
export function pageOf(starts: number[], y: number): number {
  let page = 0;
  while (page + 1 < starts.length && starts[page + 1] <= y + 0.5) page++;
  return page;
}
