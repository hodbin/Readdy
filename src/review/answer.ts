/** Lower-cased letters and digits only, so spacing, dots and quotes do not matter. */
function simplify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}'-]+/gu, ' ')
    .trim();
}

/**
 * Whether what the user typed is the saved word or phrase. A split phrase is
 * accepted with or without the gap: "gave … up", "gave ... up", "gave up".
 */
export function isTypedCorrect(typed: string, surface: string): boolean {
  const answer = simplify(typed);
  return answer !== '' && answer === simplify(surface);
}

/**
 * Number of slips between two strings: a letter added, dropped or replaced, or
 * two neighbouring letters swapped ("recieve"), each counted once.
 */
function editDistance(a: string, b: string): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        rows[i - 1][j] + 1,
        row[j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
      }
    }
    rows.push(row);
  }
  return rows[a.length][b.length];
}

export type TypedVerdict = 'correct' | 'close' | 'wrong';

/**
 * Judges a typed answer. "close" is a slip of the finger: one slip in a word
 * of five letters or more, two in one of nine or more. Short words get no
 * tolerance, because "form" and "from" are different words.
 */
export function judgeTyped(typed: string, surface: string): TypedVerdict {
  if (isTypedCorrect(typed, surface)) return 'correct';
  const answer = simplify(typed);
  const target = simplify(surface);
  if (answer === '') return 'wrong';
  const allowed = target.length >= 9 ? 2 : target.length >= 5 ? 1 : 0;
  return allowed > 0 && editDistance(answer, target) <= allowed ? 'close' : 'wrong';
}

/**
 * Answer options for a meaning question: the right note and up to three
 * different notes from other entries, shuffled. Options of the same shape as
 * the answer (one word, or several) are preferred, so the answer does not
 * stand out. Returns null when there are fewer than two other notes, because
 * a choice between two is a coin toss.
 *
 * @param random returns a number in [0, 1); injected so tests are repeatable
 */
export function buildChoices(
  correct: string,
  otherNotes: string[],
  random: () => number = Math.random,
): string[] | null {
  const shuffle = <T>(items: T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const seen = new Set([simplify(correct)]);
  const distinct: string[] = [];
  for (const note of otherNotes) {
    const key = simplify(note);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    distinct.push(note);
  }
  if (distinct.length < 2) return null;
  const isPhrase = (text: string) => simplify(text).includes(' ');
  const shuffled = shuffle(distinct);
  const sameShape = shuffled.filter((note) => isPhrase(note) === isPhrase(correct));
  const otherShape = shuffled.filter((note) => isPhrase(note) !== isPhrase(correct));
  return shuffle([correct, ...[...sameShape, ...otherShape].slice(0, 3)]);
}

/**
 * Answer options for a meaning that comes with a category (noun, verb, unit …):
 * the right meaning and three wrong ones of the same category, so that the
 * kind of word gives nothing away. The user's own words come first, the
 * meanings prepared with the texts fill up. A candidate sharing a synonym
 * with the answer, or with an option already taken, is skipped. Returns null
 * with fewer than two wrong answers.
 */
export function buildMeaningChoices(
  correct: string,
  own: string[],
  pool: string[],
  random: () => number = Math.random,
): string[] | null {
  const shuffle = <T>(items: T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const parts = (text: string) => text.split(/[,;]/).map(simplify).filter(Boolean);
  const taken = new Set(parts(correct));
  const wrong: string[] = [];
  for (const candidate of [...shuffle(own), ...shuffle(pool)]) {
    const mine = parts(candidate);
    if (mine.length === 0 || mine.some((part) => taken.has(part))) continue;
    mine.forEach((part) => taken.add(part));
    wrong.push(candidate);
    if (wrong.length === 3) break;
  }
  return wrong.length < 2 ? null : shuffle([correct, ...wrong]);
}

/** The first letter of every word, the rest as blanks: "gave … up" → "g___ … u_". */
export function letterHint(surface: string): string {
  return surface.replace(/[\p{L}\p{N}]+/gu, (word) => word[0] + '_'.repeat(word.length - 1));
}
