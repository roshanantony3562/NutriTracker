import { NextResponse, type NextRequest } from "next/server";
import { takeRequest } from "@/lib/rateLimit";
import { contentSecurityPolicy, isCrossSiteWrite } from "@/lib/requestGuard";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/** Open without a session. Signed-in visitors are sent on by the pages themselves (they can check
 *  the database, e.g. that the cookie isn't from before a password change; this can't). */
const PUBLIC = ["/", "/login", "/signup", "/signup/verify", "/api/cron/keep-alive"]; // the cron route checks its own secret

/** Anonymous forms (sign-in, sign-up) are tiny; photo uploads need a session. */
const MAX_ANONYMOUS_BODY = 64 * 1024;

/** Continue to the page with a fresh CSP nonce; Next.js reads it from the request header and tags its scripts. */
function proceed(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, req.nextUrl.pathname);
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

function refuse(status: number, error: string, headers: Record<string, string> = {}) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (isCrossSiteWrite(req.method, req.headers)) return refuse(403, "Cross-site request refused");

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) {
    const wait = takeRequest(session.userId, req.method, pathname);
    if (wait > 0) return refuse(429, "Too many requests. Please slow down.", { "Retry-After": String(Math.ceil(wait / 1000)) });
  } else if (Number(req.headers.get("content-length") ?? 0) > MAX_ANONYMOUS_BODY) {
    return refuse(413, "Request too large");
  }
  if (PUBLIC.includes(pathname)) return proceed(req);
  if (!session) {
    if (pathname.startsWith("/api/")) return refuse(401, "Not signed in");
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + req.nextUrl.search); // keep ?date=, ?food= etc. through sign-in
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/admin") && session.role !== "admin") {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }
  return proceed(req);
}

// Only real static files skip this. "/food/<id>" is a page, so just the image files under /food/ are left out.
export const config = {
  matcher: ["/((?!_next/static|_next/image|food/[^?]*\\.jpg$|food/kinds/[a-z0-9-]+\\.webp$|brand/|favicon\\.ico$|favicon-32\\.png$|icon-192\\.png$|icon-512\\.png$|icon-maskable-512\\.png$|apple-touch-icon\\.png$|manifest\\.webmanifest$).*)"],
};
