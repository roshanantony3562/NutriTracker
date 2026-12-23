/**
 * A same-site path from an untrusted ?next= value, or null.
 * Browsers read "/\host", "/<tab>/host" and "/.//host" as other sites, so checking for "//" is not enough.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || next.length > 2000 || !next.startsWith("/")) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return null;
  const base = "http://internal.invalid";
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return null;
  }
  const path = url.pathname + url.search + url.hash;
  return url.origin === base && !path.startsWith("//") ? path : null;
}
