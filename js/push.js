```javascript
// Optional Web Push client helper for exact closed-app notifications (Egg Inc V2.116).
// After creating your Cloudflare Worker, paste its URL into DEFAULT_PUSH_API_BASE below
// so every device (PC, phone, tablet) connects automatically when you tap the bell icon.
export const DEFAULT_PUSH_API_BASE = 'https://egg-inc-v2-push.natifbuvet.workers.dev';

export function getPushApiBase() {
  try {
    const saved = (localStorage.getItem('egg_v2_push_url') || '').trim().replace(/\/+$/, '');
    if (saved) return saved;
  } catch (_) {}
  return DEFAULT_PUSH_API_BASE.trim().replace(/\/+$/, '');
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function ensurePushSubscription(reg) {
  const base = getPushApiBase();
  if (!base || !reg || !('pushManager' in reg)) return null;
  try {
    let sub = await reg.pushManager.getSubscription();
    if (sub) return sub;
    const r = await fetch(`${base}/vapid`);
    if (!r.ok) return null;
    const { publicKey } = await r.json();
    if (!publicKey) return null;
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
    return sub;
  } catch (_) {
    return null;
  }
}

export async function syncPushAlerts(reg, eid, alerts) {
  const base = getPushApiBase();
  if (!base || !eid || !Array.isArray(alerts)) return false;
  try {
    const sub = await ensurePushSubscription(reg);
    if (!sub) return false;
    const res = await fetch(`${base}/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eid, subscription: sub.toJSON(), alerts })
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}
```
