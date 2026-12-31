import {
  EGG_ORDER, EGG_NAMES, EGG_BASE_VAL, EGG_FV_COEFF,
  EGG_DISCOVER_FV, EGG_UPGRADE_FV, VIRTUE_KEYS,
  HAB_BASE, VEH_BASE, VEHICLE_NAMES, VEHICLE_BASE_PRICES, getVehicleCopyBasePrice, COLLEGG_FALLBACK, normColleggId, fmt
} from './constants.js';

export const SHARED_CLARITY_VAL = { INFERIOR: 0.25, LESSER: 0.5, NORMAL: 1.0 };
export const SHARED_TACH_M = { INFERIOR: 1.02, LESSER: 1.04, NORMAL: 1.05 };
export const SHARED_QUANT_M = { INFERIOR: 1.02, LESSER: 1.04, NORMAL: 1.05 };
export const SHARED_LIFE_M = { INFERIOR: 1.02, LESSER: 1.03, NORMAL: 1.04 };
export const SHARED_LUNAR_M = { INFERIOR: 1.20, LESSER: 1.30, NORMAL: 1.40 };
export const SHARED_SHELL_M = { INFERIOR: 1.05, LESSER: 1.08, NORMAL: 1.10 };
export const SHARED_DILI_M = { INFERIOR: 1.03, LESSER: 1.06, NORMAL: 1.08 };
export const SHARED_SOUL_P = { INFERIOR: 5, LESSER: 10, NORMAL: 25 };
export const SHARED_PROPH_P = { INFERIOR: 0.05, LESSER: 0.10, NORMAL: 0.15 };
export const SHARED_TERRA_A = { INFERIOR: 10, LESSER: 50, NORMAL: 100 };

export function getActiveBoostsWithLiveRemaining(farm, backup, nowSec = Date.now() / 1000) {
  let snapSec = Number(farm?.lastStepTime || backup?.game?.lastBackupTime || backup?.approxTime || 0);
  if (snapSec > 1e12) snapSec /= 1000;
  const elapsedSnap = snapSec > 1e9 ? Math.max(0, nowSec - snapSec) : 0;
  return (farm?.activeBoosts || [])
    .map(ab => {
      const id = ab?.boostId || ab?.id || '';
      const rem = Number(ab?.timeRemaining || 0) - elapsedSnap;
      return { id, timeRemaining: rem, endMs: (nowSec + rem) * 1000 };
    })
    .filter(ab => ab.id && ab.timeRemaining > 0);
}


export function estimateOfflinePopulationGain(awaySec, ihrOfflinePerMin, activeBoostsAtSnap = []) {
  const durSec = Math.max(0, Number(awaySec) || 0);
  const ihrMin = Math.max(0, Number(ihrOfflinePerMin) || 0);
  if (durSec <= 0 || ihrMin <= 0) return 0;

  const hBoosts = [];
  for (const ab of (activeBoostsAtSnap || [])) {
    const id = String(ab?.boostId || ab?.id || '');
    const rem = Number(ab?.timeRemaining || 0);
    if (!id || !(rem > 0)) continue;
    const isOr = id.includes('orange'), isPu = id.includes('purple'), isBig = id.includes('big');
    if (id.startsWith('tachyon')) {
      hBoosts.push({ kind: 'tachyon', power: isOr ? 1000 : isPu ? 100 : 10, endSec: Math.min(durSec, rem) });
    } else if (id.startsWith('boost_beacon') || id.startsWith('boost_')) {
      hBoosts.push({ kind: 'beacon', power: isOr ? 50 : (isPu ? 10 : (isBig ? 5 : 2)), endSec: Math.min(durSec, rem) });
    }
  }

  if (!hBoosts.length) {
    return (durSec / 60) * ihrMin;
  }

  const cuts = new Set([0, durSec]);
  for (const hb of hBoosts) cuts.add(hb.endSec);
  const pts = Array.from(cuts).sort((a, b) => a - b);

  let gain = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = pts[i], t1 = pts[i + 1];
    const dtMin = (t1 - t0) / 60;
    if (dtMin <= 0) continue;
    let tachSum = 0, beacSum = 0;
    for (const hb of hBoosts) {
      if (hb.endSec > t0) {
        if (hb.kind === 'tachyon') tachSum += hb.power;
        else beacSum += hb.power;
      }
    }
    const mult = (tachSum > 0 ? tachSum : 1) * (beacSum > 0 ? beacSum : 1);
    gain += dtMin * ihrMin * mult;
  }
  return gain;
}


export function calcBestVehicleOption(farm, physics, backup = {}, elv = {}) {
  const vehs = (Array.isArray(farm?.vehicles) ? farm.vehicles : []).filter(v => v >= 0);
  const maxVehTier = backup?.game?.hyperloopStation ? (VEHICLE_NAMES.length - 1) : (VEHICLE_NAMES.length - 2);
  const cash = Math.max(0, Number(physics?.cash || 0));
  const disc = (1 - 0.05 * Math.min(10, elv?.bust_unions || 0)) * (physics?.vehCostMods || 1);
  const curShipCap = Math.max(0, Number(physics?.shipCapPerMin || 0));
  const layMin = Math.max(0, Number(physics?.layRatePerMin || 0));
  const unused = Math.max(0, Number(physics?.unusedVehSlots || 0));
  if (cash <= 0 || !VEH_BASE.length) return null;

  // Estimate effective multiplier per unit from current fleet ratio (conservative fallback = 1)
  let rawBaseSum = 0;
  for (const v of vehs) {
    if (v >= 0 && v < VEH_BASE.length) rawBaseSum += VEH_BASE[v] * (v === 11 ? 5 : 1);
  }
  const effMult = (rawBaseSum > 0 && curShipCap > 0) ? (curShipCap / rawBaseSum) : 1;
  const isVirt = Boolean(physics?.isVirtue);
  const unitCost = (tier, ownedArr) => {
    const owned = ownedArr.filter(v => v === tier).length;
    return getVehicleCopyBasePrice(tier, owned, isVirt) * disc;
  };
  const targetCap = layMin * 1.15;

  if (unused > 0) {
    // Pick the best affordable tier to add (highest capacity/cost that meaningfully helps)
    let bestTier = -1;
    let bestCost = 0;
    for (let t = maxVehTier; t >= 0; t--) {
      const c = unitCost(t, vehs);
      if (c <= cash) { bestTier = t; bestCost = c; break; }
    }
    if (bestTier < 0) return null;

    // Simulate buying copies of bestTier while affordable and still needed to cover layRate*1.15
    const simVehs = [...vehs];
    let remCash = cash;
    let count = 0;
    let totalCost = 0;
    let addedCap = 0;
    const unitCap = (VEH_BASE[bestTier] || 0) * effMult;
    const maxBuy = unused;

    while (count < maxBuy) {
      const c = unitCost(bestTier, simVehs);
      if (c > remCash) break;
      // Stop buying extra copies once we comfortably cover laying rate (always buy at least 1 if shipping >= 75%)
      if (count >= 1 && targetCap > 0 && (curShipCap + addedCap) >= targetCap) break;
      simVehs.push(bestTier);
      remCash -= c;
      totalCost += c;
      addedCap += unitCap;
      count++;
    }
    if (count === 0) return null;
    const projUtilPct = (curShipCap + addedCap) > 0 ? (layMin / (curShipCap + addedCap)) * 100 : 0;
    const covered = targetCap <= 0 || (curShipCap + addedCap) >= targetCap;
    const name = VEHICLE_NAMES[bestTier];
    const label = count > 1
      ? `קנה ${count}× ${name} (${fmt(totalCost)})`
      : `קנה ${name} במקום פנוי (${fmt(totalCost)})`;
    return {
      type: 'BUY',
      tier: bestTier,
      name,
      count,
      totalCost,
      addedCapPerMin: addedCap,
      costPerCap: addedCap > 0 ? totalCost / addedCap : Infinity,
      projUtilPct,
      covered,
      label
    };
  }

  // No free slots: evaluate upgrading the weakest owned vehicle
  const upgradeable = vehs.filter(v => v < maxVehTier);
  if (!upgradeable.length) return null;
  const minV = Math.min(...upgradeable);
  let bestT = -1, bestCost = 0;
  for (let t = minV + 1; t <= maxVehTier; t++) {
    const c = unitCost(t, vehs);
    if (c <= cash) { bestT = t; bestCost = c; } else break;
  }
  if (bestT <= minV) return null;
  const addedCap = Math.max(0, ((VEH_BASE[bestT] || 0) - (VEH_BASE[minV] || 0)) * effMult);
  const projUtilPct = (curShipCap + addedCap) > 0 ? (layMin / (curShipCap + addedCap)) * 100 : 0;
  const covered = targetCap <= 0 || (curShipCap + addedCap) >= targetCap;
  return {
    type: 'UPGRADE',
    fromTier: minV,
    fromName: VEHICLE_NAMES[minV],
    tier: bestT,
    name: VEHICLE_NAMES[bestT],
    count: 1,
    totalCost: bestCost,
    addedCapPerMin: addedCap,
    costPerCap: addedCap > 0 ? bestCost / addedCap : Infinity,
    projUtilPct,
    covered,
    label: `שדרג מ-${VEHICLE_NAMES[minV]} ל-${VEHICLE_NAMES[bestT]} (${fmt(bestCost)})`
  };
}

export function isGussetUseful(habPct, threshold = 80) {
  const pct = Number(habPct);
  return Number.isFinite(pct) && pct >= threshold;
}

export function sharedGussetVal(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.25 : r === 'EPIC' ? 1.22 : r === 'RARE' ? 1.21 : 1.20;
  if (l === 'NORMAL') return r === 'RARE' ? 1.16 : 1.15;
  if (l === 'LESSER') return r === 'EPIC' ? 1.12 : 1.10;
  return 1.05;
}

export function lvMap(arr) {
  const m = {};
  for (const r of arr || []) m[r.id] = r.level || 0;
  return m;
}

export function farmCash(f) {
  if (!f) return 0;
  if (typeof f.cash === 'number' && f.cash > 0) return f.cash;
  return Math.max(0, (Number(f.cashEarned) || 0) - (Number(f.cashSpent) || 0));
}

export function getFarmerRole(ebPct) {
  if (ebPct < 1e3) return 'Farmer';
  if (ebPct < 1e6) return 'Kilofarmer';
  if (ebPct < 1e9) return 'Megafarmer';
  if (ebPct < 1e12) return 'Gigafarmer';
  if (ebPct < 1e15) return 'Terafarmer';
  if (ebPct < 1e18) return 'Petafarmer';
  if (ebPct < 1e21) return 'Exafarmer';
  if (ebPct < 1e24) return 'Zettafarmer';
  if (ebPct < 1e27) return 'Yottafarmer';
  if (ebPct < 1e30) return 'Xennafarmer';
  if (ebPct < 1e33) return 'Weccafarmer';
  return 'Vendafarmer+';
}

export function computeColleggtibles(backup, periodicals, manualOverrides = {}) {
  const mults = {
    eggVal: 1, layRate: 1, shipCap: 1, habCap: 1,
    ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1
  };
  const unlocked = [];
  const serverMap = {};
  for (const ce of periodicals?.customEggs || []) {
    const nid = normColleggId(ce?.identifier || ce?.id);
    if (nid) serverMap[nid] = ce;
  }

  const tierById = {};
  const recordCustomEggPop = (rawId, popVal) => {
    const id = normColleggId(rawId);
    const pop = Number(popVal || 0);
    const tierIdx = pop >= 1e10 ? 3 : pop >= 1e9 ? 2 : pop >= 1e8 ? 1 : pop >= 1e7 ? 0 : -1;
    if (id && tierIdx >= 0 && (tierById[id] === undefined || tierIdx > tierById[id])) {
      tierById[id] = tierIdx;
    }
  };
  for (const ce of backup?.contracts?.customEggInfo || []) {
    recordCustomEggPop(ce?.identifier || ce?.id, ce?.maxPopulation || ce?.population || 0);
  }
  for (const lc of [...(backup?.contracts?.contracts || []), ...(backup?.contracts?.archive || [])]) {
    const customId = lc?.contract?.customEggId || lc?.customEggId;
    if (customId) recordCustomEggPop(customId, lc?.maxFarmSizeReached || 0);
  }
  for (const [rawId, tierIdx] of Object.entries(manualOverrides || {})) {
    const id = normColleggId(rawId);
    if (!id) continue;
    const t = Number(tierIdx);
    if (t === -1) delete tierById[id];
    else if (t >= 0 && t <= 3) tierById[id] = t;
  }

  const tierLabels = ['10M', '100M', '1B', '10B'];
  for (const [id, tierIdx] of Object.entries(tierById)) {
    const srv = serverMap[id];
    const fb = COLLEGG_FALLBACK[id];
    const buff = srv?.buffs?.[tierIdx];
    const dim = buff?.dimension || fb?.dim;
    const val = Number(buff?.value || fb?.tiers?.[tierIdx] || 1);

    if (dim === 'EGG_VALUE' || dim === 'EARNINGS') mults.eggVal *= val;
    else if (dim === 'EGG_LAYING_RATE') mults.layRate *= val;
    else if (dim === 'SHIPPING_CAPACITY') mults.shipCap *= val;
    else if (dim === 'HAB_CAPACITY') mults.habCap *= val;
    else if (dim === 'INTERNAL_HATCHERY_RATE') mults.ihr *= val;
    else if (dim === 'AWAY_EARNINGS') mults.away *= val;
    else if (dim === 'RESEARCH_COST') mults.researchCost *= val;
    else if (dim === 'VEHICLE_COST') mults.vehCost *= val;
    else if (dim === 'HAB_COST') mults.habCost *= val;

    unlocked.push({
      id,
      name: fb?.name || srv?.name || id,
      tierIdx,
      tier: tierLabels[tierIdx],
      dim,
      val
    });
  }

  return { mults, unlocked, tierById };
}

export function getManualContractMods() {
  try { return JSON.parse(localStorage.getItem('egg_v2_cmods') || '{}') || {}; } catch (_) { return {}; }
}

export function getContractModifiers(localContract, backup, serverContracts = []) {
  const mods = {
    eggVal: 1, layRate: 1, shipCap: 1, habCap: 1,
    ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1,
    list: []
  };
  if (!localContract) return mods;

  const cid = localContract.contractIdentifier || localContract.contract?.identifier || '';
  const srvContract = (serverContracts || []).find(sc => sc.identifier === cid);
  const k = (localContract.contract && (localContract.contract.gradeSpecs?.length || localContract.contract.modifiers?.length))
    ? localContract.contract
    : (srvContract || localContract.contract || {});

  const grade = localContract.grade || backup?.contracts?.lastGraded || '';
  let rawMods = [];

  if (Array.isArray(k.gradeSpecs) && k.gradeSpecs.length) {
    const matched = k.gradeSpecs.find(gs => gs.grade === grade) || k.gradeSpecs[0];
    if (Array.isArray(matched?.modifiers)) rawMods = rawMods.concat(matched.modifiers);
  }
  if (Array.isArray(k.modifiers)) rawMods = rawMods.concat(k.modifiers);

  const manAll = getManualContractMods();
  const manCid = manAll[cid];
  if (manCid && typeof manCid === 'object') {
    for (const [dim, val] of Object.entries(manCid)) {
      const nv = Number(val);
      if (nv > 0 && nv !== 1) {
        rawMods = rawMods.filter(m => m?.dimension !== dim);
        rawMods.push({ dimension: dim, value: nv });
      }
    }
  }

  for (const m of rawMods) {
    const dim = m?.dimension || '';
    const v = Number(m?.value ?? 1);
    if (!v || v === 1) continue;
    mods.list.push({ dimension: dim, value: v });
    if (dim === 'EGG_VALUE' || dim === 'EARNINGS') mods.eggVal *= v;
    else if (dim === 'EGG_LAYING_RATE') mods.layRate *= v;
    else if (dim === 'SHIPPING_CAPACITY') mods.shipCap *= v;
    else if (dim === 'HAB_CAPACITY') mods.habCap *= v;
    else if (dim === 'INTERNAL_HATCHERY_RATE') mods.ihr *= v;
    else if (dim === 'AWAY_EARNINGS') mods.away *= v;
    else if (dim === 'RESEARCH_COST') mods.researchCost *= v;
    else if (dim === 'VEHICLE_COST') mods.vehCost *= v;
    else if (dim === 'HAB_COST') mods.habCost *= v;
  }
  return mods;
}

export function getEquippedArtifactEffects(backup, farmIdx = 0, isVirt = false, isEnl = false) {
  const db = isVirt ? (backup?.virtue?.afx || {}) : (backup?.artifactsDb || {});
  const inv = db.inventoryItems || [];
  const byId = {};
  for (const it of inv) byId[it.itemId] = it;

  const sets = db.activeArtifactSets || [];
  const slots = sets[farmIdx]?.slots || [];

  const eff = {
    gussetMult: 1, metronomeMult: 1, compassMult: 1, chaliceMult: 1,
    featherMult: 1, necklaceMult: 1, ankhMult: 1, lunarTotemMult: 1,
    mercurysLensMult: 1, puzzleCubeMult: 1, enlightenmentMult: 1, broochMult: 1,
    medallionMult: 1,
    rainstickMult: 1,
    bookBonus: 0, vialAdd: 0,
    tachyonStoneMult: 1, quantumStoneMult: 1, lifeStoneMult: 1,
    lunarStoneMult: 1, shellStoneMult: 1, soulStonePts: 0, prophStonePts: 0,
    terraAdd: 0, dilithiumMult: 1,
    artifactEarningsMult: 1,
    equippedNames: []
  };

  const CLARITY_VAL = SHARED_CLARITY_VAL;
  const TACH_M = SHARED_TACH_M;
  const QUANT_M = SHARED_QUANT_M;
  const LIFE_M = SHARED_LIFE_M;
  const LUNAR_M = SHARED_LUNAR_M;
  const SHELL_M = SHARED_SHELL_M;
  const DILI_M = SHARED_DILI_M;
  const SOUL_P = SHARED_SOUL_P;
  const PROPH_P = SHARED_PROPH_P;
  const TERRA_A = SHARED_TERRA_A;

  const gussetVal = sharedGussetVal;
  function metronomeVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 1.35 : r === 'EPIC' ? 1.30 : r === 'RARE' ? 1.27 : 1.25;
    if (l === 'NORMAL') return r === 'EPIC' ? 1.20 : r === 'RARE' ? 1.17 : 1.15;
    if (l === 'LESSER') return r === 'RARE' ? 1.12 : 1.10;
    return 1.05;
  }
  function compassVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 1.50 : r === 'EPIC' ? 1.40 : r === 'RARE' ? 1.35 : 1.30;
    if (l === 'NORMAL') return r === 'RARE' ? 1.22 : 1.20;
    return ({ INFERIOR: 1.05, LESSER: 1.10 })[l] || 1;
  }
  function neckVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
    if (l === 'NORMAL') return r === 'EPIC' ? 1.75 : r === 'RARE' ? 1.60 : 1.50;
    if (l === 'LESSER') return r === 'RARE' ? 1.35 : 1.25;
    return 1.10;
  }
  function ankhVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
    if (l === 'NORMAL') return (r === 'LEGENDARY' || r === 'EPIC') ? 2.0 : r === 'RARE' ? 1.75 : 1.50;
    if (l === 'LESSER') return r === 'RARE' ? 1.28 : 1.25;
    return 1.10;
  }
  function chaliceVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 1.40 : r === 'EPIC' ? 1.35 : 1.30;
    if (l === 'NORMAL') return r === 'EPIC' ? 1.25 : r === 'RARE' ? 1.23 : 1.20;
    if (l === 'LESSER') return r === 'EPIC' ? 1.15 : 1.10;
    return 1.05;
  }
  function totemVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 200 : r === 'EPIC' ? 150 : r === 'RARE' ? 100 : 50;
    if (l === 'NORMAL') return r === 'RARE' ? 40 : 20;
    if (l === 'LESSER') return r === 'RARE' ? 8 : 4;
    return 2;
  }
  function bookVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 1.2 : r === 'EPIC' ? 1.1 : 1.0;
    if (l === 'NORMAL') return r === 'EPIC' ? 0.80 : 0.75;
    return ({ INFERIOR: 0.25, LESSER: 0.50 })[l] || 0;
  }
  function vialVal(l, r) {
    if (l === 'GREATER') return (r === 'LEGENDARY' || r === 'EPIC') ? 500 : r === 'RARE' ? 300 : 200;
    if (l === 'NORMAL') return r === 'EPIC' ? 150 : 100;
    if (l === 'LESSER') return r === 'RARE' ? 60 : 50;
    return 10;
  }
  function lensVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
    if (l === 'NORMAL') return r === 'RARE' ? 1.55 : 1.50;
    if (l === 'LESSER') return r === 'RARE' ? 1.22 : 1.20;
    return 1.10;
  }
  function cubeVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 0.40 : r === 'EPIC' ? 0.45 : r === 'RARE' ? 0.47 : 0.50;
    if (l === 'NORMAL') return r === 'RARE' ? 0.78 : 0.80;
    if (l === 'LESSER') return r === 'EPIC' ? 0.85 : 0.90;
    return 0.95;
  }
  function broochVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
    if (l === 'NORMAL') return r === 'EPIC' ? 1.7 : r === 'RARE' ? 1.6 : 1.5;
    if (l === 'LESSER') return r === 'RARE' ? 1.3 : 1.25;
    return 1.1;
  }
  function featherVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 15.0 : r === 'RARE' ? 12.0 : 10.0;
    if (l === 'NORMAL') return r === 'RARE' ? 6.0 : 5.0;
    return ({ INFERIOR: 1.25, LESSER: 2.0 })[l] || 1;
  }
  function enlVal(l, r) {
    if (l === 'GREATER') return r === 'LEGENDARY' ? 250 : r === 'EPIC' ? 150 : 100;
    if (l === 'NORMAL') return r === 'RARE' ? 15 : 10;
    if (l === 'LESSER') return r === 'RARE' ? 2.2 : 2.0;
    return 1.5;
  }

  for (const sl of slots) {
    if (!sl?.occupied || !byId[sl.itemId]) continue;
    const comp = byId[sl.itemId].artifact || {};
    const sp = comp.spec || {};
    const l = sp.level || 'INFERIOR';
    const r = sp.rarity || 'COMMON';
    const stones = comp.stones || [];
    eff.equippedNames.push(sp.name);

    let clarityPower = 0;
    for (const st of stones) {
      if (st?.name === 'CLARITY_STONE') clarityPower += CLARITY_VAL[st.level || 'INFERIOR'] || 0;
    }
    const mult = isEnl && sp.name !== 'LIGHT_OF_EGGENDIL' ? clarityPower : 1;
    if (mult <= 0) continue;

    for (const st of stones) {
      if (!st?.name) continue;
      const slv = st.level || 'INFERIOR';
      if (st.name === 'TACHYON_STONE') eff.tachyonStoneMult *= 1 + ((TACH_M[slv] || 1) - 1) * mult;
      if (st.name === 'QUANTUM_STONE') eff.quantumStoneMult *= 1 + ((QUANT_M[slv] || 1) - 1) * mult;
      if (st.name === 'LIFE_STONE') eff.lifeStoneMult *= 1 + ((LIFE_M[slv] || 1) - 1) * mult;
      if (st.name === 'LUNAR_STONE') eff.lunarStoneMult *= 1 + ((LUNAR_M[slv] || 1) - 1) * mult;
      if (st.name === 'SHELL_STONE') eff.artifactEarningsMult *= 1 + ((SHELL_M[slv] || 1) - 1) * mult;
      if (st.name === 'DILITHIUM_STONE' && !isEnl) eff.dilithiumMult *= DILI_M[slv] || 1;
      if (st.name === 'SOUL_STONE') eff.soulStonePts += (SOUL_P[slv] || 0) * mult;
      if (st.name === 'PROPHECY_STONE') eff.prophStonePts += (PROPH_P[slv] || 0) * mult;
      if (st.name === 'TERRA_STONE') eff.terraAdd += (TERRA_A[slv] || 0) * mult;
    }

    if (sp.name === 'ORNATE_GUSSET') eff.gussetMult = Math.max(eff.gussetMult, 1 + (gussetVal(l, r) - 1) * mult);
    if (sp.name === 'QUANTUM_METRONOME') eff.metronomeMult = Math.max(eff.metronomeMult, 1 + (metronomeVal(l, r) - 1) * mult);
    if (sp.name === 'INTERSTELLAR_COMPASS') eff.compassMult = Math.max(eff.compassMult, 1 + (compassVal(l, r) - 1) * mult);
    if (sp.name === 'THE_CHALICE') eff.chaliceMult = Math.max(eff.chaliceMult, 1 + (chaliceVal(l, r) - 1) * mult);
    if (sp.name === 'DEMETERS_NECKLACE') eff.artifactEarningsMult *= 1 + (neckVal(l, r) - 1) * mult;
    if (sp.name === 'TUNGSTEN_ANKH') eff.artifactEarningsMult *= 1 + (ankhVal(l, r) - 1) * mult;
    if (sp.name === 'LIGHT_OF_EGGENDIL' && isEnl) eff.artifactEarningsMult *= enlVal(l, r);
    if (sp.name === 'LUNAR_TOTEM') eff.lunarTotemMult = Math.max(eff.lunarTotemMult, 1 + (totemVal(l, r) - 1) * mult);
    if (sp.name === 'BOOK_OF_BASAN') eff.bookBonus = Math.max(eff.bookBonus, bookVal(l, r) * mult);
    if (sp.name === 'VIAL_MARTIAN_DUST') eff.vialAdd = Math.max(eff.vialAdd, vialVal(l, r) * mult);
    if (sp.name === 'MERCURYS_LENS') eff.mercurysLensMult = Math.max(eff.mercurysLensMult, 1 + (lensVal(l, r) - 1) * mult);
    if (sp.name === 'PHOENIX_FEATHER') eff.featherMult = Math.max(eff.featherMult, 1 + (featherVal(l, r) - 1) * mult);
    if (sp.name === 'PUZZLE_CUBE') eff.puzzleCubeMult = Math.min(eff.puzzleCubeMult, 1 - (1 - cubeVal(l, r)) * mult);
    if (sp.name === 'AURELIAN_BROOCH') eff.broochMult = Math.max(eff.broochMult, 1 + (broochVal(l, r) - 1) * mult);
    if (sp.name === 'NEODYMIUM_MEDALLION') {
      const medV = l === 'GREATER' ? (r === 'LEGENDARY' ? 2.3 : r === 'EPIC' ? 2.2 : r === 'RARE' ? 2.1 : 2.0) : l === 'NORMAL' ? (r === 'EPIC' ? 1.7 : r === 'RARE' ? 1.6 : 1.5) : l === 'LESSER' ? 1.25 : 1.1;
      eff.medallionMult = Math.max(eff.medallionMult, 1 + (medV - 1) * mult);
    }
    if (sp.name === 'CARVED_RAINSTICK') {
      // Wiki: base 70% bocks / 30% GE; rainstick modifier with Clarity scales additively as 1 - 0.3 / (1 + mod * mult)
      const rainV = l === 'GREATER' ? ((r === 'EPIC' || r === 'LEGENDARY') ? 10 : 5) : l === 'NORMAL' ? 2 : l === 'LESSER' ? 1.5 : 1.2;
      const effCashProb = isEnl ? (1 - 0.3 / (1 + (rainV - 1) * mult)) : Math.min(1, 0.7 * rainV);
      eff.rainstickMult = Math.max(eff.rainstickMult, effCashProb / 0.7);
    }
  }

  return eff;
}

export function calcBaseMaxRCB(clv, elv, researches) {
  let rcbAdd = 0;
  let rcbMult = 1;
  let seenEpicMult = false;
  for (const r of researches || []) {
    const L = r.type === 'epic' ? (elv[r.id] || 0) : (clv[r.id] || 0);
    if (L <= 0) continue;
    if (r.id === 'epic_multiplier') seenEpicMult = true;
    const cats = String(r.categories || '').split(',');
    if (cats.includes('running_chicken_bonus')) {
      if (r.id === 'excitable_chickens' || r.id === 'excitable' || r.id === 'epic_clucking' || r.per_level < 0.05) continue;
      if (r.levels_compound === 'multiplicative') {
        rcbMult *= Math.pow(r.per_level >= 1 ? r.per_level : 1 + r.per_level, L);
      } else {
        rcbAdd += r.per_level * L;
      }
    }
  }
  if (!seenEpicMult) rcbAdd += 2 * (elv.epic_multiplier || 0);
  return Math.max(5, (5 + rcbAdd) * rcbMult);
}

function floorEps(x) {
  return Math.floor(x + Math.max(1e-9, Math.abs(x) * 1e-14));
}

export function calcFarmPhysics(backup, farm, farmIdx, researches, collegg, events = {}, opts = {}) {
  const g = backup.game || {};
  const eggType = farm.eggType || 'EDIBLE';
  const isVirt = VIRTUE_KEYS.includes(eggType);
  const isEnl = eggType === 'ENLIGHTENMENT';
  const isContract = farm.farmType === 'CONTRACT';

  const elv = lvMap(g.epicResearch);
  const clv = lvMap(farm.commonResearch);
  const cm = collegg?.mults || { eggVal: 1, layRate: 1, shipCap: 1, habCap: 1, ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1 };
  const cMods = isContract ? getContractModifiers(opts.localContract, backup, opts.serverContracts) : {
    eggVal: 1, layRate: 1, shipCap: 1, habCap: 1, ihr: 1, away: 1, researchCost: 1, vehCost: 1, habCost: 1, list: []
  };
  const art = getEquippedArtifactEffects(backup, farmIdx, isVirt, isEnl);

  const eovArr = Array.isArray(backup?.virtue?.eovEarned) ? backup.virtue.eovEarned : [];
  const eotCount = eovArr.reduce((s, x) => s + (Number(x) || 0), 0);
  const eotMult = Math.pow(isVirt ? 1.10 : 1.01, eotCount);

  let resHabBaseMult = 1, resWormholeMult = 1;
  let resLayMult = 1, resValMult = 1, extraFleet = 0, ihrAddPerHab = 0;
  let resVehBaseMult = 1, resHoverMult = 1, resHyperMult = 1;

  for (const r of researches || []) {
    const L = r.type === 'epic' ? (elv[r.id] || 0) : (clv[r.id] || 0);
    if (L <= 0) continue;
    const cats = String(r.categories || '').split(',');
    const mult = r.levels_compound === 'multiplicative'
      ? Math.pow(r.per_level >= 1 ? r.per_level : 1 + r.per_level, L)
      : 1 + r.per_level * L;
    const rNameLow = String(r.name || '').toLowerCase();

    if (cats.includes('hab_capacity')) {
      if (r.id === 'wormhole_dampening' || rNameLow.includes('wormhole dampening')) resWormholeMult *= mult;
      else resHabBaseMult *= mult;
    }
    if (cats.includes('egg_laying_rate')) resLayMult *= mult;
    if (cats.includes('shipping_capacity')) {
      if (r.id === 'hover_upgrades' || rNameLow.includes('hover upgrades')) resHoverMult *= mult;
      else if (r.id === 'hyper_portalling' || rNameLow.includes('hyper portall')) resHyperMult *= mult;
      else resVehBaseMult *= mult;
    }
    if (cats.includes('egg_value')) resValMult *= mult;
    if (r.type === 'common' && cats.includes('internal_hatchery_rate')) ihrAddPerHab += r.per_level * L;
    if (cats.includes('fleet_size')) extraFleet += Math.round(r.per_level * L);
  }

  // Habs & Population
  const pop = (farm.habPopulation || []).reduce((s, x) => s + (Number(x) || 0), 0);
  const habs = farm.habs || [];
  let emptyHabSlots = 0;
  let resMaxCap = 0;
  let maxCap = 0;

  if (!habs.length) {
    resMaxCap = 1000;
    maxCap = 1000;
  } else {
    for (const h of habs) {
      if (h < 0 || h === 19) {
        emptyHabSlots++;
      } else if (h < HAB_BASE.length) {
        const portalMult = (h === 17 || h === 18) ? resWormholeMult : 1;
        resMaxCap += floorEps(HAB_BASE[h] * resHabBaseMult * portalMult);
        maxCap += floorEps(HAB_BASE[h] * resHabBaseMult * portalMult * cm.habCap * cMods.habCap * art.gussetMult);
      }
    }
  }

  // IHR & Silos & Offline Population Estimate
  const activeHabs = Math.max(1, 4 - emptyHabSlots);
  const sharingLv = elv.int_hatch_sharing || 0;
  const sharingEffHabs = activeHabs + (4 - activeHabs) * Math.min(1, 0.10 * sharingLv);
  const resIhrPerHab = ihrAddPerHab * (1 + 0.05 * (elv.epic_internal_incubators || 0));
  const ihrOnlinePerMin = resIhrPerHab * sharingEffHabs * cm.ihr * cMods.ihr * art.chaliceMult * art.lifeStoneMult * eotMult;
  const ihrOfflinePerMin = ihrOnlinePerMin * (1 + 0.10 * (elv.int_hatch_calm || 0));

  const silosOwned = Math.max(1, Number(farm.silosOwned) || 1);
  const maxPossibleSilos = g.permitLevel >= 1 ? 10 : 2;
  const siloCapLv = elv.silo_capacity || 0;
  const maxSiloMins = silosOwned * (60 + 6 * siloCapLv);

  const nowSec = Date.now() / 1000;
  let ownStepTime = Number(farm.lastStepTime || 0);
  if (ownStepTime > 1e12) ownStepTime /= 1000;
  let bTime = Number(backup.approxTime || 0);
  if (bTime > 1e12) bTime /= 1000;
  const hasOwnStepTime = ownStepTime > 1e9;
  const refTime = hasOwnStepTime ? ownStepTime : bTime;
  const backupAgeSec = refTime > 1e9 ? Math.max(0, nowSec - refTime) : 0;
  const awaySec = Math.min(maxSiloMins * 60, backupAgeSec);
  const awayMins = awaySec / 60;
  // Only extrapolate activeBoosts when the farm has its own synchronized lastStepTime
  const offlinePopGain = estimateOfflinePopulationGain(awaySec, ihrOfflinePerMin, hasOwnStepTime ? farm.activeBoosts : []);
  const estPopNow = Math.min(maxCap, Math.floor(pop + offlinePopGain));
  const habPct = maxCap > 0 ? Math.min(100, (estPopNow / maxCap) * 100) : 0;
  const minsToFullHabs = estPopNow < maxCap && ihrOfflinePerMin > 0 ? (maxCap - estPopNow) / ihrOfflinePerMin : 0;

  // Laying Rate
  const teamLayMult = isContract ? Math.max(1, 1 + (Number(opts.teamLayBuffPct) || 0) / 100) : 1;
  const teamEarnMult = isContract ? Math.max(1, 1 + (Number(opts.teamEarnBuffPct) || 0) / 100) : 1;
  const layMult = resLayMult * cm.layRate * cMods.layRate * art.metronomeMult * art.tachyonStoneMult * teamLayMult;
  const layRatePerChickenPerMin = 2 * layMult;
  const layRatePerMin = estPopNow * layRatePerChickenPerMin;
  const layRatePerSec = layRatePerMin / 60;
  const layRatePerHour = layRatePerMin * 60;

  // Shipping Capacity
  const vehs = farm.vehicles || [];
  const trainLens = farm.trainLength || [];
  let resTotalShipCap = 0;
  let totalShipCap = 0;
  if (!vehs.length) {
    resTotalShipCap = 5000;
    totalShipCap = 5000;
  } else {
    for (let vi = 0; vi < vehs.length; vi++) {
      const v = vehs[vi];
      if (v === 11) {
        const cars = Math.max(1, Number(trainLens[vi]) || 5);
        resTotalShipCap += cars * floorEps(VEH_BASE[11] * resVehBaseMult * resHoverMult * resHyperMult);
        totalShipCap += cars * floorEps(VEH_BASE[11] * resVehBaseMult * resHoverMult * resHyperMult * cm.shipCap * cMods.shipCap * art.compassMult * art.quantumStoneMult);
      } else if (v >= 0 && v < VEH_BASE.length) {
        const vHover = (v === 9 || v === 10) ? resHoverMult : 1;
        resTotalShipCap += floorEps(VEH_BASE[v] * resVehBaseMult * vHover);
        totalShipCap += floorEps(VEH_BASE[v] * resVehBaseMult * vHover * cm.shipCap * cMods.shipCap * art.compassMult * art.quantumStoneMult);
      }
    }
  }

  const hasHoverVeh = vehs.some(v => v >= 9);
  const hasHyperVeh = vehs.some(v => v === 11);
  const maxVehSlots = Math.min(17, 4 + extraFleet);
  const unusedVehSlots = Math.max(0, maxVehSlots - vehs.filter(x => x >= 0).length);
  // Active fueling (ship on launchpad or fuel tank) diverts part of laying rate before trucks
  const artObj = backup?.artifacts || {};
  const artDb = isVirt ? (backup?.virtue?.afx || {}) : (backup?.artifactsDb || {});
  const mInfos = (artDb.missionInfos?.length ? artDb.missionInfos : null) || artObj.missionInfos || backup?.mission?.missionInfos || [];
  const isFuelingShip = !isContract && mInfos.some(m => !m.status || m.status === 0 || m.status === 1 || m.status === 'FUELING' || m.status === 'DRAFT');
  const fuelingEnabled = !!(artObj.fuelingEnabled ?? artDb.fuelingEnabled ?? backup?.virtue?.afx?.fuelingEnabled);
  const tankCapArr = [2e9, 2e11, 1e13, 1e14, 2e14, 3e14, 4e14, 5e14];
  const tLvl = Number(artObj.tankLevel || artDb.tankLevel || 0);
  const tCap = tankCapArr[Math.min(tLvl, tankCapArr.length - 1)] || 2e9;
  const tArr = (Array.isArray(artObj.tankFuels) && artObj.tankFuels.some(x => Number(x) > 0)) ? artObj.tankFuels : (artDb.tankFuels || []);
  const tTotal = tArr.reduce((s, x) => s + (Number(x) || 0), 0);
  const eggIdxTank = EGG_ORDER.indexOf(eggType);
  const tLimArr = (Array.isArray(artObj.tankLimits) && artObj.tankLimits.length) ? artObj.tankLimits : (artDb.tankLimits || []);
  const rawLim = eggIdxTank >= 0 ? Number(tLimArr[eggIdxTank] || 0) : 0;
  const limEggs = rawLim > 0 ? (rawLim <= 1.0001 ? rawLim * tCap : rawLim) : tCap;
  const curEggTankCap = Math.min(tCap, limEggs);
  const isFuelingTank = !isContract && fuelingEnabled && tTotal < tCap - 1e5 && (eggIdxTank < 0 || (Number(tArr[eggIdxTank] || 0) < curEggTankCap - 1e5));
  const rawFlowPct = Number(
    artObj.fuelingPercent || artDb.fuelingPercent ||
    artObj.tankFillingPercent || artDb.tankFillingPercent ||
    artObj.tankFlowPercent || artDb.tankFlowPercent ||
    g.tankFillingPercent || 0
  );
  const fuelDivertFrac = (isFuelingShip || isFuelingTank)
    ? (rawFlowPct > 0 ? Math.min(1, Math.max(0.1, rawFlowPct <= 1 ? rawFlowPct : rawFlowPct / 100)) : 0.9)
    : 0;
  const shippedLayRatePerMin = layRatePerMin * (1 - fuelDivertFrac);

  const shipCapPerSec = totalShipCap / 60;
  const shipCapPerHour = totalShipCap * 60;
  const rawShipUtilPct = totalShipCap > 0 ? (shippedLayRatePerMin / totalShipCap) * 100 : 0;
  const shipUtilPct = Math.min(100, rawShipUtilPct);
  const shipBottleneck = estPopNow > 1000 && totalShipCap > 0 && rawShipUtilPct >= 90;

  // Earning Bonus (EB%)
  const curSE = Number(g.soulEggsD || g.soulEggs || 0);
  const peCount = Number(g.eggsOfProphecy || 0);
  const bonusPerSE = 10 + (elv.soul_eggs || 0) + art.soulStonePts;
  const bonusPerPE = 1 + (5 + (elv.prophecy_bonus || 0) + art.bookBonus + art.prophStonePts) / 100;
  const ebPercent = isVirt
    ? (eotMult - 1) * 100
    : curSE * bonusPerSE * Math.pow(bonusPerPE, peCount) * eotMult;
  const fvEbMult = isVirt ? eotMult : (1 + ebPercent / 100);

  let baseEggVal = isVirt ? 1 : (EGG_BASE_VAL[eggType] || 0.25);
  if (isContract && eggType === 'CUSTOM_EGG') {
    const rawCid = opts.manualCustomEggId || opts.localContract?.contract?.customEggId || opts.localContract?.customEggId || opts.localContract?.contract?.identifier || '';
    const cid = normColleggId(rawCid);
    const customList = opts.customEggs || [];
    const matchedCE = customList.find(ce => normColleggId(ce.identifier || ce.id) === cid) ||
      customList.find(ce => {
        const eid = normColleggId(ce.identifier || ce.id);
        return eid && cid.includes(eid);
      });
    baseEggVal = Number(matchedCE?.value || COLLEGG_FALLBACK[cid]?.value || 5);
  }

  const valMult = resValMult * cm.eggVal * cMods.eggVal;
  const effectiveShippedPerMin = Math.min(shippedLayRatePerMin, totalShipCap);
  const evCashMult = (events.earningsMultiplier || 1) > 1 ? events.earningsMultiplier : 1;

  const vdRem = Number(g.videoDoublerTimeRemaining || farm.videoDoublerTimeRemaining || 0) - backupAgeSec;
  const videoDoublerMult = vdRem > 0 ? 2 : 1;
  // Active earnings boosts: Bird Feed power is known from the boost id.
  // Soul Mirror's multiplier depends on coop soul-power, which farmMath does
  // not know; callers that do (contracts) may pass opts.activeMirrorMult.
  let activeEarnBoostMult = 1;
  for (const ab of farm.activeBoosts || []) {
    const bid = String(ab?.boostId || ab?.id || '');
    if ((Number(ab?.timeRemaining || 0) - backupAgeSec) <= 0) continue;
    if (bid.startsWith('jimbos')) {
      activeEarnBoostMult *= bid.includes('orange') ? 50 : (bid.includes('purple') || bid.includes('big') ? 10 : 3);
    } else if (bid.startsWith('soul_mirror') && Number(opts.activeMirrorMult) > 1) {
      activeEarnBoostMult *= Number(opts.activeMirrorMult);
    }
  }
  const baseIncomePerMin = effectiveShippedPerMin * baseEggVal * valMult * fvEbMult * art.artifactEarningsMult * teamEarnMult * evCashMult * videoDoublerMult * activeEarnBoostMult;
  const baseMaxRCB = calcBaseMaxRCB(clv, elv, researches);
  const maxRCB = Math.max(5, baseMaxRCB + art.vialAdd + art.terraAdd);
  const lunarMult = 2 * cm.away * cMods.away * art.lunarTotemMult * art.lunarStoneMult;

  // Farm Value
  const resLayPerChicken = 2 * resLayMult;
  const shipPopCap = (resLayPerChicken > 0 && resTotalShipCap > 0) ? Math.floor((resTotalShipCap * cMods.shipCap) / resLayPerChicken) : 0;
  const fvCoeff = isVirt ? 6 : (isContract && !isEnl ? 10 : (EGG_FV_COEFF[eggType] || 2));
  const accTricksMult = 1 + 0.05 * (elv.accounting_tricks || 0);
  const rcbFVTerm = Math.pow(Math.max(1, baseMaxRCB - 4), 0.25);
  const hAwayFV = resIhrPerHab * silosOwned * (60 + 6 * siloCapLv);

  function calcFVForPop(p) {
    const pEff = Math.floor(0.8 * Math.min(p, shipPopCap) + 0.2 * p);
    const emptySpace = Math.max(0, resMaxCap - p);
    const popTerm = pEff + Math.pow(emptySpace, 0.6) + hAwayFV;
    return 500 * fvCoeff * baseEggVal * resValMult * resLayPerChicken * fvEbMult * accTricksMult * art.mercurysLensMult * popTerm * rcbFVTerm;
  }

  const farmValue = calcFVForPop(estPopNow);

  const baseIncomePerSec = baseIncomePerMin / 60;
  const hasActiveBulb = (farm.activeBoosts || []).some(ab => /bulb/i.test(ab.boostId || ab.id || '') && (Number(ab.timeRemaining || 0) - backupAgeSec) > 0);
  // Factor in RCB ramp-up & hatchery refill pauses (unless a Warming Bulb is active)
  const avgActiveRCB = Math.max(1, maxRCB * (hasActiveBulb ? 0.95 : 0.75));
  const eggActivePerSec = (baseIncomePerMin * avgActiveRCB) / 60;
  const eggActiveBasePerSec = (effectiveShippedPerMin * baseEggVal * valMult * fvEbMult * teamEarnMult * evCashMult * videoDoublerMult * baseMaxRCB) / 60;
  // Exact Wiki Drone Cash Model (egg-inc.fandom.com/wiki/Drones)
  const farmValueBase = farmValue / Math.max(1, art.mercurysLensMult || 1);
  const droneRewardsLv = Math.min(20, elv.drone_rewards || 0);
  const droneM = 1 + 0.1 * droneRewardsLv;
  const commonBandAvgFV = ((100 - 10 * droneM) * 0.0004 + (7 * droneM) * 0.002 + (3 * droneM) * 0.01) / 100;
  const struggleS = (() => {
    if (isVirt || estPopNow <= 100) return 0.1;
    const pts = [
      [100, 278], [200, 613], [500, 2.02e3], [1e3, 6.41e3], [2e3, 30.79e3], [5e3, 650.47e3],
      [1e4, 14.59e6], [2e4, 561.84e6], [5e4, 116.19e9], [1e5, 7.98e12], [2e5, 591.05e12],
      [5e5, 183.33e15], [1e6, 14.19e18], [2e6, 1.10e21], [5e6, 341.03e21], [1e7, 26.04e24],
      [2e7, 1.95e27], [5e7, 542.62e27], [1e8, 38.16e30], [2e8, 2.68e33], [5e8, 732.89e33],
      [1e9, 44.55e36], [2e9, 2.22e39], [5e9, 316.34e39], [11.34e9, 32.60e42]
    ];
    let expFV = pts[pts.length - 1][1];
    if (estPopNow <= pts[0][0]) {
      expFV = pts[0][1];
    } else {
      for (let i = 1; i < pts.length; i++) {
        if (estPopNow <= pts[i][0]) {
          const t = (Math.log(estPopNow) - Math.log(pts[i - 1][0])) / (Math.log(pts[i][0]) - Math.log(pts[i - 1][0]));
          expFV = Math.exp(Math.log(pts[i - 1][1]) + t * (Math.log(pts[i][1]) - Math.log(pts[i - 1][1])));
          break;
        }
      }
    }
    const R = expFV > 0 ? farmValueBase / expFV : 1e6;
    if (R < 0.03) return 30;
    if (R < 0.15) return 15;
    if (R < 0.30) return 8;
    if (R < 1) return 5;
    if (R < 2) return 2;
    if (R < 10) return 1;
    if (R < 500) return 0.75;
    if (R < 10000) return 0.5;
    return 0.25;
  })();
  const dronesPerSecBase = (isVirt ? 102.7 : 154) / 3600;
  const avgSharePerDrone = 0.92 * struggleS * commonBandAvgFV + 0.08 * Math.min(struggleS, 10) * 0.20;
  const droneCashBasePerSec = dronesPerSecBase * 0.70 * avgSharePerDrone * farmValueBase * Math.sqrt(Math.max(1, baseMaxRCB)) * (events.droneMultiplier || 1);
  const rainCashChanceMult = Math.min(1 / 0.70, art.rainstickMult || 1);
  const droneCashPerSec = droneCashBasePerSec * (art.broochMult || 1) * (art.medallionMult || 1) * rainCashChanceMult * (art.mercurysLensMult || 1) * (Math.sqrt(Math.max(1, maxRCB)) / Math.sqrt(Math.max(1, baseMaxRCB)));
  // For research wait-time estimates, don't assume 100% catch rate on rare 1-in-5-min Elite drones
  // or full maxRCB on every spawn; keep droneCashPerSec exact for artifact ROI comparisons.
  const realisticDroneMult = (art.broochMult || 1) * (art.medallionMult || 1) * rainCashChanceMult * (art.mercurysLensMult || 1);
  const avgShareRealistic = 0.92 * Math.min(struggleS, 5) * commonBandAvgFV * 0.65 + 0.08 * Math.min(struggleS, 5) * 0.20 * 0.25;
  const droneCashRealisticBasePerSec = dronesPerSecBase * 0.70 * avgShareRealistic * farmValueBase * Math.sqrt(Math.max(1, baseMaxRCB * 0.5)) * (events.droneMultiplier || 1);
  const droneCashWaitPerSec = dronesPerSecBase * 0.70 * avgShareRealistic * farmValueBase * Math.sqrt(Math.max(1, maxRCB * 0.5)) * (events.droneMultiplier || 1) * realisticDroneMult;
  // Realistic EV/sec for random boxes (1%/5%/15% FV; ~35% cash share) & video offers
  // Contracts have longer box intervals and add token/chicken-box rewards to the pool.
  const boxCashFactor = (isContract ? 0.000018 : 0.000036) * (events.giftMultiplier || 1);
  const videoCashFactor = isContract ? 0.000035 : 0.000047;
  const giftCashWaitPerSec = farmValue * boxCashFactor;
  const videoCashWaitPerSec = farmValue * videoCashFactor;
  const activeBonusIncomePerSec = droneCashWaitPerSec + giftCashWaitPerSec + videoCashWaitPerSec;
  const activeIncomePerSec = eggActivePerSec + activeBonusIncomePerSec;
  const idleIncomePerSec = (baseIncomePerMin * lunarMult) / 60;
  const eggIdx = isContract ? -1 : EGG_ORDER.indexOf(eggType);
  const nextEgg = (eggIdx >= 0 && eggIdx < EGG_ORDER.length - 1) ? EGG_ORDER[eggIdx + 1] : null;
  const reqDiscoverFV = nextEgg ? (EGG_DISCOVER_FV[eggIdx + 1] || 0) : 0;
  const reqUpgradeFV = nextEgg ? (EGG_UPGRADE_FV[eggIdx + 1] || 0) : 0;
  const nextEggPct = reqUpgradeFV > 0 ? Math.min(100, (farmValue / reqUpgradeFV) * 100) : 100;

  const evVehMult = Math.max(0.05, 1 - Math.min(0.95, Number(events?.vehicleSaleDiscount || 0)));
  const evHabMult = Math.max(0.05, 1 - Math.min(0.95, Number(events?.habSaleDiscount || 0)));
  const effVehCostMods = cm.vehCost * cMods.vehCost * evVehMult;
  const effHabCostMods = cm.habCost * cMods.habCost * evHabMult;
  const vehPlan = (!isContract || unusedVehSlots > 0 || shipBottleneck || rawShipUtilPct >= 75)
    ? calcBestVehicleOption(farm, { cash: farmCash(farm), vehCostMods: effVehCostMods, shipCapPerMin: totalShipCap, layRatePerMin, unusedVehSlots, isVirtue: isVirt }, backup, elv)
    : null;

  return {
    vehPlan,
    eggType,
    eggName: EGG_NAMES[eggType] || eggType,
    isContract,
    isVirt,
    isEnl,
    cash: farmCash(farm),
    ebPercent,
    farmerRole: getFarmerRole(ebPercent),
    eotCount,
    contractModifiers: cMods.list,
    puzzleCubeMult: art.puzzleCubeMult,
    mercurysLensMult: art.mercurysLensMult,
    featherMult: art.featherMult,
    activeEarnBoostMult,
    researchCostMods: cm.researchCost * cMods.researchCost,
    vehCostMods: effVehCostMods,
    habCostMods: effHabCostMods,
    isVirtue: isVirt,
    popSnapshot: pop,
    rawPop: pop,
    awayMins,
    offlinePopGain,
    estPopNow,
    maxCap,
    habPct,
    emptyHabSlots,
    layRatePerSec,
    layRatePerMin,
    layRatePerHour,
    shipCapPerSec,
    shipCapPerMin: totalShipCap,
    shipCapPerHour,
    rawShipUtilPct,
    shipUtilPct,
    shipBottleneck,
    isFuelingShip,
    isFuelingTank,
    fuelDivertFrac,
    unusedVehSlots,
    maxVehSlots,
    hasHoverVeh,
    hasHyperVeh,
    ihrOnlinePerMin,
    ihrOfflinePerMin,
    minsToFullHabs,
    silosOwned,
    maxPossibleSilos,
    maxSiloMins,
    baseMaxRCB,
    maxRCB,
    lunarMult,
    baseIncomePerSec,
    activeIncomePerSec,
    idleIncomePerSec,
    farmValue,
    eggActivePerSec,
    droneCashWaitPerSec,
    giftCashWaitPerSec,
    videoCashWaitPerSec,
    eggActiveBasePerSec,
    droneCashPerSec,
    droneCashBasePerSec,
    droneCashRealisticBasePerSec,
    droneStruggleS: struggleS,
    nextEgg,
    nextEggName: nextEgg ? (EGG_NAMES[nextEgg] || nextEgg) : null,
    reqDiscoverFV,
    reqUpgradeFV,
    nextEggPct,
    canUpgradeEgg: !!(nextEgg && reqUpgradeFV > 0 && farmValue >= reqUpgradeFV)
  };
}
