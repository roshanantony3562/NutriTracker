export const APP_TZ = process.env.APP_TZ || "Asia/Kolkata";

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !ISO_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function todayIso(tz = APP_TZ, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    now,
  );
}

export function hourNow(tz = APP_TZ, now = new Date()): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now);
  return Number(h) % 24;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function lastNDays(endIso: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(endIso, i - (n - 1)));
}

export function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

export function shortWeekday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(d);
}

/** A valid ISO date that is not in the future (in the app time zone). Logs can't be written ahead. */
export function isLoggableDate(v: unknown): v is string {
  return isIsoDate(v) && v <= todayIso();
}

/** Resolve a ?date= param, falling back to today; future dates are clamped to today. */
export function resolveDate(param: unknown): string {
  const today = todayIso();
  if (!isIsoDate(param)) return today;
  return param > today ? today : param;
}
