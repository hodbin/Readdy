import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform } from 'react-native';

import type { DbDriver } from '@/db/driver';
import { getReviewQueue } from '@/db/reviewCards';
import { loadReviewSettings } from '@/db/reviewSettings';
import { reminderTimes } from '@/review/reminders';

const CHANNEL = 'daily-review';

// Show the reminder even if it fires while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Asks for permission to show notifications if needed. Returns whether it is granted. */
export async function requestReminderPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export interface ReminderText {
  title: string;
  body: string;
  channelName: string;
}

/**
 * Re-plans the daily reminders from the saved settings: local notifications
 * only, no server. Called when the app opens, when today's cards are finished
 * and when the settings change. Today's reminder is skipped once nothing is
 * left to review. Never throws.
 */
export async function syncReminders(db: DbDriver, text: ReminderText): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const settings = await loadReviewSettings(db);
    if (!settings.reminderOn) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: text.channelName,
        importance: AndroidImportance.DEFAULT,
      });
    }
    const now = Date.now();
    const doneToday = (await getReviewQueue(db, now, settings.newPerDay)).length === 0;
    for (const date of reminderTimes(
      now,
      settings.reminderHour,
      settings.reminderMinute,
      doneToday,
    )) {
      await Notifications.scheduleNotificationAsync({
        content: { title: text.title, body: text.body },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date,
          channelId: CHANNEL,
        },
      });
    }
  } catch {
    // Reminders are a convenience; the app works without them.
  }
}
