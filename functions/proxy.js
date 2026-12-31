// Cloudflare Pages Function: same-origin proxy to Auxbrain.
// The app calls /proxy from its own origin, so CORS is restricted instead of
// '*': set ALLOWED_ORIGIN (Pages env var, comma-separated exact origins) to
// pin it, otherwise only https://*.pages.dev and localhost are reflected.
// Note CORS only constrains browsers; the body cap, endpoint allowlist and
// per-IP rate limit below are what blunt non-browser abuse of the relay.

const ROUTES = {
  'ei/bot_first_contact': ['https://www.auxbrain.com/ei/bot_first_contact'],
  'ei/get_periodicals': ['https://www.auxbrain.com/ei/get_periodicals'],
  'ei/coop_status': [
    'https://www.auxbrain.com/ei/coop_status',
    'https://ctx-dot-auxbrainhome.appspot.com/ei/coop_status'
  ],
  'ei_ctx/get_contracts_archive': [
    'https://ctx-dot-auxbrainhome.appspot.com/ei_ctx/get_contracts_archive',
    'https://www.auxbrain.com/ei_ctx/get_contracts_archive'
  ],
  'ei/get_contracts_archive': [
    'https://ctx-dot-auxbrainhome.appspot.com/ei_ctx/get_contracts_archive',
    'https://www.auxbrain.com/ei_ctx/get_contracts_archive'
  ]
};

const MAX_BODY_BYTES = 128 * 1024;
const RATE_LIMIT_PER_MINUTE = 120; // per IP, per isolate (best effort)
const UPSTREAM_TIMEOUT_MS = 8000;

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
  const origin = request?.headers?.get('Origin');
  if (!isAllowedOrigin(origin, env)) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

// In-memory per-isolate counter: weak (each isolate counts separately), but
// it caps a single hot loop from one IP at near-zero cost. For hard limits,
// add a Cloudflare WAF rate-limiting rule on /proxy in the dashboard.
const rateBuckets = new Map();
function rateLimited(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const windowStart = now - 60000;
  let hits = (rateBuckets.get(ip) || []).filter(t => t > windowStart);
  hits.push(now);
  if (rateBuckets.size > 1000) rateBuckets.clear();
  rateBuckets.set(ip, hits);
  return hits.length > RATE_LIMIT_PER_MINUTE;
}

export async function onRequestOptions(context = {}) {
  return new Response(null, { status: 204, headers: corsHeaders(context.request, context.env) });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cors = corsHeaders(request, env);

  const raw = new URL(request.url).searchParams.get('endpoint') || 'ei/bot_first_contact';
  const ep = raw.startsWith('/') ? raw.slice(1) : raw;
  const targets = ROUTES[ep];
  if (!targets) return new Response('Forbidden', { status: 403, headers: cors });

  if (rateLimited(request)) {
    return new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429,
      headers: { ...cors, 'Content-Type': 'application/json', 'Retry-After': '60' }
    });
  }

  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) return new Response('Payload Too Large', { status: 413, headers: cors });
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return new Response('Payload Too Large', { status: 413, headers: cors });

  let res = null;
  let lastErr = null;
  for (let i = 0; i < targets.length; i++) {
    try {
      res = await fetch(targets[i], {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
      });
    } catch (err) {
      lastErr = err;
      res = null;
      continue; // network error / timeout: try the next upstream
    }
    // Fall back only on upstream 5xx. A 4xx (bad request, unknown EID, 429)
    // would fail identically on the second upstream and just double the load.
    if (res.status < 500 || i === targets.length - 1) break;
    await res.body?.cancel().catch(() => {});
    res = null;
  }

  if (!res) {
    return new Response(JSON.stringify({ error: String(lastErr?.message || 'upstream_unavailable') }), {
      status: 502,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  // Stream the upstream body through instead of buffering it.
  return new Response(res.body, {
    status: res.status,
    headers: { ...cors, 'Content-Type': 'text/plain' }
  });
}
