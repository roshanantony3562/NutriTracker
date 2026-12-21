import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Optional: NEXT_DIST_DIR lets a verification build run beside `next dev` without sharing `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Profile photos are shrunk in the browser first; this leaves room for the original when a browser can't.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
