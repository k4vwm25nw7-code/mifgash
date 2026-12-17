// Compact home header. Import-free so node --test can load it.
// The handshake asset stays in the repo; this screen no longer lays it out.

// Resting hero: the bar, the gap under it, the search pill, and the band the
// results sheet overlaps. No headline row.
export function heroChromeHeight(bar: number, pad: number, pill: number, below: number): number {
  return bar + pad + pill + below;
}

// Scroll at which the pill has moved fully under the fixed bar. The fade
// finishes here, so the compact buttons are ready as the pill leaves.
export function heroCollapseDistance(pad: number, pill: number): number {
  return pad + pill;
}
