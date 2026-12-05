// Service Worker：满足 Android Chrome「添加到主屏幕」的安装条件，并接收涨跌提醒的 Web Push
const CACHE_NAME = 'jigubao-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => {
      return new Response('', { status: 503, statusText: 'Service Unavailable' });
    })
  );
});

// 后台推送：显示通知
self.addEventListener('push', (event) => {
  let data = { title: '涨跌提醒', body: '' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    try {
      data.body = event.data ? event.data.text() : '';
    } catch {
      /* ignore */
    }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || '涨跌提醒', {
      body: data.body || '',
      icon: data.icon || '/icon-192.png',
      badge: data.badge || '/favicon-32.png',
      tag: data.tag || 'fund-alert',
      data: { url: data.url || '/' }
    })
  );
});

// 点击通知：聚焦已打开的页面，否则新开一个
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          if ('navigate' in client) client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return null;
    })
  );
});
