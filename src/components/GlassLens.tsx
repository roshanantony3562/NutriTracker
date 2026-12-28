/** Part of the glass theme (app/glass.css): bends what is behind a glass edge, as a lens does. Draws nothing itself. */
const MAP = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" preserveAspectRatio="none" viewBox="0 0 100 100"><defs><linearGradient id="x"><stop offset="0" stop-color="#f00"/><stop offset=".07" stop-color="#800000"/><stop offset=".93" stop-color="#800000"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop offset="0" stop-color="#0f0"/><stop offset=".3" stop-color="#008000"/><stop offset=".7" stop-color="#008000"/><stop offset="1" stop-color="#000"/></linearGradient></defs><rect width="100" height="100" fill="url(#x)"/><rect width="100" height="100" fill="url(#y)" style="mix-blend-mode:screen"/></svg>`;

export function GlassLens() {
  return (
    <svg aria-hidden width="0" height="0" className="pointer-events-none absolute">
      <filter id="glass-lens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feImage href={`data:image/svg+xml,${encodeURIComponent(MAP)}`} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="0.14" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
