/** The app mark: a turmeric tile holding an aubergine bowl of rice with a curry leaf. Flat colour, one SVG. */
export function LogoMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#f4b41a" />
      {/* curry leaf */}
      <path d="M33 23.5c1.6-7 6.6-11 13.6-11.2-.9 7-6 11.3-13.6 11.2z" fill="#2e9e4f" />
      <path d="M33 23.5c3.2-3.4 6.6-6 10-7.6" fill="none" stroke="#1d6b34" strokeWidth="1.6" strokeLinecap="round" />
      {/* rice */}
      <path d="M16.5 34c1.4-7.2 8-12 15.5-12s14.1 4.8 15.5 12z" fill="#fff" />
      <circle cx="38.5" cy="28.5" r="2.6" fill="#cf3a1f" />
      {/* bowl */}
      <path d="M12 33.5h40c0 10.2-8.9 18-20 18s-20-7.8-20-18z" fill="#3a1d3f" />
      <path d="M24 55h16" stroke="#3a1d3f" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

/** Logo mark plus the "NutriTrack" name. */
export function Wordmark({ tone = "on-light", size = "md" }: { tone?: "on-accent" | "on-light"; size?: "md" | "lg" }) {
  return (
    <span className="inline-flex items-center gap-2.5 leading-none">
      <LogoMark size={size === "lg" ? 48 : 36} />
      <span className={`font-display font-extrabold tracking-[-0.03em] ${size === "lg" ? "text-h1" : "text-heading"} ${tone === "on-accent" ? "text-accent-ink" : "text-accent-night"}`}>
        NutriTrack
      </span>
    </span>
  );
}
