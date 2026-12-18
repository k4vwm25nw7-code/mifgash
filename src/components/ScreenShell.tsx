import { router, useSegments } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { keyboardLift, keyboardPlatform } from '@/lib/keyboardLift';
import type { Role } from '@/lib/api';
import { menuBackFallback } from '@/lib/nav';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

import { AmbientBackground } from './AmbientBackground';
import { Glass } from './Glass';
import { WhatsappConsentPrompt } from './WhatsappConsentPrompt';
import { BackChevron } from './Icon';
import { PageTitle } from './PageTitle';
import { PressableScale } from './PressableScale';
import { Skeleton, useShimmer } from './Skeleton';
import { BusyRegion } from './States';
import { colors, heroGradient, radius, shadow, space, type, ui } from './theme';

export type Back = { label: string; onPress: () => void };

export const backToBrowse: Back = { label: 'חזרה לחיפוש בעלי מקצוע', onPress: () => router.dismissTo('/') };

// Back to the previous screen, or to `fallback` when the screen was opened directly.
export const backTo = (fallback: '/' | '/dashboard' | '/profile'): Back => ({
  label: 'חזרה',
  onPress: () => (router.canGoBack() ? router.back() : router.replace(fallback)),
});

// Screens in the profile menu: a pro goes back to where they came from, everyone else to search.
export const menuBack = (role: Role | null): Back => {
  const fallback = menuBackFallback(role);
  return fallback ? backTo(fallback) : backToBrowse;
};

type Props = {
  // Unknown until the query params are read (they differ from the static HTML).
  title?: string;
  subtitle?: string;
  // Extra hero content under the title, e.g. the next lesson.
  summary?: ReactNode;
  back?: Back | null;
  // Sticky glass bar at the bottom (the screen's main action).
  footer?: ReactNode;
  // Pull down to reload (iOS and Android; the web has no pull gesture here).
  onRefresh?: () => Promise<void>;
  children?: ReactNode;
};

function TitleSkeleton() {
  const shimmer = useShimmer();
  return (
    <BusyRegion label="טוענים">
      <Skeleton shimmer={shimmer} onBrand style={styles.titleSkeleton} />
    </BusyRegion>
  );
}

// Every screen without its own hero: a compact gradient hero with back, the
// menu, the title and a short subtitle, then the content on a white sheet.
// The custom tab bar floats over the scene. This clears it so the last card
// (including WhatsApp consent) can scroll fully above the bar.
const TAB_BAR_CLEAR = 76;

export function ScreenShell({ title, subtitle, summary, back = backToBrowse, footer, onRefresh, children }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const inTabs = useSegments()[0] === '(tabs)';
  const lift = keyboardLift(keyboardPlatform(Platform.OS), 'screen', useKeyboardInset());
  const [refreshing, setRefreshing] = useState(false);
  const pull = () => {
    if (!onRefresh) return;
    setRefreshing(true);
    onRefresh().finally(() => setRefreshing(false));
  };
  const tabPad = inTabs ? bottom + TAB_BAR_CLEAR : 0;
  const footerPad = footer ? bottom + FOOTER_SPACE : 0;
  const webLift = Platform.OS === 'web' ? lift : 0;
  // Inside the sheet, so the contours run to the bottom of the screen (under the
  // tab bar and the footer) while the last control still clears them.
  const contentPad = Math.max(tabPad, footerPad) + webLift;
  return (
    <View style={styles.page}>
      <PageTitle title={title} />
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.page}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh && Platform.OS !== 'web' ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={pull}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
          contentContainerStyle={{ flexGrow: 1 }}>
          <View style={[styles.hero, { paddingTop: top }]}>
            <View style={styles.heroColumn}>
              <View style={styles.barRow}>
                {back ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={back.label}
                    onPress={back.onPress}
                    style={styles.back}>
                    <BackChevron color={colors.onPrimary} />
                  </PressableScale>
                ) : (
                  <View />
                )}
              </View>
              {title === undefined ? (
                <TitleSkeleton />
              ) : (
                <Text role="heading" style={styles.headline}>
                  {title}
                </Text>
              )}
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              {summary}
            </View>
          </View>
          <View style={styles.sheet}>
            <AmbientBackground />
            <View style={[styles.body, contentPad > 0 && { paddingBottom: space.xxl + contentPad }]}>
              {children}
              <WhatsappConsentPrompt />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: bottom + space.md, bottom: lift }]}>
          <Glass tone="light" style={StyleSheet.absoluteFill} />
          <View style={styles.footerInner}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

const FOOTER_SPACE = 48 + space.md * 2 + space.xl;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  hero: {
    backgroundColor: colors.brandDeep,
    backgroundImage: heroGradient,
    paddingBottom: radius.sheet + space.lg,
  },
  heroColumn: { ...ui.screen, paddingTop: 0, paddingBottom: 0, gap: space.md },
  barRow: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    ...type.display,
    color: colors.onPrimary,
    paddingHorizontal: space.xs,
  },
  titleSkeleton: {
    width: 200,
    height: 34,
    marginVertical: 3,
    borderRadius: radius.md,
  },
  subtitle: {
    ...type.body,
    color: colors.onBrandMuted,
    paddingHorizontal: space.xs,
    marginTop: -space.sm,
  },
  // Full-width light sheet under the hero. The column inside stays at ui.screen's width.
  sheet: {
    marginTop: -radius.sheet,
    flexGrow: 1,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.background,
  },
  body: {
    ...ui.screen,
    paddingTop: space.xl,
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    boxShadow: shadow.float,
  },
  footerInner: {
    width: '100%',
    maxWidth: 640 - space.lg * 2,
    alignSelf: 'center',
  },
});
