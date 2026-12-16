/**
 * Suggestions for a source name as the user types: names that start with the
 * typed text first, then names that contain it. With nothing typed, the first
 * candidates are offered as they are. A name equal to the typed text is left
 * out, since there is nothing left to complete.
 */
export function suggestSources(query: string, candidates: string[], limit = 5): string[] {
  const typed = query.trim().toLowerCase();
  const unique = [...new Map(candidates.map((name) => [name.toLowerCase(), name])).values()];
  if (!typed) return unique.slice(0, limit);
  const others = unique.filter((name) => name.toLowerCase() !== typed);
  const starts = others.filter((name) => name.toLowerCase().startsWith(typed));
  const contains = others.filter(
    (name) => !name.toLowerCase().startsWith(typed) && name.toLowerCase().includes(typed),
  );
  return [...starts, ...contains].slice(0, limit);
}
