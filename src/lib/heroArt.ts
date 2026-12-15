// Home hero handshake: size and gaps. Import-free so node --test can load it.
// The title's inset from the column edge is the hero padding plus the row's
// end spacer (space.lg + space.sm). The gap before the title uses that same
// distance. The art takes the free width until it is ART_LINE_RATIO headline
// lines tall; leftover width is shared by the two end spacers and the gap, so
// the three margins stay equal on every width.

export const HANDSHAKE_ASPECT = 960 / 724;

// Cap the drawing at 1.4 headline lines. Wider phones open the margins
// instead of growing the art.
export const ART_LINE_RATIO = 1.4;

// Dominates the margin spacers (flex-grow 1) so the art absorbs free width
// until maxWidth. The flex spec then hands leftover space back to the spacers.
export const HERO_ART_FLEX = 1000;

// Resting hero: bar, the inset under it, one headline line, the gap, the search
// pill, and the gradient band the sheet overlaps. A taller illustration grows
// the hero past this floor; it does not shrink it.
export function heroChromeHeight(bar: number, pad: number, line: number, pill: number, below: number): number {
  return bar + pad + line + pad + pill + below;
}

// Row content already sits `inset` from both column edges. The art takes what
// remains after the title and one more inset (the gap), before the height cap.
export function heroArtWidth(rowContentWidth: number, titleWidth: number, inset: number): number {
  return rowContentWidth - titleWidth - inset;
}

export function heroArtCap(line: number): { maxHeight: number; maxWidth: number } {
  const maxHeight = line * ART_LINE_RATIO;
  return { maxHeight, maxWidth: maxHeight * HANDSHAKE_ASPECT };
}

// Settled box once the height cap is applied. `outerPad` is the hero padding;
// `edge` is the end spacer's minimum (outerPad + edge === inset).
export function heroArtLayout(
  screen: number,
  outerPad: number,
  title: number,
  inset: number,
  edge: number,
  line: number,
): { width: number; height: number; margin: number } {
  const inner = screen - 2 * outerPad;
  const natural = inner - title - edge - inset - edge;
  const width = Math.min(Math.max(natural, 0), heroArtCap(line).maxWidth);
  const extra = Math.max(0, natural - width);
  return { width, height: width / HANDSHAKE_ASPECT, margin: outerPad + edge + extra / 3 };
}

export function heroArtFrame(inset: number, edge: number, line: number) {
  const cap = heroArtCap(line);
  // Basis matches the minimum. A zero basis lets the wider minimum (the gap)
  // stay put while the end spacers absorb the leftover, which opens the outer
  // inset past the gap.
  const spacer = (min: number) => ({ flexGrow: 1, flexShrink: 1, flexBasis: min, minWidth: min });
  return {
    gap: inset,
    edge,
    box: {
      flexGrow: HERO_ART_FLEX,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
      minHeight: 0,
      maxWidth: cap.maxWidth,
      maxHeight: cap.maxHeight,
      aspectRatio: HANDSHAKE_ASPECT,
    },
    edgeSpacer: spacer(edge),
    gapSpacer: spacer(inset),
    image: {
      width: '100%' as const,
      height: '100%' as const,
    },
  };
}
