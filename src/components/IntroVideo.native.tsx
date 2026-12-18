// iOS and Android: expo-video, muted, no controls, mixing with other audio.
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet } from 'react-native';

import { colors } from './theme';

export type IntroVideoProps = {
  onStart: () => void;
  onEnd: () => void;
  onFail: () => void;
};

const clip = require('@/assets/brand/intro/intro-portrait-short.mp4');

export function IntroVideo({ onStart, onEnd, onFail }: IntroVideoProps) {
  const player = useVideoPlayer(clip, (p) => {
    p.muted = true;
    p.loop = false;
    p.audioMixingMode = 'mixWithOthers';
    p.play();
  });
  useEventListener(player, 'playToEnd', onEnd);
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onFail();
  });

  return (
    <VideoView
      testID="intro-video"
      player={player}
      pointerEvents="none"
      contentFit="contain"
      nativeControls={false}
      allowsPictureInPicture={false}
      // A texture view fades with the plate on Android; a surface view would not.
      surfaceType="textureView"
      onFirstFrameRender={onStart}
      style={styles.video}
    />
  );
}

const styles = StyleSheet.create({
  video: { ...StyleSheet.absoluteFill, backgroundColor: colors.logoPlate },
});
