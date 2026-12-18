// Opening handshake. On a cold start the intro video plays
// (assets/brand/intro/intro-portrait-short.mp4, portrait, about 1.67 s, no audio) and
// then the intro fades into the app. If the video cannot play, the coded logo
// motion below plays instead: the whole logo fades in and grows gently from a
// little smaller, the three sparks pop in one by one, a short hold, then the
// intro fades into the app. introPose is the whole motion as a function of time, so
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
  exitMs: 300,
  // Purple glow that replaces the fade into the app.
  glowMs: 780,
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

// How long the intro waits for its video.
export const introVideo = {
  // No first frame by then: play the coded logo motion instead.
  startTimeoutMs: 2500,
  // The clip is about 1.67 s; once it has played this long it counts as ended.
  maxMs: 4000,
} as const;

// hold: purple plate before the first effect; video or logo: playing; exit:
// fading into the app after the video; skip: a tap's quick fade; off: gone.
export type IntroPhase = 'hold' | 'video' | 'logo' | 'exit' | 'skip' | 'off';
// What the plate shows; it stays through exit and skip.
export type IntroFace = 'none' | 'video' | 'logo';
export type IntroState = { phase: IntroPhase; face: IntroFace };
// play / quiet: the start decision (shouldPlayIntro). ended / failed: from the
// video. done: the current fade or logo motion finished.
export type IntroEvent = 'play' | 'quiet' | 'ended' | 'failed' | 'tap' | 'done';

export const introStart: IntroState = { phase: 'hold', face: 'none' };

export function nextIntro(state: IntroState, event: IntroEvent): IntroState {
  const { phase, face } = state;
  if (phase === 'off') return state;
  if (event === 'tap') return phase === 'skip' ? state : { phase: 'skip', face };
  switch (phase) {
    case 'hold':
      if (event === 'play') return { phase: 'video', face: 'video' };
      if (event === 'quiet') return { phase: 'off', face };
      return state;
    case 'video':
      if (event === 'ended') return { phase: 'exit', face };
      if (event === 'failed') return { phase: 'logo', face: 'logo' };
      return state;
    case 'logo':
      // The coded motion ends on the full logo; the glow exit follows.
      if (event === 'done') return { phase: 'exit', face: 'logo' };
      return state;
    default:
      return event === 'done' ? { phase: 'off', face } : state;
  }
}

// One play per cold start. Reduced motion skips it; a reload is a new start.
export function shouldPlayIntro(reduceMotion: boolean, alreadyPlayed: boolean): boolean {
  return !reduceMotion && !alreadyPlayed;
}
