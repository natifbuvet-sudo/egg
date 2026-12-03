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

export async function onRequestPost(context) {
  const raw = new URL(context.request.url).searchParams.get('endpoint') || 'ei/bot_first_contact';
  const ep = raw.startsWith('/') ? raw.slice(1) : raw;
  const targets = ROUTES[ep];
  if (!targets) return new Response('Forbidden', { status: 403 });

  const body = await context.request.text();
  let res;
  for (const url of targets) {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    if (res.ok) break;
  }

  return new Response(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }
  });
}
