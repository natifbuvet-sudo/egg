// Cloudflare Worker for exact per-minute multi-device Web Push notifications (Egg Inc V2.116).
// Bindings required:
//   KV namespace: PUSH_KV
//   Variables / Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_JWK (Secret), VAPID_SUBJECT (e.g. mailto:you@example.com)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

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
  const auth = await createVapidJwt(
    subscription.endpoint,
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_JWK,
    env.VAPID_SUBJECT
  );
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: auth,
      TTL: '300',
      Urgency: 'high'
    }
  });
  return res.status;
}

function normalizeSubscriptions(rec) {
  const list = Array.isArray(rec?.subscriptions) ? rec.subscriptions : [];
  if (rec?.subscription?.endpoint) list.push(rec.subscription);
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (!s?.endpoint || seen.has(s.endpoint)) continue;
    seen.add(s.endpoint);
    out.push(s);
  }
  return out;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);

    if (url.pathname === '/vapid' && request.method === 'GET') {
      return new Response(JSON.stringify({ publicKey: env.VAPID_PUBLIC_KEY || '' }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    if (url.pathname === '/schedule' && request.method === 'POST') {
      const body = await request.json();
      const eid = String(body?.eid || '').trim();
      const subscription = body?.subscription;
      const alerts = Array.isArray(body?.alerts) ? body.alerts : [];
      if (!eid || !subscription?.endpoint) {
        return new Response(JSON.stringify({ error: 'invalid_payload' }), {
          status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
      const key = `sub:${eid}`;
      const prev = await env.PUSH_KV.get(key, 'json');
      const sent = Array.isArray(prev?.sent) ? prev.sent.slice(-100) : [];
      const subscriptions = normalizeSubscriptions({ subscriptions: [...normalizeSubscriptions(prev), subscription] }).slice(-10);
      await env.PUSH_KV.put(key, JSON.stringify({ eid, subscriptions, alerts, sent, updatedAt: Date.now() }));
      return new Response(JSON.stringify({ ok: true, devices: subscriptions.length, count: alerts.length }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    return new Response('Not Found', { status: 404, headers: CORS });
  },

  async scheduled(_event, env) {
    const list = await env.PUSH_KV.list({ prefix: 'sub:' });
    const now = Date.now();
    for (const item of list.keys) {
      const rec = await env.PUSH_KV.get(item.name, 'json');
      const subscriptions = normalizeSubscriptions(rec);
      if (!rec || !subscriptions.length || !Array.isArray(rec.alerts)) continue;
      const sent = new Set(Array.isArray(rec.sent) ? rec.sent : []);
      const due = rec.alerts.filter(a => a?.key && Number(a.atMs || 0) <= now && !sent.has(a.key));
      if (!due.length) continue;

      const alive = [];
      let anySuccess = false;
      for (const sub of subscriptions) {
        const status = await sendWakePush(sub, env).catch(() => 0);
        if (status === 404 || status === 410) continue;
        alive.push(sub);
        if (status >= 200 && status < 300) anySuccess = true;
      }

      if (!alive.length) {
        await env.PUSH_KV.delete(item.name);
        continue;
      }
      if (anySuccess) {
        for (const a of due) sent.add(a.key);
      }
      if (anySuccess || alive.length !== subscriptions.length) {
        await env.PUSH_KV.put(item.name, JSON.stringify({
          eid: rec.eid,
          subscriptions: alive,
          alerts: rec.alerts,
          sent: Array.from(sent).slice(-100),
          updatedAt: rec.updatedAt || now
        }));
      }
    }
  }
};
