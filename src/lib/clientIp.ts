/**
 * The key to rate-limit an anonymous visitor by.
 *
 * Next.js passes on whatever X-Forwarded-For the visitor sent, so it can only be believed when a reverse
 * proxy we control adds the last entries. TRUSTED_PROXY_HOPS says how many such proxies there are; the
 * address is counted from the right, because everything further left can be made up by the visitor.
 * Vercel replaces the header with the real address, so there it is trusted without any setting.
 * Otherwise every anonymous visitor shares one bucket ("direct"), which can't be dodged with a header.
 */
export function clientKeyFrom(forwardedFor: string | null, hops = Number(process.env.TRUSTED_PROXY_HOPS || (process.env.VERCEL ? 1 : 0))): string {
  if (!Number.isInteger(hops) || hops < 1) return "direct";
  const chain = (forwardedFor ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return chain[chain.length - hops] ?? "direct";
}
