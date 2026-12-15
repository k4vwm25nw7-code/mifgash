// Home hero handshake: size and gaps. Import-free so node --test can load it.
// The title's inset from the column edge is the hero padding plus the row padding
// (space.lg + space.sm). The art uses that same distance as the gap before the
// title and as its outer inset, so the three margins match on every width.

export const HANDSHAKE_ASPECT = 960 / 724;

// Resting hero: bar, the inset under it, one headline line, the gap, the search
// pill, and the gradient band the sheet overlaps. A taller illustration grows
// the hero past this floor; it does not shrink it.
export function heroChromeHeight(bar: number, pad: number, line: number, pill: number, below: number): number {
  return bar + pad + line + pad + pill + below;
}

// Row content already sits `inset` from both column edges. The art takes what
// remains after the title and one more inset (the gap).
export function heroArtWidth(rowContentWidth: number, titleWidth: number, inset: number): number {
  return rowContentWidth - titleWidth - inset;
}

export function heroArtFrame(inset: number) {
  return {
    gap: inset,
    box: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
      aspectRatio: HANDSHAKE_ASPECT,
    },
    image: {
      width: '100%' as const,
      height: '100%' as const,
    },
  };
}
