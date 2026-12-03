// Step 1: Data & Protobuf Layer (Egg Inc - EoT Optimizer)

const PROTO_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/protobuf/ei.proto';
const RES_URL = 'https://raw.githubusercontent.com/carpetsage/egg/main/lib/researches.json';

export const VIRTUE_KEYS = ['CURIOSITY', 'INTEGRITY', 'KINDNESS', 'RESILIENCE', 'HUMILITY'];

let _root = null;
let _researches = null;

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const raw = atob(b64.trim());
  const u = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  return u;
}

async function inflateBytes(buf) {
  for (const mode of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompressionStream(mode);
      const w = ds.writable.getWriter();
      w.write(buf);
      w.close();
      return new Uint8Array(await new Response(ds.readable).arrayBuffer());
    } catch (_) {}
  }
  return buf;
}

export async function getProtoRoot() {
  if (_root) return _root;
  if (typeof protobuf === 'undefined') {
    throw new Error('protobufjs לא נטען');
  }
  const text = await (await fetch(PROTO_URL)).text();
  _root = protobuf.parse(text, { keepCase: false }).root;
  return _root;
}

export async function getResearches() {
  if (_researches) return _researches;
  _researches = await (await fetch(RES_URL)).json();
  return _researches;
}

async function postProxy(endpoint, b64) {
  const url = `/proxy?endpoint=${encodeURIComponent(endpoint)}`;
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + b64
  });
  if (!res.ok) {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(b64)
    });
  }
  return res;
}

async function decodeAuthMsg(root, MsgType, b64Text) {
  const u = base64ToBytes(b64Text);
  try {
    const Auth = root.lookupType('ei.AuthenticatedMessage');
    const am = Auth.decode(u);
    if (am && am.message && am.message.length) {
      const payload = am.compressed ? await inflateBytes(am.message) : am.message;
      return MsgType.toObject(MsgType.decode(payload), { longs: Number, enums: String, defaults: false });
    }
  } catch (_) {}
  return MsgType.toObject(MsgType.decode(u), { longs: Number, enums: String, defaults: false });
}

function makeRinfo(eiUserId = '') {
  return {
    eiUserId,
    clientVersion: 73,
    version: '1.35.8',
    build: '111346',
    platform: 'IOS'
  };
}

export async function fetchBackup(eid) {
  const root = await getProtoRoot();
  const Req = root.lookupType('ei.EggIncFirstContactRequest');
  const Res = root.lookupType('ei.EggIncFirstContactResponse');
  const cleanEid = eid.startsWith('mk2!') ? eid.slice(4) : eid.trim();

  const msg = Req.create({
    rinfo: makeRinfo(''),
    eiUserId: cleanEid,
    deviceId: 'wasmegg',
    clientVersion: 73,
    platform: 1
  });
  const b64 = bytesToBase64(Req.encode(msg).finish());
  const res = await postProxy('ei/bot_first_contact', b64);
  const txt = await res.text();
  if (!res.ok) throw new Error(`שגיאת שרת (${res.status}) בטעינת גיבוי`);

  const obj = Res.toObject(Res.decode(base64ToBytes(txt)), { longs: Number, enums: String, defaults: false });
  if (!obj.backup) throw new Error('לא נמצא חשבון עם ה-EID הזה');
  return obj.backup;
}

export async function fetchPeriodicals(eid) {
  try {
    const root = await getProtoRoot();
    const Req = root.lookupType('ei.GetPeriodicalsRequest');
    const Res = root.lookupType('ei.PeriodicalsResponse');
    const cleanEid = eid.startsWith('mk2!') ? eid.slice(4) : eid.trim();

    const msg = Req.create({ rinfo: makeRinfo(cleanEid), userId: cleanEid, clientVersion: 73 });
    const b64 = bytesToBase64(Req.encode(msg).finish());
    const res = await postProxy('ei/get_periodicals', b64);
    if (!res.ok) return { ok: false, status: res.status, data: null };

    const txt = (await res.text()).trim();
    if (!txt || txt.startsWith('<')) return { ok: false, status: 'empty_or_html', data: null };

    const data = await decodeAuthMsg(root, Res, txt);
    return { ok: true, status: 200, data };
  } catch (err) {
    return { ok: false, status: err.message || 'error', data: null };
  }
}

export async function fetchContractsArchive(eid) {
  try {
    const root = await getProtoRoot();
    const cleanEid = eid.startsWith('mk2!') ? eid.slice(4) : eid.trim();
    let Req, msg;
    const rinfo = makeRinfo(cleanEid);
    try {
      Req = root.lookupType('ei.ContractsArchiveRequest');
      msg = Req.create({ rinfo, userId: cleanEid, clientVersion: 73 });
    } catch (_) {
      Req = root.lookupType('ei.BasicRequestInfo');
      msg = Req.create(rinfo);
    }
    const Res = root.lookupType('ei.ContractsArchive');
    const b64 = bytesToBase64(Req.encode(msg).finish());
    const res = await postProxy('ei_ctx/get_contracts_archive', b64);
    if (!res.ok) return { ok: false, status: res.status, archive: [] };

    const txt = (await res.text()).trim();
    if (!txt || txt.startsWith('<')) return { ok: false, status: 'empty_or_html', archive: [] };

    const dec = await decodeAuthMsg(root, Res, txt);
    return { ok: true, status: 200, archive: Array.isArray(dec?.archive) ? dec.archive : [] };
  } catch (err) {
    return { ok: false, status: err.message || 'error', archive: [] };
  }
}

export async function fetchCoopStatuses(eid, backup) {
  const list = backup?.contracts?.contracts || [];
  const active = list.filter(c => c.coopIdentifier && !c.coopSimulationEndTime);
  if (!active.length) return {};

  const root = await getProtoRoot();
  const Req = root.lookupType('ei.ContractCoopStatusRequest');
  const Res = root.lookupType('ei.ContractCoopStatusResponse');
  const cleanEid = eid.startsWith('mk2!') ? eid.slice(4) : eid.trim();
  const out = {};

  await Promise.all(active.map(async (c) => {
    const cid = c.contract?.identifier || c.contractIdentifier || '';
    const coop = c.coopIdentifier || '';
    if (!cid || !coop) return;
    try {
      const msg = Req.create({
        rinfo: makeRinfo(cleanEid),
        contractIdentifier: cid,
        coopIdentifier: coop,
        userId: cleanEid,
        clientVersion: 73
      });
      const b64 = bytesToBase64(Req.encode(msg).finish());
      const res = await postProxy('ei/coop_status', b64);
      if (!res.ok) return;
      const txt = (await res.text()).trim();
      if (!txt || txt.startsWith('<')) return;
      const dec = await decodeAuthMsg(root, Res, txt);
      if (dec) out[`${cid}:${coop}`] = dec;
    } catch (_) {}
  }));

  return out;
}

export function normalizeGameState({ backup, researches, periodicals, archiveRes, coopStatuses }) {
  const g = backup.game || {};
  const farms = backup.farms || [];
  const homeFarm = farms.find(f => f.farmType === 'HOME') || farms[0] || backup.sim || {};
  const nowSec = Math.floor(Date.now() / 1000);
  const backupTime = Number(backup.approxTime || 0);

  const eovArr = Array.isArray(backup.virtue?.eovEarned) ? backup.virtue.eovEarned.map(Number) : [0, 0, 0, 0, 0];
  const eotTotal = eovArr.reduce((s, x) => s + (x || 0), 0);
  const eotByEgg = {};
  VIRTUE_KEYS.forEach((k, i) => { eotByEgg[k] = eovArr[i] || 0; });

  const afx = backup.artifactsDb || {};
  const vafx = backup.virtue?.afx || {};

  return {
    meta: {
      backupTime,
      backupAgeSec: backupTime > 0 ? Math.max(0, nowSec - backupTime) : null,
      researchCountLoaded: Array.isArray(researches) ? researches.length : 0,
      syncStatus: {
        backup: true,
        periodicals: !!periodicals?.ok,
        periodicalsNote: periodicals?.status,
        archive: !!archiveRes?.ok,
        archiveCount: archiveRes?.archive?.length || 0,
        coopCount: Object.keys(coopStatuses || {}).length
      }
    },
    player: {
      soulEggs: Number(g.soulEggsD || g.soulEggs || 0),
      prophecyEggs: Number(g.eggsOfProphecy || 0),
      truthEggs: eotTotal,
      goldenEggsAvailable: Math.max(0, Number(g.goldenEggsEarned || 0) - Number(g.goldenEggsSpent || 0)),
      piggyBank: Number(g.piggyBank || 0),
      proPermit: g.permitLevel === 1,
      hyperloopStation: !!g.hyperloopStation,
      maxEggReached: g.maxEggReached || 'EDIBLE',
      prestigeCashEarned: Number(g.prestigeCashEarned || 0),
      trophyLevels: Array.isArray(g.trophyLevels) ? g.trophyLevels : []
    },
    virtue: {
      shifts: Number(backup.virtue?.shifts || 0),
      eotTotal,
      eotByEgg,
      inVirtueNow: VIRTUE_KEYS.includes(homeFarm.eggType),
      currentEgg: homeFarm.eggType || 'EDIBLE',
      tankLevel: Number(vafx.tankLevel || 0),
      tankFuels: Array.isArray(vafx.tankFuels) ? vafx.tankFuels.map(Number) : [],
      inventoryItemsCount: (vafx.inventoryItems || []).length
    },
    homeFarm: {
      eggType: homeFarm.eggType || 'EDIBLE',
      cash: Math.max(0, Number(homeFarm.cashEarned || 0) - Number(homeFarm.cashSpent || 0)),
      population: (homeFarm.habPopulation || []).reduce((s, x) => s + (x || 0), 0),
      habs: homeFarm.habs || [],
      vehicles: homeFarm.vehicles || [],
      silosOwned: Number(homeFarm.silosOwned || 1),
      commonResearchLevels: (homeFarm.commonResearch || []).length,
      activeBoosts: (homeFarm.activeBoosts || []).filter(b => (b.timeRemaining || 0) > 0)
    },
    ships: {
      tankLevel: Number(backup.artifacts?.tankLevel || afx.tankLevel || 0),
      tankFuels: (backup.artifacts?.tankFuels || afx.tankFuels || []).map(Number),
      activeMissionsCount: (afx.missionInfos || []).length,
      archiveMissionsCount: (afx.missionArchive || []).length,
      inventoryItemsCount: (afx.inventoryItems || []).length
    },
    contracts: {
      active: (backup.contracts?.contracts || []).filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized).map(c => ({
        id: c.contractIdentifier || c.contract?.identifier || '',
        coop: c.coopIdentifier || null,
        grade: c.grade || null,
        achieved: c.numGoalsAchieved || 0
      })),
      liveCoopKeys: Object.keys(coopStatuses || {}),
      activeEvents: (periodicals?.data?.events?.events || []).map(e => ({
        type: e.type,
        multiplier: e.multiplier,
        secondsRemaining: e.secondsRemaining
      }))
    },
    raw: { backup, researches, periodicals: periodicals?.data || null, archive: archiveRes?.archive || [], coopStatuses }
  };
}

export async function loadAllPlayerData(eid) {
  const [backup, researches, periodicals, archiveRes] = await Promise.all([
    fetchBackup(eid),
    getResearches(),
    fetchPeriodicals(eid),
    fetchContractsArchive(eid)
  ]);
  const coopStatuses = await fetchCoopStatuses(eid, backup);
  return normalizeGameState({ backup, researches, periodicals, archiveRes, coopStatuses });
}