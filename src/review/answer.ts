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
 * Answer options for a meaning question: the right note and up to three
 * different notes from other entries, shuffled. Returns null when there are
 * fewer than two other notes, because a choice between two is a coin toss.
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
  return shuffle([correct, ...shuffle(distinct).slice(0, 3)]);
}
