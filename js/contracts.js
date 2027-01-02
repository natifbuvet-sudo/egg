import { EGG_NAMES, HAB_NAMES, HAB_BASE, HAB_BASE_PRICES, VEHICLE_NAMES, VEHICLE_BASE_PRICES, getVehicleCopyBasePrice, COLLEGG_FALLBACK, normColleggId, fmt } from './constants.js';
import { lvMap, calcFarmPhysics, getActiveBoostsWithLiveRemaining } from './farmMath.js';
import { planCommonResearch, planInfrastructure, findTrivialInfraAlerts, getMinNextResearchWait, hasFastResearch } from './research.js';

const BOOST_TOKEN_COST = {
  jimbos_blue: 0, jimbos_blue_v2: 0, jimbos_blue_big: 1, jimbos_blue_big_v2: 1,
  jimbos_purple: 1, jimbos_purple_v2: 1, jimbos_purple_big: 2, jimbos_purple_big_v2: 2,
  jimbos_orange: 3, jimbos_orange_v2: 3, jimbos_orange_big: 3,
  tachyon_prism_blue: 0, tachyon_prism_blue_v2: 0, tachyon_prism_blue_big: 0, tachyon_prism_blue_big_v2: 0,
  tachyon_prism_purple: 2, tachyon_prism_purple_v2: 2, tachyon_prism_purple_big: 2, tachyon_prism_purple_big_v2: 2,
  tachyon_prism_orange: 4, tachyon_prism_orange_v2: 4, tachyon_prism_orange_big: 4, tachyon_prism_orange_big_v2: 4,
  boost_beacon_blue: 1, boost_blue: 1, boost_beacon_blue_big: 3, boost_blue_big: 3, boost_beacon_purple_big: 3, boost_purple_big: 3,
  boost_beacon_purple: 4, boost_purple: 4, boost_beacon_orange: 8, boost_orange: 8,
  soul_mirror_blue: 1, soul_mirror_purple: 2, soul_mirror_orange: 3
};

export function getBoostTokenCost(id) {
  if (BOOST_TOKEN_COST[id] !== undefined) return BOOST_TOKEN_COST[id];
  const s = String(id || '');
  if (s.startsWith('jimbos')) return s.includes('orange') ? 3 : s.includes('purple_big') ? 2 : /purple|big|4h/.test(s) ? 1 : 0;
  if (s.startsWith('tachyon')) return s.includes('orange') ? 4 : s.includes('purple') ? 2 : 0;
  if (s.startsWith('boost_beacon') || s.startsWith('boost_')) return s.includes('orange') ? 8 : (s.includes('purple_big') || s.includes('blue_big')) ? 3 : s.includes('purple') ? 4 : 1;
  if (s.startsWith('soul_mirror')) return s.includes('orange') ? 3 : s.includes('purple') ? 2 : 1;
  return 0;
}

export function getBoostInfo(id) {
  const s = String(id || '');
  const isOr = s.includes('orange'), isPu = s.includes('purple'), isBig = s.includes('big');
  if (s.startsWith('jimbos')) {
    const p = isOr ? 50 : (isPu ? 10 : 3);
    const durMin = isOr ? (isBig ? 120 : 10) : isPu ? (isBig ? 180 : 15) : (isBig ? 240 : 20);
    const durTag = isBig ? ' ארוך' : '';
    return { id: s, name: `Bird Feed (${p}x${durTag})`, cat: 'feed', power: p, durMin };
  }
  if (s.startsWith('tachyon')) {
    const realP = isOr ? 1000 : isPu ? 100 : 10;
    const sortP = isBig ? realP * 1.2 : realP;
    const durMin = isOr ? (isBig ? 60 : 10) : isPu ? (isBig ? 120 : 20) : (isBig ? 240 : 10);
    return { id: s, name: `Tachyon Prism (${realP}x${isBig ? ' ארוך' : ''})`, cat: 'tachyon', power: sortP, realPower: realP, durMin };
  }
  if (s.startsWith('soul_beacon') || (s.startsWith('soul_') && !s.includes('mirror'))) {
    const p = isOr ? 500 : isPu ? 50 : 5;
    return { id: s, name: `Soul Beacon (${p}x)`, cat: 'soul', power: p, durMin: isOr ? 10 : 20 };
  }
  if (s.startsWith('boost_beacon') || s.startsWith('boost_')) {
    const p = isOr ? 50 : (isPu ? 10 : (isBig ? 5 : 2));
    const durMin = isOr ? 10 : (isPu ? (isBig ? 60 : 10) : (isBig ? 60 : 30));
    return { id: s, name: `Boost Beacon (${p}x${isBig && !isOr ? ' ארוך' : ''})`, cat: 'beacon', power: p, durMin };
  }
  if (s.startsWith('soul_mirror')) {
    const durLabel = isOr ? '1 יום' : isPu ? '1 ש׳' : '10 דק׳';
    const durMin = isOr ? 1440 : isPu ? 60 : 10;
    return { id: s, name: `Soul Mirror (${durLabel})`, cat: 'mirror', power: durMin, durMin };
  }
  return { id: s, name: s, cat: 'other', power: 1 };
}

function pt9AmToUtcMs(y, m, d) {
  let utc = Date.UTC(y, m - 1, d, 17, 0, 0);
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false });
    for (let i = 0; i < 2; i++) {
      const mp = {};
      for (const p of f.formatToParts(new Date(utc))) mp[p.type] = p.value;
      const target = Date.UTC(y, m - 1, d, 9, 0, 0);
      const got = Date.UTC(+mp.year, +mp.month - 1, +mp.day, (+mp.hour) % 24, +mp.minute, 0);
      utc += target - got;
    }
  } catch (_) {}
  return utc;
}

export function getNextContractRelease(nowSec) {
  const nowMs = nowSec > 0 ? nowSec * 1000 : Date.now();
  let ptY = new Date(nowMs).getUTCFullYear(), ptM = new Date(nowMs).getUTCMonth() + 1, ptD = new Date(nowMs).getUTCDate();
  try {
    const mp = {};
    for (const p of new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(nowMs))) mp[p.type] = p.value;
    ptY = +mp.year; ptM = +mp.month; ptD = +mp.day;
  } catch (_) {}

  const dayNames = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const dropMeta = {
    1: { type: 'SEASONAL', shortLabel: 'יום שני (עונתי)', label: 'חוזה עונתי חדש', isPE: false, guardHours: 48 },
    3: { type: 'LEGGACY_REWARDS', shortLabel: 'יום רביעי (Leggacy)', label: 'חוזה Leggacy (פרסים)', isPE: false, guardHours: 36 },
    5: { type: 'LEGGACY_PE', shortLabel: 'יום שישי (PE)', label: 'חוזה Leggacy עם Prophecy Egg', isPE: true, guardHours: 48 }
  };

  let nextDrop = null, prevDropMs = 0;
  for (let off = -3; off <= 8; off++) {
    const probe = new Date(Date.UTC(ptY, ptM - 1, ptD + off, 12, 0, 0));
    const wd = probe.getUTCDay();
    if (!dropMeta[wd]) continue;
    const relMs = pt9AmToUtcMs(probe.getUTCFullYear(), probe.getUTCMonth() + 1, probe.getUTCDate());
    if (relMs <= nowMs) {
      if (relMs > prevDropMs) prevDropMs = relMs;
    } else if (!nextDrop) {
      const meta = dropMeta[wd];
      const ld = new Date(relMs);
      nextDrop = {
        ...meta,
        secsLeft: Math.max(0, Math.floor((relMs - nowMs) / 1000)),
        localTimeStr: `יום ${dayNames[ld.getDay()]} ב-${String(ld.getHours()).padStart(2, '0')}:${String(ld.getMinutes()).padStart(2, '0')}`
      };
    }
  }
  const hoursSinceLast = prevDropMs > 0 ? (nowMs - prevDropMs) / 3600000 : 999;
  return { nextDrop, hoursSinceLast, inGoldenWindow: hoursSinceLast >= 0 && hoursSinceLast <= 6 };
}

function extractGoalsFromContractObj(obj, grade) {
  if (!obj) return [];
  const gradeSpecs = obj.gradeSpecs || obj.grade_specs;
  if (Array.isArray(gradeSpecs) && gradeSpecs.length) {
    const matched = gradeSpecs.find(gs => gs.grade === grade && Array.isArray(gs.goals) && gs.goals.length);
    if (matched) return matched.goals;
    const anyGs = gradeSpecs.find(gs => Array.isArray(gs.goals) && gs.goals.length);
    if (anyGs) return anyGs.goals;
  }
  if (Array.isArray(obj.goals) && obj.goals.length) return obj.goals;
  const goalSets = obj.goalSets || obj.goal_sets;
  if (Array.isArray(goalSets) && goalSets.length) {
    const gs = goalSets.find(s => Array.isArray(s.goals) && s.goals.length);
    if (gs) return gs.goals;
  }
  return [];
}

function getGoalsForContract(c, backup, serverContracts = [], csRaw = null, archivedMap = null) {
  const cid = c.contractIdentifier || c.contract?.identifier || '';
  const srv = serverContracts.find(sc => (sc.identifier || sc.id) === cid) || archivedMap?.[cid]?.contract;
  const validG = g => g && g !== 'GRADE_UNSET' ? g : '';
  const grade = validG(c.grade) || validG(csRaw?.grade) || validG(backup?.contracts?.lastGraded) || 'GRADE_C';
  const localGoals = extractGoalsFromContractObj(c.contract, grade);
  const srvGoals = extractGoalsFromContractObj(srv, grade);
  const goals = localGoals.length ? localGoals : srvGoals;
  const k = localGoals.length ? (c.contract || srv || {}) : (srv || c.contract || {});
  return { goals, k, grade };
}

function summarizeRewards(goals) {
  let hasPE = false, peCount = 0;
  const items = [];
  for (const g of goals || []) {
    const rt = g.rewardType || '';
    const amt = Number(g.rewardAmount) || 0;
    if (rt === 'EGGS_OF_PROPHECY') {
      hasPE = true;
      peCount += Math.max(1, Math.round(amt || 1));
      items.push(`${amt > 1 ? Math.round(amt) + ' ' : ''}Prophecy Egg`);
    } else if (rt === 'GOLDEN_EGGS' || rt === 'GOLD') items.push(`${fmt(amt)} GE`);
    else if (rt === 'SOUL_EGGS') items.push(`${fmt(amt)} SE`);
    else if (rt === 'ARTIFACT_CASE') items.push('תיבת ארטיפקטים');
    else if (rt === 'EPIC_RESEARCH_ITEM') items.push('שדרוג Epic');
    else if (rt === 'BOOST') items.push(`${amt > 1 ? Math.round(amt) + '× ' : ''}${g.rewardSubType ? getBoostInfo(g.rewardSubType).name : 'בוסט'}`);
    else if (rt === 'PIGGY_FILL') items.push(`+${fmt(amt)} Piggy`);
    else if (rt === 'PIGGY_LEVEL_BUMP') items.push('רמת Piggy +1');
    else if (rt) items.push(rt);
  }
  return { hasPE, peCount, text: items.join(' • ') };
}


function habDiscount(elv, cPhys) {
  const er = 1 - 0.05 * Math.min(10, elv?.cheaper_contractors || 0);
  return er * (cPhys?.habCostMods || 1);
}

function vehDiscount(elv, cPhys) {
  const er = 1 - 0.05 * Math.min(10, elv?.bust_unions || 0);
  return er * (cPhys?.vehCostMods || 1);
}

function getHabUnitCost(habs, tier, disc) {
  const row = HAB_BASE_PRICES?.[tier];
  if (!row) return Infinity;
  const owned = habs.filter(t => t === tier).length;
  return row[Math.min(3, owned)] * disc;
}

function getVehUnitCost(vehs, tier, disc) {
  const owned = vehs.filter(v => v === tier).length;
  return getVehicleCopyBasePrice(tier, owned) * disc;
}

function getBestIncomePerSec(cPhys) {
  return Math.max(cPhys?.activeIncomePerSec || 0, cPhys?.idleIncomePerSec || 0, 0);
}

function groupUpgradeOps(ops, names, labels) {
  const map = new Map();
  let totalCost = 0;
  for (const op of ops) {
    totalCost += op.cost || 0;
    const key = `${op.kind}|${op.from}|${op.to}`;
    const prev = map.get(key);
    if (prev) prev.count += 1;
    else map.set(key, { ...op, count: 1 });
  }
  const parts = [];
  for (const g of map.values()) {
    const toName = names[g.to] || `?${g.to}`;
    if (g.kind === 'build' || g.kind === 'buy') {
      parts.push(g.count > 1 ? labels.multiNew(g.count, toName) : labels.oneNew(toName));
    } else {
      const fromName = names[g.from] || `?${g.from}`;
      parts.push(g.count > 1 ? labels.multiUp(g.count, fromName, toName) : labels.oneUp(fromName, toName));
    }
  }
  return `${parts.join(' + ')} (${fmt(totalCost)})`;
}

function describeHabUpgrade(cFarm, cPhys, neededSlots = 5e7, elv = {}, maxWaitMin = 60) {
  const habs = Array.isArray(cFarm?.habs) ? cFarm.habs : [];
  if (!habs.length) return '';
  const cash = cPhys?.cash ?? Infinity;
  const disc = habDiscount(elv, cPhys);
  const rate = getBestIncomePerSec(cPhys);
  const simHabs = [...habs];
  let remCash = isFinite(cash) ? cash : Infinity;
  const ops = [];

  for (let step = 0; step < 4; step++) {
    const emptyIdx = simHabs.findIndex(t => t < 0 || t === 19);
    if (emptyIdx >= 0) {
      let bestT = -1, bestCost = 0;
      for (let t = 0; t < HAB_NAMES.length; t++) {
        const cost = getHabUnitCost(simHabs, t, disc);
        if (cost <= remCash) { bestT = t; bestCost = cost; } else break;
      }
      if (bestT >= 0) {
        simHabs[emptyIdx] = bestT;
        if (isFinite(remCash)) remCash -= bestCost;
        ops.push({ kind: 'build', from: -1, to: bestT, cost: bestCost });
        continue;
      }
      break;
    }

    let minIdx = -1, minT = HAB_NAMES.length - 1;
    for (let i = 0; i < simHabs.length; i++) {
      const t = simHabs[i];
      if (t >= 0 && t < HAB_NAMES.length - 1 && t < minT) {
        minT = t;
        minIdx = i;
      }
    }
    if (minIdx < 0) break;

    let bestT = -1, bestCost = 0;
    for (let t = minT + 1; t < HAB_NAMES.length; t++) {
      const cost = getHabUnitCost(simHabs, t, disc);
      if (cost <= remCash) { bestT = t; bestCost = cost; } else break;
    }
    if (bestT > minT) {
      simHabs[minIdx] = bestT;
      if (isFinite(remCash)) remCash -= bestCost;
      ops.push({ kind: 'upgrade', from: minT, to: bestT, cost: bestCost });
      continue;
    }
    break;
  }

  if (ops.length > 0) {
    return groupUpgradeOps(ops, HAB_NAMES, {
      oneNew: to => `בנה לול ריק ל-${to}`,
      multiNew: (n, to) => `בנה ${n}× לולים ריקים ל-${to}`,
      oneUp: (from, to) => `שדרג מ-${from} ל-${to}`,
      multiUp: (n, from, to) => `שדרג ${n}× ${from} ל-${to}`
    });
  }

  const emptyCount = habs.filter(t => t < 0 || t === 19).length;
  if (emptyCount > 0) {
    const c0 = getHabUnitCost(habs, 0, disc);
    const waitMin = rate > 0 ? (c0 - cash) / rate / 60 : Infinity;
    return waitMin <= maxWaitMin
      ? `בנה לול ריק ל-${HAB_NAMES[0]} (חסרים ${fmt(c0 - cash)}, ~${Math.max(1, Math.round(waitMin))} דק׳)`
      : '';
  }

  const active = habs.filter(t => t >= 0 && t !== 19);
  const upgradeable = active.filter(t => t < HAB_NAMES.length - 1);
  if (!upgradeable.length) return '';
  const minT = Math.min(...upgradeable);
  const nextT = minT + 1;
  const nextCost = getHabUnitCost(habs, nextT, disc);
  const waitMin = rate > 0 ? (nextCost - cash) / rate / 60 : Infinity;
  if (waitMin <= maxWaitMin) {
    return `שדרג מ-${HAB_NAMES[minT]} ל-${HAB_NAMES[nextT]} (חסרים ${fmt(nextCost - cash)}, ~${Math.max(1, Math.round(waitMin))} דק׳)`;
  }
  return '';
}

function describeVehUpgrade(cFarm, cPhys, backup, elv = {}, maxWaitMin = 60) {
  const vehs = (Array.isArray(cFarm?.vehicles) ? cFarm.vehicles : []).filter(v => v >= 0);
  const maxVehTier = backup?.game?.hyperloopStation ? (VEHICLE_NAMES.length - 1) : (VEHICLE_NAMES.length - 2);
  const cash = cPhys?.cash ?? Infinity;
  const disc = vehDiscount(elv, cPhys);
  const rate = getBestIncomePerSec(cPhys);

  if (cPhys?.vehPlan?.type === 'BUY' && cPhys.vehPlan.count > 1) {
    return cPhys.vehPlan.label;
  }

  const simVehs = [...vehs];
  let remSlots = Math.max(0, Number(cPhys?.unusedVehSlots || 0));
  let remCash = isFinite(cash) ? cash : Infinity;
  const ops = [];

  for (let step = 0; step < 17; step++) {
    if (remSlots > 0) {
      let bestT = -1, bestCost = 0;
      for (let t = 0; t <= maxVehTier; t++) {
        const cost = getVehUnitCost(simVehs, t, disc);
        if (cost <= remCash) { bestT = t; bestCost = cost; } else break;
      }
      if (bestT >= 0) {
        simVehs.push(bestT);
        remSlots -= 1;
        if (isFinite(remCash)) remCash -= bestCost;
        ops.push({ kind: 'buy', from: -1, to: bestT, cost: bestCost });
        continue;
      }
      break;
    }

    let minIdx = -1, minV = maxVehTier;
    for (let i = 0; i < simVehs.length; i++) {
      const v = simVehs[i];
      if (v >= 0 && v < maxVehTier && v < minV) {
        minV = v;
        minIdx = i;
      }
    }
    if (minIdx < 0) break;

    let bestT = -1, bestCost = 0;
    for (let t = minV + 1; t <= maxVehTier; t++) {
      const cost = getVehUnitCost(simVehs, t, disc);
      if (cost <= remCash) { bestT = t; bestCost = cost; } else break;
    }
    if (bestT > minV) {
      simVehs[minIdx] = bestT;
      if (isFinite(remCash)) remCash -= bestCost;
      ops.push({ kind: 'upgrade', from: minV, to: bestT, cost: bestCost });
      continue;
    }
    break;
  }

  if (ops.length > 0) {
    return groupUpgradeOps(ops, VEHICLE_NAMES, {
      oneNew: to => `קנה ${to} במקום פנוי`,
      multiNew: (n, to) => `קנה ${n}× ${to} במקומות פנויים`,
      oneUp: (from, to) => `שדרג מ-${from} ל-${to}`,
      multiUp: (n, from, to) => `שדרג ${n}× ${from} ל-${to}`
    });
  }

  const upgradeable = vehs.filter(v => v < maxVehTier);
  if (upgradeable.length) {
    const minV = Math.min(...upgradeable);
    const nextT = minV + 1;
    const nextCost = getVehUnitCost(vehs, nextT, disc);
    const waitMin = rate > 0 ? (nextCost - cash) / rate / 60 : Infinity;
    if (waitMin <= maxWaitMin) {
      return `שדרג מ-${VEHICLE_NAMES[minV]} ל-${VEHICLE_NAMES[nextT]} (חסרים ${fmt(nextCost - cash)}, ~${Math.max(1, Math.round(waitMin))} דק׳)`;
    }
    return '';
  }
  return maxVehTier === VEHICLE_NAMES.length - 1 ? 'הוסף קרונות ל-Hyperloop Train או שדרג מחקרי Shipping' : '';
}

function planContractBoosts(backup, c, cFarm, cPhys, cResPlan, art, elv, pointsOnly, csRaw, boostPool, homePhys) {
  const walletTokens = csRaw?.myBoostTokens ?? null;
  const g = backup.game || {};
  const maxBoostSlots = g.permitLevel >= 1 ? 5 : 2;
  const owned = [];
  for (const bo of g.boosts || []) {
    const bid = bo.boostId || bo.id || '';
    const rem = Math.max(0, (bo.count || 0) - (boostPool[bid] || 0));
    if (bid && rem > 0) owned.push({ ...getBoostInfo(bid), count: rem });
  }
  const pick = (cat, minP = 0, maxP = 1e9) => owned.filter(x => x.cat === cat && x.power >= minP && x.power <= maxP).sort((a, b) => b.power - a.power)[0] || null;
  const best10xFree = pick('tachyon', 1, 99);
  // Points-only (Points Replay / goals done): never recommend expensive
  // 100x/1000x Tachyon or Soul Mirror; free 10x and passive progress only.
  const best100x = pointsOnly ? null : pick('tachyon', 100, 999);
  const best1000x = pointsOnly ? null : pick('tachyon', 1000, 9999);
  const bestBeacon10x = pick('beacon', 10, 49);
  const bestBeacon2x = pick('beacon', 2, 4);
  const pickSmallest = (cat, minP = 0, maxP = 1e9) => owned.filter(x => x.cat === cat && x.power >= minP && x.power <= maxP).sort((a, b) => a.power - b.power)[0] || null;
  const myEB = Math.max(1, Number(homePhys?.ebPercent || cPhys?.ebPercent || 100) / 100);
  const mySP = csRaw?.mySoulPower ?? Math.log10(myEB);
  const maxOtherSP = csRaw?.maxOtherSoulPower ?? null;
  const mirrorMult = (maxOtherSP !== null && isFinite(mySP)) ? Math.pow(10, Math.max(0, maxOtherSP - mySP)) : 1;
  const canUseMirror = !!(c.coopIdentifier && csRaw && csRaw.memberCount > 1 && mirrorMult >= 5);
  const mirrorPick = (canUseMirror && !pointsOnly) ? pickSmallest('mirror', 1, 10000) : null;
  const feedPick = pickSmallest('feed', 1, 50) || pickSmallest('feed', 1, 1000);

  const nowSec = Date.now() / 1000;
  const activeBoosts = getActiveBoostsWithLiveRemaining(cFarm, backup, nowSec)
    .map(ab => ({ ...getBoostInfo(ab.id), timeRemaining: ab.timeRemaining, endMs: ab.endMs }));
  const hasActiveHatchery = activeBoosts.some(x => x.cat === 'tachyon' || x.cat === 'beacon');
  const hasActiveEarn = activeBoosts.some(x => x.cat === 'mirror' || x.cat === 'feed');
  const activeDesc = activeBoosts.map(x => {
    const m = Math.max(1, Math.round(x.timeRemaining / 60));
    return `${x.name} (${m >= 60 ? `${(m / 60).toFixed(1)} ש׳` : `${m} דק׳`})`;
  }).join(' + ');

  const unclaimedTokens = Number(cFarm?.unclaimedBoostTokens || 0);
  const calmLv = elv.int_hatch_calm || 0;
  const calmNote = calmLv > 0 ? `צא מחוות החוזה אחרי ההפעלה (Calm ×${(1 + 0.1 * calmLv).toFixed(1)})` : 'צא מחוות החוזה אחרי ההפעלה';

  let stage = 'PRODUCTION', combo = [], summary = '', detail = '';
  if (hasActiveEarn) {
    stage = 'ACTIVE_EARNINGS_BOOST';
    summary = `בוסט הכנסות פעיל (${activeDesc}) — הישאר בחווה!`;
    detail = hasActiveHatchery
      ? 'הרץ תרנגולות ידנית וקנה מחקרים עם Puzzle Cube עד שיסתיים בוסט הכנסות — ואז צא מהחווה כדי ש-Tachyon + Calm ירוצו באופליין.'
      : 'הרץ תרנגולות ידנית עכשיו וקנה מחקרים עם Puzzle Cube (אל תצא לפני סיום הבוסט).';
  } else if (hasActiveHatchery) {
    stage = 'ACTIVE_HATCHERY_BOOST';
    const actTachMult = activeBoosts.filter(x => x.cat === 'tachyon').reduce((s, x) => s + (x.realPower || x.power || 1), 0) || 1;
    const actBeacMult = activeBoosts.filter(x => x.cat === 'beacon').reduce((m, x) => m * x.power, 1);
    const maxActMin = Math.max(...activeBoosts.filter(x => x.cat === 'tachyon' || x.cat === 'beacon').map(x => x.timeRemaining / 60));
    const freeCapAct = (cPhys && cPhys.maxCap > 0) ? Math.max(0, cPhys.maxCap - (cPhys.estPopNow || 0)) : 0;
    const estMinsToFill = (cPhys && cPhys.ihrOfflinePerMin > 0 && freeCapAct > 0)
      ? freeCapAct / (cPhys.ihrOfflinePerMin * actTachMult * actBeacMult)
      : Infinity;
    summary = `בוסט בקיעה פעיל (${activeDesc}) — צא מחוות החוזה!`;
    if (estMinsToFill < maxActMin * 0.95) {
      const mFill = Math.max(1, Math.round(estMinsToFill));
      detail = `הלולים יתמלאו בעוד כ-${mFill} דק׳ (לפני סיום הבוסט) — צא עכשיו בשביל Calm וחזור תוך ${mFill} דק׳ להרחיב לולים/רכבים!`;
    } else {
      detail = calmLv > 0
        ? `צא מחוות החוזה עכשיו כדי ש-Calm יכפיל בקיעה פי ×${(1 + 0.1 * calmLv).toFixed(1)} (חזור רק כשהבוסט נגמר).`
        : 'צא מחוות החוזה עד לסיום הבוסט וחזור כשהוא נגמר.';
    }
  } else if (cPhys && cPhys.habPct < 80) {
    // Dynamic state-driven strategy (no hardcoded 50M cutoff)
    const isPrioContract = !!(!pointsOnly && c.contract?.seasonId);
    const canSpend1000xEarly = !!(best1000x && (isPrioContract ? best1000x.count > 1 : best1000x.count > 2));
    const canSpend100xEarly = !!(best100x && best100x.count > 1);
    const popCapTarget = Math.max(1e6, Math.min(2.5e7, (cPhys.maxCap || 0) * 0.10));
    const popTooLowForMirror = !!(cPhys.habPct < 10 && cPhys.estPopNow < popCapTarget);
    const needsResearchCash = !!(cResPlan?.nextList?.length > 0 && !(cResPlan?.affordableList?.length > 0));
    const hasAffordableRes = (cResPlan?.affordableList?.length || 0) > 0;
    const nextActiveWaitMins = getMinNextResearchWait(cResPlan);
    const fastActiveProgress = hasFastResearch(cResPlan);
    const shipSatNow = !!(cPhys.shipBottleneck || cPhys.rawShipUtilPct >= 90);
    const freeCapNow = (cPhys.maxCap > 0) ? Math.max(0, cPhys.maxCap - (cPhys.estPopNow || 0)) : Infinity;
    const ihrOffNow = cPhys.ihrOfflinePerMin || 0;
    const resFirst = hasAffordableRes ? 'קנה קודם מחקרי IHR/ערך זמינים, ' : '';

    if (popTooLowForMirror && best10xFree && mirrorPick) {
      const tachDur = best10xFree.durMin || 10;
      const mirrorDur = mirrorPick.durMin || mirrorPick.power || 10;
      if (tachDur > mirrorDur) {
        // Only pair them when Tachyon outlasts Soul Mirror so remaining time runs offline with Calm
        stage = 'RESEARCH';
        combo.push({ ...best10xFree, useQty: 1, tokens: 0 });
        if (combo.length < maxBoostSlots) combo.push({ ...mirrorPick, useQty: 1, tokens: getBoostTokenCost(mirrorPick.id) });
        summary = `שלב מחקר (ממה שיש במלאי, ${combo.length}/${maxBoostSlots}): ${combo.map(x => x.name).join(' + ')}`;
        detail = `1. בזמן ה-Soul Mirror (${mirrorDur} דק׳, נותן ~×${fmt(mirrorMult)}): הרץ תרנגולות עם ארטיפקטי הכנסות פעילה (Vial/Necklace/Ankh + Puzzle Cube). 2. כשה-Mirror נגמר, צא מהחווה לשאר זמן ה-Tachyon (${tachDur - mirrorDur} דק׳ באופליין עם Calm).`;
      } else if (fastActiveProgress) {
        stage = 'RESEARCH';
        summary = hasAffordableRes
          ? `הישאר בחווה והמשך לקנות מחקרים (${cResPlan.affordableList.length} זמינים)`
          : `הישאר בחווה להתקדמות מהירה (המחקר הבא תוך ~${Math.max(1, Math.round(nextActiveWaitMins))} דק׳)`;
        detail = `עוד מוקדם לצאת עם ${best10xFree.name} — המשך לקנות מחקרים (עם Puzzle Cube), ורק כשתיתקע הפעל את ה-Tachyon וצא לאופליין לפני ${mirrorPick.name}.`;
      } else {
        // Same/shorter duration (e.g. 10m Tachyon + 10m Mirror): run Tachyon OFFLINE first for full Calm bonus, then Mirror online!
        stage = 'WAIT_POP';
        const estHatchEarly = ihrOffNow * (best10xFree.realPower || best10xFree.power || 10) * tachDur;
        combo.push({ ...best10xFree, useQty: 1, tokens: 0 });
        summary = `קודם ${best10xFree.name} באופליין (לפני ${mirrorPick.name})`;
        detail = `${resFirst}שני הבוסטים קצרים (${tachDur} דק׳ מול ${mirrorDur} דק׳) — עדיף להפעיל קודם את ה-Tachyon ולצאת מהחווה לקבלת בונוס Calm מלא (~${fmt(estHatchEarly)} תרנגולות), ורק אז לחזור ולהפעיל ${mirrorPick.name} אונליין.`;
      }
    } else if (!popTooLowForMirror && (mirrorPick || feedPick) && needsResearchCash) {
      // Use reliable egg-running income (NOT high-variance drones/boxes/ads) for short 10-20m boost ROI!
      const reliableIncNow = Math.max(0, cPhys.eggActivePerSec || 0);
      const nextRes = cResPlan?.nextList?.[0] || null;
      const nextCostGap = nextRes ? Math.max(0, Number(nextRes.cost || 0) - Number(cPhys.cash || 0)) : 0;
      const waitShortForBoost = isFinite(nextActiveWaitMins) && nextActiveWaitMins <= 10;
      const mirrorDurSec = (mirrorPick?.durMin || mirrorPick?.power || 10) * 60;
      const estMirrorCash = reliableIncNow * mirrorMult * mirrorDurSec;
      const feedPower = feedPick ? (feedPick.power || 1) : 0;
      const feedBeatsWeakMirror = !!(mirrorPick && feedPick && mirrorMult <= 15 && feedPower >= mirrorMult * 0.65 && (feedPick.count || 0) > 1);
      const mirrorWorthROI = !!(
        mirrorPick &&
        !waitShortForBoost &&
        !feedBeatsWeakMirror &&
        nextCostGap > 0 &&
        estMirrorCash >= nextCostGap * 0.5
      );
      const feedDurSec = (feedPick?.durMin || (feedPower >= 50 ? 10 : feedPower >= 10 ? 15 : 20)) * 60;
      const estFeedCash = reliableIncNow * feedPower * feedDurSec;
      const feedWorthROI = !!(
        feedPick &&
        !waitShortForBoost &&
        nextCostGap > 0 &&
        estFeedCash >= nextCostGap * 0.5
      );

      if (mirrorWorthROI) {
        stage = 'RESEARCH';
        combo.push({ ...mirrorPick, useQty: 1, tokens: getBoostTokenCost(mirrorPick.id) });
        summary = `הפעל ${mirrorPick.name} לשדרוג מחקרים (×${fmt(mirrorMult)})`;
        detail = `הכנסה יציבה צפויה ~${fmt(estMirrorCash)} (ללא רחפנים/מתנות) באוכלוסייה של ${fmt(cPhys.estPopNow)} — הרץ תרנגולות עם ארטיפקטי הכנסות פעילה והחלף ל-Puzzle Cube כשקונים מחקרים.`;
      } else if (feedWorthROI && (!canSpend100xEarly && !canSpend1000xEarly && !best10xFree || feedBeatsWeakMirror)) {
        stage = 'RESEARCH';
        combo.push({ ...feedPick, useQty: 1, tokens: getBoostTokenCost(feedPick.id) });
        summary = feedBeatsWeakMirror
          ? `הפעל ${feedPick.name} (עדיף על Soul Mirror ×${fmt(mirrorMult)})`
          : `הפעל ${feedPick.name} להשלמת מחקרים`;
        detail = `הכנסה יציבה צפויה ~${fmt(estFeedCash)} (ללא רחפנים/מתנות) באוכלוסייה של ${fmt(cPhys.estPopNow)} — הרץ תרנגולות עם סט הכנסות פעילה וקנה מחקרים עם Puzzle Cube.`;
      } else if (waitShortForBoost) {
        stage = 'RESEARCH';
        summary = `המתן ~${Math.max(1, Math.round(nextActiveWaitMins))} דק׳ למחקר הבא (חבל לבזבז בוסט)`;
        detail = `ההמתנה קצרה (≤10 דק׳) — עדיף להישאר פעיל ולשמור ${mirrorPick ? mirrorPick.name : feedPick.name} למחקרים כבדים יותר.`;
      } else {
        const popTach = !shipSatNow ? (best10xFree || (canSpend100xEarly ? best100x : (canSpend1000xEarly ? best1000x : null))) : null;
        if (popTach && ihrOffNow > 0) {
          const tPow = popTach.realPower || popTach.power || 1;
          const tDur = popTach.durMin || 10;
          const estH = ihrOffNow * tPow * tDur;
          const fitsT = !isFinite(freeCapNow) || estH <= freeCapNow * 1.25;
          if (fitsT) {
            stage = 'WAIT_POP';
            combo.push({ ...popTach, useQty: 1, tokens: tPow >= 100 ? getBoostTokenCost(popTach.id) : 0 });
            const bName = mirrorPick ? mirrorPick.name : feedPick.name;
            summary = `הגדל אוכלוסייה עם ${popTach.name} (לפני ${bName})`;
            detail = `${resFirst}${bName} לא מכסה עדיין את המחקר הבא — עדיף להריץ ${popTach.name} (~${fmt(estH)} תרנגולות) ו${calmNote}.`;
          } else {
            stage = 'WAIT_POP';
            const bName = mirrorPick ? mirrorPick.name : feedPick.name;
            summary = `המתן לגדילת לולים לפני ${bName} (הבוסט לא מכסה את המחקר הבא)`;
            detail = `גם עם ${bName}${mirrorPick ? ` (×${fmt(mirrorMult)})` : ''} הפער למחקר הבא גדול מדי — עדיף לצאת לאופליין עם Chalice/Lunar (Calm ×${(1 + 0.1 * calmLv).toFixed(1)}) ולחזור כשהאוכלוסייה גדולה יותר.`;
          }
        } else {
          stage = 'WAIT_POP';
          const bName = mirrorPick ? mirrorPick.name : feedPick.name;
          summary = `המתן לגדילת לולים לפני ${bName} (הבוסט לא מכסה את המחקר הבא)`;
          detail = `גם עם ${bName}${mirrorPick ? ` (×${fmt(mirrorMult)})` : ''} הפער למחקר הבא גדול מדי — עדיף לצאת לאופליין עם Chalice/Lunar (Calm ×${(1 + 0.1 * calmLv).toFixed(1)}) ולחזור כשהאוכלוסייה גדולה יותר.`;
        }
      }
    } else if (popTooLowForMirror && !best10xFree && (canSpend100xEarly || canSpend1000xEarly) && !fastActiveProgress) {
      // Low pop, no free 10x, spare 100x/1000x -> boost population BEFORE another Soul Mirror
      const earlyTach = canSpend100xEarly ? best100x : best1000x;
      stage = 'WAIT_POP';
      const estHatchEarly = ihrOffNow * (earlyTach.realPower || earlyTach.power || 100) * (earlyTach.durMin || 20);
      const fitsEarly = !isFinite(freeCapNow) || ihrOffNow <= 0 || estHatchEarly <= freeCapNow * 1.25;
      if (shipSatNow) {
        const vAdv = describeVehUpgrade(cFarm, cPhys, backup, elv);
        summary = vAdv ? `${vAdv} ואז הפעל ${earlyTach.name}` : `שדרג משלוחים לפני ${earlyTach.name}`;
        detail = `${resFirst}המשלוחים ב-${cPhys.rawShipUtilPct.toFixed(0)}% — הרחב קודם ואז הפעל ${earlyTach.name} וצא (${calmNote}).`;
      } else if (!fitsEarly) {
        const hAdv = describeHabUpgrade(cFarm, cPhys, Math.max(5e7, estHatchEarly - freeCapNow), elv);
        if (hAdv) {
          summary = `${hAdv} ואז הפעל ${earlyTach.name}`;
          detail = `${resFirst}${earlyTach.name} יבקיע ~${fmt(estHatchEarly)} ויש ${fmt(freeCapNow)} פנויים — הרחב קודם כדי למנוע גלישה.`;
        } else {
          const realPowEarly = earlyTach.realPower || earlyTach.power || 100;
          const minsToFill = (ihrOffNow > 0 && isFinite(freeCapNow)) ? Math.max(1, Math.round(freeCapNow / (ihrOffNow * realPowEarly))) : 0;
          combo.push({ ...earlyTach, useQty: 1, tokens: getBoostTokenCost(earlyTach.id) });
          summary = `מילוי לולים מוקדם: ${earlyTach.name}`;
          detail = `${resFirst}${minsToFill > 0 ? `הלולים יתמלאו לגמרי תוך כ-${minsToFill} דק׳ (מתוך ${earlyTach.durMin || 20} דק׳) — ` : ''}${calmNote}.`;
        }
      } else {
        combo.push({ ...earlyTach, useQty: 1, tokens: getBoostTokenCost(earlyTach.id) });
        summary = `מילוי לולים מוקדם: ${earlyTach.name}`;
        detail = `${resFirst}עדיף להקפיץ אוכלוסייה (~${fmt(estHatchEarly)} תרנגולות) לפני Soul Mirror נוסף — ${calmNote}.`;
      }
    } else if (popTooLowForMirror && !best10xFree && (mirrorPick || feedPick) && fastActiveProgress) {
      stage = 'RESEARCH';
      summary = hasAffordableRes
        ? `הישאר בחווה והמשך לקנות מחקרים (${cResPlan.affordableList.length} זמינים)`
        : `הישאר בחווה להתקדמות מהירה (המחקר הבא תוך ~${Math.max(1, Math.round(nextActiveWaitMins))} דק׳)`;
      detail = `עוד מוקדם לצאת מהחוזה — הרץ תרנגולות, קנה מחקרי IHR/ערך/לולים (עם Puzzle Cube), ורק כשתיתקע המתן באופליין עם Chalice + Lunar Totem לפני Soul Mirror (${cPhys.habPct.toFixed(1)}% / יעד ~${fmt(popCapTarget)}).`;
    } else if (popTooLowForMirror && !best10xFree && (mirrorPick || feedPick)) {
      stage = 'WAIT_POP';
      summary = `המתן לגדילת לולים לפני Soul Mirror נוסף (${cPhys.habPct.toFixed(1)}% / יעד ~${fmt(popCapTarget)})`;
      detail = `בלי Tachyon Prism, האוכלוסייה נמוכה מדי (${fmt(cPhys.estPopNow)}) — צא מהחווה עם Chalice + Life Stones (Calm ×${(1 + 0.1 * calmLv).toFixed(1)}) ואסוף Chicken Boxes לפני שתפעיל עוד בוסט הכנסות.`;
    } else if (popTooLowForMirror && best10xFree && !fastActiveProgress) {
      stage = 'RESEARCH';
      combo.push({ ...best10xFree, useQty: 1, tokens: 0 });
      summary = `שלב מחקר (ממה שיש במלאי, 1/${maxBoostSlots}): ${best10xFree.name}`;
      detail = `${calmNote} (אל תבזבז Soul Mirror כשההפרש בקו-אופ קטן מ-5x).`;
    } else if (fastActiveProgress && !shipSatNow) {
      stage = 'RESEARCH';
      summary = hasAffordableRes
        ? `הישאר בחווה והמשך לקנות מחקרים (${cResPlan.affordableList.length} זמינים)`
        : `הישאר בחווה להתקדמות מהירה (המחקר הבא תוך ~${Math.max(1, Math.round(nextActiveWaitMins))} דק׳)`;
      detail = `עוד מוקדם להפעיל Tachyon Prism — הרץ תרנגולות וקנה מחקרי IHR/לולים/ערך (עם Puzzle Cube), ורק כשתיתקע הפעל בוסט מילוי לולים וצא לאופליין (${calmNote}).`;
    } else {
      // Fall through to normal FILL_HABS boost & upgrade logic
      stage = 'FILL_HABS';
      const canSpend1000x = canSpend1000xEarly;
      const canSpend1000xCombo = canSpend1000x && bestBeacon10x && maxBoostSlots >= 2;
      const canSpend100x = canSpend100xEarly;
      const ihrOff = ihrOffNow;
      const emptyHabs = freeCapNow;
      const estHatched = (tach, beac) => {
        if (!tach || ihrOff <= 0) return 0;
        const tPow = tach.realPower || tach.power || 1;
        const tDur = tach.durMin || 10;
        const bDur = beac ? Math.min(tDur, beac.durMin || 10) : 0;
        const bPow = beac ? beac.power : 1;
        return ihrOff * tPow * (bPow * bDur + (tDur - bDur));
      };
      const fitsHabs = (tach, beac) => !isFinite(emptyHabs) || ihrOff <= 0 || estHatched(tach, beac) <= emptyHabs * 1.25;
      const smallestBigTach = canSpend100x ? best100x : (canSpend1000x ? best1000x : null);
      const canUpgradeHabs = Array.isArray(cFarm?.habs) && cFarm.habs.some(t => t < HAB_NAMES.length - 1);
      const tinyHabsForBigBoost = !!(isFinite(emptyHabs) && smallestBigTach && canUpgradeHabs && !fitsHabs(smallestBigTach, null));

      if (shipSatNow || tinyHabsForBigBoost) {
        if (best10xFree && !shipSatNow) combo.push({ ...best10xFree, useQty: 1, tokens: 0 });
        const habAdvice = describeHabUpgrade(cFarm, cPhys, 1e8, elv);
        const vehAdvice = describeVehUpgrade(cFarm, cPhys, backup, elv);
        const estBig = smallestBigTach ? Math.round(estHatched(smallestBigTach, null)) : 0;
        if (shipSatNow) {
          summary = vehAdvice || '';
          detail = vehAdvice ? `משלוחים ב-${cPhys.rawShipUtilPct.toFixed(0)}% — שדרג לפני 100x/1000x כדי שביצים לא יתבזבזו.` : '';
        } else {
          summary = habAdvice || '';
          detail = habAdvice ? `נותרו ${fmt(emptyHabs)} מקומות פנויים בלולים והבוסט יבקיע ~${fmt(estBig)}.` : '';
        }
      } else {
        const candidates = [];
        if (canSpend1000xCombo) candidates.push([best1000x, bestBeacon10x]);
        if (canSpend1000x) candidates.push([best1000x, null]);
        if (canSpend100x && bestBeacon2x && bestBeacon2x.count > 1 && maxBoostSlots >= 2) candidates.push([best100x, bestBeacon2x]);
        if (canSpend100x) candidates.push([best100x, null]);
        if (best10xFree) candidates.push([best10xFree, null]);
        const chosen = candidates.find(([t, b]) => fitsHabs(t, b));
        if (chosen) {
          combo.push({ ...chosen[0], useQty: 1, tokens: chosen[0].power >= 100 ? getBoostTokenCost(chosen[0].id) : 0 });
          if (chosen[1]) combo.push({ ...chosen[1], useQty: 1, tokens: getBoostTokenCost(chosen[1].id) });
        } else if (best10xFree) {
          combo.push({ ...best10xFree, useQty: 1, tokens: 0 });
        }
        const topTach = combo.find(x => x.cat === 'tachyon');
        const topBeac = combo.find(x => x.cat === 'beacon');
        const hatched = estHatched(topTach, topBeac);
        const popAfter = (cPhys?.estPopNow || 0) + Math.min(emptyHabs, hatched);
        const popGrowth = (cPhys?.estPopNow || 0) > 0 ? popAfter / cPhys.estPopNow : 1;
        const projShipPct = (cPhys?.rawShipUtilPct || 0) * popGrowth;
        if (combo.length) {
          const downgraded = (canSpend1000xCombo || canSpend100x) && topTach && topTach.power < 100 && !fitsHabs(best100x, null);
          summary = `מילוי לולים: ${combo.map(x => x.name).join(' + ')}`;
          const notes = [`${calmNote}.`];
          if (downgraded) notes.push('נבחר בוסט קטן יותר כדי שלא יגלוש מעבר למקום הפנוי בלולים.');
          if (projShipPct > 115) {
            const vehAdvice = describeVehUpgrade(cFarm, cPhys, backup, elv);
            if (vehAdvice) notes.push(`שים לב: אחרי הבקיעה המשלוחים יגיעו ל-${Math.round(projShipPct)}% — לפני היציאה מהחווה: ${vehAdvice}.`);
          }
          detail = notes.join(' ');
        } else {
          const needVeh = !!(cPhys && (cPhys.shipBottleneck || cPhys.rawShipUtilPct >= 85));
          const needHab = !!(canUpgradeHabs && cPhys && (cPhys.habPct >= 78 || (cPhys.minsToFullHabs > 0 && cPhys.minsToFullHabs < 60)));
          const actions = [];
          const notes = [];
          if (needVeh) {
            const vAdv = describeVehUpgrade(cFarm, cPhys, backup, elv);
            if (vAdv) { actions.push(vAdv); notes.push(`משלוחים ב-${cPhys.rawShipUtilPct.toFixed(0)}%`); }
          }
          if (needHab) {
            const hAdv = describeHabUpgrade(cFarm, cPhys, Math.max(5e7, (cPhys.maxCap || 0) * 0.25), elv);
            if (hAdv) { actions.push(hAdv); notes.push(`לולים ב-${cPhys.habPct.toFixed(0)}%`); }
          }
          summary = actions.join(' • ');
          detail = notes.join(' • ');
        }
      }
    }
  } else {
    const canUpgradeHabsNow = Array.isArray(cFarm?.habs) && cFarm.habs.some(t => Number(t) < HAB_NAMES.length - 1);
    const hAdvFull = canUpgradeHabsNow ? describeHabUpgrade(cFarm, cPhys, Math.max(5e7, (cPhys.maxCap || 0) * 0.5), elv) : '';
    if (hAdvFull) {
      stage = 'EXPAND_HABS';
      summary = `לולים מלאים (${cPhys.habPct.toFixed(0)}%) — ${hAdvFull}`;
      detail = cResPlan?.affordableList?.length > 0
        ? 'הלולים עדיין לא במקסימום וחוסמים גדילת תרנגולות — שדרג אותם, ובמקביל קנה את המחקרים הזמינים.'
        : 'הלולים עדיין לא במקסימום וחוסמים גדילת תרנגולות — שדרג אותם לפני המשך התהליך.';
    } else {
      stage = 'PRODUCTION';
      summary = `לולים מלאים (${cPhys.habPct.toFixed(0)}%) — מקסימום תפוקה (Metronome + Compass + Deflector)`;
      detail = 'אין צורך בבוסטים נוספים — וודא שאין צוואר בקבוק משלוחים.';
    }
  }

  for (const it of combo) boostPool[it.id] = (boostPool[it.id] || 0) + (it.useQty || 1);
  const tokensNeeded = combo.reduce((s, x) => s + (x.tokens || 0), 0);
  const wTok = typeof walletTokens === 'number' ? walletTokens : null;
  let tokenStatus = '';
  if (tokensNeeded > 0 && wTok !== null) {
    if (wTok >= tokensNeeded) tokenStatus = `מוכן להפעלה (${wTok}/${tokensNeeded} טוקנים בארנק)`;
    else if (wTok + unclaimedTokens >= tokensNeeded) tokenStatus = `אסוף ${unclaimedTokens} טוקנים בחווה להפעלה (${wTok}+${unclaimedTokens} ≥ ${tokensNeeded})`;
    else tokenStatus = `חסרים ${tokensNeeded - wTok - unclaimedTokens} טוקנים (יש ${wTok} בארנק${unclaimedTokens ? ` + ${unclaimedTokens} לאיסוף` : ''})`;
  }

  const hasTach = combo.some(x => x.cat === 'tachyon');
  const hasMirrorOrFeed = combo.some(x => x.cat === 'mirror' || x.cat === 'feed');
  if (hasTach && !hasMirrorOrFeed) {
    const ihrNames = (art?.setIHR || []).map(x => x.name || x.label || x.rawName).filter(Boolean);
    const tachArtTxt = ihrNames.length ? ihrNames.join(' + ') : 'Chalice + Life Stones (או Monocle)';
    if (!detail.includes('ארטיפקטים ל-Tachyon')) {
      detail = `${detail ? detail + ' | ' : ''}ארטיפקטים ל-Tachyon: ${tachArtTxt}`;
    }
  }
  const hasDili = (art?.setDilithium || []).length > 0 && !cPhys?.isEnl;
  const hasTachCombo = combo.some(x => x.cat === 'tachyon' || x.cat === 'beacon');
  if (hasDili && hasTachCombo && stage !== 'ACTIVE_HATCHERY_BOOST' && !hasMirrorOrFeed && !detail.includes('Dilithium')) {
    detail += ' | 1. הרכב סט Dilithium והפעל בוסט → 2. החלף לסט ה-Tachyon וצא.';
  }
  if (pointsOnly && stage !== 'ACTIVE_EARNINGS_BOOST' && stage !== 'ACTIVE_HATCHERY_BOOST') {
    const note = 'חוזה נקודות בלבד (Points Replay) — לא משתמשים ב-Tachyon 100x/1000x או Soul Mirror.';
    if (!detail.includes(note)) detail = detail ? `${detail} | ${note}` : note;
  }
  let waitFor = '';
  let waitForInfo = null;
  if (!combo.length && cPhys) {
    const popTarget = Math.max(1e6, Math.min(2.5e7, (cPhys.maxCap || 0) * 0.10));
    const nextRes = cResPlan?.nextList?.[0] || null;
    const gap = nextRes ? Math.max(0, Number(nextRes.cost || 0) - Number(cPhys.cash || 0)) : 0;
    const waitM = getMinNextResearchWait(cResPlan);
    let head = '', body = '';
    if (cPhys.habPct >= 80) {
      head = 'אל תפעיל בוסט עדיין — הרחב לולים קודם';
      body = `הלולים מלאים ב-${cPhys.habPct.toFixed(0)}%.`;
    } else if (cPhys.shipBottleneck || cPhys.rawShipUtilPct >= 90) {
      head = 'אל תפעיל בוסט עדיין — שדרג משלוחים קודם';
      body = `המשלוחים ב-${cPhys.rawShipUtilPct.toFixed(0)}% תפוסה.`;
    } else if (cPhys.habPct < 10 && cPhys.estPopNow < popTarget) {
      head = mirrorPick ? 'חכה שהאוכלוסייה תגדל לפני Soul Mirror' : 'האוכלוסייה עדיין קטנה מדי לבוסט הכנסות';
      body = `כרגע ${fmt(cPhys.estPopNow)} מתוך יעד של ${fmt(popTarget)}.`;
    } else if ((cResPlan?.affordableList?.length || 0) > 0) {
      head = `קנה קודם ${cResPlan.affordableList.length} מחקרים זמינים`;
      body = 'מומלץ לקנות לפני שמפעילים בוסט.';
    } else if (isFinite(waitM) && waitM <= 10) {
      head = `אין צורך בבוסט — המחקר הבא בעוד ${Math.max(1, Math.round(waitM))} דק׳`;
      body = 'חכה לקניית המחקר לפני שאתה משקיע בוסט.';
    } else if (mirrorPick && gap > 0) {
      const est = Math.max(0, cPhys.eggActivePerSec || 0) * mirrorMult * (mirrorPick.durMin || mirrorPick.power || 10) * 60;
      const pct = gap > 0 ? Math.round(est / gap * 100) : 0;
      head = 'מומלץ להמתין עם Soul Mirror';
      body = `כרגע הוא יכסה רק כ-${pct}% מעלות המחקר הבא.`;
    } else if (!mirrorPick && mirrorMult < 5) {
      head = 'אין טעם ב-Soul Mirror בקבוצה הזו';
      body = `הוא ייתן רק ×${fmt(mirrorMult)} — חלש מדי.`;
    } else {
      head = 'שמור בוסטים בינתיים — החווה מתקדמת טוב';
      body = `לולים ${cPhys.habPct.toFixed(0)}%, משלוחים ${cPhys.rawShipUtilPct.toFixed(0)}%.`;
    }
    waitForInfo = { head, body, tachText: '', tachWarn: false, tachPrefix: 'none' };
    waitFor = `${head}. ${body}`;
  }
  return { stage, activeBoosts, combo, tokensNeeded, walletTokens: wTok, unclaimedTokens, tokenStatus, summary, detail, waitFor, waitForInfo };
}

export function analyzeContracts(state, art, collegg, homePhys, contractOffline = {}, manualCustomEggs = {}) {
  const b = state.backup || {};
  const now = Date.now() / 1000;
  const farms = b.farms || [];
  const elv = lvMap(b.game?.epicResearch);
  const events = state.periodicals?.events || {};
  const customEggs = state.periodicals?.customEggs || [];
  const serverContracts = state.periodicals?.serverContracts || [];
  const rawContracts = b.contracts?.contracts || [];

  // Merge archive from backup + server
  const archivedMap = {};
  for (const ac of [...(b.contracts?.archive || []), ...(state.archive?.list || [])]) {
    const id = ac?.contractIdentifier || ac?.contract?.identifier;
    if (!id) continue;
    const cxpNew = Number(ac.evaluation?.cxp || ac.cxp || 0);
    const cxpOld = Number(archivedMap[id]?.evaluation?.cxp || archivedMap[id]?.cxp || 0);
    if (!archivedMap[id] || cxpNew >= cxpOld) archivedMap[id] = ac;
  }

  const boostPool = {};
  const accepted = rawContracts.filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized);
  const activeIds = new Set();

  const activeList = accepted.map(c => {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    if (cid) activeIds.add(cid);
    const name = state.periodicals?.contractNames?.[cid] || c.contract?.name || cid;
    const csRaw = c.coopIdentifier ? state.coopStatuses?.[`${cid}:${c.coopIdentifier}`] : null;
    const { goals, k, grade: resolvedGrade } = getGoalsForContract(c, b, serverContracts, csRaw, archivedMap);
    const rew = summarizeRewards(goals);
    const achieved = c.numGoalsAchieved || 0;
    const totGoals = goals.length || 3;
    const finalGoal = goals.length ? Number(goals[goals.length - 1].targetAmount ?? goals[goals.length - 1].target_amount ?? 0) : 0;
    const isExpired = !!(csRaw && csRaw.secondsRemaining !== undefined && Number(csRaw.secondsRemaining) <= 0);
    const waitingCoop = !!((c.coopSimulationEndTime || 0) > 0 || c.clearedForExit || csRaw?.allGoalsAchieved || csRaw?.clearedForExit || isExpired);
    const pointsOnly = (!!c.pointsReplay || achieved >= totGoals) && !waitingCoop;

    const fIdx = farms.findIndex(f => f.farmType === 'CONTRACT' && f.contractId === cid);
    const cFarm = fIdx >= 0 ? farms[fIdx] : null;
    let cPhys = null, cResPlan = null, cInfra = [], boostPlan = null, artSet = null, nextStep = '';

    if (cFarm && !waitingCoop) {
      const manualCeId = normColleggId(manualCustomEggs?.[cid] || '');
      const myEBForMirror = Math.max(1, Number(homePhys?.ebPercent || 100) / 100);
      const mySPForMirror = csRaw?.mySoulPower ?? Math.log10(myEBForMirror);
      const activeMirrorMult = (csRaw?.maxOtherSoulPower != null && isFinite(mySPForMirror))
        ? Math.pow(10, Math.max(0, csRaw.maxOtherSoulPower - mySPForMirror)) : 1;
      cPhys = calcFarmPhysics(b, cFarm, fIdx, state.researches, collegg, events, {
        localContract: c,
        customEggs,
        serverContracts,
        manualCustomEggId: manualCeId,
        teamLayBuffPct: csRaw?.teamLayBuffPct || 0,
        teamEarnBuffPct: csRaw?.teamEarnBuffPct || 0,
        activeMirrorMult
      });
      cResPlan = planCommonResearch(state.researches, cFarm, elv, cPhys, events, { keepOneWD: cPhys.habPct < 95 });
      cInfra = [...planInfrastructure(cPhys), ...findTrivialInfraAlerts(cFarm, cPhys, b, elv, 1)];
      boostPlan = planContractBoosts(b, c, cFarm, cPhys, cResPlan, art, elv, pointsOnly, csRaw, boostPool, homePhys);
      const hasIhrArt = (art?.setIHR || []).some(x => x.rawName === 'THE_CHALICE' || x.rawName === 'TACHYON_DEFLECTOR' || x.rawName === 'DILITHIUM_MONOCLE');
      const hasFastActiveProgress = hasFastResearch(cResPlan);
      const offlineBeatsActive = !!(cPhys && cPhys.lunarMult > cPhys.maxRCB && !hasFastActiveProgress);
      const isLeavingWithTachyon = boostPlan?.stage === 'ACTIVE_HATCHERY_BOOST' ||
        (boostPlan?.stage === 'WAIT_POP' && !hasFastActiveProgress) ||
        (boostPlan?.stage === 'FILL_HABS' && (boostPlan?.combo?.length || 0) > 0 && !hasFastActiveProgress) ||
        (boostPlan?.stage === 'RESEARCH' && (boostPlan?.combo?.length || 0) > 0 && !boostPlan.combo.some(x => x.cat === 'mirror' || x.cat === 'feed') && !hasFastActiveProgress) ||
        offlineBeatsActive;
      const manualOffline = !!contractOffline?.[cid];
      const artStage = manualOffline
        ? (cPhys.habPct < 80 ? 'ihr' : 'prod')
        : (cPhys.habPct >= 80
          ? 'prod'
          : isLeavingWithTachyon
            ? 'ihr'
            : (boostPlan?.stage === 'RESEARCH' || boostPlan?.stage === 'ACTIVE_EARNINGS_BOOST' || (!hasIhrArt && cPhys.habPct < 80))
              ? 'research'
              : 'prod');
      const equipped = art?.getEquippedForFarmIndex ? art.getEquippedForFarmIndex(fIdx) : [];
      const isEarnBoost = boostPlan?.stage === 'ACTIVE_EARNINGS_BOOST' ||
        (boostPlan?.stage === 'RESEARCH' && (boostPlan?.combo || []).some(x => x.cat === 'mirror' || x.cat === 'feed'));
      const recommended = art?.getContractSetFor ? art.getContractSetFor(cid, artStage, cPhys.baseMaxRCB, {
        eggBasePerSec: cPhys.eggActiveBasePerSec || 0,
        droneBasePerSec: cPhys.droneCashBasePerSec || 0,
        isEarnBoost,
        pointsOnly,
        habPct: cPhys.habPct || 0
      }) : [];
      const eqSig = equipped.map(x => `${x.rawName}:${x.score}`).sort().join('|');
      const recSig = recommended.map(x => `${x.rawName}:${x.score}`).sort().join('|');
      const hasManualOffline = Object.prototype.hasOwnProperty.call(contractOffline || {}, cid) && typeof contractOffline[cid] === 'boolean';
      artSet = { stage: artStage, activeStage: (cPhys.habPct >= 80 ? 'prod' : (isLeavingWithTachyon ? 'ihr' : (boostPlan?.stage === 'RESEARCH' || boostPlan?.stage === 'ACTIVE_EARNINGS_BOOST' || (!hasIhrArt && cPhys.habPct < 80)) ? 'research' : 'prod')), isEarnBoost, manualOffline, hasManualOffline, effectiveOffline: manualOffline, isAutoOffline: !hasManualOffline, equipped, recommended, needsChange: !!(recommended.length && eqSig !== recSig) };

      if (!c.coopIdentifier) nextStep = 'הצטרף לקו-אופ דרך קוד קבוצה פעילה (Discord / Reddit)';
      else if (boostPlan.stage === 'ACTIVE_HATCHERY_BOOST' || boostPlan.stage === 'ACTIVE_EARNINGS_BOOST') nextStep = boostPlan.summary;
      else if (boostPlan.unclaimedTokens > 0) nextStep = boostPlan.summary ? `אסוף ${boostPlan.unclaimedTokens} טוקנים בחווה ואז: ${boostPlan.summary}` : `אסוף ${boostPlan.unclaimedTokens} טוקנים בחווה`;
      else if (cPhys.shipBottleneck) { const vAdv = describeVehUpgrade(cFarm, cPhys, b, elv); nextStep = vAdv ? `שחרר משלוחים (${cPhys.rawShipUtilPct.toFixed(0)}%) — ${vAdv}` : `משלוחים חסומים (${cPhys.rawShipUtilPct.toFixed(0)}%) — צבור כסף לשדרוג רכב`; }
      else if (boostPlan.stage === 'EXPAND_HABS' && cPhys.habPct >= 95) nextStep = boostPlan.summary;
      else if (cResPlan.affordableList.length > 0) nextStep = `שדרג ${cResPlan.totalLevelsBought} רמות מחקר בחוזה (${cResPlan.affordableList[0].r.name}...)`;
      else nextStep = boostPlan.summary || 'ממתין לצבירת כסף או טוקנים לבוסט';
    } else if (waitingCoop) {
      nextStep = isExpired && !csRaw?.allGoalsAchieved
        ? 'זמן החוזה הסתיים — ממתין שחברי הקבוצה יסנכרנו כדי לסגור.'
        : 'כל היעדים הושלמו — ממתין לסגירת הקבוצה במשחק.';
    } else {
      nextStep = !c.coopIdentifier
        ? 'הצטרף לקו-אופ במשחק והיכנס לחוות החוזה כדי לטעון מחקר ובוסטים.'
        : 'היכנס לחוות החוזה במשחק כדי לסנכרן נתוני מחקר, משלוחים ובוסטים.';
    }

    let liveCoop = null;
    if (csRaw) {
      const myFarmEggs = Number(cFarm?.eggsLaid || 0);
      const hasMyReportedAmt = csRaw.myReportedAmount !== null && csRaw.myReportedAmount !== undefined;
      const myUnsyncedEggs = hasMyReportedAmt ? Math.max(0, myFarmEggs - Number(csRaw.myReportedAmount || 0)) : 0;
      const totalAmount = hasMyReportedAmt
        ? Math.max((Number(csRaw.totalAmount) || 0) + myUnsyncedEggs, myFarmEggs)
        : Math.max(Number(csRaw.totalAmount) || 0, myFarmEggs);

      const reportedRate = Math.max(0, Number(csRaw.totalRate || 0));
      const myLiveRate = cPhys ? Math.max(0, Math.min(Number(cPhys.layRatePerSec || 0), Number(cPhys.shipCapPerSec || 0))) : 0;
      const myReportedRate = csRaw.myReportedRate !== null && csRaw.myReportedRate !== undefined ? Math.max(0, Number(csRaw.myReportedRate || 0)) : null;
      const myRateDelta = (myReportedRate !== null && myLiveRate > myReportedRate) ? (myLiveRate - myReportedRate) : 0;
      const effectiveTotalRate = reportedRate + myRateDelta;

      const remEggs = finalGoal > 0 ? Math.max(0, finalGoal - totalAmount) : 0;
      const linearEtaSec = remEggs > 0 && effectiveTotalRate > 0 ? remEggs / effectiveTotalRate : 0;
      const deadlineSec = Math.max(0, Number(csRaw.secondsRemaining || 0));

      // Analytical Egg, Inc. steady-state projection: linear IHR growth capped by min(habCap, shippingCap)
      const projFarm = (p0, pMax, ihrPerSec, elrPerSec, shipCapSec, T) => {
        if (T <= 0) return { eggs: 0, tCap: 0, r0: 0, rCap: 0, slope: 0 };
        const layPerChick = (p0 > 0 && elrPerSec > 0) ? (elrPerSec / p0) : 0;
        const r0 = Math.max(0, shipCapSec > 0 ? Math.min(elrPerSec, shipCapSec) : elrPerSec);
        if (ihrPerSec <= 0 || layPerChick <= 0 || pMax <= p0 || (shipCapSec > 0 && elrPerSec >= shipCapSec)) {
          return { eggs: r0 * T, tCap: 0, r0, rCap: r0, slope: 0 };
        }
        const pShip = shipCapSec > 0 ? (shipCapSec / layPerChick) : Infinity;
        const pEff = Math.min(pMax, pShip);
        if (pEff <= p0) return { eggs: r0 * T, tCap: 0, r0, rCap: r0, slope: 0 };
        const tCap = (pEff - p0) / ihrPerSec;
        const t1 = Math.min(T, tCap);
        const r1 = (p0 + ihrPerSec * t1) * layPerChick;
        const e1 = 0.5 * (r0 + r1) * t1;
        const e2 = T > tCap ? r1 * (T - tCap) : 0;
        return { eggs: e1 + e2, tCap, r0, rCap: pEff * layPerChick, slope: ihrPerSec * layPerChick };
      };

      const myIhrSec = cPhys ? Math.max(0, Number(cPhys.ihrOfflinePerMin || 0) / 60) : 0;
      const myLaySec = cPhys ? Math.max(0, Number(cPhys.layRatePerSec || 0)) : 0;
      const myShipSec = cPhys ? Math.max(0, Number(cPhys.shipCapPerSec || 0)) : 0;
      const myPop0 = cPhys ? Math.max(0, Number(cPhys.estPopNow || 0)) : 0;
      const myCap0 = cPhys ? Math.max(0, Number(cPhys.maxCap || 0)) : 0;
      const myProjObj = cPhys
        ? projFarm(myPop0, myCap0, myIhrSec, myLaySec, myShipSec, deadlineSec)
        : { eggs: myLiveRate * deadlineSec, tCap: 0, r0: myLiveRate, rCap: myLiveRate, slope: 0 };
      const myProjEggs = myProjObj.eggs;

      const othersRateEarly = myReportedRate !== null
        ? Math.max(0, reportedRate - myReportedRate)
        : Math.max(0, reportedRate - myLiveRate);
      // Teammate productionParams.ihr is online IHR before Internal Hatchery
      // Calm (max 3x offline at Calm lvl 20, but teammate level is unknown).
      // Use a conservative 1.5x instead of assuming max Calm for everyone.
      const hasTeamParams = Array.isArray(csRaw.teamParams) && csRaw.teamParams.some(tp => tp.hasPP);
      const calcOthersEggsAt = (T) => {
        if (T <= 0) return 0;
        if (!hasTeamParams) return othersRateEarly * T;
        return csRaw.teamParams.reduce((acc, tp) => {
          if (!tp.hasPP) return acc + (Number(tp.rate || 0) * T);
          const offlineIhr = Number(tp.ihr || 0) * 1.5;
          const away = Math.max(0, Number(tp.awaySec || 0));
          let pop0 = Number(tp.pop || 0);
          let unsyncedEggs = 0;
          if (away > 0 && pop0 > 0 && tp.cap > 0 && tp.elr > 0) {
            const awayPr = projFarm(pop0, tp.cap, offlineIhr, tp.elr * pop0, tp.sr, away);
            unsyncedEggs = awayPr.eggs;
            pop0 = Math.min(tp.cap, pop0 + offlineIhr * away);
          }
          const curElr = (tp.elr > 0 && pop0 > 0) ? (tp.elr * pop0) : tp.rate;
          const pr = projFarm(pop0, tp.cap, offlineIhr, curElr, tp.sr, T);
          return acc + unsyncedEggs + Math.max(pr.eggs, Number(tp.rate || 0) * T);
        }, 0);
      };
      const othersProjEggs = calcOthersEggsAt(deadlineSec);
      const projectedTotal = deadlineSec > 0 ? (totalAmount + myProjEggs + othersProjEggs) : totalAmount;

      // Exact team-wide ETA via binary search on the summed IHR projection curve
      let etaSec = linearEtaSec;
      if (remEggs > 0 && effectiveTotalRate > 0) {
        const calcTeamAt = (T) => {
          const mp = cPhys ? projFarm(myPop0, myCap0, myIhrSec, myLaySec, myShipSec, T).eggs : (myLiveRate * T);
          return mp + calcOthersEggsAt(T);
        };
        const maxT = Math.max(deadlineSec > 0 ? deadlineSec * 4 : 0, linearEtaSec * 1.2, 14 * 86400);
        if (calcTeamAt(maxT) >= remEggs) {
          let lo = 0, hi = maxT;
          for (let it = 0; it < 28; it++) {
            const mid = 0.5 * (lo + hi);
            if (calcTeamAt(mid) >= remEggs) hi = mid;
            else lo = mid;
          }
          etaSec = hi;
        }
      }
      const onTrack = (finalGoal > 0 && deadlineSec > 0)
        ? (remEggs <= 0 || projectedTotal >= finalGoal || (effectiveTotalRate > 0 && linearEtaSec <= deadlineSec))
        : null;
      const behindBySec = (onTrack === false && etaSec > deadlineSec) ? Math.max(0, etaSec - deadlineSec) : 0;
      const marginSec = (onTrack === true && remEggs > 0 && etaSec > 0 && deadlineSec > etaSec) ? Math.max(0, deadlineSec - etaSec) : 0;
      const atRisk = onTrack === false;
      const urgentDeadline = (finalGoal > 0 && deadlineSec > 0 && deadlineSec <= 86400 && remEggs > 0);
      const neededRate = (finalGoal > 0 && deadlineSec > 0 && remEggs > 0) ? (remEggs / deadlineSec) : 0;
      const othersRate = myReportedRate !== null
        ? Math.max(0, reportedRate - myReportedRate)
        : Math.max(0, reportedRate - myLiveRate);
      const myRawLayRate = cPhys ? Math.max(0, Number(cPhys.layRatePerSec || 0)) : 0;
      const estPop = cPhys ? Math.max(0, Number(cPhys.estPopNow || 0)) : 0;
      const maxCap = cPhys ? Math.max(0, Number(cPhys.maxCap || 0)) : 0;
      const popFactor = (estPop > 0 && maxCap > estPop) ? (maxCap / estPop) : 1;
      const myShipCapRate = cPhys ? Math.max(0, Number(cPhys.shipCapPerSec || 0)) : 0;
      const myCeilingRate = Math.min(
        Math.max(myLiveRate, myRawLayRate * popFactor),
        myShipCapRate > 0 ? myShipCapRate : Infinity
      );
      const memberCount = Math.max(1, Number(csRaw.memberCount || csRaw.contributors?.length || 1));
      const teamGrowthMult = (memberCount > 1 && deadlineSec > 24 * 3600)
        ? Math.min(4, 1 + Math.max(0, (deadlineSec - 24 * 3600) / (24 * 3600)))
        : 1;
      const othersCeilingRate = othersRate * teamGrowthMult;
      const ceilingTotalRate = myCeilingRate + othersCeilingRate;
      const neededMult = (effectiveTotalRate > 0 && neededRate > 0) ? (neededRate / effectiveTotalRate) : 0;
      const ceilingRatio = (ceilingTotalRate > 0 && neededRate > 0) ? (neededRate / ceilingTotalRate) : 0;
      const habPctNow = cPhys ? Number(cPhys.habPct || 0) : 0;
      const totalLenSec = Math.max(0, Number(k?.lengthSeconds || c.contract?.lengthSeconds || csRaw?.lengthSeconds || 0));
      const elapsedFrac = (totalLenSec > 0 && deadlineSec > 0 && totalLenSec >= deadlineSec) ? (1 - deadlineSec / totalLenSec) : null;
      const hasStrongMirror = !!(boostPlan?.combo?.some(x => x.cat === 'mirror') || (boostPlan?.stage === 'RESEARCH' && /Soul Mirror/i.test(boostPlan?.summary || '')));
      const isEarlyContract = !cPhys || (
        deadlineSec >= 48 * 3600 ||
        (elapsedFrac !== null && elapsedFrac < 0.35 && deadlineSec > 12 * 3600) ||
        (deadlineSec > 24 * 3600 && (
          maxCap < 50e6 ||
          estPop < 5e5 ||
          habPctNow < 40 ||
          hasStrongMirror
        ))
      );
      let paceStatus = null;
      if (finalGoal > 0 && deadlineSec > 0 && remEggs > 0) {
        if (onTrack === true) paceStatus = 'ON_TRACK';
        else if (isEarlyContract) paceStatus = 'EARLY';
        else if (ceilingTotalRate > 0 && ceilingTotalRate >= neededRate) paceStatus = 'RECOVERABLE';
        else if (ceilingTotalRate > 0 && ceilingRatio <= 2.0) paceStatus = 'TEAM_DEPENDENT';
        else paceStatus = 'UNREALISTIC';
      }
      let nextReachableGoal = null;
      if (deadlineSec > 0 && goals.length > 1 && ceilingTotalRate > 0) {
        for (let gi = achieved; gi < goals.length - 1; gi++) {
          const gObj = goals[gi];
          const gTarget = Number(gObj?.targetAmount ?? gObj?.target_amount ?? 0);
          if (gTarget <= totalAmount) continue;
          const gNeeded = (gTarget - totalAmount) / deadlineSec;
          if (ceilingTotalRate >= gNeeded) {
            nextReachableGoal = {
              index: gi + 1,
              target: gTarget,
              rewardType: gObj?.rewardType || '',
              hasPE: gObj?.rewardType === 'EGGS_OF_PROPHECY',
              onTrackNow: effectiveTotalRate >= gNeeded
            };
          }
        }
      }
      const pctDone = finalGoal > 0 ? Math.min(100, (totalAmount / finalGoal) * 100) : 0;
      const goalDebug = finalGoal > 0 ? '' : `g=${resolvedGrade},gl=${goals.length},srv=${serverContracts.length},keys=${Object.keys(k || {}).slice(0,6).join('+')}`;
      liveCoop = {
        ...csRaw,
        totalAmount,
        reportedRate,
        effectiveTotalRate,
        myRateDelta,
        neededRate,
        neededMult,
        myCeilingRate,
        ceilingTotalRate,
        ceilingRatio,
        paceStatus,
        nextReachableGoal,
        finalGoal,
        pctDone,
        etaSec,
        linearEtaSec,
        projectedTotal,
        myProjEggs,
        othersProjEggs,
        hasTeamParams,
        deadlineSec,
        isExpired,
        onTrack,
        behindBySec,
        marginSec,
        atRisk,
        urgentDeadline,
        goalDebug,
        tokenSinkRisk: pctDone >= 80 || csRaw.allGoalsAchieved || (cPhys?.habPct >= 85)
      };
    }

    return {
      id: cid,
      name,
      grade: String(c.grade || '').replace('GRADE_', ''),
      coop: c.coopIdentifier || '',
      achieved,
      totGoals,
      waitingCoop,
      isExpired,
      pointsOnly,
      seasonId: c.contract?.seasonId || k?.seasonId || '',
      isCustomEgg: cFarm?.eggType === 'CUSTOM_EGG',
      customEggId: (() => {
        const manualId = normColleggId(manualCustomEggs?.[cid] || '');
        if (manualId) return manualId;
        const apiId = normColleggId(k?.customEggId || c.contract?.customEggId || c.customEggId || '');
        if (apiId) return apiId;
        return '';
      })(),
      colName: (() => {
        const eid = normColleggId(manualCustomEggs?.[cid] || k?.customEggId || c.contract?.customEggId || c.customEggId || '');
        if (!eid) return '';
        const srv = customEggs.find(ce => normColleggId(ce.identifier || ce.id) === eid);
        return COLLEGG_FALLBACK[eid]?.name || srv?.name || eid;
      })(),
      colTier: (() => {
        const eid = normColleggId(manualCustomEggs?.[cid] || k?.customEggId || c.contract?.customEggId || c.customEggId || '');
        if (!eid || !collegg?.tierById) return -1;
        return collegg.tierById[eid] !== undefined ? collegg.tierById[eid] : -1;
      })(),
      colNeed: (() => {
        const eid = normColleggId(manualCustomEggs?.[cid] || k?.customEggId || c.contract?.customEggId || c.customEggId || '');
        return !!(eid && !(collegg?.tierById?.[eid] >= 3));
      })(),
      hasPE: rew.hasPE,
      rewardsText: rew.text,
      physics: cPhys,
      researchPlan: cResPlan,
      infraAlerts: cInfra,
      boostPlan: (liveCoop?.paceStatus === 'UNREALISTIC' && !liveCoop?.nextReachableGoal?.hasPE && boostPlan)
        ? ((boostPlan.stage === 'ACTIVE_EARNINGS_BOOST' || boostPlan.stage === 'ACTIVE_HATCHERY_BOOST')
            ? { ...boostPlan, suppressExpensive: true, reason: `${boostPlan.reason ? boostPlan.reason + ' • ' : ''}אזהרה: היעד האחרון לא ריאלי בקצב המקסימלי — אל תבזבז בוסטים יקרים.` }
            : { ...boostPlan, combo: [], tokensNeeded: 0, summary: '', detail: '', suppressExpensive: true, reason: 'היעד האחרון לא ריאלי בקצב המקסימלי — אל תבזבז בוסטים.' })
        : boostPlan,
      artSet,
      liveCoop,
      runCap: Math.min(Math.max(0, Number(k?.maxCoopSize || c.contract?.maxCoopSize || 0) - 1), 20),
      csRulesNote: (() => {
        const sid = String(c.contract?.seasonId || k?.seasonId || '').toLowerCase();
        const isNewCS = /fall_2025|winter_2025|202[6-9]/.test(sid);
        return isNewCS ? 'חוקי Fall 2025+: ניקוד Teamwork של Deflector/SIAB מוגבל ל-T3C ושיתוף טוקנים לא משפיע על CS.' : '';
      })(),
      stoneBalanceAdvice: (() => {
        if (!cPhys || cPhys.habPct < 80) return '';
        if (cPhys.rawShipUtilPct >= 98) return 'איזון אבנים: המשלוחים חנוקים — החלף אבן Tachyon ל-Quantum.';
        if (cPhys.rawShipUtilPct > 0 && cPhys.rawShipUtilPct < 80) return 'איזון אבנים: יש עודף משלוח — החלף אבן Quantum ל-Tachyon.';
        return '';
      })(),
      nextStep: (liveCoop?.paceStatus === 'UNREALISTIC' && !liveCoop?.nextReachableGoal?.hasPE && boostPlan?.stage !== 'ACTIVE_EARNINGS_BOOST')
        ? 'פער לא ריאלי ליעד האחרון — השאר באופליין ואל תבזבז בוסטים.'
        : nextStep
    };
  });


  // Seasonal CS summary (uses seasonStartGrade!)
  const season = state.periodicals?.currentSeason;
  // No hardcoded season default (it silently goes stale): fall back to the
  // most recent season recorded in the backup, else unknown ('').
  const backupSeasonInfos = b.contracts?.seasonInfos || [];
  const seasonId = season?.id
    || backupSeasonInfos[backupSeasonInfos.length - 1]?.id
    || backupSeasonInfos[backupSeasonInfos.length - 1]?.seasonId
    || '';
  const normSid = s => String(s || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  const targetSid = normSid(seasonId);
  const gradeRank = { GRADE_C: 1, GRADE_B: 2, GRADE_A: 3, GRADE_AA: 4, GRADE_AAA: 5 };

  let seasonCS = 0;
  const seasonEntries = [];
  for (const ac of [...Object.values(archivedMap), ...rawContracts]) {
    const sid = normSid(ac.evaluation?.seasonId || ac.contract?.seasonId || '');
    if (!sid || sid !== targetSid) continue;
    const gr = ac.grade || ac.evaluation?.grade;
    if (gr && gradeRank[gr]) {
      let ts = Number(ac.timeAccepted || ac.coopSharedEndTime || ac.evaluation?.evaluationStartTime || 0);
      if (ts > 1e12) ts /= 1000;
      seasonEntries.push({ grade: gr, ts: ts > 0 ? ts : 9e12 });
    }
  }
  for (const ac of Object.values(archivedMap)) {
    const sid = normSid(ac.evaluation?.seasonId || ac.contract?.seasonId || '');
    if (sid && sid === targetSid && ac.evaluation?.countedInSeason !== false) {
      seasonCS += Number(ac.evaluation?.cxp || ac.cxp || 0);
    }
  }
  seasonEntries.sort((a, b2) => a.ts !== b2.ts ? a.ts - b2.ts : (gradeRank[a.grade] || 9) - (gradeRank[b2.grade] || 9));
  const curGrade = b.contracts?.lastGraded || (activeList[0]?.grade ? `GRADE_${activeList[0].grade}` : 'GRADE_B');
  const curSI = (b.contracts?.seasonInfos || []).find(si => normSid(si.id || si.seasonId) === targetSid);
  const seasonStartGrade = (curSI?.startingGrade && gradeRank[curSI.startingGrade])
    ? curSI.startingGrade
    : (seasonEntries[0]?.grade || curGrade);

  const peFb = { GRADE_C: 15000, GRADE_B: 40000, GRADE_A: 90000, GRADE_AA: 165000, GRADE_AAA: 260000 };
  const maxFb = { GRADE_C: 30000, GRADE_B: 80000, GRADE_A: 160000, GRADE_AA: 280000, GRADE_AAA: 420000 };
  let peTargetCS = peFb[seasonStartGrade] || 15000;
  let maxTargetCS = maxFb[seasonStartGrade] || 30000;
  if (season?.gradeGoals) {
    const gg = season.gradeGoals.find(x => x.grade === seasonStartGrade) || season.gradeGoals[0];
    const gls = gg?.goals || [];
    const peG = gls.find(g => g.rewardType === 'EGGS_OF_PROPHECY');
    const lastG = gls[gls.length - 1];
    if (peG?.cxp) peTargetCS = Math.round(Number(peG.cxp));
    if (lastG?.cxp) maxTargetCS = Math.round(Number(lastG.cxp));
  }


  // Available contracts (from backup + periodicals)
  const completedIds = new Set(Object.keys(archivedMap));
  for (const c of rawContracts) {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    if (!cid) continue;
    const { goals } = getGoalsForContract(c, b, serverContracts);
    const tot = goals.length || 3;
    if (c.coopContributionFinalized || (c.numGoalsAchieved || 0) >= tot || c.pointsReplay) {
      completedIds.add(cid);
    }
  }

  const availMap = new Map();
  const addAvail = (k, isReplayFlag = false) => {
    const cid = k.identifier || '';
    if (!cid || activeIds.has(cid) || availMap.has(cid)) return;
    let exp = Number(k.expirationTime || 0);
    if (exp > 1e12) exp /= 1000;
    if (exp > 0 && exp <= now) return;
    const arch = archivedMap[cid];
    const isReplay = isReplayFlag || completedIds.has(cid);
    const { goals } = getGoalsForContract({ contract: k, grade: b.contracts?.lastCxpGrade || undefined }, b, serverContracts);
    const rew = summarizeRewards(goals);
    const colEid = normColleggId(k.customEggId || '');
    const colNeed = !!(colEid && !(collegg.tierById[colEid] >= 3));
    const prio = isReplay ? 3 : ((colNeed || rew.hasPE) ? 1 : 2);
    availMap.set(cid, {
      id: cid,
      name: k.name || cid,
      prio,
      isReplay,
      isCurrentSeason: !!k.seasonId,
      seasonId: k.seasonId || null,
      hasPE: rew.hasPE,
      colNeed,
      rewardsText: isReplay ? '' : rew.text,
      joinLeftSec: exp > now ? exp - now : 0,
      maxCoop: k.maxCoopSize || 0,
      prevCS: Number(arch?.evaluation?.cxp || arch?.cxp || 0)
    });
  };

  for (const c of rawContracts) {
    if ((c.accepted && !c.cancelled) || (c.coopContributionFinalized && !c.cancelled)) continue;
    if (c.contract) addAvail(c.contract, !!c.pointsReplay);
  }
  for (const k of serverContracts) addAvail(k, false);

  // Also include completed contracts from the CURRENT SEASON in archive (seasonal contracts stay replayable for CS all season!)
  const curSeasonRaw = state.periodicals?.currentSeason?.id || '';
  const normSeason = s => String(s || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  const curSeasonNorm = normSeason(curSeasonRaw);
  let hiddenReplays = [];
  try { hiddenReplays = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem('egg_v2_hidden_replays')) || '[]') || []; } catch (_) {}
  const hiddenSet = new Set(hiddenReplays);

  if (curSeasonNorm) {
    for (const [cid, ac] of Object.entries(archivedMap)) {
      if (activeIds.has(cid) || availMap.has(cid) || hiddenSet.has(cid)) continue;
      const acSid = normSeason(ac.evaluation?.seasonId || ac.contract?.seasonId || '');
      if (acSid !== curSeasonNorm) continue;
      let tAcc = Number(ac.timeAccepted || ac.evaluation?.evaluationStartTime || 0);
      if (tAcc > 1e12) tAcc /= 1000;
      if (tAcc > 0 && (now - tAcc) > 25 * 86400) continue;
      const niceTitle = state.periodicals?.contractNames?.[cid] || ac.contract?.name || cid.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      availMap.set(cid, {
        id: cid,
        name: niceTitle,
        prio: 3,
        isReplay: true,
        isCurrentSeason: true,
        seasonId: curSeasonRaw,
        hasPE: false,
        colNeed: false,
        rewardsText: '',
        joinLeftSec: 0,
        maxCoop: ac.contract?.maxCoopSize || 0,
        prevCS: Number(ac.evaluation?.cxp || ac.cxp || 0),
        fromArchiveOnly: true
      });
    }
  }


  // Points Replay policy: replays are not scored or promoted. Keep the
  // fields (zeroed) for shape compatibility with existing consumers.
  for (const av of availMap.values()) {
    av.csPotentialScore = 0;
    av.isBestReplay = false;
    av.gradeUpgraded = false;
    av.prevGrade = '';
    av.curGrade = '';
  }


  // Slot guard
  const maxSlots = 4;
  const slotsUsed = activeList.length;
  const slotsFree = Math.max(0, maxSlots - slotsUsed);
  const sched = getNextContractRelease(now);
  const dropImminent = !!(sched.nextDrop && sched.nextDrop.secsLeft / 3600 <= sched.nextDrop.guardHours);
  const reserveNeeded = dropImminent ? 2 : 1;

  for (const av of availMap.values()) {
    if (av.prio === 3 && slotsFree <= reserveNeeded) {
      av.guardWarning = slotsFree <= 1
        ? `שמור סלוט אחרון פנוי (${slotsUsed}/4) לחוזה PE/Colleggtible`
        : `המתן: בעוד ${Math.round(sched.nextDrop.secsLeft / 3600)} ש׳ יוצא ${sched.nextDrop.shortLabel}`;
    }
  }


  const availList = Array.from(availMap.values()).sort((a, b2) => a.prio - b2.prio);


  const focusPlan = recommendActiveContract(activeList, { calmLv: elv.int_hatch_calm || 0 });
  const focusById = Object.fromEntries(focusPlan.ranked.map(x => [x.id, x]));
  for (const c of activeList) {
    if (c.waitingCoop || !focusById[c.id]) continue;
    c.focus = focusById[c.id];
    if (c.artSet && c.physics) {
      const autoOff = c.focus.mode === 'OFFLINE' || !!(focusPlan.primaryId && c.id !== focusPlan.primaryId);
      const effOff = c.artSet.hasManualOffline ? !!c.artSet.manualOffline : autoOff;
      c.artSet.effectiveOffline = effOff;
      c.artSet.isAutoOffline = !c.artSet.hasManualOffline;
      const desiredStage = effOff ? (c.physics.habPct < 80 ? 'ihr' : 'prod') : (c.artSet.activeStage || c.artSet.stage);
      if (desiredStage !== c.artSet.stage) {
        c.artSet.stage = desiredStage;
        const rec = art?.getContractSetFor ? art.getContractSetFor(c.id, desiredStage, c.physics.baseMaxRCB, {
          eggBasePerSec: c.physics.eggActiveBasePerSec || 0,
          droneBasePerSec: c.physics.droneCashBasePerSec || 0,
          isEarnBoost: c.artSet.isEarnBoost,
          pointsOnly: c.pointsOnly,
          habPct: c.physics.habPct || 0
        }) : [];
        const eqSig = (c.artSet.equipped || []).map(x => `${x.rawName}:${x.score}`).sort().join('|');
        const recSig = rec.map(x => `${x.rawName}:${x.score}`).sort().join('|');
        c.artSet.recommended = rec;
        c.artSet.needsChange = !!(rec.length && eqSig !== recSig);
      }
    }
  }

  return {
    focusPlan,
    slots: { maxSlots, slotsUsed, slotsFree, reserveNeeded, dropImminent, ...sched },
    seasonal: {
      seasonId: seasonId || null,
      seasonKnown: !!seasonId,
      seasonName: season?.name || seasonId || 'עונה לא ידועה',
      grade: curGrade.replace('GRADE_', ''),
      startGrade: seasonStartGrade.replace('GRADE_', ''),
      earnedCS: Math.round(seasonCS),
      peTargetCS,
      maxTargetCS
    },
    activeList,
    availList
  };
}


// --- Multi-Contract Focus Recommender (Active vs Offline / Calm) ---
export function recommendActiveContract(activeList = [], opts = {}) {
  const calmLv = Number(opts.calmLv || 0);
  const calmMultStr = calmLv > 0 ? `×${(1 + 0.1 * calmLv).toFixed(1)}` : '';
  const live = activeList.filter(c => c && !c.waitingCoop);

  if (!live.length) {
    return {
      recommendedAction: 'NONE',
      primaryId: null,
      primaryName: '',
      headline: '',
      detail: '',
      ranked: []
    };
  }

  const ranked = live.map(c => {
    const bp = c.boostPlan || {};
    const cp = c.physics || null;
    const rp = c.researchPlan || null;
    const lc = c.liveCoop || null;
    const affCount = rp?.affordableList?.length || 0;
    const minWait = rp ? getMinNextResearchWait(rp) : Infinity;
    const fastRes = rp ? hasFastResearch(rp) : false;
    const hasMirrorOrFeedCombo = bp.stage === 'RESEARCH' && Array.isArray(bp.combo) && bp.combo.some(x => x.cat === 'mirror' || x.cat === 'feed');
    const offlineBeatsActive = !!(cp && cp.lunarMult > cp.maxRCB && !fastRes);

    // Tie-breakers (keep small so they never override major state buckets)
    let tie = 0;
    if (c.hasPE) tie += 25;
    if (!c.pointsOnly && c.seasonId) tie += 15;
    else if (!c.pointsOnly) tie += 8;
    if ((lc?.pctDone || 0) >= 75) tie += 10;
    if (!c.pointsOnly && lc?.paceStatus === 'RECOVERABLE') tie += 45;
    else if (!c.pointsOnly && lc?.paceStatus === 'TEAM_DEPENDENT') tie += 20;
    else if (!c.pointsOnly && lc?.paceStatus === 'UNREALISTIC') {
      if (lc?.nextReachableGoal?.hasPE) tie += 30;
      else if (!lc?.nextReachableGoal) tie -= 50;
    }
    else if (!c.pointsOnly && lc?.urgentDeadline) tie += 25;

    let score = 0;
    let mode = 'OFFLINE';
    let label = 'אפשר באופליין';
    let reason = 'אין פעולה דחופה כרגע — השאר באופליין וחזור למחקרים או טוקנים.';

    if (bp.stage === 'ACTIVE_EARNINGS_BOOST') {
      score = 1000 + tie;
      mode = 'ACTIVE';
      label = 'להיות פעיל כאן עכשיו';
      reason = 'בוסט הכנסות פעיל — הרצת תרנגולות מכפילה את הכסף והמחקרים (אל תצא!).';
    } else if (bp.stage === 'ACTIVE_HATCHERY_BOOST') {
      if (cp?.shipBottleneck) {
        score = 750 + tie;
        mode = 'FIX_NOW';
        label = 'תקן משלוחים וצא';
        reason = `משלוחים ב-${cp.rawShipUtilPct.toFixed(0)}% בזמן בוסט בקיעה — הרחב רכבים וצא מיד ל-Calm.`;
      } else {
        score = -100 + tie;
        mode = 'OFFLINE';
        label = 'להשאיר באופליין (Calm)';
        reason = `בוסט בקיעה פעיל — צא מחוות החוזה כדי לנצל Calm${calmMultStr ? ' (' + calmMultStr + ')' : ''}.`;
      }
    } else if (!c.pointsOnly && lc?.paceStatus === 'UNREALISTIC' && !lc?.nextReachableGoal?.hasPE) {
      score = -200 + tie;
      mode = 'OFFLINE';
      label = 'אופליין (לא ריאלי)';
      reason = 'היעד האחרון לא ריאלי בקצב המקסימלי — השאר באופליין ואל תבזבז בוסטים יקרים.';
    } else if (!c.coop) {
      score = 850 + tie;
      mode = 'JOIN_COOP';
      label = 'הצטרף לקו-אופ';
      reason = 'עדיין ללא קו-אופ — הצטרף לקבוצה פעילה כדי לא לבזבז זמן.';
    } else if (cp && (cp.shipBottleneck || cp.rawShipUtilPct >= 95)) {
      score = 780 + Math.min(40, (cp.rawShipUtilPct || 0) * 0.3) + tie;
      mode = 'FIX_NOW';
      label = 'תקן משלוחים דחוף';
      reason = `משלוחים ב-${cp.rawShipUtilPct.toFixed(0)}% — ביצים הולכות לאיבוד עד שתרחיב רכבים או מחקר.`;
    } else if ((bp.unclaimedTokens || 0) > 0) {
      score = 620 + Math.min(50, bp.unclaimedTokens * 10) + tie;
      mode = 'ACTIVE';
      label = 'אסוף טוקנים';
      reason = `ממתינים ${bp.unclaimedTokens} טוקנים לאיסוף בחווה.`;
    } else if (affCount > 0) {
      score = 520 + Math.min(40, affCount * 5) + tie;
      mode = 'ACTIVE';
      label = 'פעיל — מחקר זמין';
      reason = `${affCount} מחקרים זמינים עכשיו — הרץ תרנגולות וקנה עם Puzzle Cube.`;
    } else if (fastRes && isFinite(minWait)) {
      score = 420 + Math.max(0, (5 - minWait) * 10) + tie;
      mode = 'ACTIVE';
      label = 'פעיל — התקדמות מהירה';
      reason = `המחקר הבא נפתח בעוד ~${Math.max(1, Math.round(minWait))} דק׳ — שווה להישאר בחווה.`;
    } else if (hasMirrorOrFeedCombo) {
      const names = bp.combo.map(x => x.name).join(' + ');
      score = 380 + tie;
      mode = 'ACTIVE';
      label = 'פעיל — בוסט מחקר זמין';
      reason = `מוכן להפעיל ${names} — בצע אונליין עם סט הכנסות.`;
    } else if (!cp) {
      score = 250 + tie;
      mode = 'ACTIVE';
      label = 'היכנס לסנכרון';
      reason = 'היכנס לחוות החוזה פעם אחת במשחק כדי לסנכרן מחקר ובוסטים.';
    } else if (cp.habPct >= 80) {
      score = 40 + tie;
      mode = 'OFFLINE';
      label = 'להשאיר באופליין (ייצור)';
      reason = `הלולים ב-${cp.habPct.toFixed(0)}% ואין מחקר מהיר — עדיף באופליין עם סט ייצור/Deflector.`;
    } else if (bp.stage === 'WAIT_POP' || offlineBeatsActive) {
      score = -20 + tie;
      mode = 'OFFLINE';
      label = 'להשאיר באופליין (Calm)';
      reason = `ללא מחקר מהיר כרגע — עדיף לצאת לאופליין עם Chalice/Lunar ולתת ל-Calm${calmMultStr ? ' (' + calmMultStr + ')' : ''} לעבוד.`;
    } else {
      score = 100 + tie;
      mode = 'OFFLINE';
      label = 'אפשר באופליין';
      reason = 'אין פעולה דחופה כרגע — השאר באופליין וחזור למחקרים או טוקנים.';
    }

    const fmtShort = sec => {
      const s = Math.max(0, Number(sec) || 0);
      if (s < 3600) return `${Math.max(1, Math.round(s / 60))} דק׳`;
      if (s < 86400) return `${(s / 3600).toFixed(1)} ש׳`;
      return `${(s / 86400).toFixed(1)} ימים`;
    };
    let finalReason = reason;
    if (!c.pointsOnly && lc?.deadlineSec > 0) {
      if (lc.paceStatus === 'RECOVERABLE') {
        finalReason = `${reason} • בפיגור (נותרו ${fmtShort(lc.deadlineSec)}, סיום משוער ${fmtShort(lc.etaSec)}) — בר השגה אם תמלא לולים ומשלוחים.`;
      } else if (lc.paceStatus === 'TEAM_DEPENDENT') {
        finalReason = `${reason} • בפיגור (נותרו ${fmtShort(lc.deadlineSec)}, סיום משוער ${fmtShort(lc.etaSec)}) — תלוי בחברי הקבוצה לסגירת הפער.`;
      } else if (lc.paceStatus === 'UNREALISTIC') {
        const gNote = lc.nextReachableGoal
          ? ` יעד ${lc.nextReachableGoal.index}${lc.nextReachableGoal.hasPE ? ' (PE)' : ''} עדיין בר השגה.`
          : ' עדיף לא לבזבז בוסטים יקרים.';
        finalReason = `${reason} • היעד האחרון לא ריאלי (נותרו ${fmtShort(lc.deadlineSec)}, סיום משוער ${fmtShort(lc.etaSec)}, דרוש פי ${lc.ceilingRatio.toFixed(1)} מהתקרה).${gNote}`;
      }
    }

    return {
      id: c.id,
      name: c.name,
      mode,
      score: Math.round(score),
      label,
      reason: finalReason,
      isPrimary: false
    };
  });

  ranked.sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const wantsActive = top && top.mode !== 'OFFLINE';
  let recommendedAction = 'LEAVE_ALL_OFFLINE';
  let primaryId = null;
  let primaryName = '';
  let headline = '';
  let detail = '';

  if (!wantsActive) {
    recommendedAction = 'LEAVE_ALL_OFFLINE';
    headline = ranked.length > 1
      ? 'השאר את כל החוזים באופליין כרגע'
      : `צא מ-${top.name} לאופליין כרגע`;
    detail = ranked.length > 1
      ? 'אין כרגע חוזה שדורש פעילות מיידית — עבוד בחווה הראשית או סגור את האפליקציה לניצול Calm.'
      : top.reason;
  } else {
    top.isPrimary = true;
    primaryId = top.id;
    primaryName = top.name;
    recommendedAction = ranked.length > 1 ? 'STAY_CONTRACT' : 'SINGLE';
    const othersOffline = ranked.slice(1).filter(x => x.mode === 'OFFLINE');
    headline = ranked.length > 1
      ? `מומלץ עכשיו להיות ב-${top.name}`
      : top.label;
    detail = ranked.length > 1
      ? `${top.reason}${othersOffline.length ? ` • שאר החוזים יכולים להישאר באופליין (${othersOffline.map(x => x.name).join(', ')}).` : ''}`
      : top.reason;
  }

  return {
    recommendedAction,
    primaryId,
    primaryName,
    headline,
    detail,
    ranked
  };
}
