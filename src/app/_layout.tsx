import { Heebo_400Regular } from '@expo-google-fonts/heebo/400Regular';
import { Heebo_500Medium } from '@expo-google-fonts/heebo/500Medium';
import { Heebo_700Bold } from '@expo-google-fonts/heebo/700Bold';
import { FontDisplay, useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { colors } from '@/components/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { FamilyProvider } from '@/lib/family';
import { FavoritesProvider } from '@/lib/favoritesContext';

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
  // Nothing waits for the font: text renders in the system font until Heebo
  // swaps in. The static render emits the @font-face rules into the HTML.
  useFonts([
    {
      fontFamily: 'Heebo',
      fontDefinitions: [
        { path: Heebo_400Regular, weight: 400, display: FontDisplay.SWAP },
        { path: Heebo_500Medium, weight: 500, display: FontDisplay.SWAP },
        { path: Heebo_700Bold, weight: 700, display: FontDisplay.SWAP },
      ],
    },
  ]);
  return (
    <AuthProvider>
      <FamilyProvider>
        <FavoritesProvider>
          <StatusBar style="light" />
          <TutorLanding />
          {/* Every screen draws its own hero with the NavMenu. The main pages are
            tabs; profiles, booking and the rest open above the tab bar. */}
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              title: 'מפגש',
            }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="tutor" />
            <Stack.Screen name="t" />
            <Stack.Screen name="book" />
            <Stack.Screen name="login" />
            <Stack.Screen name="family" />
            <Stack.Screen name="join" />
            <Stack.Screen name="become-tutor" />
            <Stack.Screen name="delete-account" />
            <Stack.Screen name="admin" />
          </Stack>
        </FavoritesProvider>
      </FamilyProvider>
    </AuthProvider>
  );
}