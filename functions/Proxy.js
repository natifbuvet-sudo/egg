const ROUTES = {
  'ei/bot_first_contact': ['https://www.auxbrain.com/ei/bot_first_contact'],
  'ei/get_periodicals': ['https://www.auxbrain.com/ei/get_periodicals'],
  'ei/coop_status': ['https://www.auxbrain.com/ei/coop_status'],
  'ei_ctx/get_contracts_archive': [
    'https://ctx-dot-auxbrainhome.appspot.com/ei_ctx/get_contracts_archive',
    'https://www.auxbrain.com/ei_ctx/get_contracts_archive'
  ],
  'ei/get_contracts_archive': [
    'https://ctx-dot-auxbrainhome.appspot.com/ei_ctx/get_contracts_archive',
    'https://www.auxbrain.com/ei_ctx/get_contracts_archive'
  ]
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  const raw = new URL(context.request.url).searchParams.get('endpoint') || 'ei/bot_first_contact';
  const ep = raw.startsWith('/') ? raw.slice(1) : raw;
  const targets = ROUTES[ep];
  if (!targets) {
    return new Response('Forbidden', { status: 403, headers: CORS_HEADERS });
  }

  const body = await context.request.text();
  let res = null;
  for (const url of targets) {
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      if (res.ok) break;
    } catch (_) {
      // Try next fallback URL
    }
  }

  if (!res) {
    return new Response('Bad Gateway', { status: 502, headers: CORS_HEADERS });
  }

  return new Response(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': 'text/plain', ...CORS_HEADERS }
  });
}