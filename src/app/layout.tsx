import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./glass.css"; // glass theme
import { GlassLens } from "@/components/GlassLens";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SaveNudge } from "@/components/saving";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: "Vital · Health & Fitness",
  description: "An explainable, culturally-aware nutrition decision-support prototype.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};

// The Content-Security-Policy nonce changes on every request, so no page may be prerendered with an old one.
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets env(safe-area-inset-*) report real insets so the bottom bar and padding clear the home indicator
  themeColor: "#0d4f52",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-dvh antialiased">
        <GlassLens /> {/* glass theme */}
        <OfflineBanner />
        <SaveNudge />
        {children}
      </body>
    </html>
  );
}
