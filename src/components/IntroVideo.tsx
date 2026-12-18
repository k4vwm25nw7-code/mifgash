// Web: a plain muted video element. Metro gives the clip's URL.
import { useEffect, useRef } from 'react';

import { colors } from './theme';

export type IntroVideoProps = {
  onStart: () => void;
  onEnd: () => void;
  onFail: () => void;
};

const clip: string | { uri: string } = require('@/assets/brand/intro/intro-portrait-short.mp4');
const src = typeof clip === 'string' ? clip : clip.uri;

export function IntroVideo({ onStart, onEnd, onFail }: IntroVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // React does not always set the muted property, and autoplay needs it.
    el.muted = true;
    el.play().catch(onFail);
  }, [onFail]);

  return (
    <video
      ref={ref}
      data-testid="intro-video"
      src={src}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden
      onPlaying={onStart}
      onEnded={onEnd}
      onError={onFail}
      style={styles.video}
    />
  );
}

// Portrait clip whole and centred; the rest is the clip's own purple.
const styles = {
  video: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    backgroundColor: colors.logoPlate,
    pointerEvents: 'none',
  },
} as const;
