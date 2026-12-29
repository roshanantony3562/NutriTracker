import { isLoggableDate } from "./dates";
import { isMealType } from "./nutrition/types";

/** The day and meal being logged as "?date=…&meal=…", so a detour to a food page doesn't lose them. "" when neither is given. */
export function diaryQuery(sp: { date?: unknown; meal?: unknown }): string {
  const q = new URLSearchParams();
  if (isLoggableDate(sp.date)) q.set("date", sp.date);
  if (typeof sp.meal === "string" && isMealType(sp.meal)) q.set("meal", sp.meal);
  return q.size ? `?${q}` : "";
}
