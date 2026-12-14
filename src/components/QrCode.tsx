import { Image } from 'expo-image';
import { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { qrSvg, svgDataUri } from '@/lib/qr';

import { Button } from './Button';
import { colors, radius, space } from './theme';

// The QR code of a link, drawn from an SVG built in code; on web it can be
// downloaded for printing (a studio sign, a flyer).
export function QrCode({ value, size = 200, fileName }: { value: string; size?: number; fileName: string }) {
  const uri = useMemo(() => {
    const svg = qrSvg(value, { dark: colors.text, light: colors.background });
    return svg ? svgDataUri(svg) : null;
  }, [value]);
  if (!uri) return null;

  function download() {
    const a = document.createElement('a');
    a.href = uri as string;
    a.download = fileName;
    a.click();
  }

  return (
    <View style={styles.wrap}>
      <Image
        source={{ uri }}
        style={[styles.code, { width: size, height: size }]}
        contentFit="contain"
        accessibilityLabel={`קוד QR לקישור ${value}`}
      />
      {Platform.OS === 'web' ? <Button title="הורדת קוד QR להדפסה" variant="secondary" onPress={download} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md },
  code: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
});
