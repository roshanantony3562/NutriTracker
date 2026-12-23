/**
 * Server action arguments come from the network, so their TypeScript types prove nothing. An object such
 * as {"not": "x"} passed as an id would become a Prisma filter that matches many rows.
 */
export function isId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}
