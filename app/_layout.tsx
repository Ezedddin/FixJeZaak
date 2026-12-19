import 'react-native-gesture-handler';

import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { configureNotifications, syncDeadlineReminders } from '@/services/reminderService';
import { useCasesStore } from '@/store/casesStore';
import { useSettingsStore } from '@/store/settingsStore';

configureNotifications();

/** Keeps scheduled deadline reminders in step with the cases and settings. */
function DeadlineReminderSync() {
  const cases = useCasesStore((state) => state.cases);
  const enabled = useSettingsStore((state) => state.deadlineReminders);

  useEffect(() => {
    const timer = setTimeout(() => void syncDeadlineReminders(cases, enabled), 500);
    return () => clearTimeout(timer);
  }, [cases, enabled]);

  return null;
}

/** Opens the case when the user taps a deadline reminder. */
function NotificationTapHandler() {
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const caseId = response.notification.request.content.data?.caseId;
      if (typeof caseId === 'string') {
        router.push({ pathname: '/case/[id]', params: { id: caseId } });
      }
    });
    return () => subscription.remove();
  }, [router]);

  return null;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <DeadlineReminderSync />
        <NotificationTapHandler />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="onboarding/index" options={{ animation: 'fade' }} />
          <Stack.Screen name="onboarding/permissions" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
