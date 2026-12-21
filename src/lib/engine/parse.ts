/**
 * Deterministic parser for typed or dictated meal descriptions (FR-09).
 * It only proposes CANDIDATE catalogue matches; the user must confirm food and portion.
 */

export interface ParseFood {
  id: string;
  name: string;
  localNames: string[];
}

export interface ParsedPhrase {
  phrase: string;
  quantity: number;
  quantityStated: boolean;
  matches: { id: string; name: string; confidence: number }[];
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  half: 0.5,
};

const STOP = new Set(["of", "with", "some", "and", "the", "plate", "plates", "bowl", "bowls", "cup", "cups", "glass", "piece", "pieces", "i", "had", "ate"]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t))
    .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t));
}

function similarity(phraseTokens: string[], candidate: string): number {
  const ct = tokens(candidate);
  if (!ct.length || !phraseTokens.length) return 0;
  const hits = ct.filter((t) => phraseTokens.some((p) => p === t || (p.length >= 4 && (t.startsWith(p) || p.startsWith(t))))).length;
  return hits / Math.max(ct.length, phraseTokens.length);
}

export function parseMealText(text: string, foods: ParseFood[], maxMatches = 3): ParsedPhrase[] {
  const phrases = text
    .split(/,|\band\b|\+|\n|;/i)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 10);

  return phrases.map((phrase) => {
    let quantity = 1;
    let quantityStated = false;
    let rest = phrase;
    const m = phrase.match(/^(\d+(?:\.\d+)?|[a-z]+)\s+(.*)$/i);
    if (m) {
      const word = m[1].toLowerCase();
      const n = /^\d/.test(word) ? Number(word) : NUMBER_WORDS[word];
      if (n !== undefined && Number.isFinite(n) && n > 0 && n <= 20) {
        quantity = n;
        quantityStated = !["a", "an"].includes(word);
        rest = m[2];
      }
    }
    const pt = tokens(rest);
    const matches = foods
      .map((f) => ({
        id: f.id,
        name: f.name,
        confidence: Math.max(similarity(pt, f.name), ...f.localNames.map((l) => similarity(pt, l)), 0),
      }))
      .filter((x) => x.confidence >= 0.34)
      .sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name))
      .slice(0, maxMatches)
      .map((x) => ({ ...x, confidence: Math.round(x.confidence * 100) / 100 }));
    return { phrase, quantity, quantityStated, matches };
  });
}
