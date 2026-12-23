import type { NextConfig } from "next";

/** Sent with every response. The Content-Security-Policy is added in src/middleware.ts (it needs a per-request nonce). */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone is for voice logging; food photos use the phone's own camera app, which needs no permission here.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // Browsers ignore this over plain http, so localhost is unaffected.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // The image optimiser only ever needs these folders.
  images: { localPatterns: [{ pathname: "/food/**", search: "" }, { pathname: "/brand/**", search: "" }] },
  // Optional: NEXT_DIST_DIR lets a verification build run beside `next dev` without sharing `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Profile photos are shrunk in the browser first; this leaves room for the original when a browser can't.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
