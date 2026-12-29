const SCHED_CACHE = 'egg-v2-notify-v1';
const SCHED_KEY = '/__chicken_run_schedule.json';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) return c.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  })());
});

self.addEventListener('push', (e) => {
  if (!e.data) {
    e.waitUntil(checkScheduledAlerts());
    return;
  }
  let data = { title: 'Egg Inc V2', body: '' };
  try {
    data = { ...data, ...e.data.json() };
  } catch (_) {
    try { data.body = e.data.text() || ''; } catch (__) {}
  }
  if (!data.body) {
    e.waitUntil(checkScheduledAlerts());
    return;
  }
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    tag: data.tag || 'egg-v2-push',
    renotify: false
  }));
});

async function checkScheduledAlerts() {
  try {
    const cache = await caches.open(SCHED_CACHE);
    const res = await cache.match(SCHED_KEY);
    if (!res) return;
    const payload = await res.json();
    const alerts = Array.isArray(payload?.alerts) ? payload.alerts : [];
    const sent = new Set(Array.isArray(payload?.sent) ? payload.sent : []);
    const now = Date.now();
    let changed = false;
    for (const al of alerts) {
      if (!al || !al.key || !al.msg) continue;
      const atMs = Number(al.atMs || 0);
      if (atMs > now || sent.has(al.key)) continue;
      const expMs = Number(al.expiresAtMs || 0);
      if (expMs > 0 && now > expMs) {
        sent.add(al.key);
        changed = true;
        continue;
      }
      sent.add(al.key);
      changed = true;
      await self.registration.showNotification('Egg Inc V2', {
        body: al.msg,
        tag: al.key,
        renotify: false
      });
    }
    if (changed) {
      const keepSent = Array.from(sent).slice(-50);
      await cache.put(SCHED_KEY, new Response(JSON.stringify({ alerts, sent: keepSent }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }
  } catch (_) {}
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'check-chicken-runs') {
    e.waitUntil(checkScheduledAlerts());
  }
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'CHECK_ALERTS') {
    e.waitUntil(checkScheduledAlerts());
  }
});
