// Web app alarms: web push through a service worker (public/sw.js).
// On iPhone this works only after "Add to Home Screen" (iOS 16.4 or later).
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

export type AlarmPermissionState = { notifications: boolean; exactAlarms: boolean };
export async function getAlarmPermissions(): Promise<AlarmPermissionState> {
  return { notifications: false, exactAlarms: false };
}
export async function setUpAlarms(): Promise<AlarmPermissionState> {
  return getAlarmPermissions();
}
export async function syncAlarms(): Promise<number> {
  return 0;
}
export async function cancelAllAlarms() {}
export async function addToClockApp(_title: string, _at: Date) {
  throw new Error('Clock alarms from the app work on Android only');
}

export type WebPushStatus = 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked';

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function hasPushApi() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

export async function getWebPushStatus(): Promise<WebPushStatus> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIos() && !isStandalone()) return 'needs-install';
  if (!hasPushApi() || !VAPID_PUBLIC_KEY) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export async function enableWebPush() {
  if (!hasPushApi()) throw new Error('This browser does not support push notifications');
  if (!VAPID_PUBLIC_KEY) throw new Error('Push is not configured (missing VAPID key)');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications were not allowed');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth },
    { onConflict: 'endpoint' },
  );
  if (error) throw error;
}

export async function disableWebPush() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

// Register the service worker early so the app can be installed offline-ready.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registration().catch(() => {});
}
