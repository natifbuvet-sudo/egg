// Optional Web Push client helper for exact closed-app notifications (Egg Inc V2.116).
// After creating your Cloudflare Worker, paste its URL into DEFAULT_PUSH_API_BASE below
// so every device (PC, phone, tablet) connects automatically when you tap the bell icon.
export const DEFAULT_PUSH_API_BASE = 'https://egg-inc-v2-push.natifbuvet.workers.dev';

function setPushStatus(msg, isError = false) {
  const line = `[Push] ${msg}`;
  try { localStorage.setItem('egg_v2_push_status', `${new Date().toISOString()} ${line}`); } catch (_) {}
  if (isError) {
    console.warn(line);
    try {
      let el = document.getElementById('push-status-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'push-status-toast';
        el.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);background:#3b1d2e;color:#ffd6df;border:1px solid #ff6b8b;padding:8px 12px;border-radius:10px;font-size:12px;z-index:9999;max-width:92vw;text-align:center;direction:rtl;box-shadow:0 4px 14px rgba(0,0,0,.45);';
        document.body.appendChild(el);
      }
      el.textContent = `שגיאת Push: ${msg}`;
      clearTimeout(el._t);
      el._t = setTimeout(() => el.remove(), 7000);
    } catch (_) {}
  } else {
    console.info(line);
  }
}

export function getPushApiBase() {
  try {
    const saved = (localStorage.getItem('egg_v2_push_url') || '').trim().replace(/\/+$/, '');
    if (saved) return saved;
  } catch (_) {}
  return DEFAULT_PUSH_API_BASE.trim().replace(/\/+$/, '');
}

function urlBase64ToUint8Array(base64String) {
  const clean = String(base64String || '').trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getReadyRegistration(reg) {
  if (reg?.active) return reg;
  if (typeof navigator !== 'undefined' && navigator.serviceWorker?.ready) {
    try {
      const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(() => reject(new Error('sw_ready_timeout')), 8000))
      ]);
      if (ready) return ready;
    } catch (e) {
      setPushStatus(`ה-Service Worker לא הפך לפעיל (${e?.message || 'timeout'})`, true);
    }
  }
  return reg || null;
}

export async function ensurePushSubscription(reg) {
  const base = getPushApiBase();
  if (!base) {
    setPushStatus('כתובת Worker חסרה', true);
    return null;
  }
  const activeReg = await getReadyRegistration(reg);
  if (!activeReg || !('pushManager' in activeReg)) {
    setPushStatus('הדפדפן לא תומך ב-PushManager', true);
    return null;
  }
  try {
    let sub = await activeReg.pushManager.getSubscription();
    if (sub) return sub;
    const r = await fetch(`${base}/vapid`);
    if (!r.ok) {
      setPushStatus(`קריאת /vapid נכשלה (HTTP ${r.status})`, true);
      return null;
    }
    const { publicKey } = await r.json();
    if (!publicKey) {
      setPushStatus('VAPID_PUBLIC_KEY ריק ב-Worker', true);
      return null;
    }
    sub = await activeReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
    return sub;
  } catch (e) {
    setPushStatus(`subscribe נכשל: ${e?.name || 'Error'} ${e?.message || ''}`.trim(), true);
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
    if (!res.ok) {
      setPushStatus(`שליחה ל-/schedule נכשלה (HTTP ${res.status})`, true);
      return false;
    }
    const data = await res.json().catch(() => ({}));
    setPushStatus(`סונכרן בהצלחה (devices=${data.devices ?? '?'}, alerts=${data.count ?? alerts.length})`);
    return true;
  } catch (e) {
    setPushStatus(`שגיאת רשת מול /schedule: ${e?.message || e}`, true);
    return false;
  }
}
