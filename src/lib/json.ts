/** Safe JSON helpers for list fields stored as strings in SQLite. */
export function parseList(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Like parseList but keeps null (= unknown) distinct from an empty list. */
export function parseNullableList(value: string | null | undefined): string[] | null {
  if (value === null || value === undefined) return null;
  return parseList(value);
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Turn "a, b ,c" into ["a","b","c"] (lower-cased, de-duplicated). */
export function csvToList(value: string | null | undefined): string[] {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 50);
}
