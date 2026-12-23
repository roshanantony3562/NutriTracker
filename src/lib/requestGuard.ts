/** Edge-safe request checks used by the middleware. */

/**
 * True when a state-changing request was sent by another site (CSRF). Backs up the SameSite cookie and
 * Next.js' own Origin check. Requests with neither header come from non-browsers, which hold no victim's cookie.
 */
export function isCrossSiteWrite(method: string, headers: Headers): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = headers.get("origin");
  if (!origin) return false;
  const host = headers.get("x-forwarded-host")?.split(",")[0].trim() || headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true; // "null" or malformed
  }
}

/** Hosts the unlinked /hero-demo page needs for its Unicorn Studio scene. No other page may contact them. */
const HERO_HOSTS = "https://assets.unicorn.studio https://storage.googleapis.com";

export function contentSecurityPolicy(nonce: string, pathname: string, dev = process.env.NODE_ENV !== "production"): string {
  const extra = pathname === "/hero-demo" ? ` ${HERO_HOSTS}` : "";
  return [
    "default-src 'self'",
    // React's dev tools need eval; production never gets it.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React style={{…}} props are inline style attributes, which nonces can't cover.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${extra}`,
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}${extra}`,
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
