import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { fmt } from '@/lib/money';
import { planNotifications } from '@/lib/notify';
import { useStore } from '@/store';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Ask for permission once the person turns reminders on. Returns whether notifications are allowed. */
export async function enableNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('bills', { name: 'Bills and EMIs', importance: AndroidImportance.HIGH });
    }
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

/** Keeps the phone's scheduled reminders in step with the bills in the app. */
export function useNotificationSync() {
  const { s, ready, today } = useStore();
  const on = s.settings.notifications;
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const timer = setTimeout(async () => {
      try {
        await Notifications.cancelAllScheduledNotificationsAsync();
        if (!on) return;
        const perm = await Notifications.getPermissionsAsync();
        if (!perm.granted) return;
        const plan = planNotifications(s, today, new Date(), (n) => fmt(n, s.settings.currency));
        for (const p of plan) {
          await Notifications.scheduleNotificationAsync({
            content: { title: p.title, body: p.body, data: { key: p.id } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: 'bills' },
          });
        }
      } catch {
        // Scheduling is best effort; the in-app list still shows everything.
      }
    }, 800);
    return () => clearTimeout(timer);
    // Only the pieces that change what is scheduled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, on, today, s.accounts, s.loans, s.reminders, s.paid, s.muted, s.txns, s.salary, s.settings.leadDays, s.settings.currency, s.settings.modules]);
}
