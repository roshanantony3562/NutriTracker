/** Splits `text` into plain and matching parts for highlighting. `terms` are lower-case words. */
export function highlightParts(text: string, terms: string[]): { text: string; hit: boolean }[] {
  const useful = [...new Set(terms)].filter((t) => /^[a-z0-9]{2,}$/.test(t)).sort((a, b) => b.length - a.length);
  if (!useful.length) return [{ text, hit: false }];
  const parts = text.split(new RegExp(`(${useful.join("|")})`, "gi"));
  return parts.map((t, i) => ({ text: t, hit: i % 2 === 1 })).filter((p) => p.text);
}
