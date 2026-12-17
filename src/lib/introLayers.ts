// Split the logo into the intro layers by masking original pixels: the left
// hand with its arm, the right hand with its arm, and the three sparks.
// Nothing is redrawn. The outer plate becomes transparent; pixels on the soft
// rim between a stroke and the plate keep their colour as alpha over the plate
// (so the edge stays smooth with no purple fringe). The two hands are told apart
// by the dark outlines inside the clasp: each hand is the light area reachable
// from its own side of the picture without crossing an outline. A fingertip the
// front hand wraps around the other one is cut off by that outline, so it touches
// neither edge; it belongs to the hand in front, crease and all. The
// outlines go to the hand in front, so stacking the layers on the plate gives the logo.
// The picture's corner must be plate.

// Distance from the plate colour within which a pixel is plate: first to find
// the plate around the corner, then to cut the strokes out of it.
const PLATE_PROBE = 14;
export const INTRO_BG_MAX = 8;
// Mean channel value under which a pixel counts as an outline (or the plate).
export const INTRO_DARK_MAX = 110;
// Width of the soft rim, in pixels from the plate.
const EDGE_BAND = 2;
// Under this distance from the plate a neighbour is no use for the rim colour.
const RIM_REF_MIN = 30;
// Sparks sit in the top part of the picture and never touch an edge.
const SPARK_BAND = 0.4;
// Strokes under this share of the picture are JPEG specks on the plate.
const SPARK_MIN_SHARE = 0.001;

type Rgba = Uint8Array | Uint8ClampedArray | Buffer;

export type LayerBox = { x: number; y: number; w: number; h: number };
export type IntroLayer = { box: LayerBox; data: Uint8Array; pixels: number };
export type IntroLayers = {
  plate: number[];
  left: IntroLayer;
  right: IntroLayer;
  sparks: IntroLayer[];
};

function dist(rgba: Rgba, i: number, plate: number[]) {
  return Math.hypot(rgba[i] - plate[0], rgba[i + 1] - plate[1], rgba[i + 2] - plate[2]);
}

function median(hist: Uint32Array, total: number) {
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen * 2 >= total) return v;
  }
  return 255;
}

/** Hex of an RGB triple, e.g. #34116B. */
export function hexColor(rgb: number[]) {
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

// 4-connected flood from the seeds over pixels that pass `ok`, marking `label`.
function flood(seeds: number[], w: number, h: number, labels: Int8Array, label: number, ok: (p: number) => boolean) {
  const stack: number[] = [];
  for (const p of seeds) {
    if (labels[p] === label || !ok(p)) continue;
    if (labels[p] !== 0) throw new Error(`regions ${labels[p]} and ${label} touch at pixel ${p}`);
    labels[p] = label;
    stack.push(p);
  }
  while (stack.length) {
    const q = stack.pop() as number;
    const x = q % w;
    const y = (q / w) | 0;
    if (x > 0) visit(q - 1);
    if (x < w - 1) visit(q + 1);
    if (y > 0) visit(q - w);
    if (y < h - 1) visit(q + w);
  }
  function visit(r: number) {
    if (labels[r] === label || !ok(r)) return;
    if (labels[r] !== 0) throw new Error(`regions ${labels[r]} and ${label} touch at pixel ${r}`);
    labels[r] = label;
    stack.push(r);
  }
}

const OUTSIDE = -1;
const LEFT = 1;
const RIGHT = 2;
const SPARK = 3; // 3, 4, 5

export function splitIntroLogo(rgba: Rgba, w: number, h: number): IntroLayers {
  const n = w * h;
  const corner = [rgba[0], rgba[1], rgba[2]];

  // Outer plate: near-plate pixels 4-connected to the picture's edge.
  let labels = new Int8Array(n);
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  flood(border, w, h, labels, OUTSIDE, (p) => dist(rgba, p * 4, corner) <= PLATE_PROBE);

  // The plate colour is the median of the outer plate, channel by channel.
  const hists = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let outsideCount = 0;
  for (let p = 0; p < n; p++) {
    if (labels[p] !== OUTSIDE) continue;
    outsideCount++;
    for (let c = 0; c < 3; c++) hists[c][rgba[p * 4 + c]]++;
  }
  const plate = hists.map((hist) => median(hist, outsideCount));
  labels = new Int8Array(n);
  flood(border, w, h, labels, OUTSIDE, (p) => dist(rgba, p * 4, plate) <= INTRO_BG_MAX);

  // Strokes: 8-connected parts of everything that is not the outer plate.
  const comp = new Int32Array(n).fill(-1);
  const strokes: { count: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  const stack: number[] = [];
  for (let p = 0; p < n; p++) {
    if (labels[p] === OUTSIDE || comp[p] >= 0) continue;
    const s = { count: 0, x0: w, y0: h, x1: -1, y1: -1 };
    comp[p] = strokes.length;
    stack.push(p);
    while (stack.length) {
      const q = stack.pop() as number;
      const x = q % w;
      const y = (q / w) | 0;
      s.count++;
      s.x0 = Math.min(s.x0, x);
      s.y0 = Math.min(s.y0, y);
      s.x1 = Math.max(s.x1, x);
      s.y1 = Math.max(s.y1, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const r = ny * w + nx;
          if (comp[r] >= 0 || labels[r] === OUTSIDE) continue;
          comp[r] = strokes.length;
          stack.push(r);
        }
      }
    }
    strokes.push(s);
  }

  // Tiny strokes are JPEG noise on the plate, which is one flat colour here.
  const big = strokes.filter((s) => s.count >= SPARK_MIN_SHARE * n);
  for (let p = 0; p < n; p++) if (labels[p] !== OUTSIDE && !big.includes(strokes[comp[p]])) labels[p] = OUTSIDE;
  const handStrokes = big.filter((s) => s.x0 === 0 && s.x1 === w - 1);
  if (handStrokes.length !== 1) throw new Error(`expected one handshake across the picture, found ${handStrokes.length}`);
  const sparkStrokes = big
    .filter((s) => s.x0 > 0 && s.y0 > 0 && s.x1 < w - 1 && s.y1 < SPARK_BAND * h)
    .sort((a, b) => a.x0 - b.x0);
  if (sparkStrokes.length !== 3) throw new Error(`expected three sparks, found ${sparkStrokes.length}`);
  const handId = strokes.indexOf(handStrokes[0]);
  const sparkIds = sparkStrokes.map((s) => strokes.indexOf(s));

  // Each hand: the light pixels reachable from its own edge without crossing
  // an outline. The two must not meet.
  const onHands = (p: number) => comp[p] === handId;
  const light = (p: number) => onHands(p) && (rgba[p * 4] + rgba[p * 4 + 1] + rgba[p * 4 + 2]) / 3 > INTRO_DARK_MAX;
  const dark = (p: number) => onHands(p) && !light(p);
  const column = (x: number) => Array.from({ length: h }, (_, y) => y * w + x);
  flood(column(0), w, h, labels, LEFT, light);
  flood(column(w - 1), w, h, labels, RIGHT, light);

  // Fingertips and knuckles the outline cuts off from a palm. Follow that outline
  // (4-connected, so it does not jump a corner onto the other hand). An island
  // open to the plate is part of the hand in front. An island whose outline
  // never meets the plate is a hole in a palm and stays with that palm.
  const seen = new Uint8Array(n);
  const marked = new Int32Array(n);
  let epoch = 0;
  for (let start = 0; start < n; start++) {
    if (!light(start) || labels[start] !== 0 || seen[start]) continue;
    const island: number[] = [];
    const pending: number[] = [start];
    seen[start] = 1;
    epoch++;
    const contour: number[] = [];
    const pushContour = (r: number) => {
      if (marked[r] === epoch) return;
      marked[r] = epoch;
      contour.push(r);
    };
    while (pending.length) {
      const q = pending.pop() as number;
      island.push(q);
      const x = q % w;
      const y = (q / w) | 0;
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1]) {
        if (r < 0) continue;
        if (light(r) && labels[r] === 0 && !seen[r]) {
          seen[r] = 1;
          pending.push(r);
        } else if (dark(r)) pushContour(r);
      }
    }
    let onPlate = false;
    for (let i = 0; i < contour.length; i++) {
      const q = contour[i];
      const x = q % w;
      const y = (q / w) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const r = ny * w + nx;
          if (labels[r] === OUTSIDE) onPlate = true;
          else if ((dx === 0 || dy === 0) && dark(r)) pushContour(r);
        }
      }
    }
    // Open to the plate: a fingertip of the hand in front, whether the outline
    // meets the back palm, this hand's own palm, or only the plate.
    if (onPlate) {
      for (const q of island) labels[q] = RIGHT;
    }
  }

  // Outlines touching the right hand (the one in front) are its own. The rest
  // of the hands (other outlines, light islands) go to the nearest hand.
  const touching = (label: number) => {
    const seeds: number[] = [];
    for (let p = 0; p < n; p++) {
      if (labels[p] !== label) continue;
      const x = p % w;
      if (x > 0 && dark(p - 1)) seeds.push(p - 1);
      if (x < w - 1 && dark(p + 1)) seeds.push(p + 1);
      if (p >= w && dark(p - w)) seeds.push(p - w);
      if (p + w < n && dark(p + w)) seeds.push(p + w);
    }
    return seeds;
  };
  const rightSeeds = touching(RIGHT);
  const leftSeeds = touching(LEFT);
  flood(rightSeeds, w, h, labels, RIGHT, (p) => dark(p) && labels[p] === 0);
  flood(leftSeeds, w, h, labels, LEFT, (p) => dark(p) && labels[p] === 0);
  sparkIds.forEach((id, k) => {
    for (let p = 0; p < n; p++) if (comp[p] === id) labels[p] = SPARK + k;
  });

  // Everything else (light islands, other outlines, JPEG specks) goes to the
  // nearest labelled stroke.
  const nearest = new Int8Array(labels);
  let queue: number[] = [];
  for (let p = 0; p < n; p++) if (labels[p] > 0) queue.push(p);
  while (queue.length) {
    const next: number[] = [];
    for (const q of queue) {
      const x = q % w;
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (r < 0 || r >= n || nearest[r] > 0) continue;
        nearest[r] = nearest[q];
        next.push(r);
      }
    }
    queue = next;
  }
  for (let p = 0; p < n; p++) if (labels[p] === 0) labels[p] = nearest[p];

  // Soft rim: alpha and colour so that the pixel over the plate is the logo pixel.
  const alpha = new Uint8Array(n);
  const color = new Uint8Array(n * 4);
  for (let p = 0; p < n; p++) {
    if (labels[p] === OUTSIDE) continue;
    const i = p * 4;
    const x = p % w;
    const y = (p / w) | 0;
    // Light pixels near the plate are a rim; an outline only on its outer pixel.
    const isLight = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3 > INTRO_DARK_MAX;
    const band = isLight ? EDGE_BAND : 1;
    let nearPlate = false;
    let ref = 0;
    for (let dy = -EDGE_BAND; dy <= EDGE_BAND; dy++) {
      for (let dx = -EDGE_BAND; dx <= EDGE_BAND; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const r = ny * w + nx;
        if (labels[r] === OUTSIDE) nearPlate ||= Math.abs(dx) + Math.abs(dy) <= band;
        else if (labels[r] === labels[p]) ref = Math.max(ref, dist(rgba, r * 4, plate));
      }
    }
    let a = 255;
    if (nearPlate && ref >= RIM_REF_MIN) {
      // Least alpha that keeps the unmixed colour in range (rims darker than the plate).
      let least = 0;
      for (let c = 0; c < 3; c++) {
        const d = rgba[i + c] - plate[c];
        least = Math.max(least, d < 0 ? -d / plate[c] : d / (255 - plate[c]));
      }
      a = Math.min(255, Math.max(Math.ceil(255 * least), Math.round((255 * dist(rgba, i, plate)) / ref)));
    }
    alpha[p] = a;
    for (let c = 0; c < 3; c++) {
      const v = a ? plate[c] + ((rgba[i + c] - plate[c]) * 255) / a : 0;
      color[i + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
  }

  const layer = (label: number): IntroLayer => {
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let p = 0; p < n; p++) {
      if (labels[p] !== label || !alpha[p]) continue;
      const x = p % w;
      const y = (p / w) | 0;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    const data = new Uint8Array(box.w * box.h * 4);
    let pixels = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = y * w + x;
        if (labels[p] !== label || !alpha[p]) continue;
        const o = ((y - y0) * box.w + x - x0) * 4;
        data[o] = color[p * 4];
        data[o + 1] = color[p * 4 + 1];
        data[o + 2] = color[p * 4 + 2];
        data[o + 3] = alpha[p];
        pixels++;
      }
    }
    return { box, data, pixels };
  };

  return {
    plate,
    left: layer(LEFT),
    right: layer(RIGHT),
    sparks: [0, 1, 2].map((k) => layer(SPARK + k)),
  };
}

/** The layers stacked on the plate at their places: left hand, right hand, sparks. */
export function compositeIntroLogo(layers: IntroLayers, w: number, h: number) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < out.length; i += 4) {
    out.set(layers.plate, i);
    out[i + 3] = 255;
  }
  for (const { box, data } of [layers.left, layers.right, ...layers.sparks]) {
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) {
        const s = (y * box.w + x) * 4;
        const a = data[s + 3] / 255;
        if (!a) continue;
        const d = ((box.y + y) * w + box.x + x) * 4;
        for (let c = 0; c < 3; c++) out[d + c] = Math.round(a * data[s + c] + (1 - a) * out[d + c]);
      }
    }
  }
  return out;
}

/**
 * Largest channel difference between the logo and the composite: on the pixels
 * some layer covers, and on the bare plate (the logo's JPEG noise around a flat colour).
 */
export function introCompositeDelta(original: Rgba, composite: Rgba, layers: IntroLayers, w: number) {
  const covered = new Uint8Array(original.length / 4);
  for (const { box, data } of [layers.left, layers.right, ...layers.sparks]) {
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) if (data[(y * box.w + x) * 4 + 3]) covered[(box.y + y) * w + box.x + x] = 1;
    }
  }
  let strokes = 0;
  let plate = 0;
  for (let p = 0, i = 0; p < covered.length; p++, i += 4) {
    const d = Math.max(
      Math.abs(original[i] - composite[i]),
      Math.abs(original[i + 1] - composite[i + 1]),
      Math.abs(original[i + 2] - composite[i + 2]),
    );
    if (covered[p]) strokes = Math.max(strokes, d);
    else plate = Math.max(plate, d);
  }
  return { strokes, plate };
}
