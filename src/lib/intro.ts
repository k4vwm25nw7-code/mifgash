// Opening handshake. The left hand slides in from the left and the right hand
// from the right until they clasp in the logo pose, the clasp shakes up and
// down, the three sparks pop one by one, a short hold, then the intro fades
// into the app. introPose is the whole motion as a function of time, so the
// component runs one clock and the frames can be checked without a device.
export const introMotion = {
  slideMs: 620,
  shakeMs: 340,
  // Peak of the shake, as a share of the mark's size.
  shakeShare: 0.03,
  shakes: 2,
  sparkAtMs: [900, 990, 1080],
  sparkMs: 260,
  exitAtMs: 1480,
  exitMs: 360,
  skipMs: 140,
} as const;

export const introDurationMs = introMotion.exitAtMs + introMotion.exitMs;

// Where each layer sits in assets/brand/logo-source.jpg (1024 square).
// scripts/make-intro-layers.mjs checks these against the logo.
export const INTRO_LOGO_SIZE = 1024;
export const INTRO_LAYER_BOXES = {
  left: { x: 0, y: 314, w: 803, h: 583 },
  right: { x: 217, y: 312, w: 807, h: 592 },
  sparks: [
    { x: 319, y: 185, w: 100, h: 150 },
    { x: 494, y: 121, w: 36, h: 182 },
    { x: 603, y: 186, w: 103, h: 148 },
  ],
};

// How far each hand starts from its place, as a share of the mark's size:
// just past the mark's edge, so it slides in from out of sight.
export const INTRO_SLIDE_FROM = {
  left: -(INTRO_LAYER_BOXES.left.x + INTRO_LAYER_BOXES.left.w) / INTRO_LOGO_SIZE,
  right: (INTRO_LOGO_SIZE - INTRO_LAYER_BOXES.right.x) / INTRO_LOGO_SIZE,
};

export type IntroPose = {
  // Horizontal offsets of the hands and the shared vertical shake, as shares of the mark.
  leftX: number;
  rightX: number;
  shakeY: number;
  // Each spark: opacity and scale.
  sparks: { opacity: number; scale: number }[];
  // 0 while the intro shows, 1 once it has faded out.
  exit: number;
};

function clamp01(v: number) {
  'worklet';
  return Math.min(1, Math.max(0, v));
}

export function introPose(t: number): IntroPose {
  'worklet';
  const m = introMotion;
  // Ease out, no overshoot: an arm never leaves its edge of the mark.
  const away = (1 - clamp01(t / m.slideMs)) ** 3;
  const u = clamp01((t - m.slideMs) / m.shakeMs);
  // + 0 keeps a resting pose at 0 rather than -0.
  const shakeY = 0 - m.shakeShare * Math.sin(2 * Math.PI * m.shakes * u) * (1 - u);
  const sparks = m.sparkAtMs.map((at) => {
    const s = clamp01((t - at) / m.sparkMs);
    // Back-out: grows a little past full size, then settles.
    const back = 1 + 2.7 * (s - 1) ** 3 + 1.7 * (s - 1) ** 2;
    return { opacity: clamp01(s * 2.5), scale: 0.4 + 0.6 * back };
  });
  const e = clamp01((t - m.exitAtMs) / m.exitMs);
  return {
    leftX: INTRO_SLIDE_FROM.left * away + 0,
    rightX: INTRO_SLIDE_FROM.right * away,
    shakeY,
    sparks,
    exit: e * e,
  };
}

// One play per cold start. Reduced motion skips it; a reload is a new start.
export function shouldPlayIntro(reduceMotion: boolean, alreadyPlayed: boolean): boolean {
  return !reduceMotion && !alreadyPlayed;
}
