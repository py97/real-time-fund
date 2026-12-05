'use client';

/**
 * Web Push 客户端：订阅/取消订阅 + 交给服务端 /api/push-send 发送。
 * 需要 NEXT_PUBLIC_VAPID_PUBLIC_KEY（服务端另有 VAPID_PRIVATE_KEY）。
 */
const SUB_KEY = 'fundPushSubscription';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const vapidPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

export function getPushSubscription() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SUB_KEY);
    if (!raw) return null;
    const sub = JSON.parse(raw);
    return sub && sub.endpoint ? sub : null;
  } catch {
    return null;
  }
}

/** 订阅并把手机关联到本设备；返回订阅 JSON 或 null */
export async function subscribePush() {
  if (!pushSupported()) throw new Error('当前浏览器不支持推送');
  const key = vapidPublicKey();
  if (!key) throw new Error('推送服务未配置');
  const reg = await navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .catch(() => navigator.serviceWorker.ready);
  const ready = await navigator.serviceWorker.ready;
  const registration = reg || ready;
  const existing = await registration.pushManager.getSubscription();
  const sub =
    existing ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key)
    }));
  const json = sub.toJSON();
  localStorage.setItem(SUB_KEY, JSON.stringify(json));
  return json;
}

export async function unsubscribePush() {
  if (!pushSupported()) return;
  localStorage.removeItem(SUB_KEY);
  const registration = await navigator.serviceWorker.ready;
  const sub = await registration.pushManager.getSubscription();
  if (sub) await sub.unsubscribe().catch(() => {});
}

export async function sendWebPush(subscription, message) {
  const res = await fetch('/api/push-send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription, payload: message }),
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`push HTTP ${res.status}`);
  return res.json().catch(() => ({}));
}

/** 请求本机系统通知权限 */
export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  const result = await Notification.requestPermission();
  return result;
}
