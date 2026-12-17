// Split the logo into the intro layers by masking original pixels.
// Nothing is redrawn and the hands are never cut. Only the outer plate (near-plate
// pixels reachable from the picture's edge) becomes transparent; the three spark
// strokes above the hands get a layer each, and every other pixel, including
// the outlines inside the hands, stays on the hands layer. (0,0) must be the plate.

export const INTRO_BG_MAX = 14;
export const INTRO_CORE_MIN = 46;
// Sparks sit in the top part of the picture and never touch an edge.
const SPARK_BAND = 0.4;
// Cores under this share of the picture are JPEG specks and stay on the hands layer.
const SPARK_MIN_SHARE = 0.001;
// Room around a spark core for its soft edge.
const SPARK_MARGIN = 6;

type Rgba = Uint8Array | Uint8ClampedArray | Buffer;

export type SparkBox = { x: number; y: number; w: number; h: number };

function dist(rgba: Rgba, i: number, plate: number[]) {
  return Math.hypot(rgba[i] - plate[0], rgba[i + 1] - plate[1], rgba[i + 2] - plate[2]);
}

export function splitIntroLogo(rgba: Rgba, w: number, h: number) {
  const plate = [rgba[0], rgba[1], rgba[2]];
  const n = w * h;
  const minPixels = SPARK_MIN_SHARE * n;
  const distance = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) distance[p] = dist(rgba, i, plate);

  // Connected strong cores (8-neighbour).
  const comp = new Int32Array(n);
  const cores: { id: number; count: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  const stack: number[] = [];
  for (let p = 0; p < n; p++) {
    if (distance[p] <= INTRO_CORE_MIN || comp[p]) continue;
    const core = { id: cores.length + 1, count: 0, x0: w, y0: h, x1: -1, y1: -1 };
    comp[p] = core.id;
    stack.push(p);
    while (stack.length) {
      const q = stack.pop() as number;
      const x = q % w;
      const y = (q / w) | 0;
      core.count++;
      core.x0 = Math.min(core.x0, x);
      core.y0 = Math.min(core.y0, y);
      core.x1 = Math.max(core.x1, x);
      core.y1 = Math.max(core.y1, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const r = ny * w + nx;
          if (comp[r] || distance[r] <= INTRO_CORE_MIN) continue;
          comp[r] = core.id;
          stack.push(r);
        }
      }
    }
    cores.push(core);
  }

  const sparkCores = cores
    .filter(
      (c) =>
        c.count >= minPixels &&
        c.x0 > 0 &&
        c.y0 > 0 &&
        c.x1 < w - 1 &&
        c.y1 < SPARK_BAND * h,
    )
    .sort((a, b) => a.x0 - b.x0);
  if (sparkCores.length !== 3) throw new Error(`expected three sparks, found ${sparkCores.length}`);

  const boxes: SparkBox[] = sparkCores.map((c) => {
    const x = Math.max(0, c.x0 - SPARK_MARGIN);
    const y = Math.max(0, c.y0 - SPARK_MARGIN);
    return {
      x,
      y,
      w: Math.min(w, c.x1 + SPARK_MARGIN + 1) - x,
      h: Math.min(h, c.y1 + SPARK_MARGIN + 1) - y,
    };
  });

  // A spark box holds only its own spark: no other core may reach into it.
  boxes.forEach((box, k) => {
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) {
        const id = comp[y * w + x];
        if (id && id !== sparkCores[k].id && cores[id - 1].count >= minPixels) {
          throw new Error(`spark ${k + 1} box overlaps another stroke`);
        }
      }
    }
  });

  const owner = new Int8Array(n).fill(-1);
  boxes.forEach((box, k) => {
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) owner[y * w + x] = k;
    }
  });

  // Outer plate: near-plate pixels 4-connected to the picture's edge.
  const outside = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const x = p % w;
    const y = (p / w) | 0;
    if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && distance[p] <= INTRO_BG_MAX) {
      outside[p] = 1;
      stack.push(p);
    }
  }
  while (stack.length) {
    const q = stack.pop() as number;
    const x = q % w;
    const y = (q / w) | 0;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const r = ny * w + nx;
      if (outside[r] || distance[r] > INTRO_BG_MAX) continue;
      outside[r] = 1;
      stack.push(r);
    }
  }

  const hands = new Uint8Array(n * 4);
  const sparks = boxes.map((box) => new Uint8Array(box.w * box.h * 4));
  let handPixels = 0;
  const sparkPixels = [0, 0, 0];
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (outside[p]) continue;
    const k = owner[p];
    let out: Uint8Array;
    let o: number;
    if (k >= 0) {
      const box = boxes[k];
      out = sparks[k];
      o = (((p / w) | 0) - box.y) * box.w * 4 + ((p % w) - box.x) * 4;
      sparkPixels[k]++;
    } else {
      out = hands;
      o = i;
      handPixels++;
    }
    out[o] = rgba[i];
    out[o + 1] = rgba[i + 1];
    out[o + 2] = rgba[i + 2];
    out[o + 3] = 255;
  }

  return { plate, hands, sparks, boxes, counts: { hands: handPixels, sparks: sparkPixels } };
}

/** Plate fill, the hands, then each spark at its box. Throws if two layers claim a pixel. */
export function compositeIntroLogo(
  plate: number[],
  hands: Rgba,
  sparks: Rgba[],
  boxes: SparkBox[],
  w: number,
  h: number,
) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < out.length; i += 4) {
    if (hands[i + 3]) {
      out[i] = hands[i];
      out[i + 1] = hands[i + 1];
      out[i + 2] = hands[i + 2];
    } else {
      out[i] = plate[0];
      out[i + 1] = plate[1];
      out[i + 2] = plate[2];
    }
    out[i + 3] = 255;
  }
  sparks.forEach((layer, k) => {
    const box = boxes[k];
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) {
        const s = (y * box.w + x) * 4;
        if (!layer[s + 3]) continue;
        const d = ((box.y + y) * w + box.x + x) * 4;
        if (hands[d + 3]) throw new Error(`pixel ${d / 4} is on the hands and spark ${k + 1}`);
        out[d] = layer[s];
        out[d + 1] = layer[s + 1];
        out[d + 2] = layer[s + 2];
      }
    }
  });
  return out;
}

/** Largest channel difference between the logo and the composite on the given pixels. */
export function introForegroundDelta(original: Rgba, composite: Rgba, plate: number[]) {
  let max = 0;
  for (let i = 0; i < original.length; i += 4) {
    if (dist(original, i, plate) <= INTRO_BG_MAX) continue;
    max = Math.max(
      max,
      Math.abs(original[i] - composite[i]),
      Math.abs(original[i + 1] - composite[i + 1]),
      Math.abs(original[i + 2] - composite[i + 2]),
    );
  }
  return max;
}
