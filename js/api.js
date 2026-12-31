import { PROTO_URL, RESEARCHES_URL, CLIENT_INFO } from './constants.js';

let protoRootCache = null;
let protoPromiseCache = null;
let researchesCache = null;
let contractCatalogCache = null;

export function normalizeEid(eid) {
  const s = String(eid || '').trim();
  return s.startsWith('mk2!') ? s.slice(4) : s;
}

export async function getProtoRoot() {
  if (protoRootCache) return protoRootCache;
  if (protoPromiseCache) return protoPromiseCache;
  protoPromiseCache = (async () => {
    const res = await fetch(PROTO_URL);
    if (!res.ok) throw new Error(`שגיאה בטעינת ei.proto (${res.status})`);
    const txt = await res.text();
    protoRootCache = window.protobuf.parse(txt, { keepCase: false }).root;
    return protoRootCache;
  })();
  try {
    return await protoPromiseCache;
  } catch (err) {
    protoPromiseCache = null;
    throw err;
  }
}

export async function getResearches() {
  if (researchesCache) return researchesCache;
  let staleCache = null;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('egg_v2_researches_cache') : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.data)) {
        staleCache = parsed.data;
        if (Date.now() - (parsed.ts || 0) < 3600 * 1000) {
          researchesCache = parsed.data;
          return researchesCache;
        }
      }
    }
  } catch (_) {}
  try {
    const res = await fetch(RESEARCHES_URL);
    if (!res.ok) throw new Error(`שגיאה בטעינת researches.json (${res.status})`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('researches.json: unexpected shape');
    researchesCache = data;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('egg_v2_researches_cache', JSON.stringify({ ts: Date.now(), data: researchesCache }));
      }
    } catch (_) {}
    return researchesCache;
  } catch (_) {
    // Degrade gracefully instead of killing the whole load: stale cache if
    // we have one, otherwise an empty list (logic tolerates no researches).
    return staleCache || [];
  }
}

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

async function postProxy(url, b64, encodeParam = true, timeoutMs = 10000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + (encodeParam ? encodeURIComponent(b64) : b64),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function inflateBytes(buf) {
  for (const mode of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompressionStream(mode);
      const w = ds.writable.getWriter();
      w.write(buf);
      w.close();
      const ab = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(ab);
    } catch (_) {}
  }
  return buf;
}

async function decodeAuthMessage(root, MsgType, b64Text) {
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

export async function fetchBackup(eid) {
  const root = await getProtoRoot();
  const Req = root.lookupType('ei.EggIncFirstContactRequest');
  const Res = root.lookupType('ei.EggIncFirstContactResponse');
  const cleanEid = normalizeEid(eid);

  const msg = Req.create({
    rinfo: { ...CLIENT_INFO },
    eiUserId: cleanEid,
    deviceId: 'wasmegg',
    clientVersion: CLIENT_INFO.clientVersion,
    platform: 1
  });
  const b64 = bytesToBase64(Req.encode(msg).finish());

  // Send once, URL-encoded. (A raw retry corrupts '+' in the base64 body.)
  const r = await postProxy('/proxy', b64, true);
  const txt = (await r.text()).trim();
  if (!r.ok || !txt || txt.startsWith('<')) throw new Error(`השרת של המשחק החזיר שגיאה (${r.status})`);

  const decoded = Res.toObject(Res.decode(base64ToBytes(txt)), {
    longs: Number,
    enums: String,
    defaults: false
  });
  if (!decoded.backup) throw new Error('לא נמצא חשבון עם ה-EID הזה');
  return decoded.backup;
}

function parseServerEvents(rawEvents) {
  const now = Date.now() / 1000;
  const parsed = {
    prestigeMultiplier: 1,
    commonResearchDiscount: 0,
    epicResearchDiscount: 0,
    craftingDiscount: 0,
    vehicleSaleDiscount: 0,
    habSaleDiscount: 0,
    droneMultiplier: 1,
    missionCapacityMultiplier: 1,
    earningsMultiplier: 1,
    boostDurationMultiplier: 1,
    giftMultiplier: 1,
    extraLabels: [],
    extraItems: [],
    unknownEvents: [],
    endTimes: {},
    rawTypes: []
  };

  for (const ev of rawEvents || []) {
    const remSec = ev.secondsRemaining !== undefined ? Number(ev.secondsRemaining) : null;
    let st = Number(ev.startTime || 0);
    if (st > 1e12) st /= 1000;
    let dur = Number(ev.duration || 0);
    if (dur > 1e12) dur /= 1000;
    if (st > 0 && st > now) continue;
    const winOk = st > 0 && dur > 0 && st <= now && st + dur > now;
    if (remSec !== null && remSec <= 0 && !winOk) continue;
    if (remSec === null && st > 0 && dur > 0 && !winOk) continue;

    const endSec = (remSec !== null && remSec > 0) ? (now + remSec) : (winOk ? st + dur : 0);
    const endMs = endSec > 0 ? Math.round(endSec * 1000) : 0;
    const setEnd = (k) => { if (endMs > 0) parsed.endTimes[k] = Math.max(parsed.endTimes[k] || 0, endMs); };

    const t = String(ev.type || '').toLowerCase().replace(/_/g, '-');
    // Do not invent multipliers: if the server omits multiplier, keep the
    // neutral default (1 / 0 discount, which all callers tolerate) and
    // surface the event as unknown instead of guessing a value.
    const hasMult = ev.multiplier !== undefined && ev.multiplier !== null && isFinite(Number(ev.multiplier)) && Number(ev.multiplier) > 0;
    const m = hasMult ? Number(ev.multiplier) : null;
    const discVal = m === null ? null : (m > 0 && m < 1 ? 1 - m : m > 1 && m < 100 ? m / 100 : null);
    const multVal = (m !== null && m > 1) ? m : null;
    const unknown = (kind, endKey) => {
      if (endKey) setEnd(endKey);
      const lbl = `${t} (מכפיל לא ידוע)`;
      parsed.extraLabels.push(lbl);
      parsed.extraItems.push({ kind, label: lbl, endMs, unknownMultiplier: true });
      parsed.unknownEvents.push(t);
    };

    if (t.includes('prestige')) { if (multVal) { parsed.prestigeMultiplier = Math.max(parsed.prestigeMultiplier, multVal); setEnd('prestige'); } else unknown('prestige', 'prestige'); }
    else if (t.includes('research') && !t.includes('epic')) { if (discVal) { parsed.commonResearchDiscount = Math.max(parsed.commonResearchDiscount, discVal); setEnd('commonResearch'); } else unknown('common-research', 'commonResearch'); }
    else if (t.includes('epic')) { if (discVal) { parsed.epicResearchDiscount = Math.max(parsed.epicResearchDiscount, discVal); setEnd('epicResearch'); } else unknown('epic-research', 'epicResearch'); }
    else if (t.includes('craft')) { if (discVal) { parsed.craftingDiscount = Math.max(parsed.craftingDiscount, discVal); setEnd('crafting'); } else unknown('crafting', 'crafting'); }
    else if (t.includes('drone')) { if (multVal) { parsed.droneMultiplier = Math.max(parsed.droneMultiplier, multVal); setEnd('drone'); } else unknown('drone', 'drone'); }
    else if (t.includes('capacity')) { if (multVal) { parsed.missionCapacityMultiplier = Math.max(parsed.missionCapacityMultiplier, multVal); setEnd('missionCapacity'); } else unknown('mission-capacity', 'missionCapacity'); }
    else if (t.includes('duration') && !t.includes('boost')) {
      if (discVal) {
        const lbl = `-${Math.round(discVal * 100)}% זמן ספינות`;
        parsed.extraLabels.push(lbl);
        parsed.extraItems.push({ kind: 'ship-duration', label: lbl, endMs });
      } else unknown('ship-duration');
    } else if (t.includes('fuel')) {
      if (m !== null) {
        const lbl = `${m}x תדלוק`;
        parsed.extraLabels.push(lbl);
        parsed.extraItems.push({ kind: 'fuel', label: lbl, endMs });
      } else unknown('fuel');
    } else if (t.includes('vehicle-sale') || t.includes('vehicle-cost')) {
      if (discVal) {
        parsed.vehicleSaleDiscount = Math.max(parsed.vehicleSaleDiscount, discVal);
        setEnd('vehicleSale');
        const lbl = `-${Math.round(discVal * 100)}% רכבים`;
        parsed.extraLabels.push(lbl);
        parsed.extraItems.push({ kind: 'vehicle-sale', label: lbl, endMs });
      } else unknown('vehicle-sale', 'vehicleSale');
    } else if (t.includes('hab-sale') || t.includes('hab-cost') || t.includes('hen-house')) {
      if (discVal) {
        parsed.habSaleDiscount = Math.max(parsed.habSaleDiscount, discVal);
        setEnd('habSale');
        const lbl = `-${Math.round(discVal * 100)}% לולים`;
        parsed.extraLabels.push(lbl);
        parsed.extraItems.push({ kind: 'hab-sale', label: lbl, endMs });
      } else unknown('hab-sale', 'habSale');
    } else if (t.includes('boost-sale')) {
      if (discVal) {
        const lbl = `-${Math.round(discVal * 100)}% בוסטים`;
        parsed.extraLabels.push(lbl);
        parsed.extraItems.push({ kind: 'boost-sale', label: lbl, endMs });
      } else unknown('boost-sale');
    } else if (t.includes('boost-duration') || t.includes('boost-dur')) {
      if (multVal) { parsed.boostDurationMultiplier = Math.max(parsed.boostDurationMultiplier, multVal); setEnd('boostDuration'); } else unknown('boost-duration', 'boostDuration');
    } else if (t.includes('earnings') || ((t.includes('cash') || /cash|earnings/i.test(ev.message || '')) && !t.includes('piggy'))) {
      if (multVal) { parsed.earningsMultiplier = Math.max(parsed.earningsMultiplier, multVal); setEnd('earnings'); } else unknown('earnings', 'earnings');
    } else if (t.includes('gift') || /generous\s*gifts|random\s*gifts|video\s*gifts/i.test(ev.message || '')) {
      if (multVal) { parsed.giftMultiplier = Math.max(parsed.giftMultiplier, multVal); setEnd('gift'); } else unknown('gift', 'gift');
    } else if (t) {
      const lbl = (multVal ? `${multVal}x ` : '') + t;
      parsed.extraLabels.push(lbl);
      parsed.extraItems.push({ kind: t, label: lbl, endMs });
    }
    if (t) parsed.rawTypes.push(`${t}:${m === null ? '?' : m}`);
  }
  return parsed;
}

export async function fetchPeriodicals(eid, backup = null) {
  const root = await getProtoRoot();
  const Req = root.lookupType('ei.GetPeriodicalsRequest');
  const Res = root.lookupType('ei.PeriodicalsResponse');
  const cleanEid = normalizeEid(eid);
  const se = Number(backup?.game?.soulEggsD || backup?.game?.soulEggs || 1e6);

  const payload = {
    rinfo: { ...CLIENT_INFO, eiUserId: cleanEid },
    userId: cleanEid,
    clientVersion: CLIENT_INFO.clientVersion,
    currentClientVersion: CLIENT_INFO.clientVersion,
    soulEggs: se,
    contractsUnlocked: true,
    artifactsUnlocked: true
  };
  // Keep only fields defined on ei.GetPeriodicalsRequest
  const filteredPayload = {};
  for (const [k, v] of Object.entries(payload)) {
    if (Req.fields[k]) filteredPayload[k] = v;
  }

  const msg = Req.create(filteredPayload);
  const b64 = bytesToBase64(Req.encode(msg).finish());

  const endpoints = [
    '/proxy?endpoint=ei/get_periodicals'
  ];

  for (const ep of endpoints) {
    try {
      const r = await postProxy(ep, b64, true);
      if (!r.ok) continue;
      const txt = (await r.text()).trim();
      if (!txt || txt.startsWith('<')) continue;
      const decoded = await decodeAuthMessage(root, Res, txt);
      const contractNames = {};
      const serverContracts = decoded?.contracts?.contracts || [];
      for (const ct of serverContracts) {
        if (ct?.identifier && ct?.name) contractNames[ct.identifier] = ct.name;
      }
      return {
        ok: true,
        syncNote: `ok (${ep})`,
        events: decoded?.events?.events ? parseServerEvents(decoded.events.events) : null,
        currentSeason: decoded?.contracts?.currentSeason || null,
        serverContracts,
        customEggs: decoded?.contracts?.customEggs || [],
        contractNames
      };
    } catch (_) {}
  }

  return {
    ok: false,
    syncNote: 'unavailable',
    events: null,
    currentSeason: null,
    serverContracts: [],
    customEggs: [],
    contractNames: {}
  };
}

export async function fetchContractsArchive(eid) {
  const root = await getProtoRoot();
  const cleanEid = normalizeEid(eid);
  const rinfo = { ...CLIENT_INFO, eiUserId: cleanEid };

  let Req, msg;
  try {
    Req = root.lookupType('ei.ContractsArchiveRequest');
    msg = Req.create({ rinfo, userId: cleanEid, clientVersion: CLIENT_INFO.clientVersion });
  } catch (_) {
    Req = root.lookupType('ei.BasicRequestInfo');
    msg = Req.create(rinfo);
  }
  const Res = root.lookupType('ei.ContractsArchive');
  const b64 = bytesToBase64(Req.encode(msg).finish());

  const endpoints = [
    '/proxy?endpoint=ei_ctx/get_contracts_archive',
    '/proxy?endpoint=ei/get_contracts_archive'
  ];

  for (const ep of endpoints) {
    try {
      const r = await postProxy(ep, b64, true);
      if (!r.ok) continue;
      const txt = (await r.text()).trim();
      if (!txt || txt.startsWith('<')) continue;
      const decoded = await decodeAuthMessage(root, Res, txt);
      if (decoded && Array.isArray(decoded.archive)) {
        return { ok: true, syncNote: `ok (${ep}, ${decoded.archive.length})`, list: decoded.archive };
      }
    } catch (_) {}
  }
  return { ok: false, syncNote: 'unavailable', list: [] };
}

export function isLiveCoopContract(c) {
  return !!(
    c &&
    c.accepted &&
    !c.cancelled &&
    !c.coopContributionFinalized &&
    !c.coopSimulationEndTime &&
    c.coopIdentifier
  );
}

export async function fetchCoopStatusesWithMeta(eid, backup) {
  const list = backup?.contracts?.contracts || [];
  const active = list.filter(isLiveCoopContract);
  if (!active.length) return { statuses: {}, errors: [], requested: 0 };

  const root = await getProtoRoot();
  const Req = root.lookupType('ei.ContractCoopStatusRequest');
  const Res = root.lookupType('ei.ContractCoopStatusResponse');
  const cleanEid = normalizeEid(eid);
  const results = {};
  const errors = [];

  await Promise.all(active.map(async c => {
    const cid = c.contract?.identifier || c.contractIdentifier || '';
    const coop = c.coopIdentifier || '';
    if (!cid || !coop) return;

    const msg = Req.create({
      rinfo: { ...CLIENT_INFO, eiUserId: cleanEid },
      contractIdentifier: cid,
      coopIdentifier: coop,
      userId: cleanEid,
      clientVersion: CLIENT_INFO.clientVersion
    });
    const b64 = bytesToBase64(Req.encode(msg).finish());

    try {
      const r = await postProxy('/proxy?endpoint=ei/coop_status', b64, true);
      if (!r.ok) {
        errors.push(`HTTP ${r.status} (${coop})`);
        return;
      }
      const txt = (await r.text()).trim();
      if (!txt || txt.startsWith('<')) {
        errors.push(`empty/html (${coop})`);
        return;
      }
      const dec = await decodeAuthMessage(root, Res, txt);
      if (dec && (dec.totalAmount !== undefined || Array.isArray(dec.contributors))) {
        let rate = 0;
        let sumAmount = 0;
        let myTokens = null;
        let myReportedRate = null;
        let myReportedAmount = null;
        let mySP = -Infinity;
        let maxOtherSP = -Infinity;
        let teamLayBuff = 0;
        let teamEarnBuff = 0;
        let deflectorCount = 0;
        let siabCount = 0;
        const teamParams = [];
        for (const m of dec.contributors || []) {
          rate += Number(m.contributionRate || 0);
          sumAmount += Number(m.contributionAmount || 0);
          const sp = Number(m.soulPower ?? -Infinity);
          const isMe = cleanEid && (m.userId === cleanEid || m.uuid === cleanEid);
          if (isMe) {
            myTokens = Number(m.boostTokens || 0);
            myReportedRate = Number(m.contributionRate || 0);
            myReportedAmount = Number(m.contributionAmount || 0);
            if (isFinite(sp)) mySP = sp;
          } else {
            const pp = m.productionParams || m.farmInfo?.productionParams || null;
            const rawTs = Number(m.farmInfo?.timestamp || m.timestamp || m.lastUpdate || 0);
            const farmTs = rawTs > 1e12 ? rawTs / 1000 : (rawTs > 1e9 ? rawTs : 0);
            const nowSec = Date.now() / 1000;
            const awaySec = farmTs > 0 && nowSec > farmTs ? Math.min(nowSec - farmTs, 24 * 3600) : 0;
            teamParams.push({
              rate: Math.max(0, Number(m.contributionRate || 0)),
              pop: pp ? Math.max(0, Number(pp.farmPopulation || 0)) : 0,
              cap: pp ? Math.max(0, Number(pp.farmCapacity || 0)) : 0,
              elr: pp ? Math.max(0, Number(pp.elr || 0)) : 0,
              ihr: pp ? Math.max(0, Number(pp.ihr || 0)) : 0,
              sr: pp ? Math.max(0, Number(pp.sr || 0)) : 0,
              awaySec: Math.round(awaySec),
              hasTs: farmTs > 0,
              hasPP: !!(pp && Number(pp.farmCapacity || 0) > 0 && Number(pp.elr || 0) > 0)
            });
            if (isFinite(sp) && sp > maxOtherSP) maxOtherSP = sp;
            const eq = m.farmInfo?.equippedArtifacts || [];
            if (eq.some(x => String(x?.spec?.name || '').includes('TACHYON_DEFLECTOR') || x?.spec?.name === 29)) deflectorCount++;
            if (eq.some(x => String(x?.spec?.name || '').includes('SHIP_IN_A_BOTTLE') || x?.spec?.name === 28)) siabCount++;
            const bh = Array.isArray(m.buffHistory) ? m.buffHistory : [];
            if (bh.length) {
              const lastB = bh[bh.length - 1];
              const lVal = Number(lastB?.eggLayingRate ?? 1);
              const eVal = Number(lastB?.earnings ?? 1);
              if (isFinite(lVal) && lVal > 1) teamLayBuff += (lVal - 1);
              if (isFinite(eVal) && eVal > 1) teamEarnBuff += (eVal - 1);
            }
          }
        }
        const memberCount = (dec.contributors || []).length;
        results[`${cid}:${coop}`] = {
          totalAmount: Math.max(Number(dec.totalAmount || 0), sumAmount),
          totalRate: rate,
          myReportedRate,
          myReportedAmount,
          memberCount,
          mySoulPower: isFinite(mySP) ? mySP : null,
          maxOtherSoulPower: isFinite(maxOtherSP) ? maxOtherSP : null,
          teamLayBuffPct: Math.round(teamLayBuff * 100),
          teamEarnBuffPct: Math.round(teamEarnBuff * 100),
          deflectorCount,
          siabCount,
          teamParams,
          secondsRemaining: Number(dec.secondsRemaining || 0),
          allGoalsAchieved: !!dec.allGoalsAchieved,
          clearedForExit: !!dec.clearedForExit,
          myBoostTokens: myTokens,
          grade: dec.grade || null
        };
      }
    } catch (err) {
      errors.push(`${err?.message || 'decode_error'} (${coop})`);
    }
  }));

  return { statuses: results, errors, requested: active.length };
}

export async function fetchCoopStatuses(eid, backup) {
  const res = await fetchCoopStatusesWithMeta(eid, backup);
  return res.statuses;
}

const CATALOG_CACHE_KEY = 'egg_v2_contract_catalog_cache';

async function fetchContractCatalog() {
  if (contractCatalogCache) return contractCatalogCache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CATALOG_CACHE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.data) && Date.now() - (parsed.ts || 0) < 24 * 3600 * 1000) {
        contractCatalogCache = parsed.data;
        return contractCatalogCache;
      }
    }
  } catch (_) {}

  const urls = [
    'https://raw.githubusercontent.com/carpetsage/egg/main/periodicals/data/contracts.json',
    'https://raw.githubusercontent.com/carpetsage/egg/main/data/contracts.json',
    'https://raw.githubusercontent.com/fanaticscripter/Egg/master/periodicals/data/contracts.json',
    'https://raw.githubusercontent.com/fanaticscripter/Egg/master/data/contracts.json'
  ];
  try {
    const arr = await Promise.any(urls.map(async url => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data?.contracts) ? data.contracts : null);
      if (!list || !list.length) throw new Error('empty');
      return list;
    }));
    contractCatalogCache = arr;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: arr }));
      }
    } catch (_) {}
    return arr;
  } catch (_) {
    return [];
  }
}

export async function loadAccountState(eid, opts = {}) {
  const cleanEid = normalizeEid(eid);
  if (!cleanEid) throw new Error('נא להזין EID תקין');

  const [backup, researches, archive] = await Promise.all([
    fetchBackup(cleanEid),
    getResearches(),
    opts.cachedArchive ? Promise.resolve(opts.cachedArchive) : fetchContractsArchive(cleanEid)
  ]);

  const [periodicals, coopRes] = await Promise.all([
    opts.cachedPeriodicals ? Promise.resolve(opts.cachedPeriodicals) : fetchPeriodicals(cleanEid, backup),
    opts.cachedCoopStatuses ? Promise.resolve({ statuses: opts.cachedCoopStatuses, errors: [], requested: 0 }) : fetchCoopStatusesWithMeta(cleanEid, backup)
  ]);
  const coopStatuses = coopRes.statuses || {};
  const coopErrors = coopRes.errors || [];

  const activeContracts = (backup?.contracts?.contracts || []).filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized);
  const srvIds = new Set((periodicals?.serverContracts || []).map(sc => sc.identifier || sc.id));
  const missingMeta = activeContracts.some(c => {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    const hasLocal = (c.contract?.gradeSpecs?.length || c.contract?.goals?.length || c.contract?.goalSets?.length);
    return cid && !hasLocal && !srvIds.has(cid);
  });
  if (missingMeta) {
    const catalog = await fetchContractCatalog();
    if (catalog.length) {
      const neededIds = new Set(activeContracts.map(c => c.contractIdentifier || c.contract?.identifier || '').filter(Boolean));
      let ContractType = null;
      try {
        const root = await getProtoRoot();
        ContractType = root.lookupType('ei.Contract');
      } catch (_) {}
      for (const ct of catalog) {
        const id = ct?.identifier || ct?.id;
        if (!id || srvIds.has(id)) continue;
        let resolved = ct;
        if (ct?.proto && ContractType && neededIds.has(id)) {
          try {
            resolved = ContractType.toObject(ContractType.decode(base64ToBytes(ct.proto)), {
              longs: Number, enums: String, defaults: false
            });
          } catch (_) {}
        }
        periodicals.serverContracts.push(resolved);
        if (resolved?.name && !periodicals.contractNames[id]) periodicals.contractNames[id] = resolved.name;
        srvIds.add(id);
      }
    }
  }

  const liveCoops = (backup?.contracts?.contracts || []).filter(isLiveCoopContract);
  const missingLiveCoop = !opts.cachedCoopStatuses && liveCoops.some(c => {
    const cid = c.contract?.identifier || c.contractIdentifier || '';
    return !coopStatuses[`${cid}:${c.coopIdentifier}`];
  });
  const staleFlags = {
    periodicals: !(periodicals?.serverContracts?.length || Object.keys(periodicals?.events || {}).length),
    coopStatuses: missingLiveCoop,
    coopError: missingLiveCoop && coopErrors.length ? coopErrors[0] : ''
  };

  return {
    fetchedAt: Math.floor(Date.now() / 1000),
    backup,
    researches,
    periodicals,
    archive,
    coopStatuses,
    staleFlags
  };
}
