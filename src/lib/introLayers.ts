// Split the logo into three transparent layers by masking original pixels.
// Nothing is redrawn: each foreground pixel is copied onto exactly one layer.
// (0,0) must be the flat plate colour. Overlap pixels that are equally close
// to both hands stay on the hand that sits higher in the picture (in front).

export const INTRO_BG_MAX = 14;
export const INTRO_CORE_MIN = 46;
const SPARK_BAND = 0.4;

type Rgba = Uint8Array | Uint8ClampedArray | Buffer;

function dist(rgba: Rgba, i: number, plate: number[]) {
  const dr = rgba[i] - plate[0];
  const dg = rgba[i + 1] - plate[1];
  const db = rgba[i + 2] - plate[2];
  return Math.hypot(dr, dg, db);
}

function neighbours(x: number, y: number, w: number, h: number) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
  }
  return out;
}

export function assignIntroLayers(
  rgba: Rgba,
  w: number,
  h: number,
  opts: { bgMax?: number; coreMin?: number } = {},
) {
  const bgMax = opts.bgMax ?? INTRO_BG_MAX;
  const coreMin = opts.coreMin ?? INTRO_CORE_MIN;
  const plate = [rgba[0], rgba[1], rgba[2]];
  const n = w * h;
  const distance = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) distance[p] = dist(rgba, i, plate);

  const comp = new Int32Array(n);
  const comps: { id: number; count: number; cx: number; cy: number; touchL: boolean; touchR: boolean }[] = [];
  const stack: number[] = [];
  for (let p = 0; p < n; p++) {
    if (distance[p] <= coreMin || comp[p]) continue;
    const id = comps.length + 1;
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let touchL = false;
    let touchR = false;
    stack.push(p);
    comp[p] = id;
    while (stack.length) {
      const q = stack.pop();
      if (q === undefined) break;
      count++;
      const x = q % w;
      const y = (q / w) | 0;
      sumX += x;
      sumY += y;
      if (x === 0) touchL = true;
      if (x === w - 1) touchR = true;
      for (const r of neighbours(x, y, w, h)) {
        if (comp[r] || distance[r] <= coreMin) continue;
        comp[r] = id;
        stack.push(r);
      }
    }
    comps.push({ id, count, cx: sumX / count, cy: sumY / count, touchL, touchR });
  }

  const hands = comps.filter((c) => (c.touchL || c.touchR) && !(c.touchL && c.touchR));
  if (hands.length < 2) {
    throw new Error(`expected two hands, found ${hands.length} (cores ${comps.length})`);
  }
  const front = hands.reduce((a, b) => (a.cy <= b.cy ? a : b));
  const back = hands.reduce((a, b) => (a.cy >= b.cy ? a : b));
  const labelOf = new Map();
  for (const hand of hands) labelOf.set(hand.id, hand.touchL ? 1 : 2);
  for (const c of comps) {
    if (labelOf.has(c.id)) continue;
    if (c.touchL && c.touchR) throw new Error('a core touches both edges');
    labelOf.set(c.id, c.cy < SPARK_BAND * h ? 3 : (labelOf.get(back.id) ?? 0));
  }

  const label = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (comp[p]) label[p] = labelOf.get(comp[p]) ?? 0;

  // Nearest core wins. Seed the front hand first so a tie stays on it.
  const queue = new Int32Array(n);
  let qe = 0;
  for (const seed of [labelOf.get(front.id), labelOf.get(back.id), 3]) {
    for (let p = 0; p < n; p++) if (label[p] === seed) queue[qe++] = p;
  }
  let qs = 0;
  while (qs < qe) {
    const q = queue[qs++];
    const x = q % w;
    const y = (q / w) | 0;
    const lab = label[q];
    for (const r of neighbours(x, y, w, h)) {
      if (label[r] || distance[r] <= bgMax) continue;
      label[r] = lab;
      queue[qe++] = r;
    }
  }

  // Foreground islands (a highlight ringed by near-plate pixels) take the
  // nearest label. The search may cross the plate; only foreground is written.
  if (qe) {
    const owner = new Uint8Array(n);
    const seen = new Uint8Array(n);
    qs = 0;
    qe = 0;
    for (let p = 0; p < n; p++) {
      if (!label[p]) continue;
      owner[p] = label[p];
      seen[p] = 1;
      queue[qe++] = p;
    }
    while (qs < qe) {
      const q = queue[qs++];
      const x = q % w;
      const y = (q / w) | 0;
      for (const r of neighbours(x, y, w, h)) {
        if (seen[r]) continue;
        seen[r] = 1;
        owner[r] = owner[q];
        queue[qe++] = r;
      }
    }
    for (let p = 0; p < n; p++) {
      if (!label[p] && distance[p] > bgMax) label[p] = owner[p];
    }
  }

  const left = new Uint8Array(n * 4);
  const right = new Uint8Array(n * 4);
  const sparks = new Uint8Array(n * 4);
  const layers: (Uint8Array | null)[] = [null, left, right, sparks];
  let unassigned = 0;
  const counts = [0, 0, 0, 0];
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const lab = label[p];
    if (!lab) {
      if (distance[p] > bgMax) unassigned++;
      continue;
    }
    const layer = layers[lab];
    if (!layer) continue;
    layer[i] = rgba[i];
    layer[i + 1] = rgba[i + 1];
    layer[i + 2] = rgba[i + 2];
    layer[i + 3] = 255;
    counts[lab]++;
  }

  return {
    plate,
    left,
    right,
    sparks,
    front: labelOf.get(front.id) === 1 ? 'left' : 'right',
    counts: { left: counts[1], right: counts[2], sparks: counts[3] },
    unassigned,
    bgMax,
  };
}

/** Plate fill, then whichever layer owns the pixel. Throws if two layers claim it. */
export function compositeIntroLayers(plate: number[], left: Rgba, right: Rgba, sparks: Rgba, w: number, h: number) {
  const n = w * h;
  const out = new Uint8ClampedArray(n * 4);
  const layers = [left, right, sparks];
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    let hit = 0;
    let r = plate[0];
    let g = plate[1];
    let b = plate[2];
    for (const layer of layers) {
      if (!layer[i + 3]) continue;
      hit++;
      r = layer[i];
      g = layer[i + 1];
      b = layer[i + 2];
    }
    if (hit > 1) throw new Error(`pixel ${p} is on ${hit} layers`);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = 255;
  }
  return out;
}

export function introCompositeDiff(original: Rgba, composite: Rgba) {
  let max = 0;
  let changed = 0;
  const n = original.length / 4;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const d = Math.max(
      Math.abs(original[i] - composite[i]),
      Math.abs(original[i + 1] - composite[i + 1]),
      Math.abs(original[i + 2] - composite[i + 2]),
    );
    if (d > max) max = d;
    if (d) changed++;
  }
  return { max, changed, pixels: n };
}
