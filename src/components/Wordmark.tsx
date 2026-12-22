import Image from "next/image";

/**
 * The Vital mark (navy + green ribbon "V" heart, from the user's logo) on a light tile, so it reads on
 * both the light pages and the dark aubergine sidebar. Source art: public/brand/vital-mark.png.
 */
export function LogoMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-[#f4f7f6] ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26) }}
      aria-hidden
    >
      <Image src="/brand/vital-mark.png" alt="" width={256} height={256} style={{ width: size * 0.84, height: size * 0.84 }} priority />
    </span>
  );
}

/** Logo mark plus the "VITAL" name and, optionally, the "Health & Fitness" line. */
export function Wordmark({ tone = "on-light", size = "md", tagline = true }: { tone?: "on-accent" | "on-light"; size?: "md" | "lg"; tagline?: boolean }) {
  const ink = tone === "on-accent" ? "text-accent-ink" : "text-[#101b2d]";
  return (
    <span className="inline-flex items-center gap-2.5 leading-none">
      <LogoMark size={size === "lg" ? 48 : 38} />
      <span className="flex flex-col">
        <span className={`font-display font-extrabold tracking-[0.04em] ${size === "lg" ? "text-h1" : "text-heading"} ${ink}`}>VITAL</span>
        {tagline && (
          <span className={`mt-1 text-[0.6rem] font-semibold tracking-[0.18em] ${tone === "on-accent" ? "text-on-accent-muted" : "text-muted"}`}>HEALTH &amp; FITNESS</span>
        )}
      </span>
    </span>
  );
}
