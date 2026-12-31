const SCHED_CACHE = 'egg-v2-notify-v1';
const SCHED_KEY = '/__chicken_run_schedule.json';
const NOTIF_FLAG_KEY = '/__notif_enabled.json';

// The page sets this flag when notifications are turned off, so a stray push or
// periodic-sync wakeup cannot show notifications the user explicitly disabled.
async function notificationsDisabled() {
  try {
    const cache = await caches.open(SCHED_CACHE);
    const res = await cache.match(NOTIF_FLAG_KEY);
    if (!res) return false;
    const flag = await res.json();
    return flag?.enabled === false;
  } catch (_) { return false; }
}

async function setNotificationsEnabled(enabled) {
  try {
    const cache = await caches.open(SCHED_CACHE);
    if (enabled) {
      await cache.delete(NOTIF_FLAG_KEY);
    } else {
      await cache.delete(SCHED_KEY);
      await cache.put(NOTIF_FLAG_KEY, new Response(JSON.stringify({ enabled: false }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }
  } catch (_) {}
}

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
  e.waitUntil((async () => {
    if (await notificationsDisabled()) return;
    await handlePush(e);
  })());
});

async function handlePush(e) {
  if (!e.data) {
    await checkScheduledAlerts();
    return;
  }
  let data = { title: 'Egg Inc V2', body: '' };
  try {
    data = { ...data, ...e.data.json() };
  } catch (_) {
    try { data.body = e.data.text() || ''; } catch (__) {}
  }
  if (!data.body) {
    await checkScheduledAlerts();
    return;
  }
  await self.registration.showNotification(data.title, {
    body: data.body,
    tag: data.tag || 'egg-v2-push',
    renotify: false
  });
}

async function checkScheduledAlerts() {
  if (await notificationsDisabled()) return;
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
  if (!e.data) return;
  if (e.data.type === 'CHECK_ALERTS') {
    e.waitUntil(checkScheduledAlerts());
  } else if (e.data.type === 'NOTIF_OFF') {
    e.waitUntil(setNotificationsEnabled(false));
  } else if (e.data.type === 'NOTIF_ON') {
    e.waitUntil(setNotificationsEnabled(true));
  }
});
