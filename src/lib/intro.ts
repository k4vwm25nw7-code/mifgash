// Opening handshake. The whole logo fades in and grows gently from a little
// smaller, the three sparks pop in one by one, a short hold, then the intro
// fades into the app. introPose is the whole motion as a function of time, so
// the component runs one clock and the frames can be checked without a device.
export const introMotion = {
  logoMs: 780,
  // The logo starts at this share of its size.
  logoFrom: 0.88,
  sparkAtMs: [960, 1125, 1290],
  sparkMs: 300,
  // Sparks start at this share of their size.
  sparkFrom: 0.6,
  exitAtMs: 1770,
  exitMs: 420,
  skipMs: 140,
} as const;

export const introDurationMs = introMotion.exitAtMs + introMotion.exitMs;

// Where each layer sits in assets/brand/logo-source.jpg (1024 square).
// scripts/make-intro-layers.mjs checks these against the logo.
export const INTRO_LOGO_SIZE = 1024;
export const INTRO_LAYER_BOXES = {
  hands: { x: 0, y: 312, w: 1024, h: 592 },
  sparks: [
    { x: 319, y: 185, w: 100, h: 150 },
    { x: 494, y: 121, w: 36, h: 182 },
    { x: 603, y: 186, w: 103, h: 148 },
  ],
};

export type IntroPose = {
  // The handshake: opacity and scale.
  logo: { opacity: number; scale: number };
  // Each spark: opacity and scale.
  sparks: { opacity: number; scale: number }[];
  // 0 while the intro shows, 1 once it has faded out.
  exit: number;
};

function clamp01(v: number) {
  'worklet';
  return Math.min(1, Math.max(0, v));
}

function easeOut(v: number) {
  'worklet';
  return 1 - (1 - v) ** 3;
}

export function introPose(t: number): IntroPose {
  'worklet';
  const m = introMotion;
  const l = easeOut(clamp01(t / m.logoMs));
  const sparks = m.sparkAtMs.map((at) => {
    const s = easeOut(clamp01((t - at) / m.sparkMs));
    return { opacity: s, scale: m.sparkFrom + (1 - m.sparkFrom) * s };
  });
  const e = clamp01((t - m.exitAtMs) / m.exitMs);
  return {
    logo: { opacity: l, scale: m.logoFrom + (1 - m.logoFrom) * l },
    sparks,
    exit: e * e,
  };
}

// One play per cold start. Reduced motion skips it; a reload is a new start.
export function shouldPlayIntro(reduceMotion: boolean, alreadyPlayed: boolean): boolean {
  return !reduceMotion && !alreadyPlayed;
}
