/**
 * Glyphs for the landing page's feature list and, in part, the menu (NavGlyphs), drawn for Vital (not from the icon library):
 * solid shapes in the text colour with one coloured detail each, turmeric by default, on a 32px grid. Decorative.
 */
const SPICE = "var(--spice)";

export type GlyphProps = { className?: string; detail?: string };

export function Glyph({ children, className = "h-9 w-9" }: { children: React.ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`${className} shrink-0`} fill="currentColor" aria-hidden>
      {children}
    </svg>
  );
}

/** A bowl with two idlis. */
export const BowlGlyph = ({ detail = SPICE, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M5.5 14.5a5.25 5 0 0 1 10.5 0z" />
    <path d="M15.2 14.5a5.6 6.6 0 0 1 11.2 0z" fill={detail} />
    <path d="M2.5 17h27c0 5-3.2 8.6-7.6 10.1V29H10.1v-1.9C5.7 25.6 2.5 22 2.5 17z" />
  </Glyph>
);

/** Uneven bars, one short of the others: the nutrient that may be low. */
export const BarsGlyph = ({ detail = SPICE, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M3 10h5.500v18H3zM17 4h5.500v24H17zM24 13h5.500v15H24z" />
    <path d="M10 20h5.500v8H10z" fill={detail} />
  </Glyph>
);

/** A loaded dumbbell, tilted as if just put down. */
export const DumbbellGlyph = ({ detail = SPICE, className }: GlyphProps) => (
  <Glyph className={className}>
    <g transform="rotate(-32 16 16)">
      <path d="M11 14.200h10v3.600H11z" fill={detail} />
      <rect x="6.2" y="7.5" width="4.8" height="17" rx="1.4" />
      <rect x="21" y="7.5" width="4.8" height="17" rx="1.4" />
      <rect x="2" y="11" width="3.2" height="10" rx="1.2" />
      <rect x="26.8" y="11" width="3.2" height="10" rx="1.2" />
    </g>
  </Glyph>
);

/** A tumbler part full, with the goal marked above the water. */
export const TumblerGlyph = ({ detail = SPICE, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M5 3h18l-2 26H7zm2.7 2.5 1.6 21h9.400l1.6-21z" />
    <path d="M9.2 14.500c1.7-1.2 3.2-1.2 4.8 0s3.1 1.2 4.8 0L18 25.500h-8z" />
    <path d="M24.5 8.200H30v2.600h-5.700z" fill={detail} />
  </Glyph>
);

/** A flag on the higher of two peaks. */
export const PeakGlyph = ({ detail = SPICE, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M1.5 29 11.8 13.500l5 7.5 3.3-4.800L30.5 29z" />
    <path d="M10.7 2.500h2.200v9.300h-2.200z" />
    <path d="M12.9 2.8 22 6l-9.1 3.200z" fill={detail} />
  </Glyph>
);
