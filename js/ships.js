import { EGG_ORDER, EGG_NAMES, TANK_CAPACITIES, SHIP_NAMES, VIRTUE_KEYS, fmt } from './constants.js';

export const SHIP_ORDER = [
  'CHICKEN_ONE', 'CHICKEN_NINE', 'CHICKEN_HEAVY', 'BCR',
  'QUINTILLION_CHICKEN', 'CORVETTE', 'GALENGG', 'DEFIHENT',
  'VOYEGGER', 'HENERPRISE', 'ATREGGIES'
];

const SHIP_ALIASES = {
  MILLENIUM_CHICKEN: 'QUINTILLION_CHICKEN',
  CORELLIHEN_CORVETTE: 'CORVETTE',
  GALEGGTICA: 'GALENGG',
  CHICKFIANT: 'DEFIHENT',
  ATREGGIES_HENLINER: 'ATREGGIES'
};

function normShipKey(s) {
  if (typeof s === 'number' && s >= 0 && s < SHIP_ORDER.length) return SHIP_ORDER[s];
  const k = String(s || '').trim().toUpperCase();
  if (/^\d+$/.test(k)) {
    const n = Number(k);
    if (n >= 0 && n < SHIP_ORDER.length) return SHIP_ORDER[n];
  }
  return SHIP_ALIASES[k] || k || 'CHICKEN_ONE';
}

export const SHIP_META = {
  CHICKEN_ONE: { name: 'Chicken One', reqPrevLaunches: 0, reqSE: 1, fundCost: 7.2e9, shortSecs: 1200, stars: [10, 25], fuels: { SHORT: { ROCKET_FUEL: 2e6 }, STANDARD: { ROCKET_FUEL: 3e6 }, EXTENDED: { ROCKET_FUEL: 1e7 } } },
  CHICKEN_NINE: { name: 'Chicken Nine', reqPrevLaunches: 4, reqSE: 25000, fundCost: 1.3e14, shortSecs: 1800, stars: [10, 25], fuels: { SHORT: { ROCKET_FUEL: 1e7 }, STANDARD: { ROCKET_FUEL: 1.5e7 }, EXTENDED: { ROCKET_FUEL: 2.5e7 } } },
  CHICKEN_HEAVY: { name: 'Chicken Heavy', reqPrevLaunches: 6, reqSE: 25000, fundCost: 2.1e18, shortSecs: 2700, stars: [10, 25, 50, 85], fuels: { SHORT: { ROCKET_FUEL: 1e8 }, STANDARD: { ROCKET_FUEL: 2.5e8 }, EXTENDED: { ROCKET_FUEL: 5e8 } } },
  BCR: { name: 'BCR', reqPrevLaunches: 12, reqSE: 250000, fundCost: 3.2e22, shortSecs: 5400, stars: [10, 30, 60, 105], fuels: { SHORT: { ROCKET_FUEL: 2.5e8, FUSION: 5e7 }, STANDARD: { ROCKET_FUEL: 4e8, FUSION: 7.5e7 }, EXTENDED: { SUPERFOOD: 5e6, ROCKET_FUEL: 3e8, FUSION: 1e8 } } },
  QUINTILLION_CHICKEN: { name: 'Quintillion Chicken', reqPrevLaunches: 15, reqSE: 2.5e6, fundCost: 3.9e24, shortSecs: 10800, stars: [10, 30, 60, 105, 165], fuels: { SHORT: { FUSION: 5e9, GRAVITON: 1e9 }, STANDARD: { FUSION: 1e10, GRAVITON: 2e9 }, EXTENDED: { FUSION: 2e10, GRAVITON: 5e9 } } },
  CORVETTE: { name: 'Cornish-Hen Corvette', reqPrevLaunches: 18, reqSE: 5e7, fundCost: 3.6e26, shortSecs: 14400, stars: [10, 30, 65, 115, 180], fuels: { SHORT: { FUSION: 1.5e10, GRAVITON: 2e9 }, STANDARD: { FUSION: 3e10, GRAVITON: 5e9 }, EXTENDED: { FUSION: 5e10, GRAVITON: 1e10 } } },
  GALENGG: { name: 'Galeggtica', reqPrevLaunches: 21, reqSE: 1e9, fundCost: 3.2e28, shortSecs: 21600, stars: [10, 30, 65, 115, 185, 275], fuels: { SHORT: { FUSION: 5e10, GRAVITON: 1e10 }, STANDARD: { FUSION: 1e11, GRAVITON: 2.5e10 }, EXTENDED: { FUSION: 2.5e11, GRAVITON: 5e10 } } },
  DEFIHENT: { name: 'Defihent', reqPrevLaunches: 24, reqSE: 2.5e10, fundCost: 2.4e30, shortSecs: 28800, stars: [10, 30, 65, 120, 195, 290], fuels: { SHORT: { DILITHIUM: 2e11, ANTIMATTER: 5e10 }, STANDARD: { DILITHIUM: 2.5e11, ANTIMATTER: 1.5e11 }, EXTENDED: { TACHYON: 2.5e10, DILITHIUM: 2.5e11, ANTIMATTER: 2.5e11 } } },
  VOYEGGER: { name: 'Voyegger', reqPrevLaunches: 27, reqSE: 5e11, fundCost: 1.5e32, shortSecs: 43200, stars: [10, 30, 65, 120, 195, 295, 420], fuels: { SHORT: { DILITHIUM: 1e12, ANTIMATTER: 1e12 }, STANDARD: { DILITHIUM: 1.5e12, ANTIMATTER: 1.5e12 }, EXTENDED: { TACHYON: 1e11, DILITHIUM: 2e12, ANTIMATTER: 2e12 } } },
  HENERPRISE: { name: 'Henerprise', reqPrevLaunches: 30, reqSE: 1e13, fundCost: 8.6e33, shortSecs: 86400, stars: [10, 25, 50, 90, 145, 220, 320, 450], fuels: { SHORT: { DILITHIUM: 2e12, ANTIMATTER: 2e12 }, STANDARD: { DILITHIUM: 3e12, ANTIMATTER: 3e12 }, EXTENDED: { TACHYON: 1e12, DILITHIUM: 3e12, ANTIMATTER: 3e12, DARK_MATTER: 3e12 } } },
  ATREGGIES: { name: 'Atreggies Henliner', reqPrevLaunches: 40, reqSE: 1e14, fundCost: 4.2e35, shortSecs: 172800, stars: [20, 50, 100, 175, 285, 460, 760, 1420], fuels: { SHORT: { TACHYON: 4e11, DILITHIUM: 1.2e12, ANTIMATTER: 1.2e12, DARK_MATTER: 1.2e12 }, STANDARD: { TACHYON: 1e12, DILITHIUM: 3e12, ANTIMATTER: 3e12, DARK_MATTER: 3e12 }, EXTENDED: { TACHYON: 2e12, DILITHIUM: 6e12, ANTIMATTER: 6e12, DARK_MATTER: 6e12 } } }
};

export function getTankStorage(backup, isVirt = false) {
  const art = backup?.artifacts || {};
  const adb = backup?.artifactsDb || {};
  const virt = backup?.virtue || {};
  const vafx = virt.afx || {};
  const srcs = isVirt
    ? [{ k: 'virtue.afx', o: vafx }, { k: 'virtue', o: virt }, { k: 'artifacts', o: art }, { k: 'artifactsDb', o: adb }]
    : [{ k: 'artifacts', o: art }, { k: 'artifactsDb', o: adb }];

  let fuels = [], src = 'none', lvl = 0, lims = [], fuelOn = false, hasFuelOn = false, lastShip = null;
  for (const s of srcs) {
    if (Array.isArray(s.o.tankFuels) && s.o.tankFuels.some(v => Number(v) > 0)) {
      fuels = s.o.tankFuels;
      src = s.k;
      break;
    }
  }
  for (const s of srcs) {
    if (!fuels.length && Array.isArray(s.o.tankFuels) && s.o.tankFuels.length) {
      fuels = s.o.tankFuels;
      if (src === 'none') src = s.k;
    }
    if (!lvl && Number(s.o.tankLevel) > 0) lvl = Number(s.o.tankLevel) || 0;
    if (!lims.length && Array.isArray(s.o.tankLimits) && s.o.tankLimits.length) lims = s.o.tankLimits;
    if (!hasFuelOn && typeof s.o.fuelingEnabled === 'boolean') { fuelOn = s.o.fuelingEnabled; hasFuelOn = true; }
    if (!lastShip && s.o.lastFueledShip) lastShip = s.o.lastFueledShip;
  }
  return { tankFuels: fuels, tankLevel: lvl, tankLimits: lims, fuelingEnabled: fuelOn, lastFueledShip: lastShip, source: src };
}

export function analyzeShipsAndFuel(backup, homeFarm, physics, events = {}, opts = {}) {
  const g = backup.game || {};
  const curSE = Number(g.soulEggsD || g.soulEggs || 0);
  const permitTier = g.permitLevel >= 1 ? 3 : 1;
  const curEgg = homeFarm?.eggType || 'EDIBLE';
  const isVirt = VIRTUE_KEYS.includes(curEgg);
  const db = isVirt ? (backup?.virtue?.afx || {}) : (backup?.artifactsDb || {});
  const ts = getTankStorage(backup, isVirt);

  const launchpadUnlocked = curSE >= 10000 || (db.missionInfos?.length > 0) || (db.missionArchive?.length > 0) || isVirt;
  const tank = (ts.tankFuels || []).map(Number);
  const tankTotal = tank.reduce((s, x) => s + (x || 0), 0);
  const hasFuelTank = curSE >= 100000 || tankTotal > 0 || ts.tankLevel > 0 || isVirt;
  const tankCapacity = hasFuelTank ? (TANK_CAPACITIES[Math.min(ts.tankLevel, TANK_CAPACITIES.length - 1)] || 2e9) : 0;
  const tankFreeSpace = hasFuelTank ? Math.max(0, tankCapacity - tankTotal) : 0;

  // Mission history & XP
  const launchCounts = {}, shipXP = {}, maxSeenLevel = {};
  let seenMaxIdx = 0;

  const isLaunched = m => !!(m && m.status && m.status !== 0 && m.status !== 1 && m.status !== 'FUELING' && m.status !== 'PREPARE_TO_LAUNCH' && m.status !== 'DRAFT');
  const mInfos = db.missionInfos?.length ? db.missionInfos : (backup?.artifacts?.missionInfos || []);
  const mArchive = db.missionArchive?.length ? db.missionArchive : (backup?.artifacts?.missionArchive || []);
  const recordShip = (s, countToHist, dur, lvl) => {
    const sk = normShipKey(s);
    const idx = SHIP_ORDER.indexOf(sk);
    if (idx > seenMaxIdx) seenMaxIdx = idx;
    if (Number(lvl) > 0) maxSeenLevel[sk] = Math.max(maxSeenLevel[sk] || 0, Number(lvl));
    if (countToHist) {
      launchCounts[sk] = (launchCounts[sk] || 0) + 1;
      const xpAdd = (dur === 'EPIC' || dur === 'EXTENDED' || dur === 2) ? 1.8 : ((dur === 'LONG' || dur === 'STANDARD' || dur === 1) ? 1.4 : ((dur === 'TUTORIAL' || dur === 3) ? 0 : 1.0));
      shipXP[sk] = (shipXP[sk] || 0) + xpAdd;
    }
  };

  for (const m of mInfos) recordShip(m.ship, isLaunched(m), m.durationType, m.level);
  for (const m of mArchive) recordShip(m.ship, true, m.durationType, m.level);
  if (ts.lastFueledShip) recordShip(ts.lastFueledShip, false);

  let unlockedIdx = seenMaxIdx;
  while (unlockedIdx < SHIP_ORDER.length - 1) {
    const nextKey = SHIP_ORDER[unlockedIdx + 1];
    const nextM = SHIP_META[nextKey];
    const prevCount = launchCounts[SHIP_ORDER[unlockedIdx]] || 0;
    if (prevCount >= nextM.reqPrevLaunches && curSE >= nextM.reqSE) unlockedIdx++;
    else break;
  }
  if (isVirt && unlockedIdx > 9) unlockedIdx = 9;

  // Effective target ship (respecting tank/permit limits when auto)
  let effectiveIdx = unlockedIdx;
  let cappedReason = '';
  while (effectiveIdx > 0) {
    const sKey = SHIP_ORDER[effectiveIdx];
    const sFuels = Object.keys(SHIP_META[sKey].fuels.SHORT || {});
    if (!hasFuelTank && sFuels.length > 1) {
      cappedReason = `${SHIP_META[sKey].name} דורשת ${sFuels.length} סוגי דלק (מיכל הדלק נפתח ב-100K SE)`;
      effectiveIdx--;
      continue;
    }
    if (permitTier === 1 && effectiveIdx >= 6) {
      cappedReason = `${SHIP_META[sKey].name} דורשת יותר מ-2B דלק במיכל (מגבלת מיכל ללא Pro Permit)`;
      effectiveIdx--;
      continue;
    }
    break;
  }

  const sel = opts.shipTarget || 'auto';
  const isAuto = sel === 'auto';
  const target = !isAuto ? sel : SHIP_ORDER[effectiveIdx];
  const tIdx = SHIP_ORDER.indexOf(target);
  const tMeta = SHIP_META[target] || SHIP_META.CHICKEN_ONE;
  const isTargetUnlocked = tIdx <= unlockedIdx;

  // Duration selection: Short to unlock next ships fast; Extended for Henerprise/Atreggies or final launch of 2x Capacity event
  const has2xCap = (events.missionCapacityMultiplier || 1) > 1;
  const capEndMs = Number(events?.endTimes?.missionCapacity || 0);
  const capRemSec = (has2xCap && capEndMs > 0) ? Math.max(0, (capEndMs - Date.now()) / 1000) : null;
  const targetFtlLv = Math.min(60, Number((g.epicResearch || []).find(e => e.id === 'afx_mission_time')?.level || 0));
  const targetFtlEarly = tIdx >= SHIP_ORDER.indexOf('QUINTILLION_CHICKEN') ? Math.max(0.4, 1 - 0.01 * targetFtlLv) : 1;
  const targetShortSec = Math.round((tMeta.shortSecs || 0) * targetFtlEarly);
  const isFinal2xCapLaunch = !!(has2xCap && capRemSec !== null && capRemSec > 0 && targetShortSec > 0 && capRemSec < targetShortSec);
  const preferExtended = isFinal2xCapLaunch || target === 'ATREGGIES' || (!isAuto && target === 'HENERPRISE') || (target === 'HENERPRISE' && (curSE < 5e13 || has2xCap)) || (has2xCap && tIdx >= unlockedIdx && tIdx >= 7);
  // Standard heuristic: once launches are no longer needed to unlock the next
  // ship (or there is none), Standard's better loot/XP per launch beats Short.
  const nextUnlockKey = unlockedIdx + 1 < SHIP_ORDER.length ? SHIP_ORDER[unlockedIdx + 1] : null;
  const launchesNeededForNext = nextUnlockKey
    ? Math.max(0, SHIP_META[nextUnlockKey].reqPrevLaunches - (launchCounts[SHIP_ORDER[unlockedIdx]] || 0))
    : 0;
  const preferStandard = !preferExtended && !has2xCap && tIdx >= unlockedIdx && launchesNeededForNext === 0;
  const durKey = preferExtended ? 'EXTENDED' : (preferStandard ? 'STANDARD' : 'SHORT');
  const missionDur = has2xCap
    ? (isFinal2xCapLaunch ? 'Extended (שיגור אחרון ב-2x!)' : (preferExtended ? 'Extended (2x קיבולת!)' : 'Short (2x קיבולת!)'))
    : (preferExtended ? 'Extended' : (preferStandard ? 'Standard' : 'Short'));

  // Stars & XP
  const stArr = tMeta.stars || [10, 25];
  const curXP = Number((shipXP[target] || 0).toFixed(1));
  let curStars = stArr.filter(th => curXP >= th).length;
  curStars = Math.min(stArr.length, Math.max(curStars, maxSeenLevel[target] || 0));
  const nextStarXP = curStars < stArr.length ? stArr[curStars] : stArr[stArr.length - 1];
  const xpPerLaunch = preferExtended ? 1.8 : (preferStandard ? 1.4 : 1.0);
  const remStarLaunches = nextStarXP > curXP ? Math.ceil((nextStarXP - curXP) / xpPerLaunch) : 0;

  // Next unlock
  const nextShip = unlockedIdx + 1 < SHIP_ORDER.length ? SHIP_ORDER[unlockedIdx + 1] : null;
  const nextMeta = nextShip ? SHIP_META[nextShip] : null;
  const curShipKey = SHIP_ORDER[unlockedIdx];
  const curShipLaunches = launchCounts[curShipKey] || 0;
  const missingLaunches = nextMeta ? Math.max(0, nextMeta.reqPrevLaunches - curShipLaunches) : 0;
  const missingSE = nextMeta ? Math.max(0, nextMeta.reqSE - curSE) : 0;
  const ftlLv = Math.min(60, Number((g.epicResearch || []).find(e => e.id === 'afx_mission_time')?.level || 0));
  const FTL_START_IDX = SHIP_ORDER.indexOf('QUINTILLION_CHICKEN');
  const curShipIdx = SHIP_ORDER.indexOf(curShipKey);
  const isFtlShip = FTL_START_IDX >= 0 && curShipIdx >= FTL_START_IDX;
  const ftlMult = isFtlShip ? Math.max(0.4, 1 - 0.01 * ftlLv) : 1;
  const effShortSec = Math.round((SHIP_META[curShipKey]?.shortSecs || 0) * ftlMult);
  const estUnlockSec = missingLaunches * effShortSec;

  // Fuel breakdown for target ship
  const costMap = tMeta.fuels[durKey] || {};
  const reqFuels = Object.keys(costMap);
  const fuelBreakdown = reqFuels.map(f => {
    const idx = EGG_ORDER.indexOf(f);
    const stored = hasFuelTank && idx >= 0 ? (tank[idx] || 0) : 0;
    const reqAmt = costMap[f] || 1e6;
    return {
      egg: f,
      name: EGG_NAMES[f] || f,
      stored,
      reqAmt,
      missingAmt: Math.max(0, reqAmt - stored),
      launches: reqAmt > 0 ? Math.floor(stored / reqAmt) : 0,
      onEgg: curEgg === f
    };
  });

  const minLaunchesInTank = hasFuelTank && fuelBreakdown.length
    ? Math.min(...fuelBreakdown.map(fb => fb.launches))
    : 0;
  const bottleneckFuel = hasFuelTank && fuelBreakdown.length
    ? [...fuelBreakdown].sort((a, b) => a.launches - b.launches)[0]
    : null;
  const totalMissingFuel = fuelBreakdown.reduce((s, fb) => s + fb.missingAmt, 0);
  const tankBlockedFull = hasFuelTank && totalMissingFuel > 0 && tankFreeSpace < totalMissingFuel;

  // Optimal Tank Split (Equal Load vs Sit on highest fuel egg)
  const oneLaunchFuel = reqFuels.reduce((s, f) => s + (costMap[f] || 0), 0);
  const reqStoredSum = fuelBreakdown.reduce((s, fb) => s + fb.stored, 0);
  const unrelatedFuel = hasFuelTank ? Math.max(0, tankTotal - reqStoredSum) : 0;
  const effCap = Math.max(0, tankCapacity - unrelatedFuel);
  const maxEqualLaunches = hasFuelTank && oneLaunchFuel > 0 ? Math.floor(effCap / oneLaunchFuel) : 0;

  const tankSplits = fuelBreakdown.map(fb => {
    const ideal = fb.reqAmt * maxEqualLaunches;
    return { egg: fb.egg, name: fb.name, ideal, toAdd: Math.max(0, ideal - fb.stored), excess: Math.max(0, fb.stored - ideal) };
  });

  // Next ship fuel overlap analysis
  let nextFuelAdvice = null;
  if (nextShip && nextMeta) {
    const nDur = (nextShip === 'ATREGGIES' || nextShip === 'HENERPRISE') ? 'EXTENDED' : 'SHORT';
    const nMap = nextMeta.fuels[nDur] || {};
    const nEggs = Object.keys(nMap).map(eg => ({
      egg: eg,
      name: EGG_NAMES[eg] || eg,
      amt: nMap[eg],
      shared: !!costMap[eg]
    }));
    const shared = nEggs.filter(x => x.shared).map(x => `${x.name} (${x.amt})`);
    const hasOverlap = shared.length > 0;
    const onlyNeedsSE = missingLaunches === 0 && missingSE > 0;
    let verdict;
    if (onlyNeedsSE && hasOverlap) {
      verdict = `שיגורי ${SHIP_META[curShipKey].name} הושלמו (${curShipLaunches}/${nextMeta.reqPrevLaunches}) וחסרים רק ${missingSE.toLocaleString()} SE לפתיחת ${nextMeta.name}. יש חפיפה בדלק (${shared.map(s => s.split(' ')[0]).join(', ')}), אז כדאי לשמור את המיכל ולשגר רק אם לא מבזבזים דלק משותף.`;
    } else if (onlyNeedsSE && !hasOverlap) {
      verdict = `שיגורי ${SHIP_META[curShipKey].name} הושלמו וחסרים SE לפתיחת ${nextMeta.name}. אין חפיפת דלק — אפשר להמשיך לשגר ${tMeta.name} לכוכבים/ארטיפקטים.`;
    } else {
      verdict = `שגר ${tMeta.name} (${missionDur}) לקידום פתיחת ${nextMeta.name} (${missingLaunches} שיגורים נותרו).`;
    }
    nextFuelAdvice = { nextShipName: nextMeta.name, nDur, nEggs, hasOverlap, verdict };
  }

  // Active missions
  const now = Date.now() / 1000;
  const activeMissions = [];
  let fuelingPadMission = null;
  let readyCount = 0;
  let busyCount = 0;
  for (const m of mInfos) {
    const s = m.status;
    const end = (m.startTimeDerived || 0) + (m.durationSeconds || 0);
    const leftSec = Math.max(0, end - now);
    let statusText = '';
    if (s === 'RETURNED' || s === 'ANALYZING') {
      readyCount++; busyCount++; statusText = 'חזרה — מוכנה לאיסוף!';
    } else if (s === 'EXPLORING') {
      busyCount++;
      if (leftSec <= 0) { readyCount++; statusText = 'חזרה — מוכנה לאיסוף!'; }
      else {
        const h = Math.floor(leftSec / 3600), min = Math.floor((leftSec % 3600) / 60);
        statusText = `באוויר (עוד ${h} ש׳ ו-${min} דק׳)`;
      }
    } else if (!s || s === 0 || s === 'FUELING' || s === 1 || s === 'DRAFT' || s === 'PREPARE_TO_LAUNCH') {
      if (!fuelingPadMission && (s === 'FUELING' || s === 0 || s === 1 || s === 'DRAFT' || !s)) fuelingPadMission = m;
      busyCount++; statusText = s === 'PREPARE_TO_LAUNCH' ? 'מוכנה לשיגור' : 'בתדלוק';
    } else continue;

    const dLbl = (m.durationType === 'EPIC' || m.durationType === 'EXTENDED' || m.durationType === 2) ? 'Extended'
      : ((m.durationType === 'LONG' || m.durationType === 'STANDARD' || m.durationType === 1) ? 'Standard' : 'Short');
    const nk = normShipKey(m.ship);
    activeMissions.push({ ship: SHIP_META[nk]?.name || SHIP_NAMES[nk] || SHIP_NAMES[m.ship] || m.ship, duration: dLbl, statusText, leftSec, endSec: end });
  }

  const shipSlots = 3;
  const freeSlots = Math.max(0, shipSlots - busyCount);
  const canAffordFund = physics.cash >= tMeta.fundCost;
  const curEggIdx = EGG_ORDER.indexOf(curEgg);
  const missingBelow = fuelBreakdown.filter(fb => fb.missingAmt > 0 && curEggIdx >= 0 && EGG_ORDER.indexOf(fb.egg) < curEggIdx);
  const missingFuels = fuelBreakdown.filter(fb => fb.missingAmt > 0);
  const missingCurEggAmt = missingFuels.filter(fb => fb.onEgg).reduce((s, fb) => s + fb.missingAmt, 0);
  const layPerMinForFuel = Math.max(0, Number(physics?.layRatePerMin || 0));
  const fuelFillMins = missingCurEggAmt > 0
    ? (layPerMinForFuel > 0 ? missingCurEggAmt / layPerMinForFuel : Infinity)
    : 0;
  // Missing fuel must fit in the tank (or go straight to a free launch pad),
  // and be fillable in a reasonable time, to count as "can fuel now".
  const tankSpaceOk = !hasFuelTank || missingCurEggAmt <= tankFreeSpace || freeSlots > 0;
  const canFuelNow = missingFuels.every(fb => fb.onEgg) && tankSpaceOk && fuelFillMins <= 60;
  const fuelReadyNow = hasFuelTank ? minLaunchesInTank >= 1 : missingFuels.length === 0;

  const holdShipForSE = isAuto && !!nextShip && missingLaunches === 0 && missingSE > 0 && unlockedIdx < 9 && !((events.missionCapacityMultiplier || 1) > 1);

  // Check if a lower ship can launch right now from existing tank fuel without touching shared fuels of nextShip
  let safeFallbackShip = null;
  if (!canFuelNow && hasFuelTank && freeSlots > 0) {
    const nextFuels = nextMeta ? Object.keys(nextMeta.fuels[(nextShip === 'ATREGGIES' || nextShip === 'HENERPRISE') ? 'EXTENDED' : 'SHORT'] || {}) : [];
    for (let fi = tIdx - 1; fi >= 0; fi--) {
      const fk = SHIP_ORDER[fi];
      const fm = SHIP_META[fk];
      const fMap = fm.fuels.SHORT || {};
      const fKeys = Object.keys(fMap);
      if (fKeys.some(k => nextFuels.includes(k))) continue; // don't burn next ship's fuel!
      const launches = Math.min(...fKeys.map(k => Math.floor((tank[EGG_ORDER.indexOf(k)] || 0) / (fMap[k] || 1))));
      if (launches > 0 && physics.cash >= fm.fundCost) {
        safeFallbackShip = { ship: fk, name: fm.name, launches, fundCost: fm.fundCost, fuels: fKeys.map(k => EGG_NAMES[k] || k).join(', ') };
        break;
      }
    }
  }

  const canLaunchNow = launchpadUnlocked && isTargetUnlocked && fuelReadyNow && canAffordFund && freeSlots > 0;
  let recommendedAction;
  if (!launchpadUnlocked) {
    recommendedAction = { type: 'LOCKED', ship: null, title: 'כן השיגור נעול (נדרש 10,000 SE)', detail: 'המשך לצבור Soul Eggs.' };
  } else if (holdShipForSE && safeFallbackShip) {
    recommendedAction = {
      type: 'LAUNCH_SAFE_FALLBACK',
      ship: safeFallbackShip.ship,
      shipName: safeFallbackShip.name,
      duration: 'Short',
      launches: safeFallbackShip.launches,
      title: `שגר עכשיו: ${safeFallbackShip.name} (Short) — ${safeFallbackShip.launches} שיגורים זמינים במיכל`,
      detail: `לא צריך Prestige לתדלוק ${tMeta.name} — המשך לצבור ${nextMeta ? (nextMeta.reqSE - curSE).toLocaleString() : ''} SE לפתיחת ${nextMeta?.name || ''}, ובינתיים נצל את הדלק הפנוי (${safeFallbackShip.fuels}) בלי לגעת ב-Fusion.`
    };
  } else if (holdShipForSE) {
    recommendedAction = {
      type: 'HOLD_FOR_SE',
      ship: null,
      title: `המתן עם שיגורים — התמקד ב-${missingSE.toLocaleString()} SE לפתיחת ${nextMeta?.name || ''}`,
      detail: 'השיגורים לפתיחת הספינה הבאה כבר הושלמו, ולא כדאי לבזבז דלק או Prestige על הספינה הישנה.'
    };
  } else if (canLaunchNow) {
    recommendedAction = {
      type: 'LAUNCH_BEST',
      ship: target,
      shipName: tMeta.name,
      duration: missionDur,
      launches: minLaunchesInTank,
      title: `שגר עכשיו: ${tMeta.name} (${missionDur})`,
      detail: `דלק זמין במיכל ל-${minLaunchesInTank || 1} שיגורים.`
    };
  } else {
    const needEggs = fuelBreakdown.filter(fb => fb.missingAmt > 0).map(fb => `${fb.name} (${fmt(fb.missingAmt)})`).join(' + ');
    const isTankFullWrong = hasFuelTank && tankFreeSpace < 1e6 && fuelBreakdown.some(fb => fb.missingAmt > 0 && !fb.onEgg);
    recommendedAction = {
      type: 'REFUEL',
      ship: target,
      shipName: tMeta.name,
      duration: missionDur,
      launches: 0,
      title: isTankFullWrong
        ? `רוקן דלק מיותר מהמיכל לתדלוק ${tMeta.name}`
        : `תדלק את ${tMeta.name} (${missionDur})`,
      detail: needEggs ? `חסר לשיגור: ${needEggs}.` : 'חסר דלק במיכל או מזומן לשיגור.'
    };
  }

  // Tank Fill Plan: what eggs to load into the tank now / after Prestige
  let tankFillPlan = null;
  if (hasFuelTank) {
    const prepNext = (holdShipForSE || (nextShip && missingLaunches <= 3)) && nextMeta;
    const planShipKey = prepNext ? nextShip : target;
    const planMeta = SHIP_META[planShipKey] || tMeta;
    const planDur = prepNext ? ((planShipKey === 'ATREGGIES' || planShipKey === 'HENERPRISE') ? 'EXTENDED' : 'SHORT') : durKey;
    const planFuels = planMeta.fuels[planDur] || {};
    const pKeys = Object.keys(planFuels);
    const pOne = pKeys.reduce((s, k) => s + (planFuels[k] || 0), 0);
    const pMaxEq = pOne > 0 ? Math.floor(tankCapacity / pOne) : 0;

    if (pMaxEq >= 1) {
      const targets = pKeys.map(k => {
        const stored = tank[EGG_ORDER.indexOf(k)] || 0;
        const ideal = planFuels[k] * pMaxEq;
        return { egg: k, name: EGG_NAMES[k] || k, stored, ideal, toAdd: Math.max(0, ideal - stored) };
      });
      tankFillPlan = {
        forShip: planMeta.name,
        isNextShipPrep: !!prepNext,
        mode: 'EQUAL_LOAD',
        summary: `הכנת מיכל ל-${pMaxEq} שיגורי ${planMeta.name} (Equal Load)`,
        targets
      };
    } else if (pKeys.length >= 2) {
      // Tank smaller than 1 full launch -> sit on any egg exceeding tankCapacity (e.g. 5B Fusion > 2B tank), else highest egg
      const sorted = [...pKeys].sort((a, b) => EGG_ORDER.indexOf(b) - EGG_ORDER.indexOf(a));
      const overCap = pKeys.find(k => (planFuels[k] || 0) > tankCapacity);
      const sitEgg = overCap || sorted[0];
      const tankEggs = sorted.filter(k => k !== sitEgg);
      const perEggCap = Math.floor(tankCapacity / tankEggs.length);
      const targets = tankEggs.map(k => {
        const stored = tank[EGG_ORDER.indexOf(k)] || 0;
        return { egg: k, name: EGG_NAMES[k] || k, stored, ideal: perEggCap, toAdd: Math.max(0, perEggCap - stored) };
      });
      const tankOnlyLaunches = tankEggs.length
        ? Math.min(...tankEggs.map(k => Math.floor((tank[EGG_ORDER.indexOf(k)] || 0) / (planFuels[k] || 1))))
        : 0;
      tankFillPlan = {
        forShip: planMeta.name,
        isNextShipPrep: !!prepNext,
        mode: 'SIT_ON_HIGHEST',
        sitEgg,
        sitEggName: EGG_NAMES[sitEgg] || sitEgg,
        tankOnlyLaunches,
        summary: `הכנת מיכל ל-${planMeta.name}: מלא את המיכל ב-${tankEggs.map(k => EGG_NAMES[k] || k).join(' + ')} ושב על ביצת ${EGG_NAMES[sitEgg] || sitEgg}`,
        targets
      };
    }
  }

  if (recommendedAction.type === 'REFUEL' && tankFillPlan) {
    const tankPlanDone = tankFillPlan.targets?.length > 0 && tankFillPlan.targets.every(t => t.toAdd <= 1e6);
    const sitEggKey = tankFillPlan.sitEgg;
    const sitNeedAmt = costMap[sitEggKey] || 0;
    const padFuelMap = {};
    for (const f of (fuelingPadMission?.fuel || [])) {
      if (f?.egg) padFuelMap[f.egg] = Number(f.amount || 0);
    }
    const padHasSitEggFull = !!(fuelingPadMission && sitNeedAmt > 0 && (padFuelMap[sitEggKey] || 0) >= sitNeedAmt * 0.98);
    const needPreFuelSitOnPad = curEgg === sitEggKey && (tankFillPlan.tankOnlyLaunches || 0) === 0 && !padHasSitEggFull && !holdShipForSE && freeSlots > 0;
    tankFillPlan.padHasSitEggFull = padHasSitEggFull;
    tankFillPlan.needPreFuelSitOnPad = needPreFuelSitOnPad;

    const hasPartialSitLaunches = curEgg === sitEggKey && (tankFillPlan.tankOnlyLaunches || 0) >= 1;
    if (needPreFuelSitOnPad && tankFillPlan.sitEggName) {
      recommendedAction.title = `לפני קפיצה למעלה: תדלק ${fmt(sitNeedAmt)} ${tankFillPlan.sitEggName} על כן השיגור`;
      const tankCapTxt = tankCapacity > 0 ? ` (ישירות לספינה — לא למיכל של ${fmt(tankCapacity)})` : '';
      const preloadTip = (freeSlots >= 2 && tankCapacity > 0 && sitNeedAmt > tankCapacity)
        ? ` | טריק מיכל: לפני המעבר מלא גם את המיכל ב-${fmt(tankCapacity)} ${tankFillPlan.sitEggName} — אחרי השיגור למעלה רוקן אותו לספינה #2 + מלא בה ${tankFillPlan.targets.map(t => t.name).join(' + ')} מייצור, ורק אז מלא את המיכל ב-${tankFillPlan.targets.map(t => t.name).join(' + ')}.`
        : '';
      recommendedAction.detail = `התחל ספינת ${tMeta.name} על כן השיגור ומלא בה ${fmt(sitNeedAmt)} ${tankFillPlan.sitEggName}${tankCapTxt} — ואז עלה ל-${tankFillPlan.targets.map(t => t.name).join(' + ')}, השלם את הדלק, שגר ומלא את המיכל (עד ${fmt(tankCapacity)})!${preloadTip}`;
    } else if ((tankPlanDone || hasPartialSitLaunches) && tankFillPlan.sitEggName) {
      recommendedAction.tankReady = true;
      const sitIdx = EGG_ORDER.indexOf(tankFillPlan.sitEgg);
      const storedNames = tankFillPlan.targets.map(t => t.name).join(' + ');
      if (curEgg === tankFillPlan.sitEgg) {
        recommendedAction.title = `המיכל מוכן ל-${tMeta.name} (אתה כבר על ${tankFillPlan.sitEggName})`;
        recommendedAction.detail = `המיכל מלא ב-${storedNames} — צבור מזומן/פנה סלוט ושגר מכאן.`;
      } else if (curEggIdx >= 0 && sitIdx >= 0 && curEggIdx < sitIdx) {
        recommendedAction.title = `המיכל מוכן! עלה לביצת ${tankFillPlan.sitEggName} לשיגור ${tMeta.name}`;
        recommendedAction.detail = `המיכל כבר מלא ב-${storedNames} — התקדם ל-${tankFillPlan.sitEggName} ושגר.`;
      } else {
        recommendedAction.title = `המיכל מוכן ל-Prestige הבא (עצור על ${tankFillPlan.sitEggName})`;
        recommendedAction.detail = `המיכל כבר מלא ב-${storedNames} — ב-Prestige הבא עצור על ${tankFillPlan.sitEggName} לשגר ${tMeta.name}.`;
      }
    } else if (tankFillPlan.summary) {
      const onTankEgg = tankFillPlan.targets?.some(t => t.egg === curEgg && t.toAdd > 1e6);
      if (onTankEgg && freeSlots > 0 && !padHasSitEggFull && !holdShipForSE) {
        recommendedAction.detail = `${tankFillPlan.summary} (טיפ: אם יש סלוט פנוי, אפשר גם להתחיל ספינה על כן השיגור ולמלא בה רק ${EGG_NAMES[curEgg] || curEgg} לפני ה-Prestige).`;
      } else {
        recommendedAction.detail = tankFillPlan.summary;
      }
    }
  }

  const padMission = fuelingPadMission || db.fuelingMission || backup?.artifacts?.fuelingMission || null;
  const padShipKey = padMission ? normShipKey(padMission.ship) : '';
  const padDurKey = padMission
    ? ((padMission.durationType === 'EPIC' || padMission.durationType === 'EXTENDED' || padMission.durationType === 2) ? 'EXTENDED'
      : ((padMission.durationType === 'LONG' || padMission.durationType === 'STANDARD' || padMission.durationType === 1) ? 'STANDARD' : 'SHORT'))
    : '';
  const padReqFuels = (padShipKey && SHIP_META[padShipKey]?.fuels?.[padDurKey]) || {};
  const normEggKey = e => typeof e === 'number' ? (EGG_ORDER[e - 1] || '') : String(e || '').toUpperCase();
  const padLoadedMap = {};
  for (const f of (padMission?.fuel || [])) {
    const ek = normEggKey(f?.egg);
    if (ek) padLoadedMap[ek] = (padLoadedMap[ek] || 0) + Number(f.amount || 0);
  }
  const padMissingCurEgg = padMission && (padReqFuels[curEgg] || 0) > 0
    ? Math.max(0, (padReqFuels[curEgg] || 0) - (padLoadedMap[curEgg] || 0))
    : 0;
  const activePadNeedsCurEgg = !!(padMission && padMissingCurEgg > 1e5);
  const activePadShipName = padShipKey ? (SHIP_META[padShipKey]?.name || SHIP_NAMES[padShipKey] || padShipKey) : '';

  return {
    launchpadUnlocked,
    hasFuelTank,
    target,
    targetName: tMeta.name,
    isTargetUnlocked,
    cappedReason,
    missionDur,
    durKey,
    isFinal2xCapLaunch,
    capRemSec,
    fundCost: tMeta.fundCost,
    canAffordFund,
    canFuelNow,
    fuelReadyNow,
    fuelFillMins,
    missingFuelAmt: totalMissingFuel,
    canLaunchNow: launchpadUnlocked && isTargetUnlocked && fuelReadyNow && canAffordFund && freeSlots > 0,
    stars: { curStars, maxStars: stArr.length, curXP, nextStarXP, remStarLaunches },
    nextUnlock: nextShip ? {
      ship: nextShip,
      name: nextMeta.name,
      curLaunches: curShipLaunches,
      reqLaunches: nextMeta.reqPrevLaunches,
      missingLaunches,
      missingSE,
      estUnlockSec
    } : null,
    tank: {
      level: ts.tankLevel,
      total: tankTotal,
      capacity: tankCapacity,
      freeSpace: tankFreeSpace,
      unrelatedFuel,
      minLaunchesInTank,
    bottleneckFuel,
    ftlMult,
    effShortSec,
      maxEqualLaunches,
      tankBlockedFull,
      fuelBreakdown,
      tankSplits,
      allStoredEggs: EGG_ORDER.map((eg, i) => ({ egg: eg, name: EGG_NAMES[eg], amount: tank[i] || 0 })).filter(x => x.amount > 0)
    },
    missingBelow,
    holdShipForSE,
    safeFallbackShip,
    needsPrestigeForFuel: missingBelow.length > 0 && !canFuelNow && !isVirt && !holdShipForSE,
    nextFuelAdvice,
    recommendedAction,
    tankFillPlan,
    missionsSummary: mInfos.map(m => ({ ship: m.ship, status: m.status, dur: m.durationType, fuel: (m.fuel || []).map(f => ({ egg: f.egg, amt: f.amount })) })),
    activePadNeedsCurEgg,
    activePadShipName,
    padMissingCurEgg,
    activeMissions,
    readyCount,
    busyCount,
    freeSlots,
    shipSlots
  };
}
