/** Longest first-line excerpt a region's name carries before it is cut. */
const LABEL_EXCERPT_CHARS = 40;

/**
 * The accessible name of an overflowing block's scroll region: what it is
 * (filename, else language), then the start of its first non-blank line. Two
 * blocks of one language on a page (axe `landmark-unique`) are told apart by
 * how they begin, as a sighted reader tells them apart.
 */
export function codeRegionLabel(code: string, language?: string, filename?: string): string {
  const name = `Code: ${filename ?? language ?? 'snippet'}`;
  const first = code
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .find(Boolean);
  if (!first) return name;
  const excerpt = first.length > LABEL_EXCERPT_CHARS ? `${first.slice(0, LABEL_EXCERPT_CHARS).trimEnd()}…` : first;
  return `${name}, ${excerpt}`;
}
