// Home wordmark in the hero. Import-free so node --test can load it.
// The bundled PNG is the owner JPEG with only the plain purple margin cropped
// off; the pixels are copied, not redrawn.

// Cropped asset (assets/images/leenk-wordmark.png).
export const WORDMARK_PX_W = 975;
export const WORDMARK_PX_H = 501;
export const WORDMARK_ASPECT = WORDMARK_PX_W / WORDMARK_PX_H;

// Display width tracks the viewport and stays inside this band: tall enough
// for the slogan, short enough that the hero stays compact on a phone.
export const WORDMARK_MIN_WIDTH = 220;
export const WORDMARK_MAX_WIDTH = 360;
export const WORDMARK_WIDTH_VW = 78;
export const WORDMARK_WIDTH_RATIO = WORDMARK_WIDTH_VW / 100;

export function wordmarkWidthForViewport(viewport: number): number {
  return Math.min(WORDMARK_MAX_WIDTH, Math.max(WORDMARK_MIN_WIDTH, viewport * WORDMARK_WIDTH_RATIO));
}

export function wordmarkHeightForWidth(width: number): number {
  return width / WORDMARK_ASPECT;
}

// Same band as wordmarkWidthForViewport, as a CSS length so the static web
// export and the first client render share one rule (no window at build time).
export function wordmarkWidthCss(): string {
  return `clamp(${WORDMARK_MIN_WIDTH}px, ${WORDMARK_WIDTH_VW}vw, ${WORDMARK_MAX_WIDTH}px)`;
}

// Resting hero: the bar, the gap under it, the wordmark, the gap under the
// mark, the search pill, and the band the results sheet overlaps.
export function heroChromeHeight(
  bar: number,
  pad: number,
  mark: number,
  gap: number,
  pill: number,
  below: number,
): number {
  return bar + pad + mark + gap + pill + below;
}

// Scroll at which the pill has moved under the fixed bar. Includes the
// wordmark block so the mark finishes fading before the compact buttons
// cover it.
export function heroCollapseDistance(pad: number, mark: number, gap: number, pill: number): number {
  return pad + mark + gap + pill;
}
