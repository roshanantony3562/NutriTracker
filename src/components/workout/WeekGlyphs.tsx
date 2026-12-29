/** Glyphs for the days on the workout page's "This week" card, in the same hand as LandingGlyphs and NavGlyphs. */
import { Glyph, type GlyphProps } from "@/components/LandingGlyphs";

/** Rest day: a bed; the blanket is the coloured part. */
export const BedGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M2 6h3.200v13H30v8h-3.200v-3.500H5.200V27H2z" />
    <path d="M6.800 12.500h5.400a2.300 2.300 0 0 1 2.300 2.300v2.700H6.800z" />
    <path d="M16 17.500V13c0-1 .7-1.700 1.700-1.700H25c3 0 5 2.200 5 5v1.200z" fill={detail} />
  </Glyph>
);

/** Workout done: a medal with a tick cut out of it; the ribbon is the coloured part. */
export const MedalGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path d="M7 2h6.200l3.800 7.600-4.600 2.600zM25 2h-6.200L15 9.600l4.600 2.600z" fill={detail} />
    <path fillRule="evenodd" d="M16 10.500a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM11.900 19.400 9.800 21.500l4.800 4.800 7.700-7.700-2.100-2.100-5.600 5.600z" />
  </Glyph>
);

/** Workout missed: a calendar page crossed off; the cross is the coloured part. */
export const MissedGlyph = ({ detail, className }: GlyphProps) => (
  <Glyph className={className}>
    <path fillRule="evenodd" d="M8 2h3.200v3h9.600V2H24v3h5v24.500H3V5h5zM6 12.500v14h20v-14z" />
    <path d="m12.700 14.200 3.300 3.300 3.300-3.300 2 2-3.300 3.300 3.300 3.300-2 2-3.300-3.300-3.300 3.300-2-2 3.300-3.300-3.300-3.300z" fill={detail} />
  </Glyph>
);
