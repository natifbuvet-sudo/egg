import { HAB_NAMES, HAB_BASE_PRICES, getHabCopyBasePrice, VEHICLE_NAMES, VEHICLE_BASE_PRICES, getVehicleCopyBasePrice, fmt } from './constants.js';
import { lvMap } from './farmMath.js';

const TIER_THRESHOLDS = [0, 30, 80, 160, 280, 400, 520, 650, 800, 980, 1185, 1390, 1655];

const BASE_WEIGHTS = {
  egg_value: 1.15,
  egg_laying_rate: 1.0,
  'egg_laying_rate,egg_value': 1.1,
  running_chicken_bonus: 0.75,
  shipping_capacity: 0.5,
  hab_capacity: 0.65,
  internal_hatchery_rate: 0.8,
  fleet_size: 0.002,
  hatchery_capacity: 0.002,
  hatchery_refill_rate: 0.002
};

const EPIC_SPEC = {
  hold_to_hatch: [15, 10, 500],
  epic_hatchery: [20, 2, 1000],
  epic_internal_incubators: [20, 50, 10000],
  video_doubler_time: [12, 100, 5000],
  epic_clucking: [20, 100, 10000],
  epic_multiplier: [100, 50, 10000],
  cheaper_contractors: [10, 50, 4000],
  bust_unions: [10, 50, 4000],
  cheaper_research: [10, 100, 8000],
  silo_capacity: [20, 5, 2000],
  int_hatch_sharing: [10, 100, 2500],
  int_hatch_calm: [20, 250, 10000],
  accounting_tricks: [20, 100, 10000],
  soul_eggs: [140, 501, 4999],
  prestige_bonus: [20, 2000, 20000],
  drone_rewards: [20, 51, 1999],
  epic_egg_laying: [20, 250, 50000],
  transportation_lobbyist: [30, 250, 5000],
  prophecy_bonus: [5, 100000, 1000000],
  hold_to_research: [20, 5000, 20000],
  afx_mission_time: [60, 5000, 200000],
  afx_mission_capacity: [10, 50000, 1000000]
};

function getEpicPrices(r) {
  // Prefer real server prices from researches.json when available; the
  // EPIC_SPEC linear interpolation is only a fallback.
  if (Array.isArray(r.prices) && r.prices.length && r.prices.every(x => isFinite(Number(x)) && Number(x) >= 0) && r.prices.some(x => Number(x) > 0)) {
    return r.prices.map(x => Number(x));
  }
  const sp = EPIC_SPEC[r.id];
  if (!sp) return r.prices || [];
  const arr = [];
  for (let i = 0; i < sp[0]; i++) {
    arr.push(sp[0] > 1 ? Math.floor(sp[1] + ((sp[2] - sp[1]) * i) / (sp[0] - 1)) : sp[1]);
  }
  return arr;
}

function getEpicWeight(id, peCount, L, ctx = {}) {
  const lvl = L || 0;
  const se = ctx.curSE || 0;
  const ship = ctx.shipIdx || 0;
  const perm = ctx.permitTier || 1;
  const ebW = se < 1e13 ? 52 : 34;

  if (id === 'soul_eggs') return (1 / (10 + lvl)) * ebW;
  if (id === 'prophecy_bonus') return peCount > 0 ? peCount * Math.log((1.06 + 0.01 * lvl) / (1.05 + 0.01 * lvl)) * 135 : 0.04;
  if (id === 'prestige_bonus') return (0.1 / (1 + 0.1 * lvl)) * 230;
  if (id === 'cheaper_research') return (0.05 / Math.max(0.5, 1 - 0.05 * lvl)) * 85;
  if (id === 'int_hatch_calm' || id === 'epic_internal_incubators') {
    return (id === 'int_hatch_calm' ? 4.8 : 2.2) / (1 + (id === 'int_hatch_calm' ? 0.08 : 0.05) * lvl);
  }
  if (id === 'epic_egg_laying' || id === 'transportation_lobbyist') {
    return (id === 'epic_egg_laying' ? 2.1 : 1.6) / (1 + 0.04 * lvl);
  }
  if (id === 'cheaper_contractors' || id === 'bust_unions') {
    return (id === 'cheaper_contractors' ? 0.20 : 0.22) / (1 + 0.1 * lvl);
  }
  if (id === 'afx_mission_time') return ship < 4 ? 0.02 : (0.01 / Math.max(0.4, 1 - 0.01 * lvl)) * (ship >= 9 ? 85 : 28);
  if (id === 'afx_mission_capacity') return (ship < 1 && se < 1e4) ? 0.02 : (0.05 / (1 + 0.05 * lvl)) * (ship >= 9 ? 78 : 26);
  if (id === 'accounting_tricks') return (se < 1e13 ? 0.95 : se < 1e16 ? 0.30 : 0.07) / (1 + 0.05 * lvl);
  if (id === 'silo_capacity') return (perm === 1 ? 75 : 12) / (60 + 6 * lvl);
  if (id === 'epic_multiplier') return (2 / (50 + 2 * lvl)) * (se < 1e14 ? 38 : 16);
  if (id === 'drone_rewards') {
    // Exact wiki curve: bocks scale linearly (1.0x -> 2.0x over 20 lvls); GE drops sharply after lvl 6 (avg 5.70 -> 7.92)
    const geAvg = (l) => {
      if (l <= 4) return 5.70 + 0.27 * l;
      if (l === 5) return 6.90;
      return 7.08 + 0.06 * Math.min(14, Math.max(0, l - 6));
    };
    const geRelGain = Math.max(0, (geAvg(lvl + 1) - geAvg(lvl)) / geAvg(lvl));
    const bocksRelGain = 0.05 / (1 + 0.05 * lvl);
    return (se < 1e10 ? 12 : 4) * (geRelGain + 0.5 * bocksRelGain);
  }
  if (id === 'int_hatch_sharing') return (se >= 1e6 ? 0.05 : 0.45) / (1 + 0.15 * lvl);
  if (id === 'hold_to_research') return se >= 1e11 ? 0.45 / (1 + 0.08 * lvl) : 0.06;

  return ({
    hold_to_hatch: (se >= 1e5 ? 0.01 : 0.12) / (1 + 0.2 * lvl),
    epic_hatchery: (se >= 1e5 ? 0.02 : 0.15) / (1 + 0.15 * lvl),
    epic_clucking: 0.03,
    video_doubler_time: 0.05
  })[id] || 0.04;
}

function marginalGain(r, L, ctx, price) {
  const p = r.per_level;
  const g = r.effect_type === 'multiplicative'
    ? (r.levels_compound === 'multiplicative' ? Math.log(p >= 1 ? p : 1 + p) : Math.log((1 + p * (L + 1)) / (1 + p * L)))
    : p / (1 + p * L + (p < 1 ? 1 : 10));

  const cat = r.categories;
  const rNameLow = String(r.name || '').toLowerCase();
  const isHoverRes = r.id === 'hover_upgrades' || rNameLow.includes('hover upgrades');
  const isHyperRes = r.id === 'hyper_portalling' || r.id === 'hyper_portaling' || rNameLow.includes('hyper portall');

  let w = BASE_WEIGHTS[cat] ?? 0.1;
  if (cat === 'egg_value' && p >= 1.0) w = 2.4;

  if (ctx) {
    // Vehicle-specific shipping researches have 0 effect if you don't own those vehicles!
    if (isHoverRes && !ctx.hasHoverVeh) return 0;
    if (isHyperRes && !ctx.hasHyperVeh) return 0;

    const hardShipCap = ctx.shipUtilPct >= 98;
    const nearShipCap = ctx.shipBottleneck || ctx.shipUtilPct >= 90;

    if (cat === 'fleet_size') {
      if (ctx.vehPlan && ctx.vehPlan.type === 'UPGRADE' && ctx.vehPlan.covered) w = 0.02;
      else w = (ctx.unusedVehSlots === 0 && nearShipCap) ? 1.8 : 0;
    } else if (cat === 'shipping_capacity') {
      if (hardShipCap) w = 3.2;
      else if (nearShipCap) w = 2.6;
      else if (ctx.shipUtilPct >= 85) w = 1.15;
      else w = 0;

      // Compare vehicle buy/upgrade cost per capacity vs this shipping research level
      if (w > 0 && ctx.vehPlan && ctx.vehPlan.totalCost <= ctx.cash && isFinite(ctx.vehPlan.costPerCap)) {
        const resAddedCap = (ctx.shipCapPerMin || 0) * Math.max(0, Math.exp(g) - 1);
        const resCostPerCap = resAddedCap > 0 ? price / resAddedCap : Infinity;
        if (ctx.vehPlan.covered && ctx.vehPlan.costPerCap < resCostPerCap * 0.95) {
          w = 0.02; // Affordable vehicles fully solve shipping more cheaply -> save cash for real progress!
        } else if (ctx.vehPlan.costPerCap < resCostPerCap * 0.8) {
          w = 0.05; // Vehicles give strictly better shipping ROI per bock right now
        }
      }
    } else if (cat === 'egg_laying_rate' || cat === 'egg_laying_rate,egg_value') {
      // When trucks are already 100% full, extra laying rate produces ZERO extra shipped eggs/cash
      if (hardShipCap) w = cat === 'egg_laying_rate,egg_value' ? 1.6 : 0.001;
      else if (nearShipCap) w = cat === 'egg_laying_rate,egg_value' ? 1.4 : 0.08;
      else if (ctx.isContractProd) w = 1.85;
    } else if (cat === 'egg_value') {
      if (hardShipCap) w = Math.max(w, 1.8); // Higher egg value = more cash to afford shipping/vehicles!
      else if (ctx.isContractProd) w = p >= 1.0 ? 1.2 : 0.45;
    } else if (cat === 'running_chicken_bonus') {
      if (ctx.habPct >= 97 || ctx.lunarBeatsActive) w = 0.02;
    } else if (cat === 'internal_hatchery_rate') {
      if (ctx.habPct >= 98 || hardShipCap) w = 0.02; // Don't waste cash on more chickens while trucks are overflowing
      else {
        const cheapIHR = ctx.cash > 0 && price < ctx.cash * 0.01;
        w = ctx.habPct < 85 ? (cheapIHR ? 1.55 : 0.95) : 0.2;
      }
    } else if (cat === 'hab_capacity') {
      if (ctx.habPct >= 85) w = ctx.keepOneWD ? 0.35 : 1.65;
      else w = 0;
    } else if (cat === 'hatchery_capacity' || cat === 'hatchery_refill_rate') {
      w = 0;
    }
  }
  return g * w;
}

export function getMinNextResearchWait(resPlan) {
  const list = resPlan?.nextList;
  if (!Array.isArray(list) || !list.length) return Infinity;
  return Math.min(...list.map(x => Number(x?.activeWaitMins ?? Infinity)));
}

export function hasFastResearch(resPlan, maxWaitMins = 5) {
  if ((resPlan?.affordableList?.length || 0) > 0) return true;
  const minWait = getMinNextResearchWait(resPlan);
  return Number.isFinite(minWait) && minWait <= maxWaitMins;
}

export function planCommonResearch(researches, farm, elv, physics, events = {}, opts = {}) {
  const lv = lvMap(farm.commonResearch);
  const simLv = { ...lv };
  const cm = (researches || []).filter(r => r.type === 'common');

  const labDisc = Math.max(
    0.01,
    (1 - 0.05 * (elv.cheaper_research || 0)) *
    (physics.puzzleCubeMult || 1) *
    (1 - (events.commonResearchDiscount || 0)) *
    (physics.researchCostMods || 1)
  );

  const boughtInTiers = (tierMax) => {
    let n = 0;
    for (const r of cm) if (r.tier <= tierMax) n += simLv[r.id] || 0;
    return n;
  };

  const keepOneWD = !!opts.keepOneWD;
  const okRes = (r, L) => L < r.levels && !(keepOneWD && r.id === 'wormhole_dampening' && L >= r.levels - 1);
  const resPrice = (r, L) => (((physics.isVirt ? r.virtue_prices : r.prices) || r.prices)[L] || 0) * labDisc;

  const ctx = {
    shipBottleneck: physics.shipBottleneck,
    shipUtilPct: physics.rawShipUtilPct,
    unusedVehSlots: physics.unusedVehSlots,
    shipCapPerMin: physics.shipCapPerMin || 0,
    vehPlan: physics.vehPlan || null,
    hasHoverVeh: !!physics.hasHoverVeh,
    hasHyperVeh: !!physics.hasHyperVeh,
    habPct: physics.habPct,
    lunarBeatsActive: (typeof physics.offlineMode === 'boolean' ? physics.offlineMode : true) && physics.lunarMult > physics.maxRCB && !physics.isEnl,
    cash: physics.cash,
    baseIncomePerSec: physics.baseIncomePerSec || 0,
    keepOneWD,
    isContractProd: physics.isContract && physics.estPopNow >= 1e7
  };

  let remCash = physics.cash;
  const buyById = {};
  const buyOrder = [];
  const nextOutOfBudget = [];
  let totalLevelsBought = 0;
  let totalSpent = 0;
  let bridgeInfo = null;
  let lockedTierCap = null;
  // Cumulative pocket-filler budget: each filler is <=1s of income, but
  // without a total cap the loop could buy hundreds of them.
  const pocketBudget = Math.min(Math.max(0, physics.cash || 0) * 0.01, Math.max(0, ctx.baseIncomePerSec || 0) * 10);
  let pocketSpent = 0;

  for (let step = 0; step < 2500; step++) {
    let bestAff = null;
    let bestAny = null;
    let cheapOpen = null;
    const openCands = [];
    let maxBoughtTier = 1;
    for (const r of cm) {
      if ((simLv[r.id] || 0) > 0 && r.tier > maxBoughtTier) maxBoughtTier = r.tier;
    }
    let openT = maxBoughtTier;
    while (openT < TIER_THRESHOLDS.length && boughtInTiers(openT) >= TIER_THRESHOLDS[openT]) openT++;
    if (lockedTierCap !== null && openT > lockedTierCap) openT = lockedTierCap;

    for (const r of cm) {
      const L = simLv[r.id] || 0;
      if (r.tier > openT || !okRes(r, L)) continue;
      const p = resPrice(r, L);
      if (!p) continue;
      const sc = marginalGain(r, L, ctx, p) / p;
      openCands.push({ r, L });
      if (sc > 0 && p <= remCash && (!bestAff || sc > bestAff.score)) bestAff = { r, L, price: p, score: sc };
      if (sc > 0 && (!bestAny || sc > bestAny.score)) bestAny = { r, L, price: p, score: sc };
      if (!cheapOpen || p < cheapOpen.price) cheapOpen = { r, L, price: p, score: sc };
    }
    let best = bestAff || bestAny;

    let isBridgeBuy = false;
    if (openT < TIER_THRESHOLDS.length && cheapOpen && remCash >= cheapOpen.price) {
      const miss = TIER_THRESHOLDS[openT] - boughtInTiers(openT);
      let bestNext = null;
      let minNextP = Infinity;
      const pList = [];

      for (const nr of cm) {
        const nL = simLv[nr.id] || 0;
        if (nr.tier !== openT + 1 || !okRes(nr, nL)) continue;
        const np = resPrice(nr, nL);
        if (!np) continue;
        const nsc = marginalGain(nr, nL, ctx, np) / np;
        if (nsc <= 0) continue;
        if (np < minNextP) minNextP = np;
        if (!bestNext || nsc > bestNext.score) bestNext = { price: np, score: nsc };
      }

      for (const oc of openCands) {
        for (let lv2 = oc.L, taken = 0; okRes(oc.r, lv2) && taken < miss; lv2++, taken++) {
          const lvP = resPrice(oc.r, lv2);
          if (lvP > 0) pList.push(lvP);
        }
      }
      pList.sort((a, b) => a - b);

      if (bestNext && pList.length >= miss) {
        let bCost = 0;
        for (let m = 0; m < miss; m++) bCost += pList[m];
        if ((!best || remCash < best.price || bestNext.score > best.score * 1.15) &&
          remCash >= bCost + bestNext.price &&
          bCost <= Math.max(remCash * 0.25, bestNext.price * 2)) {
          best = { r: cheapOpen.r, L: cheapOpen.L, price: cheapOpen.price, score: Math.max(cheapOpen.score, bestNext.score * 0.98) };
          isBridgeBuy = true;
          if (!bridgeInfo) bridgeInfo = { toTier: openT + 1, levels: 0, cost: 0 };
          bridgeInfo.levels++;
          bridgeInfo.cost += cheapOpen.price;
        }
      }
    }

    // Only allow <=1s baseIncomePerSec pocket-change filler when NO real sc>0 upgrade is affordable
    let isPocketBuy = false;
    if (!bestAff && !isBridgeBuy && ctx.baseIncomePerSec > 0 && cheapOpen && cheapOpen.price <= ctx.baseIncomePerSec && remCash >= cheapOpen.price
      && pocketSpent + cheapOpen.price <= pocketBudget) {
      best = { r: cheapOpen.r, L: cheapOpen.L, price: cheapOpen.price, score: 1e-30 };
      isPocketBuy = true;
    }

    if (!best) break;

    if (remCash >= best.price) {
      remCash -= best.price;
      totalSpent += best.price;
      if (isPocketBuy) pocketSpent += best.price;
      totalLevelsBought++;
      simLv[best.r.id] = best.L + 1;
      const stepNote = isBridgeBuy ? `גישור ל-T${openT + 1}` : (isPocketBuy ? 'זניח (<1 שנ׳)' : '');
      if (!buyById[best.r.id]) {
        buyById[best.r.id] = { r: best.r, from: lv[best.r.id] || 0, to: best.L + 1, count: 1, cost: best.price, firstScore: best.score, note: stepNote };
        buyOrder.push(buyById[best.r.id]);
      } else {
        buyById[best.r.id].to = best.L + 1;
        buyById[best.r.id].count++;
        buyById[best.r.id].cost += best.price;
        if (stepNote && !buyById[best.r.id].note) buyById[best.r.id].note = stepNote;
      }
    } else {
      if (lockedTierCap === null) lockedTierCap = openT;
      simLv[best.r.id] = best.L + 1;
      // Merge with any existing entry for the same research, not only the
      // last one: levels must be bought in order, so splitting one research
      // into 19->21 and 21->22 entries and sorting by ROI/wait would show
      // 21->22 first, which is impossible to buy before 19->21.
      const lastNext = nextOutOfBudget.find(e => e.r.id === best.r.id);
      if (lastNext) {
        lastNext.to = best.L + 1;
        lastNext.count++;
        lastNext.cost += best.price;
        const needed = Math.max(0, lastNext.cost - remCash);
        lastNext.activeWaitMins = physics.activeIncomePerSec > 0 ? needed / (physics.activeIncomePerSec * 60) : Infinity;
        lastNext.idleWaitMins = physics.idleIncomePerSec > 0 ? needed / (physics.idleIncomePerSec * 60) : Infinity;
      } else {
        if (nextOutOfBudget.length >= 5) break;
        const needed = Math.max(0, best.price - remCash);
        const activeWaitMins = physics.activeIncomePerSec > 0 ? needed / (physics.activeIncomePerSec * 60) : Infinity;
        const idleWaitMins = physics.idleIncomePerSec > 0 ? needed / (physics.idleIncomePerSec * 60) : Infinity;
        nextOutOfBudget.push({
          r: best.r, from: best.L, to: best.L + 1, count: 1, cost: best.price,
          score: best.score, activeWaitMins, idleWaitMins
        });
      }
    }
  }

  buyOrder.sort((a, b) => (a.r.tier !== b.r.tier ? a.r.tier - b.r.tier : b.firstScore - a.firstScore));

  return {
    labDiscountMult: labDisc,
    affordableList: buyOrder,
    nextList: nextOutOfBudget,
    totalLevelsBought,
    totalSpent,
    pocketSpent,
    pocketBudget,
    remCash,
    tierBridge: bridgeInfo
  };
}

export function planInfrastructure(physics) {
  const alerts = [];
  const vp = physics.vehPlan;
  if (physics.shipBottleneck) {
    let detail = 'הרכבים מלאים — שדרג רכבים (ל-Hover/Quantum) או מחקרי Shipping.';
    if (vp) {
      detail = `${vp.label} — יוריד עומס לכ-${Math.round(vp.projUtilPct)}%${vp.covered ? ' (מייתר מחקר Shipping כרגע)' : ''}.`;
    } else if (physics.unusedVehSlots > 0) {
      detail = `יש ${physics.unusedVehSlots} מקומות פנויים לרכבים — חסוך לרכב הבא או שדרג Shipping.`;
    } else if (!physics.hasHoverVeh) {
      detail = 'כל הסלוטים תפוסים במשאיות רגילות — שדרג משאיות ל-Hover Semi / Quantum Transporter, או חסוך למחקר Shipping/Fleet.';
    }
    alerts.push({
      level: 'alert',
      title: `צוואר בקבוק במשלוחים (${physics.rawShipUtilPct.toFixed(0)}%)`,
      detail
    });
  } else if (!physics.isFuelingShip && !physics.isFuelingTank && physics.unusedVehSlots > 0 && physics.rawShipUtilPct >= 75) {
    alerts.push({
      level: 'warn',
      title: `עומס משלוחים מתקרב (${physics.rawShipUtilPct.toFixed(0)}%)`,
      detail: vp
        ? `${vp.label} (${physics.unusedVehSlots} סלוטים פנויים, יוריד עומס לכ-${Math.round(vp.projUtilPct)}%).`
        : `יש ${physics.unusedVehSlots} סלוטים פנויים לרכבים — כדאי להוסיף רכב.`
    });
  }

  if (physics.emptyHabSlots > 0 && physics.cash > 500 && !physics.isVirt) {
    alerts.push({
      level: 'do',
      title: `בנה לול נוסף (${physics.emptyHabSlots} מקומות ריקים)`,
      detail: 'הגדלת מספר הלולים מכפילה את קצב הדגירה הפנימית (IHR).'
    });
  }

  if (physics.minsToFullHabs > physics.maxSiloMins && physics.habPct < 97 && physics.estPopNow > 1000 && physics.silosOwned < physics.maxPossibleSilos) {
    alerts.push({
      level: 'do',
      title: `בנה ממגורה נוספת (${physics.silosOwned}/${physics.maxPossibleSilos})`,
      detail: `הממגורות ייגמרו תוך ${Math.round(physics.maxSiloMins)} דק׳ (לפני מילוי הלולים).`
    });
  }

  return alerts;
}

export function planEpicAndGE(backup, researches, physics, events = {}, ctx = {}) {
  const g = backup.game || {};
  const elv = lvMap(g.epicResearch);
  const availGE = Math.max(0, Number(g.goldenEggsEarned || 0) - Number(g.goldenEggsSpent || 0));
  const peCount = Number(g.eggsOfProphecy || 0);
  const epicDisc = events.epicResearchDiscount || 0;
  const discMult = Math.fround(1 - epicDisc);

  const allEp = (researches || [])
    .filter(r => r.type === 'epic')
    .map(r => {
      const pr = getEpicPrices(r);
      return { ...r, prices: pr, levels: pr.length || r.levels };
    });
  let epicTotalGE = 0;
  let epicSpentGE = 0;
  let epicRemGE = 0;
  let epicDoneLevels = 0;
  let epicTotalLevels = 0;
  for (const r of allEp) {
    const L = Math.min(r.levels, elv[r.id] || 0);
    epicTotalLevels += r.levels;
    epicDoneLevels += L;
    for (let i = 0; i < r.levels; i++) {
      const baseP = Math.max(0, Number(r.prices[i] || 0));
      epicTotalGE += baseP;
      if (i < L) epicSpentGE += baseP;
      else epicRemGE += baseP;
    }
  }
  const ep = allEp.filter(r => (elv[r.id] || 0) < r.levels);

  const rows = ep.map(r => {
    const L = elv[r.id] || 0;
    const price = Math.max(1, Math.floor((r.prices[L] || 1) * discMult));
    let leftCost = 0;
    for (let i = L; i < r.levels; i++) leftCost += Math.max(1, Math.floor((r.prices[i] || 0) * discMult));
    const roi = getEpicWeight(r.id, peCount, L, ctx) / Math.max(1, price);
    return { r, L, price, leftCost, roi };
  }).sort((a, b) => b.roi - a.roi);

  const simLv = { ...elv };
  let remGE = availGE;
  const buyList = [];
  const buyMap = {};
  const steps = [];
  let totalSum = 0;
  let totalLevels = 0;
  let saveTarget = null;

  for (let step = 0; step < 500; step++) {
    let best = null;
    let bestAny = null;
    for (const r of ep) {
      const L = simLv[r.id] || 0;
      if (L >= r.levels) continue;
      const p = Math.max(1, Math.floor((r.prices[L] || 0) * discMult));
      if (!p) continue;
      const sc = getEpicWeight(r.id, peCount, L, ctx) / p;
      if (!bestAny || sc > bestAny.sc) bestAny = { r, L, p, sc };
      if (p <= remGE && (!best || sc > best.sc)) best = { r, L, p, sc };
    }
    if (!bestAny) break;
    if (bestAny.p > remGE) {
      const gap = bestAny.p - remGE;
      const near = remGE >= bestAny.p * 0.45 || gap <= 25000;
      const worth = remGE >= bestAny.p * 0.30 || gap <= 100000;
      const beatRatio = step === 0 ? (near ? 1.05 : 1.30) : 1.25;
      if (!best || (bestAny.sc > best.sc * beatRatio && (near || worth))) {
        saveTarget = { r: bestAny.r, L: bestAny.L, price: bestAny.p, missing: gap, pureHold: step === 0 };
        break;
      }
    }
    if (!best) break;
    remGE -= best.p;
    totalSum += best.p;
    totalLevels++;
    simLv[best.r.id] = best.L + 1;
    if (!buyMap[best.r.id]) {
      buyMap[best.r.id] = { r: best.r, from: best.L, to: best.L + 1, n: 1, sum: best.p };
      buyList.push(buyMap[best.r.id]);
    } else {
      buyMap[best.r.id].to = best.L + 1;
      buyMap[best.r.id].n++;
      buyMap[best.r.id].sum += best.p;
    }
    steps.push({ r: best.r, from: best.L, to: best.L + 1, price: best.p });
  }

  const needHyperloop = !g.hyperloopStation && (physics.shipBottleneck || physics.ebPercent >= 1e12);
  let geRecommendation;
  if (needHyperloop) {
    geRecommendation = availGE >= 50000
      ? { action: 'BUY_HYPERLOOP', title: 'קנה Hyperloop Station (50,000 GE)', detail: 'חובה לשחרור משלוחים לפני השקעה ב-Epic.' }
      : { action: 'SAVE_HYPERLOOP', title: `חסוך ל-Hyperloop Station (${fmtGap(50000 - availGE)} חסרות)`, detail: 'נדרש 50,000 GE לפתיחת רכבות Hyperloop.' };
  } else if (rows.length === 0) {
    geRecommendation = {
      action: events.craftingDiscount > 0 ? 'CRAFT_ON_SALE' : 'BUY_BOOSTS_ON_SALE',
      title: 'כל מחקרי ה-Epic הושלמו!',
      detail: events.craftingDiscount > 0 ? 'מבצע 30% Crafting פעיל — זמן לשדרוג ארטיפקטים.' : 'השקע GE בחבילות 5 בוסטים במבצע או שמור ל-30% Crafting.'
    };
  } else if (epicDisc > 0 && steps.length > 0) {
    geRecommendation = {
      action: 'BUY_EPIC_NOW',
      title: `מבצע -${Math.round(epicDisc * 100)}% Epic פעיל: קנה ${totalLevels} רמות`,
      detail: `עלות כוללת: ${totalSum.toLocaleString()} GE (יישארו ${remGE.toLocaleString()} GE).`
    };
  } else if (saveTarget && saveTarget.pureHold) {
    geRecommendation = {
      action: 'SAVE_FOR_EPIC',
      title: `חסוך ${saveTarget.missing.toLocaleString()} GE ל-${saveTarget.r.name}`,
      detail: `אל תקנה שדרוגים זולים כעת — ${saveTarget.r.name} עולה ${saveTarget.price.toLocaleString()} GE.`
    };
  } else {
    geRecommendation = {
      action: 'WAIT_FOR_EPIC_SALE',
      title: 'שמור GE למבצע -35% Epic (ימי ראשון פעם בשבועיים)',
      detail: steps.length
        ? `במבצע תוכל לקנות ${totalLevels} רמות (מוביל: ${buyList[0].r.name}).`
        : `היעד הבא: ${rows[0].r.name} (${rows[0].price.toLocaleString()} GE).`
    };
  }

  return {
    availGE,
    epicDiscountPct: Math.round(epicDisc * 100),
    epicTotalGE,
    epicSpentGE,
    epicRemGE,
    epicDoneLevels,
    epicTotalLevels,
    hasHyperloop: !!g.hyperloopStation,
    hyperloopCost: 50000,
    needHyperloop,
    geRecommendation,
    buyList,
    steps,
    totalLevels,
    totalSum,
    remGE,
    saveTarget,
    topPriority: rows.slice(0, 6)
  };
}

function fmtGap(n) {
  return Math.max(0, Math.round(n)).toLocaleString();
}

function _groupTrivialOps(ops, names, labels) {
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
    if (g.kind === 'new') parts.push(g.count > 1 ? labels.multiNew(g.count, toName) : labels.oneNew(toName));
    else {
      const fromName = names[g.from] || `?${g.from}`;
      parts.push(g.count > 1 ? labels.multiUp(g.count, fromName, toName) : labels.oneUp(fromName, toName));
    }
  }
  return `${parts.join(' + ')} (${fmt(totalCost)})`;
}

export function findTrivialInfraAlerts(farm, phys, backup, elv = {}, maxIncomeSec = 1) {
  const out = [];
  const cash = Number(phys?.cash || 0);
  // V2.126: match research trivial budget (1s egg-only income, max 1% of cash) so total stays truly negligible
  const incPerSec = Math.max(Number(phys?.eggActivePerSec || 0), Number(phys?.idleIncomePerSec || 0), 0);
  if (!farm || !phys || !isFinite(cash) || cash <= 0 || !isFinite(incPerSec) || incPerSec <= 0 || maxIncomeSec <= 0) return out;
  const budgetCap = Math.min(cash * 0.01, incPerSec * maxIncomeSec);
  const capLabel = `<${Math.round(maxIncomeSec)} שנ׳ הכנסה`;

  // 1) Habs (skip if already near full — urgent hab alert handles that)
  if ((phys.habPct || 0) < 78 && Array.isArray(farm.habs) && farm.habs.length) {
    const habDisc = (1 - 0.05 * Math.min(10, elv?.cheaper_contractors || 0)) * (phys?.habCostMods || 1);
    const isVirt = Boolean(phys?.isVirtue);
    const habUnitCost = (arr, tier) => {
      const owned = arr.filter(t => t === tier).length;
      return getHabCopyBasePrice(tier, owned, isVirt) * habDisc;
    };
    const simHabs = [...farm.habs];
    let rem = budgetCap;
    const ops = [];
    for (let step = 0; step < 4; step++) {
      const emptyIdx = simHabs.findIndex(t => t < 0 || t === 19);
      if (emptyIdx >= 0) {
        let bestT = -1, bestCost = 0;
        for (let t = 0; t < HAB_NAMES.length; t++) {
          const c = habUnitCost(simHabs, t);
          if (c <= rem) { bestT = t; bestCost = c; } else break;
        }
        if (bestT >= 0) {
          simHabs[emptyIdx] = bestT;
          rem -= bestCost;
          ops.push({ kind: 'new', from: -1, to: bestT, cost: bestCost });
          continue;
        }
        break;
      }
      let minIdx = -1, minT = HAB_NAMES.length - 1;
      for (let i = 0; i < simHabs.length; i++) {
        const t = simHabs[i];
        if (t >= 0 && t < HAB_NAMES.length - 1 && t < minT) { minT = t; minIdx = i; }
      }
      if (minIdx < 0) break;
      let bestT = -1, bestCost = 0;
      for (let t = minT + 1; t < HAB_NAMES.length; t++) {
        const c = habUnitCost(simHabs, t);
        if (c <= rem) { bestT = t; bestCost = c; } else break;
      }
      if (bestT > minT) {
        simHabs[minIdx] = bestT;
        rem -= bestCost;
        ops.push({ kind: 'up', from: minT, to: bestT, cost: bestCost });
        continue;
      }
      break;
    }
    if (ops.length > 0) {
      out.push({
        type: 'hab',
        trivial: true,
        title: `שדרוג לולים זניח (${capLabel})`,
        detail: `${_groupTrivialOps(ops, HAB_NAMES, {
          oneNew: to => `בנה לול ריק ל-${to}`,
          multiNew: (n, to) => `בנה ${n}× לולים ריקים ל-${to}`,
          oneUp: (from, to) => `שדרג מ-${from} ל-${to}`,
          multiUp: (n, from, to) => `שדרג ${n}× ${from} ל-${to}`
        })} — מונע גלישה ומעלה Farm Value`
      });
    }
  }

  // 2) Vehicles (skip if already near bottleneck — urgent shipping alert handles that)
  if (!phys.shipBottleneck && (phys.rawShipUtilPct || 0) < 85 && Array.isArray(farm.vehicles)) {
    const maxVehTier = backup?.game?.hyperloopStation ? (VEHICLE_NAMES.length - 1) : (VEHICLE_NAMES.length - 2);
    const vehDisc = (1 - 0.05 * Math.min(10, elv?.bust_unions || 0)) * (phys?.vehCostMods || 1);
    const isVirt = Boolean(phys?.isVirtue);
    const vehUnitCost = (arr, tier) => {
      const owned = arr.filter(v => v === tier).length;
      return getVehicleCopyBasePrice(tier, owned, isVirt) * vehDisc;
    };
    const simVehs = farm.vehicles.filter(v => v >= 0);
    let remSlots = Math.max(0, Number(phys?.unusedVehSlots || 0));
    let rem = budgetCap;
    const ops = [];
    for (let step = 0; step < 17; step++) {
      if (remSlots > 0) {
        let bestT = -1, bestCost = 0;
        for (let t = 0; t <= maxVehTier; t++) {
          const c = vehUnitCost(simVehs, t);
          if (c <= rem) { bestT = t; bestCost = c; } else break;
        }
        if (bestT >= 0) {
          simVehs.push(bestT);
          remSlots -= 1;
          rem -= bestCost;
          ops.push({ kind: 'new', from: -1, to: bestT, cost: bestCost });
          continue;
        }
        break;
      }
      let minIdx = -1, minV = maxVehTier;
      for (let i = 0; i < simVehs.length; i++) {
        const v = simVehs[i];
        if (v >= 0 && v < maxVehTier && v < minV) { minV = v; minIdx = i; }
      }
      if (minIdx < 0) break;
      let bestT = -1, bestCost = 0;
      for (let t = minV + 1; t <= maxVehTier; t++) {
        const c = vehUnitCost(simVehs, t);
        if (c <= rem) { bestT = t; bestCost = c; } else break;
      }
      if (bestT > minV) {
        simVehs[minIdx] = bestT;
        rem -= bestCost;
        ops.push({ kind: 'up', from: minV, to: bestT, cost: bestCost });
        continue;
      }
      break;
    }
    if (ops.length > 0) {
      out.push({
        type: 'veh',
        trivial: true,
        title: `שדרוג רכבים זניח (${capLabel})`,
        detail: `${_groupTrivialOps(ops, VEHICLE_NAMES, {
          oneNew: to => `קנה ${to} במקום פנוי`,
          multiNew: (n, to) => `קנה ${n}× ${to} במקומות פנויים`,
          oneUp: (from, to) => `שדרג מ-${from} ל-${to}`,
          multiUp: (n, from, to) => `שדרג ${n}× ${from} ל-${to}`
        })} — מונע צוואר בקבוק בהמשך`
      });
    }
  }

  return out;
}
