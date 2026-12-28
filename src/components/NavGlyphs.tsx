/**
 * Glyphs for the sidebar and the side menu, in the same hand as LandingGlyphs: solid shapes in the text colour,
 * one part in the page's own colour (`detail`). Bowl, bars, dumbbell and peak are shared with the landing page.
 */
import { Glyph, type GlyphProps } from "./LandingGlyphs";

/** A small house with a chimney; the door is the coloured part. */
export const HouseGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M22 4.500h4.200v6.300L22 7.200z" />
    <path fillRule="evenodd" d="M16 3 1.8 15.200l2 2.400L5.500 16.200V29h21V16.200l1.700 1.400 2-2.400zm-3.700 26V19.500h7.400V29z" />
    <path d="M13.400 20.600h5.200V29h-5.200z" fill={detail} />
  </Glyph>
);

/** Vital's own drop character, with its leaf. */
export const DropBotGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M15 7.500c5 5 9.500 9.300 9.500 14A9.300 9.300 0 0 1 15 30.500a9.300 9.300 0 0 1-9.500-9c0-4.700 4.500-9 9.500-14zM10.700 17.800a3.600 3.600 0 0 0 0 7.200h8.600a3.600 3.600 0 0 0 0-7.200z" />
    <circle cx="11.700" cy="21.400" r="1.500" />
    <circle cx="18.300" cy="21.400" r="1.500" />
    <path d="M15.200 7.300c-.4-4 2.800-6.300 8.800-6-.3 4.600-3.600 7.200-8.800 6z" fill={detail} />
  </Glyph>
);

/** A tumbler; the water is the coloured part. */
export const WaterGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M5 2.500h22L24.500 30h-17zM8 5.300l2 21.900h12l2-21.900z" />
    <path d="M10.200 13.500c2-1.500 3.900-1.500 5.800 0s3.800 1.500 5.800 0l-1.100 12.200h-9.400z" fill={detail} />
  </Glyph>
);

/** Bathroom scales seen from above; the dial is the coloured part. */
export const ScalesGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M7 3h18a4.500 4.500 0 0 1 4.500 4.500v17A4.500 4.500 0 0 1 25 29H7a4.500 4.500 0 0 1-4.500-4.500v-17A4.500 4.500 0 0 1 7 3zm9 3a9 9 0 0 0-8.500 6l3.400 4.500h10.200l3.400-4.500A9 9 0 0 0 16 6z" />
    <path d="M16 7.800a7.200 7.200 0 0 0-6.400 3.900l2.200 3h2.700l3.300-5 1.300.9-2.700 4.100h3.800l2.200-3A7.200 7.200 0 0 0 16 7.800z" fill={detail} />
  </Glyph>
);

/** Head and shoulders; the shirt is the coloured part. */
export const PersonGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M16 2.500c3.900 0 6.300 2.700 6.300 6.500S19.700 16.200 16 16.200 9.700 12.800 9.700 9 12.100 2.500 16 2.500z" />
    <path d="M3 29.500c0-6.500 3.600-10.300 8.600-11.300L16 23l4.400-4.800c5 1 8.600 4.800 8.600 11.300z" fill={detail} />
  </Glyph>
);

/** A door key; the tag on it is the coloured part. */
export const KeyGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M20.500 2.500a9 9 0 1 1-4.300 16.900L13 22.600h-3.200v3.200H6.600V29H2v-4.800L12.600 13.600A9 9 0 0 1 20.500 2.500zm2.200 4a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z" />
    <path d="M19.500 22.500h8.700L30 26l-1.800 3.500h-8.700z" fill={detail} />
  </Glyph>
);

/** An open doorway; the arrow out is the coloured part. */
export const ExitGlyph = ({ detail = "#ffb3bf", className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M3 3h14.500v5.500h-3V6H6v20h8.500v-2.500h3V29H3z" />
    <path d="M11 14h10.500V9L30 16l-8.500 7v-5H11z" fill={detail} />
  </Glyph>
);
