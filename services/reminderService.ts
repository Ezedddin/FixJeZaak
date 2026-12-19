import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { LegalCase } from '@/types';

const CHANNEL_ID = 'deadlines';
const REMINDER_TAG = 'deadline-reminder';
/** Days before the deadline at which we remind the user. */
const REMINDER_DAYS = [7, 3, 1];
/** Time of day (local) the reminders go off. */
const REMINDER_HOUR = 9;

let configured = false;

/** Call once at startup: decides how notifications show while the app is open. */
export function configureNotifications(): void {
  if (configured || Platform.OS === 'web') return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Deadlines',
      description: 'Herinneringen voor deadlines van je zaken',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export interface PlannedReminder {
  caseId: string;
  date: Date;
  title: string;
  body: string;
}

function dayLabel(days: number): string {
  return days === 1 ? 'morgen' : `over ${days} dagen`;
}

/**
 * Pure planning step (no side effects, easy to test): which reminders should
 * exist for these cases at `now`. Resolved and submitted cases get none.
 */
export function planDeadlineReminders(cases: LegalCase[], now: Date = new Date()): PlannedReminder[] {
  const planned: PlannedReminder[] = [];
  for (const legalCase of cases) {
    if (!legalCase.deadline) continue;
    if (['resolved', 'submitted', 'waiting_response', 'response_received'].includes(legalCase.status)) continue;

    const deadline = new Date(legalCase.deadline);
    if (Number.isNaN(deadline.getTime())) continue;

    for (const days of REMINDER_DAYS) {
      const date = new Date(deadline);
      date.setDate(date.getDate() - days);
      date.setHours(REMINDER_HOUR, 0, 0, 0);
      if (date.getTime() <= now.getTime()) continue;
      planned.push({
        caseId: legalCase.id,
        date,
        title: `Deadline ${dayLabel(days)}`,
        body: `${legalCase.title}: ${legalCase.nextAction || 'bekijk wat je nog moet doen.'}`,
      });
    }
  }
  return planned;
}

/**
 * Replaces all scheduled deadline reminders with the ones for the current
 * cases. Safe to call often; does nothing without the notifications permission.
 */
export async function syncDeadlineReminders(cases: LegalCase[], enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.content.data?.tag === REMINDER_TAG)
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );

    if (!enabled) return;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;

    for (const reminder of planDeadlineReminders(cases)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body: reminder.body,
          data: { tag: REMINDER_TAG, caseId: reminder.caseId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.date,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (error) {
    console.warn('[reminders] could not sync deadline reminders', error);
  }
}

export const reminderService = { configureNotifications, planDeadlineReminders, syncDeadlineReminders };
