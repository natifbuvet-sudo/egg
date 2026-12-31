// V2.128 regression tests: worker auth/SSRF/quota dedupe, proxy CORS,
// calcFarmPhysics exposed multipliers.
import assert from 'node:assert/strict';
import worker from '../push-worker/worker.js';
import { onRequestOptions } from '../functions/proxy.js';
import { calcFarmPhysics } from '../js/farmMath.js';

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`PASS: ${name}`); }

function mockKv() {
  const store = new Map(); const counts = { get: 0, put: 0, list: 0, delete: 0 };
  return {
    store, counts,
    async get(k, type) { counts.get++; const v = store.get(k); return v == null ? null : (type === 'json' ? JSON.parse(v) : v); },
    async put(k, v) { counts.put++; store.set(k, v); },
    async delete(k) { counts.delete++; store.delete(k); },
    async list({ prefix }) { counts.list++; return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
  };
}
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'x', auth: 'y' } };
const payload = { eid: 'EI1234567890', subscription: sub, alerts: [{ key: 'a1', atMs: Date.now() + 3600e3, title: 't' }] };
const post = (body, headers = {}) => new Request('https://worker.example/schedule', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://egg.pages.dev', ...headers },
  body: JSON.stringify(body),
});

await test('worker: unchanged re-sync performs zero KV writes (quota)', async () => {
  const kv = mockKv(); const env = { PUSH_KV: kv };
  let res = await worker.fetch(post(payload), env);
  assert.equal(res.status, 200);
  const putsAfterFirst = kv.counts.put;
  res = await worker.fetch(post(payload), env);
  assert.equal(res.status, 200);
  assert.equal(kv.counts.put, putsAfterFirst, 'second identical sync must not write KV');
});

await test('worker: PUSH_SECRET enforced when set, open when unset', async () => {
  const kv = mockKv();
  let res = await worker.fetch(post(payload), { PUSH_KV: kv, PUSH_SECRET: 's3cret' });
  assert.equal(res.status, 401);
  res = await worker.fetch(post(payload, { 'x-push-secret': 's3cret' }), { PUSH_KV: kv, PUSH_SECRET: 's3cret' });
  assert.equal(res.status, 200);
});

await test('worker: SSRF endpoint rejected', async () => {
  const kv = mockKv();
  const evil = { ...payload, subscription: { endpoint: 'https://169.254.169.254/latest', keys: {} } };
  const res = await worker.fetch(post(evil), { PUSH_KV: kv });
  assert.equal(res.status, 400);
});

await test('proxy CORS: foreign origin gets no allow header, pages.dev does', async () => {
  const mk = (origin) => ({ request: new Request('https://egg.pages.dev/proxy', { method: 'OPTIONS', headers: { Origin: origin } }), env: {} });
  let res = await onRequestOptions(mk('https://evil.example'));
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
  res = await onRequestOptions(mk('https://egg.pages.dev'));
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://egg.pages.dev');
});

await test('calcFarmPhysics exposes mercurysLensMult and featherMult', () => {
  const backup = {
    game: { soulEggsD: 1e9, eggsOfProphecy: 10, permitLevel: 0 },
    farms: [{ eggType: 'TERRAFORM', cashEarned: 1e30, cashSpent: 0, numChickens: 1e6, habs: [15, 15, 15, 15], vehicles: [10], trainLength: [0], silosOwned: 2, commonResearch: [], activeBoosts: [] }],
    artifactsDb: { inventoryItems: [], activeArtifactSets: [{ slots: [] }] },
  };
  const p = calcFarmPhysics(backup, backup.farms[0], 0, []);
  assert.equal(typeof p.mercurysLensMult, 'number');
  assert.equal(typeof p.featherMult, 'number');
});

console.log(`ALL ${passed} V2.128 FIX TESTS PASSED!`);
