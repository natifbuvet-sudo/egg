// Cloudflare Worker for exact per-minute multi-device Web Push notifications (Egg Inc V2.116).
// Bindings required:
//   KV namespace: PUSH_KV
//   Variables / Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_JWK (Secret), VAPID_SUBJECT (e.g. mailto:you@example.com)
//   Optional Secret: PUSH_SECRET — when set, POST /schedule must send header
//     "x-push-secret: <same value>". When unset, /schedule stays open (with a
//     log warning) so the current deployment keeps working until both the
//     Worker secret and the app setting are configured.
//   Optional Variable: ALLOWED_ORIGIN — comma-separated exact origins allowed
//     by CORS (e.g. "https://egg-inc-v2.pages.dev"). When unset, only
//     https://*.pages.dev and localhost origins are reflected.
//
// Quota design (Cloudflare free tier: Workers 100k req/day, KV reads 100k/day,
// KV writes 1k/day, KV list 1k/day): the 1-minute cron is 1,440 requests/day,
// which is fine. What burned quota was KV list every run (1,440/day > 1,000
// limit) plus an unconditional KV put on every /schedule sync. Now the cron
// reads a single index key instead of listing, and /schedule skips the put
// entirely when subscriptions/alerts are unchanged, so steady-state KV
// writes and lists are ~0/day.

const INDEX_KEY = 'index:v1';
const RECORD_TTL_SECONDS = 30 * 24 * 3600; // sub:<eid> records expire after 30 days without a refresh
const INDEX_TTL_SECONDS = 90 * 24 * 3600;
const REFRESH_AFTER_MS = 7 * 24 * 3600 * 1000; // rewrite an unchanged record at most weekly (refreshes TTL)
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ALERTS_PER_EID = 50;
const MAX_SUBSCRIPTIONS_PER_EID = 10;
const MAX_EIDS = 20;
const MAX_SENT_KEYS = 100;
const DUE_WINDOW_MS = 30 * 60 * 1000; // retry a due alert for up to 30 min, then stop (no endless wake spam)
const ALERT_PAST_KEEP_MS = 24 * 3600 * 1000;
const ALERT_FUTURE_KEEP_MS = 90 * 24 * 3600 * 1000;
const SCHEDULE_RATE_LIMIT = 60; // per IP per minute, per isolate (best effort)
const PUSH_TIMEOUT_MS = 10000;

// ---------- CORS ----------
function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  const configured = String(env?.ALLOWED_ORIGIN || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  if (configured.length) return configured.includes(origin);
  try {
    const u = new URL(origin);
    if (u.protocol === 'https:' && u.hostname.endsWith('.pages.dev')) return true;
    if ((u.protocol === 'http:' || u.protocol === 'https:') &&
        (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
  } catch { /* malformed Origin */ }
  return false;
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  if (!isAllowedOrigin(origin, env)) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Push-Secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' }
  });
}

// ---------- auth ----------
function timingSafeEqual(a, b) {
  const ea = new TextEncoder().encode(String(a));
  const eb = new TextEncoder().encode(String(b));
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i] || 0) ^ (eb[i] || 0);
  return diff === 0;
}

let warnedNoSecret = false;
function isAuthorized(request, env) {
  const secret = env?.PUSH_SECRET;
  if (!secret) {
    if (!warnedNoSecret) {
      warnedNoSecret = true;
      console.warn('PUSH_SECRET is not set: /schedule is unauthenticated. Set the Worker secret and the matching app setting.');
    }
    return true; // graceful: keep current deployment working until configured
  }
  return timingSafeEqual(request.headers.get('x-push-secret') || '', secret);
}

// ---------- push endpoint allowlist (SSRF guard) ----------
function isAllowedPushEndpoint(endpoint) {
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  return host === 'fcm.googleapis.com' ||
    host === 'push.services.mozilla.com' ||
    host.endsWith('.push.services.mozilla.com') ||
    host === 'web.push.apple.com' ||
    host.endsWith('.notify.windows.com');
}

// ---------- sanitizers ----------
function sanitizeSubscription(sub) {
  if (!sub || typeof sub.endpoint !== 'string') return null;
  const endpoint = sub.endpoint.trim();
  if (endpoint.length > 2048 || !isAllowedPushEndpoint(endpoint)) return null;
  const out = { endpoint };
  const keys = {};
  for (const name of ['p256dh', 'auth']) {
    const v = sub.keys?.[name];
    if (typeof v === 'string' && v.length <= 512) keys[name] = v;
  }
  if (Object.keys(keys).length) out.keys = keys;
  if (typeof sub.expirationTime === 'number' && Number.isFinite(sub.expirationTime)) {
    out.expirationTime = sub.expirationTime;
  }
  return out;
}

function sanitizeAlert(a, now) {
  if (!a || typeof a !== 'object') return null;
  const key = typeof a.key === 'string' ? a.key.trim() : '';
  const atMs = Number(a.atMs);
  if (!key || key.length > 128 || !Number.isFinite(atMs)) return null;
  if (atMs < now - ALERT_PAST_KEEP_MS || atMs > now + ALERT_FUTURE_KEEP_MS) return null;
  const out = { key, atMs: Math.round(atMs) };
  // Preserve other primitive fields the app may attach (title/body/tag/...), capped.
  let extra = 0;
  for (const [name, value] of Object.entries(a)) {
    if (name === 'key' || name === 'atMs' || extra >= 8) continue;
    if (typeof value === 'string' && value.length <= 256) { out[name] = value; extra++; }
    else if (typeof value === 'number' && Number.isFinite(value)) { out[name] = value; extra++; }
    else if (typeof value === 'boolean') { out[name] = value; extra++; }
  }
  return out;
}

function sanitizeAlerts(alerts, now) {
  const byKey = new Map();
  for (const raw of Array.isArray(alerts) ? alerts : []) {
    const a = sanitizeAlert(raw, now);
    if (!a) continue;
    const prev = byKey.get(a.key);
    if (!prev || a.atMs < prev.atMs) byKey.set(a.key, a);
  }
  return [...byKey.values()]
    .sort((x, y) => x.atMs - y.atMs)
    .slice(0, MAX_ALERTS_PER_EID);
}

function normalizeSubscriptions(rec) {
  const list = Array.isArray(rec?.subscriptions) ? rec.subscriptions : [];
  if (rec?.subscription?.endpoint) list.push(rec.subscription);
  const seen = new Set();
  const out = [];
  for (const s of list) {
    const clean = sanitizeSubscription(s);
    if (!clean || seen.has(clean.endpoint)) continue;
    seen.add(clean.endpoint);
    out.push(clean);
  }
  return out.slice(-MAX_SUBSCRIPTIONS_PER_EID);
}

// Unchanged check with tolerance: apps often recompute atMs with a few seconds
// of drift on every sync; treating <=60s drift as unchanged avoids a KV put
// per sync while keeping minute-precision firing.
function alertsEquivalent(a, b) {
  if (a.length !== b.length) return false;
  const byKey = new Map(b.map(x => [x.key, x]));
  for (const x of a) {
    const y = byKey.get(x.key);
    if (!y || Math.abs(x.atMs - y.atMs) > 60000) return false;
    const rest = o => JSON.stringify(Object.fromEntries(
      Object.entries(o).filter(([k]) => k !== 'atMs').sort(([p], [q]) => p.localeCompare(q))));
    if (rest(x) !== rest(y)) return false;
  }
  return true;
}

function subscriptionsEquivalent(a, b) {
  if (a.length !== b.length) return false;
  const endpoints = new Set(b.map(s => s.endpoint));
  return a.every(s => endpoints.has(s.endpoint));
}

// ---------- index (replaces per-minute KV list) ----------
async function loadIndex(env) {
  const raw = await env.PUSH_KV.get(INDEX_KEY, 'json');
  if (raw && Array.isArray(raw.eids)) {
    return { eids: raw.eids.filter(e => typeof e === 'string').slice(0, MAX_EIDS), built: false };
  }
  if (Array.isArray(raw)) return { eids: raw.filter(e => typeof e === 'string').slice(0, MAX_EIDS), built: false };
  // Missing (first run after this change, or TTL expiry): build once from a
  // single list, then persist — including when empty, so we never list again.
  const eids = [];
  let cursor;
  do {
    const page = await env.PUSH_KV.list({ prefix: 'sub:', cursor });
    for (const k of page.keys) eids.push(k.name.slice('sub:'.length));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && eids.length < MAX_EIDS);
  const index = { eids: eids.slice(0, MAX_EIDS), built: true };
  await saveIndex(env, index.eids);
  return index;
}

async function saveIndex(env, eids) {
  await env.PUSH_KV.put(
    INDEX_KEY,
    JSON.stringify({ eids: eids.slice(0, MAX_EIDS), updatedAt: Date.now() }),
    { expirationTtl: INDEX_TTL_SECONDS }
  );
}

// ---------- rate limit (in-memory, per isolate: weak but blunts floods) ----------
const rateBuckets = new Map();
function rateLimited(request, limit) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const windowStart = now - 60000;
  let hits = (rateBuckets.get(ip) || []).filter(t => t > windowStart);
  hits.push(now);
  if (rateBuckets.size > 1000) rateBuckets.clear();
  rateBuckets.set(ip, hits);
  return hits.length > limit;
}

// ---------- VAPID / wake push ----------
function b64urlEncode(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createVapidJwt(endpoint, pubKeyB64, privJwkJson, subject) {
  const url = new URL(endpoint);
  const header = b64urlEncode(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64urlEncode(new TextEncoder().encode(JSON.stringify({
    aud: `${url.protocol}//${url.host}`,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: subject || 'mailto:noreply@egg-inc-v2.local'
  })));
  const unsigned = `${header}.${payload}`;
  const jwk = JSON.parse(privJwkJson);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64urlEncode(sig)}, k=${pubKeyB64}`;
}

async function sendWakePush(subscription, env) {
  if (!isAllowedPushEndpoint(subscription.endpoint)) return 410; // never fetch arbitrary URLs
  const auth = await createVapidJwt(
    subscription.endpoint,
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_JWK,
    env.VAPID_SUBJECT
  );
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: { Authorization: auth, TTL: '300', Urgency: 'high' },
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS)
  });
  return res.status;
}

// ---------- handlers ----------
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    const url = new URL(request.url);

    if (url.pathname === '/vapid' && request.method === 'GET') {
      return json(request, env, { publicKey: env.VAPID_PUBLIC_KEY || '' });
    }

    if (url.pathname === '/schedule' && request.method === 'POST') {
      if (!isAuthorized(request, env)) return json(request, env, { error: 'unauthorized' }, 401);
      if (rateLimited(request, SCHEDULE_RATE_LIMIT)) return json(request, env, { error: 'rate_limited' }, 429);

      const declared = Number(request.headers.get('Content-Length') || 0);
      if (declared > MAX_BODY_BYTES) return json(request, env, { error: 'body_too_large' }, 413);
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return json(request, env, { error: 'body_too_large' }, 413);
      let body;
      try { body = JSON.parse(text); } catch { return json(request, env, { error: 'invalid_json' }, 400); }

      const eid = String(body?.eid || '').trim();
      if (!/^[A-Za-z0-9!._-]{4,128}$/.test(eid)) {
        return json(request, env, { error: 'invalid_eid' }, 400);
      }
      const key = `sub:${eid}`;
      const now = Date.now();

      // Optional unsubscribe: { eid, unsubscribe: true, subscription? }.
      // With a subscription, only that device is removed; without, the whole
      // record (and its index entry) is deleted.
      if (body?.unsubscribe === true) {
        const endpoint = typeof body?.subscription?.endpoint === 'string'
          ? body.subscription.endpoint.trim() : '';
        const prev = await env.PUSH_KV.get(key, 'json');
        const remaining = endpoint
          ? normalizeSubscriptions(prev).filter(s => s.endpoint !== endpoint)
          : [];
        if (prev && remaining.length) {
          await env.PUSH_KV.put(key, JSON.stringify({
            eid, subscriptions: remaining,
            alerts: sanitizeAlerts(prev.alerts, now),
            sent: (Array.isArray(prev.sent) ? prev.sent : []).slice(-MAX_SENT_KEYS),
            updatedAt: now
          }), { expirationTtl: RECORD_TTL_SECONDS });
          return json(request, env, { ok: true, devices: remaining.length });
        }
        if (prev) await env.PUSH_KV.delete(key);
        const index = await loadIndex(env);
        if (index.eids.includes(eid)) {
          await saveIndex(env, index.eids.filter(e => e !== eid));
        }
        return json(request, env, { ok: true, devices: 0 });
      }

      const subscription = sanitizeSubscription(body?.subscription);
      if (!subscription) return json(request, env, { error: 'invalid_subscription' }, 400);
      const alerts = sanitizeAlerts(body?.alerts, now);

      const [prev, index] = await Promise.all([
        env.PUSH_KV.get(key, 'json'),
        loadIndex(env)
      ]);
      const inIndex = index.eids.includes(eid);
      if (!inIndex && index.eids.length >= MAX_EIDS) {
        return json(request, env, { error: 'too_many_eids' }, 429);
      }

      const prevSubs = normalizeSubscriptions(prev);
      const subscriptions = normalizeSubscriptions({
        subscriptions: [...prevSubs.filter(s => s.endpoint !== subscription.endpoint), subscription]
      });
      const prevAlerts = sanitizeAlerts(prev?.alerts, now);
      const unchanged = prev &&
        subscriptionsEquivalent(subscriptions, prevSubs) &&
        alertsEquivalent(alerts, prevAlerts) &&
        now - Number(prev.updatedAt || 0) < REFRESH_AFTER_MS;

      if (unchanged && inIndex) {
        // Steady state: zero KV writes. This is the main quota fix.
        return json(request, env, { ok: true, devices: subscriptions.length, count: alerts.length, unchanged: true });
      }

      if (!unchanged) {
        const sent = (Array.isArray(prev?.sent) ? prev.sent : [])
          .filter(k => typeof k === 'string').slice(-MAX_SENT_KEYS);
        await env.PUSH_KV.put(key, JSON.stringify({
          eid, subscriptions, alerts, sent, updatedAt: now
        }), { expirationTtl: RECORD_TTL_SECONDS });
      }
      if (!inIndex) await saveIndex(env, [...index.eids, eid]);
      return json(request, env, { ok: true, devices: subscriptions.length, count: alerts.length });
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders(request, env) });
  },

  async scheduled(_event, env) {
    const now = Date.now();
    const index = await loadIndex(env); // 1 KV read; list only once if index is missing
    const keepEids = [];
    let indexChanged = index.built; // loadIndex already persisted a built index

    for (const eid of index.eids) {
      const key = `sub:${eid}`;
      const rec = await env.PUSH_KV.get(key, 'json');
      if (!rec) { indexChanged = true; continue; } // expired/deleted: prune from index

      const subscriptions = normalizeSubscriptions(rec); // also drops non-allowlisted endpoints
      const alerts = sanitizeAlerts(rec.alerts, now);
      if (!subscriptions.length) {
        await env.PUSH_KV.delete(key);
        indexChanged = true;
        continue;
      }
      keepEids.push(eid);

      const sent = new Set((Array.isArray(rec.sent) ? rec.sent : []).filter(k => typeof k === 'string'));
      const due = alerts.filter(a =>
        a.atMs <= now && a.atMs >= now - DUE_WINDOW_MS && !sent.has(a.key));
      // Alerts older than the keep window were dropped by sanitizeAlerts;
      // that only counts as a change worth one put, and /schedule drops the
      // same alerts, so this cannot loop into repeated writes.
      let changed = alerts.length !== (Array.isArray(rec.alerts) ? rec.alerts.length : 0) ||
        subscriptions.length !== (Array.isArray(rec.subscriptions) ? rec.subscriptions.length : subscriptions.length);

      let alive = subscriptions;
      if (due.length) {
        alive = [];
        let anySuccess = false;
        for (const sub of subscriptions) {
          const status = await sendWakePush(sub, env).catch(() => 0);
          if (status === 404 || status === 410) { changed = true; continue; } // expired subscription: delete
          alive.push(sub);
          if (status >= 200 && status < 300) anySuccess = true;
        }
        if (!alive.length) {
          await env.PUSH_KV.delete(key);
          keepEids.pop();
          indexChanged = true;
          continue;
        }
        if (anySuccess) {
          for (const a of due) sent.add(a.key);
          changed = true;
        }
        // On failure: no put, retry next minute until the 30-min due window
        // passes, then the alert silently stops being retried.
      }

      if (changed) {
        await env.PUSH_KV.put(key, JSON.stringify({
          eid,
          subscriptions: alive,
          alerts,
          sent: [...sent].slice(-MAX_SENT_KEYS),
          updatedAt: Number(rec.updatedAt) || now
        }), { expirationTtl: RECORD_TTL_SECONDS });
      }
      // Not changed: zero KV writes this run.
    }

    if (indexChanged && keepEids.length !== index.eids.length) {
      await saveIndex(env, keepEids);
    }
  }
};
