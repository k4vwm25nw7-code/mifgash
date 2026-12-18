import { Heebo_400Regular } from '@expo-google-fonts/heebo/400Regular';
import { Heebo_500Medium } from '@expo-google-fonts/heebo/500Medium';
import { Heebo_700Bold } from '@expo-google-fonts/heebo/700Bold';
import { Heebo_900Black } from '@expo-google-fonts/heebo/900Black';
import { FontDisplay, useFonts } from 'expo-font';
import { router, Stack, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AmbientBackground } from '@/components/AmbientBackground';
import { FavoriteUndoBanner } from '@/components/FavoriteUndoBanner';
import { SignupNameGate } from '@/components/SignupNameGate';
import { Intro } from '@/components/Intro';
import { listenForModalCrossfade, repatchModalRouter, syncModalPath } from '@/components/installModalCrossfade';
import { ErrorState } from '@/components/States';
import { colors, space } from '@/components/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import {
  attachChunkLoadRecovery,
  chunkReloadAlreadyTried,
  clearChunkReloadGuard,
  isChunkLoadError,
  recoverFromChunkError,
  setChunkFailedHandler,
} from '@/lib/chunkRecovery';
import { AccountProvider } from '@/lib/account';
import { FavoritesProvider } from '@/lib/favoritesContext';
import { modalStackAnimation } from '@/lib/modalMotion';

const CHUNK_FAIL_MESSAGE = 'לא הצלחנו לטעון את הדף. רעננו את המסך.';
const CHUNK_GUARD_CLEAR_MS = 10_000;

function refreshAfterChunkFailure(): void {
  clearChunkReloadGuard();
  window.location.reload();
}

function ChunkLoadFailed({ onRefresh }: { onRefresh: () => void }) {
  return (
    <View testID="chunk-load-failed" style={{ flex: 1, backgroundColor: colors.background }}>
      <AmbientBackground sheet={false} />
      <View style={{ flex: 1, padding: space.lg, justifyContent: 'center' }}>
        <ErrorState message={CHUNK_FAIL_MESSAGE} retryTitle="רענון" onRetry={onRefresh} />
      </View>
    </View>
  );
}

function WebChunkRecovery({ children }: { children: ReactNode }) {
  const [chunkFailed, setChunkFailed] = useState(false);
  const chunkFailedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    setChunkFailedHandler(() => {
      chunkFailedRef.current = true;
      setChunkFailed(true);
    });
    const detach = attachChunkLoadRecovery();
    // A transient 404 on the first chunk fetch sets the guard and reloads; if the
    // second fetch succeeds we clear the guard after CHUNK_GUARD_CLEAR_MS. Fast
    // persistent 404s fail again before this timer and show the refresh UI instead.
    const guardTimer = window.setTimeout(() => {
      if (!chunkFailedRef.current) clearChunkReloadGuard();
    }, CHUNK_GUARD_CLEAR_MS);
    return () => {
      setChunkFailedHandler(null);
      detach();
      window.clearTimeout(guardTimer);
    };
  }, []);

  if (chunkFailed) {
    return <ChunkLoadFailed onRefresh={refreshAfterChunkFailure} />;
  }
  return children;
}

export function ErrorBoundary({ error }: ErrorBoundaryProps) {
  if (Platform.OS !== 'web' || !isChunkLoadError(error)) throw error;

  const tried = chunkReloadAlreadyTried();
  useEffect(() => {
    if (tried) return;
    recoverFromChunkError();
  }, [tried]);

  if (!tried) return null;
  return <ChunkLoadFailed onRefresh={refreshAfterChunkFailure} />;
}

export const unstable_settings = {
  screenErrorBoundary: ErrorBoundary,
};

const subscribeNoop = () => () => {};

// False in the static HTML and during hydration, then true. Reduced motion is
// read from the browser at module init, so applying it on the first client
// render would disagree with the static tree.
function useMotionReady(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

const LANDED_KEY = 'mifgash.landed';
let landedThisRun = false;

// True only for the first page of a session: a browser tab on the web (so
// reloads and typed URLs later in it do not count), the app run on native.
function firstLanding(): boolean {
  if (landedThisRun) return false;
  landedThisRun = true;
  if (Platform.OS !== 'web') return true;
  try {
    if (sessionStorage.getItem(LANDED_KEY)) return false;
    sessionStorage.setItem(LANDED_KEY, '1');
  } catch {
    // Blocked storage: every page load counts as a first landing.
  }
  return true;
}

// A tutor whose session starts on search lands on the dashboard instead,
// once the role is known. Search stays reachable from the menu afterwards.
function TutorLanding() {
  const { loading, role, roleLoading } = useAuth();
  const pathname = usePathname();
  const start = useRef(pathname);
  const pending = useRef<boolean | null>(null);
  useEffect(() => {
    pending.current ??= firstLanding() && start.current === '/';
    if (!pending.current || loading || roleLoading) return;
    pending.current = false;
    if (role === 'tutor' && pathname === '/') router.replace('/dashboard');
  }, [loading, roleLoading, role, pathname]);
  return null;
}

export default function RootLayout() {
  const pathname = usePathname();
  // book, login and contact. slide_from_bottom is a Y translation on Android
  // (fromYDelta), so RTL does not mirror it. Web ignores the native animation
  // and crossfades through the View Transitions API when the browser has it
  // and prefers-reduced-motion is not set; sync runs before paint so the
  // browser snapshots the new screen rather than the old one.
  const reduceMotion = useReducedMotion();
  const modalAnimation = modalStackAnimation(useMotionReady() && reduceMotion);
  useLayoutEffect(() => {
    syncModalPath(pathname);
  }, [pathname]);
  useEffect(() => {
    repatchModalRouter();
  });
  useEffect(() => listenForModalCrossfade(), []);
  // Nothing waits for the font: text renders in the system font until Heebo
  // swaps in. The static render emits the @font-face rules into the HTML.
  useFonts([
    {
      fontFamily: 'Heebo',
      fontDefinitions: [
        { path: Heebo_400Regular, weight: 400, display: FontDisplay.SWAP },
        { path: Heebo_500Medium, weight: 500, display: FontDisplay.SWAP },
        { path: Heebo_700Bold, weight: 700, display: FontDisplay.SWAP },
        { path: Heebo_900Black, weight: 900, display: FontDisplay.SWAP },
      ],
    },
    {
      fontFamily: 'Rowdies',
      fontDefinitions: [
        { path: require('@/assets/fonts/Rowdies-Regular.ttf'), weight: 400, display: FontDisplay.SWAP },
      ],
    },
  ]);
  return (
    <WebChunkRecovery>
      <AuthProvider>
        <AccountProvider>
          <FavoritesProvider>
            <StatusBar style="light" />
            <TutorLanding />
            {/* Every screen draws its own hero. The main pages are
              tabs; profiles, booking and the rest open above the tab bar. */}
            <View style={{ flex: 1 }}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.background },
                  title: 'Comen',
                }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="tutor" />
                <Stack.Screen name="t" />
                <Stack.Screen name="book" options={{ presentation: 'modal', animation: modalAnimation }} />
                <Stack.Screen name="login" options={{ presentation: 'modal', animation: modalAnimation }} />
                <Stack.Screen name="join" />
                <Stack.Screen name="become-tutor" />
                <Stack.Screen name="become-pro" />
                <Stack.Screen name="delete-account" />
                <Stack.Screen name="contact" options={{ presentation: 'modal', animation: modalAnimation }} />
                <Stack.Screen name="unsubscribe" />
                <Stack.Screen name="admin" />
                <Stack.Screen name="tutor-students" />
                <Stack.Screen name="tutor-student" />
                <Stack.Screen name="weekly-summary" />
              </Stack>
              <FavoriteUndoBanner />
              <SignupNameGate />
              <Intro />
            </View>
          </FavoritesProvider>
        </AccountProvider>
      </AuthProvider>
    </WebChunkRecovery>
  );
}