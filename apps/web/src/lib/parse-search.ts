// Greedy first group, so the last separator wins: "built in wardrobes in Laval" keeps "built in wardrobes".
const WORD_SEPARATOR = /^(.+)\s(?:in|near|around|à|au|aux|dans|près de|pres de)\s(.+)$/iu;
// The comma is only a fallback, and the first one splits, because a place often has its own: "Laval, QC".
const COMMA_SEPARATOR = /^(.+?),(.+)$/u;

/** Splits "plumbers in Laval, QC" or "plombiers à Laval" into a niche and a place. */
export function parseSearch(input: string): { niche: string; where: string } {
  const text = input.trim().replace(/\s+/g, " ");
  for (const separator of [WORD_SEPARATOR, COMMA_SEPARATOR]) {
    const match = separator.exec(text);
    const niche = match?.[1]?.trim();
    const where = match?.[2]?.trim();
    if (niche && where) return { niche, where };
  }
  return { niche: text, where: "" };
}
