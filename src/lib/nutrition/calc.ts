import { NUTRIENT_KEYS, type NutrientKey, type NutrientValues, emptyNutrients } from "./types";

export function round(value: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(value * f) / f;
}

/** Convert a serving quantity into grams (or ml). */
export function servingToGrams(quantity: number, gramsPerServing: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be a positive number");
  if (!Number.isFinite(gramsPerServing) || gramsPerServing <= 0)
    throw new Error("Serving weight must be a positive number");
  return round(quantity * gramsPerServing);
}

/**
 * Scale nutrient values stored per `referenceQty` (usually 100 g) to `grams`.
 * Unknown (null) values stay unknown.
 */
export function scaleNutrients(per: NutrientValues, referenceQty: number, grams: number): NutrientValues {
  if (!Number.isFinite(referenceQty) || referenceQty <= 0) throw new Error("Reference quantity must be positive");
  if (!Number.isFinite(grams) || grams < 0) throw new Error("Quantity must be zero or more");
  const factor = grams / referenceQty;
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = per[k];
    out[k] = v === null || v === undefined ? null : round(v * factor);
  }
  return out;
}

export interface Coverage {
  known: number;
  total: number;
}

export interface AggregateResult {
  /** Sum of known values. null when no item has data for the nutrient. */
  totals: NutrientValues;
  /** How many items had data for each nutrient (missing-data indicator). */
  coverage: Record<NutrientKey, Coverage>;
  itemCount: number;
}

/**
 * Aggregate nutrients across logged items while preserving missing-data indicators.
 * A partial total (some items unknown) is a lower bound and is flagged via coverage.
 */
export function aggregateNutrients(items: NutrientValues[]): AggregateResult {
  const totals = emptyNutrients();
  const coverage = Object.fromEntries(
    NUTRIENT_KEYS.map((k) => [k, { known: 0, total: items.length }]),
  ) as Record<NutrientKey, Coverage>;

  for (const k of NUTRIENT_KEYS) {
    let sum = 0;
    for (const item of items) {
      const v = item[k];
      if (v !== null && v !== undefined) {
        sum += v;
        coverage[k].known += 1;
      }
    }
    totals[k] = coverage[k].known > 0 ? round(sum) : null;
  }
  return { totals, coverage, itemCount: items.length };
}

export function isPartial(c: Coverage): boolean {
  return c.known > 0 && c.known < c.total;
}

export function coverageRatio(c: Coverage): number {
  return c.total === 0 ? 0 : c.known / c.total;
}

export function addNutrients(a: NutrientValues, b: NutrientValues): NutrientValues {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const x = a[k];
    const y = b[k];
    out[k] = x === null && y === null ? null : round((x ?? 0) + (y ?? 0));
  }
  return out;
}

export function pickNutrients(row: Partial<Record<NutrientKey, number | null>> | null | undefined): NutrientValues {
  const out = emptyNutrients();
  if (!row) return out;
  for (const k of NUTRIENT_KEYS) {
    const v = row[k];
    out[k] = typeof v === "number" && Number.isFinite(v) ? v : null;
  }
  return out;
}
