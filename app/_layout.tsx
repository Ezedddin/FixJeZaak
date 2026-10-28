import 'react-native-gesture-handler';

import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { useAuthStore } from '@/store/authStore';

/** Screens reachable without being signed in: the splash, onboarding and login. */
const PUBLIC_ROUTES = new Set(['index', 'onboarding', 'login']);

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // Sends the user to the login screen whenever they lose their session —
  // after logging out, or when the server rejects an expired session.
  useEffect(() => {
    if (!hasHydrated || isAuthenticated) return;
    const root = segments[0] ?? 'index';
    if (!PUBLIC_ROUTES.has(root)) router.replace('/login');
  }, [hasHydrated, isAuthenticated, segments, router]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
