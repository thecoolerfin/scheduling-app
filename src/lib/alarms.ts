// Native (Android) alarms. The web version lives in alarms.web.ts.
//
// Android: each upcoming alarm is scheduled as a notification on an "alarm"
// channel. It uses AlarmManager.setAlarmClock (exact, not deferred for battery),
// plays a 30 second tone on the alarm volume stream, and bypasses Do Not Disturb.
// A background task re-syncs roughly every 15 minutes, so events that friends
// add later still get scheduled while the app is closed.
import * as BackgroundTask from 'expo-background-task';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  AndroidNotificationVisibility,
} from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { UpcomingAlert, URGENCY_LABELS } from '@/lib/types';

const CHANNEL_ID = 'alarms-v1';
const SYNC_TASK = 'alarm-sync';
const MAX_SCHEDULED = 60;

const isAndroid = Platform.OS === 'android';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

TaskManager.defineTask(SYNC_TASK, async () => {
  try {
    await syncAlarms();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Alarms',
    description: 'Loud alarms for urgent events you opted in to',
    importance: AndroidImportance.MAX,
    sound: 'alarm.wav',
    bypassDnd: true,
    enableVibrate: true,
    vibrationPattern: [0, 800, 400, 800, 400, 800],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: AndroidAudioUsage.ALARM,
      contentType: AndroidAudioContentType.SONIFICATION,
    },
  });
}

export type AlarmPermissionState = {
  notifications: boolean;
  exactAlarms: boolean;
};

export async function getAlarmPermissions(): Promise<AlarmPermissionState> {
  if (!isAndroid) return { notifications: false, exactAlarms: false };
  const n = await Notifications.getPermissionsAsync();
  const e = await Notifications.getExactAlarmPermissionsAsync();
  return { notifications: n.granted, exactAlarms: e.granted };
}

/** Asks for notification and exact-alarm permission, then schedules alarms. */
export async function setUpAlarms(): Promise<AlarmPermissionState> {
  if (!isAndroid) return { notifications: false, exactAlarms: false };
  await ensureChannel();
  await Notifications.requestPermissionsAsync();
  const exact = await Notifications.getExactAlarmPermissionsAsync();
  if (!exact.granted) await Notifications.requestExactAlarmPermissionsAsync();
  try {
    await BackgroundTask.registerTaskAsync(SYNC_TASK, { minimumInterval: 15 });
  } catch (e) {
    console.warn('background task not registered', e);
  }
  await syncAlarms();
  return getAlarmPermissions();
}

/** Replaces all scheduled alarms with the server's current list. */
export async function syncAlarms(): Promise<number> {
  if (!isAndroid) return 0;
  const { data: session } = await supabase.auth.getSession();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((n) => n.content.data?.kind === 'alarm');

  let alerts: UpcomingAlert[] = [];
  if (session.session) {
    const { data, error } = await supabase.rpc('my_upcoming_alerts', { p_hours: 24 * 7 });
    if (error) throw error;
    alerts = ((data ?? []) as UpcomingAlert[]).slice(0, MAX_SCHEDULED);
  }

  // Skip the work when nothing changed.
  const want = new Set(alerts.map((a) => `${a.event_id}@${a.alarm_at}`));
  const have = new Set(ours.map((n) => String(n.content.data?.key)));
  if (want.size === have.size && [...want].every((k) => have.has(k))) return alerts.length;

  await Promise.all(ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  await ensureChannel();
  for (const a of alerts) {
    const at = new Date(a.alarm_at);
    if (at.getTime() <= Date.now()) continue;
    const startTime = new Date(a.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ ${a.title}`,
        body: `${URGENCY_LABELS[a.urgency]} · ${a.group_name} · starts ${startTime}`,
        sound: 'alarm.wav',
        sticky: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: a.color,
        data: { kind: 'alarm', key: `${a.event_id}@${a.alarm_at}`, eventId: a.event_id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: CHANNEL_ID,
        delivery: 'alarmClock',
      },
    });
  }
  return alerts.length;
}

export async function cancelAllAlarms() {
  if (!isAndroid) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Android only: opens the phone's Clock app with a real alarm filled in.
 * Clock alarms have no date, so this suits alarms in the next 24 hours.
 */
export async function addToClockApp(title: string, at: Date) {
  if (!isAndroid) throw new Error('Clock alarms from the app work on Android only');
  await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
    extra: {
      'android.intent.extra.alarm.HOUR': at.getHours(),
      'android.intent.extra.alarm.MINUTES': at.getMinutes(),
      'android.intent.extra.alarm.MESSAGE': title,
      'android.intent.extra.alarm.SKIP_UI': false,
    },
  });
}

// Web push is web only. These stubs keep one import surface for every platform.
export type WebPushStatus = 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked';
export async function getWebPushStatus(): Promise<WebPushStatus> {
  return 'unsupported';
}
export async function enableWebPush(): Promise<void> {
  throw new Error('Web push is for the web app');
}
export async function disableWebPush(): Promise<void> {}
