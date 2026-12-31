import { TIER_MAP, STONE_TIER_MAP, RARITY_MAP, HAB_BASE, COLLEGG_FALLBACK } from './constants.js';
import {
  lvMap, calcBaseMaxRCB, isGussetUseful,
  SHARED_CLARITY_VAL as CLARITY_VAL,
  SHARED_TACH_M as TACH_M,
  SHARED_QUANT_M as QUANT_M,
  SHARED_DILI_M as DILI_M,
  SHARED_SOUL_P as SOUL_P,
  SHARED_PROPH_P as PROPH_P,
  SHARED_SHELL_M as SHELL_M,
  SHARED_TERRA_A as TERRA_A,
  SHARED_LUNAR_M as LUNAR_M,
  sharedGussetVal as getGussetMult
} from './farmMath.js';

const TIER_RANK = { INFERIOR: 1, LESSER: 2, NORMAL: 3, GREATER: 4 };
const RARITY_RANK = { COMMON: 0, RARE: 1, EPIC: 2, LEGENDARY: 3 };

export const ART_INFO = {
  PUZZLE_CUBE: { name: 'Puzzle Cube', role: 'research', desc: 'מוזיל מחקר' },
  DEMETERS_NECKLACE: { name: 'Demeters Necklace', role: 'earnings', desc: 'ערך ביצה' },
  TUNGSTEN_ANKH: { name: 'Tungsten Ankh', role: 'earnings', desc: 'ערך ביצה' },
  VIAL_MARTIAN_DUST: { name: 'Vial of Martian Dust', role: 'running', desc: 'תרנגולות רצות' },
  LUNAR_TOTEM: { name: 'Lunar Totem', role: 'away', desc: 'הכנסות אופליין' },
  AURELIAN_BROOCH: { name: 'Aurelian Brooch', role: 'drones', desc: 'פרסי רחפנים' },
  NEODYMIUM_MEDALLION: { name: 'Neodymium Medallion', role: 'drones', desc: 'תדירות רחפנים' },
  BEAK_OF_MIDAS: { name: 'Beak of Midas', role: 'drones', desc: 'סיכוי GE מרחפנים' },
  ORNATE_GUSSET: { name: 'Ornate Gusset', role: 'hab', desc: 'קיבולת לולים' },
  THE_CHALICE: { name: 'The Chalice', role: 'ihr', desc: 'דגירה פנימית' },
  PHOENIX_FEATHER: { name: 'Phoenix Feather', role: 'prestige', desc: 'איסוף Soul Eggs' },
  BOOK_OF_BASAN: { name: 'Book of Basan', role: 'prestige', desc: 'חיזוק Prophecy Eggs' },
  QUANTUM_METRONOME: { name: 'Quantum Metronome', role: 'contract', desc: 'קצב הטלה' },
  INTERSTELLAR_COMPASS: { name: 'Interstellar Compass', role: 'contract', desc: 'קיבולת משלוחים' },
  TACHYON_DEFLECTOR: { name: 'Tachyon Deflector', role: 'contract', desc: 'הטלה לקו-אופ' },
  SHIP_IN_A_BOTTLE: { name: 'Ship in a Bottle', role: 'contract', desc: 'הכנסות לקו-אופ' },
  DILITHIUM_MONOCLE: { name: 'Dilithium Monocle', role: 'boost', desc: 'חיזוק בוסטים' },
  MERCURYS_LENS: { name: 'Mercurys Lens', role: 'farmval', desc: 'שווי חווה' },
  LIGHT_OF_EGGENDIL: { name: 'Light of Eggendil', role: 'enlightenment', desc: 'ביצת Enlightenment' }
};

export const STONE_INFO = {
  DILITHIUM_STONE: { name: 'Dilithium', desc: 'משך בוסטים' },
  TACHYON_STONE: { name: 'Tachyon', desc: 'קצב הטלה' },
  QUANTUM_STONE: { name: 'Quantum', desc: 'קיבולת משלוחים' },
  CLARITY_STONE: { name: 'Clarity', desc: 'הפעלה ב-Enlightenment' },
  PROPHECY_STONE: { name: 'Prophecy', desc: 'חיזוק PE' },
  SOUL_STONE: { name: 'Soul', desc: 'חיזוק SE' },
  LIFE_STONE: { name: 'Life', desc: 'דגירה פנימית' },
  TERRA_STONE: { name: 'Terra', desc: 'תרנגולות רצות' },
  SHELL_STONE: { name: 'Shell', desc: 'ערך ביצה' },
  LUNAR_STONE: { name: 'Lunar', desc: 'הכנסות אופליין' }
};

const T4_CRAFT_RECIPES = [
  { target: 'PHOENIX_FEATHER', name: 'T4 Phoenix Feather', reqs: [{ name: 'PHOENIX_FEATHER', level: 'NORMAL', qty: 12, label: 'T3 Feather' }, { name: 'BOOK_OF_BASAN', level: 'NORMAL', qty: 1, label: 'T3 Book' }] },
  { target: 'ORNATE_GUSSET', name: 'T4 Ornate Gusset', reqs: [{ name: 'ORNATE_GUSSET', level: 'NORMAL', qty: 8, label: 'T3 Gusset' }, { name: 'GOLD_METEORITE', level: 'NORMAL', qty: 3, label: 'T3 Gold' }] },
  { target: 'QUANTUM_METRONOME', name: 'T4 Quantum Metronome', reqs: [{ name: 'QUANTUM_METRONOME', level: 'NORMAL', qty: 9, label: 'T3 Metronome' }, { name: 'TAU_CETI_GEODE', level: 'NORMAL', qty: 4, label: 'T3 Geode' }] },
  { target: 'INTERSTELLAR_COMPASS', name: 'T4 Interstellar Compass', reqs: [{ name: 'INTERSTELLAR_COMPASS', level: 'NORMAL', qty: 10, label: 'T3 Compass' }, { name: 'TAU_CETI_GEODE', level: 'NORMAL', qty: 4, label: 'T3 Geode' }] },
  { target: 'LUNAR_TOTEM', name: 'T4 Lunar Totem', reqs: [{ name: 'LUNAR_TOTEM', level: 'NORMAL', qty: 6, label: 'T3 Totem' }, { name: 'SOLAR_TITANIUM', level: 'LESSER', qty: 1, label: 'T2 Titanium' }] },
  { target: 'THE_CHALICE', name: 'T4 The Chalice', reqs: [{ name: 'THE_CHALICE', level: 'NORMAL', qty: 8, label: 'T3 Chalice' }, { name: 'BEAK_OF_MIDAS', level: 'GREATER', qty: 2, label: 'T4 Beak' }] },
  { target: 'LIGHT_OF_EGGENDIL', name: 'T4 Light of Eggendil', reqs: [{ name: 'LIGHT_OF_EGGENDIL', level: 'NORMAL', qty: 10, label: 'T3 Light' }, { name: 'PHOENIX_FEATHER', level: 'GREATER', qty: 4, label: 'T4 Feather' }] },
  { target: 'BOOK_OF_BASAN', name: 'T4 Book of Basan', reqs: [{ name: 'BOOK_OF_BASAN', level: 'NORMAL', qty: 12, label: 'T3 Book' }, { name: 'LIGHT_OF_EGGENDIL', level: 'GREATER', qty: 1, label: 'T4 Light' }] },
  { target: 'TACHYON_DEFLECTOR', name: 'T4 Tachyon Deflector', reqs: [{ name: 'TACHYON_DEFLECTOR', level: 'NORMAL', qty: 12, label: 'T3 Deflector' }, { name: 'SHIP_IN_A_BOTTLE', level: 'GREATER', qty: 4, label: 'T4 SIAB' }] }
];

const SLOT_OVERRIDES = {
  'BEAK_OF_MIDAS:GREATER:LEGENDARY': 2,
  'PHOENIX_FEATHER:GREATER:LEGENDARY': 2,
  'BOOK_OF_BASAN:NORMAL:EPIC': 1,
  'SHIP_IN_A_BOTTLE:NORMAL:EPIC': 1,
  'TACHYON_DEFLECTOR:NORMAL:EPIC': 1
};

function getSlotCapacity(rarity, name = '', level = '') {
  const key = `${name}:${level}:${rarity}`;
  if (SLOT_OVERRIDES[key] !== undefined) return SLOT_OVERRIDES[key];
  if (rarity === 'LEGENDARY') return 3;
  if (rarity === 'EPIC') return 2;
  if (rarity === 'RARE') return 1;
  return 0;
}
function getMetronomeMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.35 : r === 'EPIC' ? 1.30 : r === 'RARE' ? 1.27 : 1.25;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.20 : r === 'RARE' ? 1.17 : 1.15;
  if (l === 'LESSER') return r === 'RARE' ? 1.12 : 1.10;
  return 1.05;
}
function getCompassMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.50 : r === 'EPIC' ? 1.40 : r === 'RARE' ? 1.35 : 1.30;
  if (l === 'NORMAL') return r === 'RARE' ? 1.22 : 1.20;
  return ({ INFERIOR: 1.05, LESSER: 1.10 })[l] || 1;
}
function getNecklaceMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.75 : r === 'RARE' ? 1.60 : 1.50;
  if (l === 'LESSER') return r === 'RARE' ? 1.35 : 1.25;
  return 1.10;
}
function getAnkhMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
  if (l === 'NORMAL') return (r === 'LEGENDARY' || r === 'EPIC') ? 2.0 : r === 'RARE' ? 1.75 : 1.50;
  if (l === 'LESSER') return r === 'RARE' ? 1.28 : 1.25;
  return 1.10;
}
function getFeatherMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 15.0 : r === 'RARE' ? 12.0 : 10.0;
  if (l === 'NORMAL') return r === 'RARE' ? 6.0 : 5.0;
  return ({ INFERIOR: 1.25, LESSER: 2.0 })[l] || 1;
}
function getTotemMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 200 : r === 'EPIC' ? 150 : r === 'RARE' ? 100 : 50;
  if (l === 'NORMAL') return r === 'RARE' ? 40 : 20;
  if (l === 'LESSER') return r === 'RARE' ? 8 : 4;
  return 2;
}
function getBookBonus(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.2 : r === 'EPIC' ? 1.1 : 1.0;
  if (l === 'NORMAL') return r === 'EPIC' ? 0.80 : 0.75;
  return ({ INFERIOR: 0.25, LESSER: 0.50 })[l] || 0;
}
function getChaliceMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.40 : r === 'EPIC' ? 1.35 : 1.30;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.25 : r === 'RARE' ? 1.23 : 1.20;
  if (l === 'LESSER') return r === 'EPIC' ? 1.15 : 1.10;
  return 1.05;
}
function getEnlMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 250 : r === 'EPIC' ? 150 : 100;
  if (l === 'NORMAL') return r === 'RARE' ? 15 : 10;
  if (l === 'LESSER') return r === 'RARE' ? 2.2 : 2.0;
  return 1.5;
}
function getVialAdd(l, r) {
  if (l === 'GREATER') return (r === 'LEGENDARY' || r === 'EPIC') ? 500 : r === 'RARE' ? 300 : 200;
  if (l === 'NORMAL') return r === 'EPIC' ? 150 : 100;
  if (l === 'LESSER') return r === 'RARE' ? 60 : 50;
  return 10;
}
function getBeakGeMult(l, r) {
  // Base drone GE rate is 30% (70% bocks). Beak multiplies GE chance, capped at 100% (max 3.333x).
  let bonus = 0.2;
  if (l === 'GREATER') bonus = (r === 'RARE' || r === 'EPIC' || r === 'LEGENDARY') ? 10 : 5;
  else if (l === 'NORMAL') bonus = r === 'RARE' ? 2 : 1;
  else if (l === 'LESSER') bonus = 0.5;
  return Math.min(1 / 0.3, 1 + bonus);
}
function getBroochMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.7 : r === 'RARE' ? 1.6 : 1.5;
  if (l === 'LESSER') return 1.25;
  return 1.1;
}
function getMedallionMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 2.3 : r === 'EPIC' ? 2.2 : r === 'RARE' ? 2.1 : 2.0;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.7 : r === 'RARE' ? 1.6 : 1.5;
  if (l === 'LESSER') return 1.25;
  return 1.1;
}
function getRainstickCashMult(l, r) {
  // Base cash drop chance is 70% (30% GE). Rainstick multiplies cash chance, capped at 100% (max 1.4286x).
  let mult = 1.2;
  if (l === 'GREATER') mult = (r === 'EPIC' || r === 'LEGENDARY') ? 10 : 5;
  else if (l === 'NORMAL') mult = 2;
  else if (l === 'LESSER') mult = 1.5;
  return Math.min(1 / 0.70, mult);
}
function getLensMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 3.0 : r === 'EPIC' ? 2.5 : r === 'RARE' ? 2.25 : 2.0;
  if (l === 'NORMAL') return r === 'RARE' ? 1.55 : 1.5;
  if (l === 'LESSER') return r === 'RARE' ? 1.22 : 1.2;
  return 1.1;
}

function getMonocleMult(l, r) {
  if (l === 'GREATER') return r === 'LEGENDARY' ? 1.30 : r === 'EPIC' ? 1.25 : 1.20;
  if (l === 'NORMAL') return r === 'EPIC' ? 1.18 : 1.15;
  if (l === 'LESSER') return r === 'RARE' ? 1.12 : 1.10;
  return 1.05;
}

// Socketed stones add to an artifact's effective selection score, so e.g. a
// T3R with two good stones can beat an empty T4C. Base tier/rarity score is
// kept separately (baseScore) for tier-threshold checks like T4 crafting.
const STONE_SCORE_BASE = { INFERIOR: 2, LESSER: 4, NORMAL: 6, GREATER: 8 };
const STONE_SCORE_WEIGHT = {
  SHELL_STONE: 1, LUNAR_STONE: 1,
  TACHYON_STONE: 0.8, QUANTUM_STONE: 0.8, LIFE_STONE: 0.8, DILITHIUM_STONE: 0.8,
  SOUL_STONE: 0.6, PROPHECY_STONE: 0.6, TERRA_STONE: 0.6,
  CLARITY_STONE: 0.5
};
function stoneScoreBonus(stones) {
  let bonus = 0;
  for (const st of stones || []) {
    if (!st?.name) continue;
    bonus += (STONE_SCORE_BASE[st.level || 'INFERIOR'] || 0) * (STONE_SCORE_WEIGHT[st.name] ?? 0.5);
  }
  return Math.min(12, bonus);
}
function effScore(lvl, rar, stones) {
  return (TIER_RANK[lvl] || 0) * 10 + (RARITY_RANK[rar] || 0) + stoneScoreBonus(stones);
}

function formatArtLabel(sp) {
  const info = ART_INFO[sp.name] || { name: sp.name };
  const lvl = sp.level || 'INFERIOR';
  const rar = sp.rarity || 'COMMON';
  return `${info.name} (${TIER_MAP[lvl] || lvl}${RARITY_MAP[rar] || ''})`;
}

function formatStoneList(stones) {
  return (stones || []).filter(s => s?.name).map(st => {
    const info = STONE_INFO[st.name] || { name: st.name };
    const t = STONE_TIER_MAP[st.level || 'INFERIOR'] || '';
    return `${info.name}${t ? ` ${t}` : ''}`;
  });
}

export function analyzeArtifacts(backup, researches, homeFarm, physics, isVirt = false) {
  const g = backup.game || {};
  const permitTier = g.permitLevel >= 1 ? 3 : 1;
  const maxArtSlots = permitTier === 3 ? 4 : 2;
  const curEgg = homeFarm?.eggType || 'EDIBLE';
  const isEnl = curEgg === 'ENLIGHTENMENT';

  const db = isVirt ? (backup?.virtue?.afx || {}) : (backup?.artifactsDb || {});
  const inv = db.inventoryItems || [];
  const byId = {};
  for (const it of inv) byId[it.itemId] = it;

  const elv = lvMap(g.epicResearch);
  const clv = lvMap(homeFarm?.commonResearch);
  const curSE = Number(g.soulEggsD || g.soulEggs || 0);
  const peCount = Number(g.eggsOfProphecy || 0);
  const seExp = curSE < 1e12 ? 0.15 : curSE < 1e21 ? 0.16 : curSE < 1e30 ? 0.17 : curSE < 1e39 ? 0.18 : curSE < 1e48 ? 0.19 : curSE < 1e54 ? 0.20 : 0.21;
  const baseMaxRCB = calcBaseMaxRCB(clv, elv, researches);
  const basePE = 1 + (5 + (elv.prophecy_bonus || 0)) / 100;
  const baseSE = 10 + (elv.soul_eggs || 0);

  function evalPrestigeItem(sp, stones, mode) {
    const lvl = sp.level || 'INFERIOR';
    const rar = sp.rarity || 'COMMON';
    const stList = (stones || []).filter(s => s?.name);
    const dCount = stList.filter(s => s.name === 'DILITHIUM_STONE').length;

    let earnMult = 1, featherMult = 1, vialAdd = 0, terraAdd = 0, lunarMult = 1, bookAdd = 0, prophPts = 0, soulPts = 0;
    if (sp.name === 'PHOENIX_FEATHER') featherMult = getFeatherMult(lvl, rar);
    else if (sp.name === 'DEMETERS_NECKLACE') earnMult = getNecklaceMult(lvl, rar);
    else if (sp.name === 'TUNGSTEN_ANKH') earnMult = getAnkhMult(lvl, rar);
    else if (sp.name === 'BOOK_OF_BASAN') bookAdd = getBookBonus(lvl, rar);
    else if (sp.name === 'VIAL_MARTIAN_DUST') vialAdd = getVialAdd(lvl, rar);
    else if (sp.name === 'LUNAR_TOTEM') lunarMult = getTotemMult(lvl, rar);
    else if (sp.name === 'DILITHIUM_MONOCLE' && (mode === 'lunar' || mode === 'active')) earnMult = getMonocleMult(lvl, rar);
    else if (sp.name === 'LIGHT_OF_EGGENDIL' && isEnl) earnMult = getEnlMult(lvl, rar);

    for (const st of stList) {
      const sl = st.level || 'INFERIOR';
      if (st.name === 'PROPHECY_STONE') prophPts += PROPH_P[sl] || 0;
      else if (st.name === 'SOUL_STONE') soulPts += SOUL_P[sl] || 0;
      else if (st.name === 'SHELL_STONE') earnMult *= SHELL_M[sl] || 1;
      else if (st.name === 'TERRA_STONE') terraAdd += TERRA_A[sl] || 0;
      else if (st.name === 'LUNAR_STONE') lunarMult *= LUNAR_M[sl] || 1;
    }

    const seStatMult = (baseSE + soulPts) / baseSE;
    const peStatMult = Math.pow((basePE + (bookAdd + prophPts) / 100) / basePE, peCount);
    const rcbMult = mode === 'active' ? (baseMaxRCB + vialAdd + terraAdd) / Math.max(3, baseMaxRCB) : 1;
    const awayMult = mode === 'lunar' ? lunarMult : 1;
    const totalEarnMult = earnMult * seStatMult * peStatMult * rcbMult * awayMult;

    return {
      seGainMult: featherMult * Math.pow(Math.max(1, totalEarnMult), seExp),
      cashMult: totalEarnMult,
      earnMultBase: earnMult * seStatMult * peStatMult,
      vialAdd,
      terraAdd,
      awayMult: lunarMult,
      isPureDilithium: dCount > 0 && dCount === stList.length
    };
  }

  const sets = db.activeArtifactSets || [];
  function getEquippedForFarmIndex(farmIdx) {
    const slots = sets[farmIdx]?.slots || [];
    const list = [];
    for (let i = 0; i < maxArtSlots; i++) {
      const sl = slots[i];
      if (!sl?.occupied || !byId[sl.itemId]) continue;
      const comp = byId[sl.itemId].artifact || {};
      const sp = comp.spec || {};
      const lvl = sp.level || 'INFERIOR';
      const rar = sp.rarity || 'COMMON';
      const stones = comp.stones || [];
      const stLabels = formatStoneList(stones);
      const slotCap = getSlotCapacity(rar, sp.name, lvl);
      const filled = stones.filter(s => s?.name).length;
      list.push({
        itemId: sl.itemId,
        rawName: sp.name,
        level: lvl,
        rarity: rar,
        baseScore: (TIER_RANK[lvl] || 0) * 10 + (RARITY_RANK[rar] || 0),
        score: effScore(lvl, rar, stones),
        baseName: formatArtLabel(sp),
        name: formatArtLabel(sp) + (stLabels.length ? ` [${stLabels.join(', ')}]` : ''),
        emptySlots: Math.max(0, slotCap - filled),
        stones
      });
    }
    return list;
  }

  const equippedHome = getEquippedForFarmIndex(0);
  const emptyEquippedDetails = equippedHome.filter(x => x.emptySlots > 0).map(x => `${x.baseName} (${x.emptySlots} ריקים)`);
  const equippedEmptySlots = equippedHome.reduce((s, x) => s + x.emptySlots, 0);

  const bestOwned = {};
  const bestActive = {};
  const bestPassive = {};
  const bestLunar = {};
  const itemsByName = {};
  const dilithiumHolders = [];
  const looseStones = [];
  const clarityPowers = [];
  const demoteList = [];
  const commonCraftCounts = {};
  let bestTachyonMult = 1.05, bestQuantumMult = 1.05, bestProphPts = 0, bestSoulPts = 5;
  let foundT = false, foundQ = false, foundP = false, foundS = false;

  const recordStone = (stName, stLevel) => {
    const sl = stLevel || 'INFERIOR';
    if (stName === 'TACHYON_STONE') { const m = TACH_M[sl] || 1.02; if (!foundT || m > bestTachyonMult) { bestTachyonMult = m; foundT = true; } }
    if (stName === 'QUANTUM_STONE') { const m = QUANT_M[sl] || 1.02; if (!foundQ || m > bestQuantumMult) { bestQuantumMult = m; foundQ = true; } }
    if (stName === 'PROPHECY_STONE') { const p = PROPH_P[sl] || 0.05; if (!foundP || p > bestProphPts) { bestProphPts = p; foundP = true; } }
    if (stName === 'SOUL_STONE') { const p = SOUL_P[sl] || 5; if (!foundS || p > bestSoulPts) { bestSoulPts = p; foundS = true; } }
  };

  for (const it of inv) {
    if ((it.quantity || 0) <= 0) continue;
    const comp = it.artifact || {};
    const sp = comp.spec || {};
    const lvl = sp.level || 'INFERIOR';
    const rar = sp.rarity || 'COMMON';
    const stones = comp.stones || [];

    if (STONE_INFO[sp.name]) {
      const sInfo = STONE_INFO[sp.name];
      const sTier = STONE_TIER_MAP[lvl] || '';
      looseStones.push({ rawName: sp.name, level: lvl, name: `${sInfo.name} (${sTier})`, desc: sInfo.desc, qty: it.quantity });
      recordStone(sp.name, lvl);
      if (sp.name === 'CLARITY_STONE') {
        for (let q = 0; q < it.quantity; q++) clarityPowers.push(CLARITY_VAL[lvl] || 0);
      }
      continue;
    }

    if (rar === 'COMMON' && stones.length === 0) {
      const cKey = `${sp.name}:${lvl}`;
      commonCraftCounts[cKey] = (commonCraftCounts[cKey] || 0) + it.quantity;
    }

    for (const st of stones) {
      if (!st?.name) continue;
      recordStone(st.name, st.level);
      if (st.name === 'CLARITY_STONE') clarityPowers.push(CLARITY_VAL[st.level || 'INFERIOR'] || 0);
    }

    const dCount = stones.filter(s => s?.name === 'DILITHIUM_STONE').length;
    if (dCount > 0 && ART_INFO[sp.name]) {
      let dMult = 1;
      for (const st of stones) if (st?.name === 'DILITHIUM_STONE') dMult *= DILI_M[st.level || 'INFERIOR'] || 1;
      dilithiumHolders.push({ rawName: sp.name, name: formatArtLabel(sp), dCount, mult: dMult });
    }

    if ((rar === 'RARE' || rar === 'EPIC' || rar === 'LEGENDARY') && stones.length === 0 && it.quantity > 1 && ART_INFO[sp.name]) {
      demoteList.push({ name: formatArtLabel(sp), excess: it.quantity - 1 });
    }

    if (!ART_INFO[sp.name]) continue;
    const baseScore = (TIER_RANK[lvl] || 0) * 10 + (RARITY_RANK[rar] || 0);
    const score = effScore(lvl, rar, stones);
    const stLabels = formatStoneList(stones);
    const displayLabel = formatArtLabel(sp) + (stLabels.length ? ` [${stLabels.join(', ')}]` : '');

    let mult = 1;
    if (sp.name === 'QUANTUM_METRONOME') mult = getMetronomeMult(lvl, rar);
    else if (sp.name === 'INTERSTELLAR_COMPASS') mult = getCompassMult(lvl, rar);
    else if (sp.name === 'ORNATE_GUSSET') mult = getGussetMult(lvl, rar);
    else if (sp.name === 'THE_CHALICE') mult = getChaliceMult(lvl, rar);
    else if (sp.name === 'LUNAR_TOTEM') mult = getTotemMult(lvl, rar);

    let droneGeMult = 1;
    let droneCashMult = 1;
    if (sp.name === 'BEAK_OF_MIDAS') droneGeMult = getBeakGeMult(lvl, rar);
    else if (sp.name === 'AURELIAN_BROOCH') { droneGeMult = getBroochMult(lvl, rar); droneCashMult = droneGeMult; }
    else if (sp.name === 'NEODYMIUM_MEDALLION') { droneGeMult = getMedallionMult(lvl, rar); droneCashMult = droneGeMult; }
    else if (sp.name === 'CARVED_RAINSTICK') droneCashMult = getRainstickCashMult(lvl, rar);
    else if (sp.name === 'MERCURYS_LENS') droneCashMult = getLensMult(lvl, rar);

    const evA = evalPrestigeItem(sp, stones, 'active');
    const evP = evalPrestigeItem(sp, stones, 'passive');
    const evL = evalPrestigeItem(sp, stones, 'lunar');

    const itemKey = it.itemId ?? `${sp.name}:${lvl}:${rar}:${(itemsByName[sp.name] || []).length}`;
    (itemsByName[sp.name] ||= []).push({
      itemId: itemKey,
      qty: it.quantity,
      rawName: sp.name,
      name: displayLabel,
      baseName: formatArtLabel(sp),
      level: lvl,
      rarity: rar,
      baseScore,
      score,
      featherMult: sp.name === 'PHOENIX_FEATHER' ? getFeatherMult(lvl, rar) : 1,
      slotCap: getSlotCapacity(rar, sp.name, lvl),
      mult,
      earnMultBase: evA.earnMultBase,
      vialAdd: evA.vialAdd,
      terraAdd: evA.terraAdd,
      awayMult: evA.awayMult,
      droneGeMult,
      droneCashMult,
      seGainMultActive: evA.seGainMult,
      seGainMultPassive: evP.seGainMult,
      seGainMultLunar: evL.seGainMult
    });

    if (!bestActive[sp.name] || evA.seGainMult > bestActive[sp.name].seGainMult) {
      bestActive[sp.name] = { itemId: itemKey, rawName: sp.name, name: displayLabel, baseName: formatArtLabel(sp), level: lvl, rarity: rar, baseScore, score, featherMult: sp.name === 'PHOENIX_FEATHER' ? getFeatherMult(lvl, rar) : 1, seGainMult: evA.seGainMult };
    }
    if (!bestPassive[sp.name] || evP.seGainMult > bestPassive[sp.name].seGainMult) {
      bestPassive[sp.name] = { itemId: itemKey, rawName: sp.name, name: displayLabel, baseName: formatArtLabel(sp), level: lvl, rarity: rar, baseScore, score, featherMult: sp.name === 'PHOENIX_FEATHER' ? getFeatherMult(lvl, rar) : 1, seGainMult: evP.seGainMult };
    }
    if (!bestLunar[sp.name] || evL.seGainMult > bestLunar[sp.name].seGainMult) {
      bestLunar[sp.name] = { itemId: itemKey, rawName: sp.name, name: displayLabel, baseName: formatArtLabel(sp), level: lvl, rarity: rar, baseScore, score, featherMult: sp.name === 'PHOENIX_FEATHER' ? getFeatherMult(lvl, rar) : 1, seGainMult: evL.seGainMult, awayMult: evL.awayMult, earnMultBase: evL.earnMultBase };
    }

    if (!bestOwned[sp.name] || score > bestOwned[sp.name].score) {
      bestOwned[sp.name] = {
        itemId: itemKey,
        rawName: sp.name,
        name: displayLabel,
        baseName: formatArtLabel(sp),
        level: lvl,
        rarity: rar,
        baseScore,
        score,
        featherMult: sp.name === 'PHOENIX_FEATHER' ? getFeatherMult(lvl, rar) : 1,
        qty: it.quantity,
        slotCap: getSlotCapacity(rar, sp.name, lvl),
        mult
      };
    }
  }

  // Optimal sets
  const pickSet = (keys, map = bestOwned) => {
    const res = [];
    for (const k of keys) if (map[k] && res.length < maxArtSlots) res.push(map[k]);
    return res;
  };

  const bestDilByType = {};
  for (const dh of dilithiumHolders) {
    if (!bestDilByType[dh.rawName] || dh.mult > bestDilByType[dh.rawName].mult) bestDilByType[dh.rawName] = dh;
  }
  const setDilithium = Object.values(bestDilByType).sort((a, b) => b.mult - a.mult).slice(0, maxArtSlots);
  const potentialDilithiumMult = setDilithium.reduce((m, x) => m * x.mult, 1);

  const activeKeys = Object.keys(bestActive)
    .filter(k => bestActive[k] && bestActive[k].seGainMult > 1.001 && (isEnl || k !== 'LIGHT_OF_EGGENDIL'))
    .sort((a, b) => bestActive[b].seGainMult - bestActive[a].seGainMult);
  const activeHomeKeys = Object.keys(bestActive)
    .filter(k => bestActive[k] && bestActive[k].seGainMult > 1.001 && k !== 'DILITHIUM_MONOCLE' && (isEnl || k !== 'LIGHT_OF_EGGENDIL'))
    .sort((a, b) => bestActive[b].seGainMult - bestActive[a].seGainMult);
  const setActivePrestige = isEnl
    ? pickSet(['LIGHT_OF_EGGENDIL', 'PHOENIX_FEATHER', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'ORNATE_GUSSET'])
    : pickSet(activeKeys, bestActive);

  const passiveKeys = activeHomeKeys;
  const setPassiveHome = isEnl ? setActivePrestige : pickSet(activeHomeKeys, bestActive);

  const lunarKeys = ['LUNAR_TOTEM', 'PHOENIX_FEATHER', 'BOOK_OF_BASAN', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'DILITHIUM_MONOCLE']
    .filter(k => bestLunar[k]).sort((a, b) => bestLunar[b].seGainMult - bestLunar[a].seGainMult);
  const setLunar = pickSet(lunarKeys, bestLunar);

  const ihrKeys = isGussetUseful(physics?.habPct)
    ? ['THE_CHALICE', 'DILITHIUM_MONOCLE', 'ORNATE_GUSSET', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH']
    : ['THE_CHALICE', 'DILITHIUM_MONOCLE', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'LUNAR_TOTEM'];
  const setIHR = pickSet(ihrKeys);
  const droneCoreKeys = ['BEAK_OF_MIDAS', 'AURELIAN_BROOCH', 'NEODYMIUM_MEDALLION']
    .filter(k => (itemsByName[k] || []).length)
    .sort((a, b) => Math.max(...itemsByName[b].map(x => x.droneGeMult || 1)) - Math.max(...itemsByName[a].map(x => x.droneGeMult || 1)));
  const droneKeys = [...droneCoreKeys, 'PUZZLE_CUBE', 'DEMETERS_NECKLACE'];
  const setDrones = pickSet(droneKeys.filter(k => k !== 'CARVED_RAINSTICK'));

  // Contract set (excluding items equipped in other active contracts)
  function activeCashRoiMult(it, rcbVal, eggBasePerSec = 0, droneBasePerSec = 0) {
    if (!it) return 1;
    const rcb = Math.max(3, rcbVal || 5);
    const rcbMult = (rcb + (it.vialAdd || 0) + (it.terraAdd || 0)) / rcb;
    const eggMult = (it.earnMultBase || 1) * rcbMult;
    const dBase = Math.max(0, Number(droneBasePerSec) || 0);
    const eBase = Math.max(0, Number(eggBasePerSec) || 0);
    if (eBase <= 0 && dBase <= 0) return eggMult;
    const droneRcbMult = Math.sqrt(rcb + (it.vialAdd || 0) + (it.terraAdd || 0)) / Math.sqrt(rcb);
    const droneMult = (it.earnMultBase || 1) * (it.droneCashMult || 1) * droneRcbMult;
    const totalBase = eBase + dBase;
    return (eBase * eggMult + dBase * droneMult) / totalBase;
  }

  function getContractSetFor(contractId, stage = 'prod', contractBaseMaxRCB = baseMaxRCB, cashCtx = null) {
    const used = {};
    const farms = backup.farms || [];
    const closed = new Set();
    for (const ct of backup.contracts?.contracts || []) {
      const cid = ct.contract?.identifier || ct.contractIdentifier;
      if (cid && (ct.cancelled || ct.coopContributionFinalized || ct.coopSimulationEndTime > 0 || ct.clearedForExit)) closed.add(cid);
    }
    for (let fi = 0; fi < farms.length; fi++) {
      const fm = farms[fi];
      if (fm?.farmType === 'CONTRACT' && fm.contractId && fm.contractId !== contractId && !closed.has(fm.contractId)) {
        for (const sl of sets[fi]?.slots || []) if (sl?.occupied && sl.itemId) used[sl.itemId] = (used[sl.itemId] || 0) + 1;
      }
    }

    const avail = {};
    for (const it of inv) {
      const sp = it.artifact?.spec;
      if (!sp || !ART_INFO[sp.name]) continue;
      const free = (it.quantity || 0) - (used[it.itemId] || 0);
      if (free <= 0) continue;
      const lvl = sp.level || 'INFERIOR';
      const rar = sp.rarity || 'COMMON';
      const sc = effScore(lvl, rar, it.artifact?.stones || []);
      if (!avail[sp.name] || sc > avail[sp.name].score) {
        const stL = formatStoneList(it.artifact?.stones || []);
        avail[sp.name] = {
          rawName: sp.name,
          name: formatArtLabel(sp) + (stL.length ? ` [${stL.join(', ')}]` : ''),
          baseName: formatArtLabel(sp),
          level: lvl,
          rarity: rar,
          baseScore: (TIER_RANK[lvl] || 0) * 10 + (RARITY_RANK[rar] || 0),
          score: sc,
          slotCap: getSlotCapacity(rar, sp.name, lvl)
        };
      }
    }

    const eggBase = cashCtx?.eggBasePerSec || 0;
    const droneBase = cashCtx?.isEarnBoost ? 0 : (cashCtx?.droneBasePerSec || 0);
    const DRONE_ONLY = new Set(['AURELIAN_BROOCH', 'NEODYMIUM_MEDALLION', 'CARVED_RAINSTICK', 'MERCURYS_LENS']);
    const rankCashFor = (names, rcbVal, isAct = true) => {
      return [...names].sort((a, b) => {
        const itA = (itemsByName[a] || []).find(x => x.score === avail[a]?.score) || (itemsByName[a] || [])[0];
        const itB = (itemsByName[b] || []).find(x => x.score === avail[b]?.score) || (itemsByName[b] || [])[0];
        const mA = itA ? (isAct ? activeCashRoiMult(itA, rcbVal, eggBase, droneBase) : itA.earnMultBase) : 0;
        const mB = itB ? (isAct ? activeCashRoiMult(itB, rcbVal, eggBase, droneBase) : itB.earnMultBase) : 0;
        return mB - mA;
      });
    };
    const cashCandsRes = Object.keys(avail).filter(k =>
      k !== 'TACHYON_DEFLECTOR' && k !== 'PUZZLE_CUBE' && k !== 'SHIP_IN_A_BOTTLE' &&
      k !== 'DILITHIUM_MONOCLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'LUNAR_TOTEM' &&
      k !== 'BEAK_OF_MIDAS' && !(cashCtx?.isEarnBoost && DRONE_ONLY.has(k))
    );
    const earnOrderRes = rankCashFor(cashCandsRes, contractBaseMaxRCB, true).filter(k => {
      const it = (itemsByName[k] || []).find(x => x.score === avail[k]?.score) || (itemsByName[k] || [])[0];
      return it && activeCashRoiMult(it, contractBaseMaxRCB, eggBase, droneBase) > 1.001;
    });
    const cashCandsAway = Object.keys(avail).filter(k =>
      k !== 'TACHYON_DEFLECTOR' && k !== 'PUZZLE_CUBE' && k !== 'SHIP_IN_A_BOTTLE' &&
      k !== 'DILITHIUM_MONOCLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'THE_CHALICE' && k !== 'PHOENIX_FEATHER'
    );
    const earnOrderAway = [...cashCandsAway]
      .filter(k => {
        const it = (itemsByName[k] || []).find(x => x.score === avail[k]?.score) || (itemsByName[k] || [])[0];
        return it && (it.earnMultBase * it.awayMult) > 1.001;
      })
      .sort((a, b) => {
        const itA = (itemsByName[a] || []).find(x => x.score === avail[a]?.score) || (itemsByName[a] || [])[0];
        const itB = (itemsByName[b] || []).find(x => x.score === avail[b]?.score) || (itemsByName[b] || [])[0];
        return (itB.earnMultBase * itB.awayMult) - (itA.earnMultBase * itA.awayMult);
      });
    const order = stage === 'research'
      ? ['TACHYON_DEFLECTOR', ...earnOrderRes, 'PUZZLE_CUBE', 'SHIP_IN_A_BOTTLE']
      : stage === 'ihr'
        ? ['TACHYON_DEFLECTOR', 'THE_CHALICE', 'DILITHIUM_MONOCLE', ...earnOrderAway, 'SHIP_IN_A_BOTTLE']
        : (isGussetUseful(cashCtx?.habPct ?? 0)
          ? ['TACHYON_DEFLECTOR', 'QUANTUM_METRONOME', 'INTERSTELLAR_COMPASS', 'ORNATE_GUSSET', 'THE_CHALICE', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'PUZZLE_CUBE']
          : ['TACHYON_DEFLECTOR', 'QUANTUM_METRONOME', 'INTERSTELLAR_COMPASS', 'THE_CHALICE', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'PUZZLE_CUBE']);

    // Points-only (replay) contracts must not take premium coop artifacts
    // ahead of the passive farm / real contracts: Deflector/SIAB go last.
    const effOrder = cashCtx?.pointsOnly
      ? [...order.filter(k => k !== 'TACHYON_DEFLECTOR' && k !== 'SHIP_IN_A_BOTTLE'), 'TACHYON_DEFLECTOR', 'SHIP_IN_A_BOTTLE']
      : order;
    const picked = pickSet(effOrder, avail);
    if (!cashCtx?.pointsOnly && !avail.TACHYON_DEFLECTOR && avail.SHIP_IN_A_BOTTLE && !picked.some(x => x.rawName === 'SHIP_IN_A_BOTTLE') && picked.length < maxArtSlots) {
      picked.unshift(avail.SHIP_IN_A_BOTTLE);
    }
    return picked.slice(0, maxArtSlots);
  }

  // Stone Optimization
  const bSE = 10 + (elv.soul_eggs || 0);
  const bPE = 1 + (5 + (elv.prophecy_bonus || 0)) / 100;
  const soulGainMult = (bSE + bestSoulPts) / bSE;
  const prophGainMult = Math.pow((bPE + bestProphPts / 100) / bPE, peCount);
  const useProphecy = prophGainMult >= soulGainMult;
  const prestigeStoneAdvice = useProphecy
    ? `Prophecy Stones עדיפות (+${((prophGainMult - 1) * 100).toFixed(2)}% לאבן מול +${((soulGainMult - 1) * 100).toFixed(2)}% ב-Soul Stone עם ${peCount} PE)`
    : `Soul Stones עדיפות (+${((soulGainMult - 1) * 100).toFixed(2)}% לאבן מול +${((prophGainMult - 1) * 100).toFixed(2)}% ב-Prophecy Stone עם ${peCount} PE)`;

  // T4 Crafting Readiness & Key Gaps
  const craftTargets = T4_CRAFT_RECIPES.map(rec => {
    const hasT4 = !!(bestOwned[rec.target] && (bestOwned[rec.target].baseScore ?? bestOwned[rec.target].score) >= 40);
    const reqs = rec.reqs.map(rq => {
      const have = commonCraftCounts[`${rq.name}:${rq.level}`] || 0;
      return { label: rq.label, have, need: rq.qty, done: have >= rq.qty };
    });
    const pct = Math.min(100, Math.round((reqs.reduce((s, x) => s + Math.min(1, x.have / x.need), 0) / reqs.length) * 100));
    return { target: rec.target, name: rec.name, hasT4, reqs, readyToCraft: reqs.every(x => x.done), pct };
  });

  const missingKeyArts = [
    { k: 'TACHYON_DEFLECTOR', n: 'Tachyon Deflector', min: 30, why: 'קריטי לקו-אופ ולציון CS', ship: 'Voyegger / Henerprise' },
    { k: 'QUANTUM_METRONOME', n: 'Quantum Metronome', min: 30, why: 'מגביר קצב הטלה ב-25%–35%', ship: 'Corvette → Henerprise' },
    { k: 'INTERSTELLAR_COMPASS', n: 'Interstellar Compass', min: 30, why: 'מונע סתימת משלוחים בחוזים', ship: 'Galeggtica → Henerprise' },
    { k: 'ORNATE_GUSSET', n: 'Ornate Gusset (Shiny/T4)', min: 22, why: 'מגדיל קיבולת לולים', ship: 'Galeggtica → Henerprise' },
    { k: 'THE_CHALICE', n: 'The Chalice', min: 20, why: 'מאיץ דגירה פנימית (IHR)', ship: 'BCR / Quintillion+' },
    { k: 'PHOENIX_FEATHER', n: 'Phoenix Feather', min: 10, why: 'מכפיל איסוף Soul Eggs', ship: 'Quintillion+' },
    { k: 'BOOK_OF_BASAN', n: 'Book of Basan', min: 10, why: 'מחזק Prophecy Eggs', ship: 'Voyegger / Henerprise', peMin: 15 }
  ].filter(gItem => !gItem.peMin || peCount >= gItem.peMin).map(gItem => {
    const cur = bestOwned[gItem.k];
    if (!cur) return { ...gItem, status: 'חסר במלאי', isMissing: true };
    if ((cur.baseScore ?? cur.score) < gItem.min) return { ...gItem, status: `יש ${cur.baseName}`, isMissing: false };
    return null;
  }).filter(Boolean);

  const socketableStones = looseStones.filter(x => isEnl ? x.rawName !== 'DILITHIUM_STONE' : x.rawName !== 'CLARITY_STONE');

  // Global unique-item allocation across Home Farm + all Active Contracts
  function allocateGlobalSets({ homeMode = 'passive', homeCtx = null, contracts = [] } = {}) {
    const remQty = {};
    for (const list of Object.values(itemsByName)) {
      for (const it of list) remQty[it.itemId] = (remQty[it.itemId] || 0) + it.qty;
    }

    const takeBest = (rawName, evalMode = 'score') => {
      const cands = (itemsByName[rawName] || []).filter(it => (remQty[it.itemId] || 0) > 0);
      if (!cands.length) return null;
      cands.sort((a, b) => {
        if (evalMode === 'active') return (b.seGainMultActive - a.seGainMultActive) || (b.score - a.score);
        if (evalMode === 'passive') return (b.seGainMultPassive - a.seGainMultPassive) || (b.score - a.score);
        if (evalMode === 'lunar') return (b.seGainMultLunar - a.seGainMultLunar) || (b.score - a.score);
        return b.score - a.score;
      });
      const picked = cands[0];
      remQty[picked.itemId] -= 1;
      return { ...picked };
    };

    const getDynHomeAwayCore = () => {
      const bestAwayMult = (rawName) => {
        const cands = (itemsByName[rawName] || []).filter(it => (remQty[it.itemId] || 0) > 0);
        if (!cands.length) return 0;
        return Math.max(...cands.map(it => (it.earnMultBase || 1) * (it.awayMult || 1)));
      };
      return Object.keys(itemsByName)
        .filter(k => k !== 'THE_CHALICE' && k !== 'DILITHIUM_MONOCLE' && k !== 'TACHYON_DEFLECTOR' &&
                     k !== 'SHIP_IN_A_BOTTLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'PUZZLE_CUBE' &&
                     k !== 'BEAK_OF_MIDAS' && bestAwayMult(k) > 1.001)
        .sort((a, b) => bestAwayMult(b) - bestAwayMult(a));
    };

    const getDynHomeActiveCashCore = () => {
      const hRcb = Math.max(3, homeCtx?.baseMaxRCB || baseMaxRCB || 5);
      const eBase = homeCtx?.eggBasePerSec || 0;
      const dBase = homeCtx?.droneBasePerSec || 0;
      const bestHomeCashMult = (rawName) => {
        const cands = (itemsByName[rawName] || []).filter(it => (remQty[it.itemId] || 0) > 0);
        if (!cands.length) return 0;
        return Math.max(...cands.map(it => activeCashRoiMult(it, hRcb, eBase, dBase)));
      };
      return Object.keys(itemsByName)
        .filter(k => k !== 'LUNAR_TOTEM' && k !== 'TACHYON_DEFLECTOR' && k !== 'SHIP_IN_A_BOTTLE' &&
                     k !== 'DILITHIUM_MONOCLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'BEAK_OF_MIDAS' &&
                     k !== 'PUZZLE_CUBE' && bestHomeCashMult(k) > 1.001)
        .sort((a, b) => bestHomeCashMult(b) - bestHomeCashMult(a));
    };

    const pickHome = () => {
      let keys, evMode;
      if (homeMode === 'activePrestige') {
        keys = isEnl ? ['LIGHT_OF_EGGENDIL', 'PHOENIX_FEATHER', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'ORNATE_GUSSET'] : activeKeys;
        evMode = isEnl ? 'score' : 'active';
      } else if (homeMode === 'drones') {
        keys = droneKeys;
        evMode = 'score';
      } else if (homeMode === 'lunarIhr') {
        const awayFill = getDynHomeAwayCore();
        keys = homeCtx?.hasActiveTachyon
          ? ['THE_CHALICE', 'DILITHIUM_MONOCLE', ...awayFill]
          : ['THE_CHALICE', ...awayFill];
        evMode = 'lunar';
      } else if (homeMode === 'lunar') {
        keys = lunarKeys;
        evMode = 'lunar';
      } else if (isEnl) {
        keys = ['LIGHT_OF_EGGENDIL', 'PHOENIX_FEATHER', 'DEMETERS_NECKLACE', 'TUNGSTEN_ANKH', 'ORNATE_GUSSET'];
        evMode = 'score';
      } else if (homeCtx && (homeCtx.eggBasePerSec > 0 || homeCtx.droneBasePerSec > 0)) {
        const dynCash = getDynHomeActiveCashCore();
        keys = dynCash.length ? dynCash : activeHomeKeys;
        evMode = 'active';
      } else {
        keys = activeHomeKeys;
        evMode = 'active';
      }
      const res = [];
      for (const k of keys) {
        if (res.length >= maxArtSlots) break;
        const item = takeBest(k, evMode);
        if (item) res.push(item);
      }
      return res;
    };

    const stagePrio = st => (st === 'research' ? 0 : st === 'ihr' ? 1 : 2);
    const orderedContracts = [...contracts].sort((a, b) => {
      if (!!a.hasPE !== !!b.hasPE) return a.hasPE ? -1 : 1;
      if (!!a.pointsOnly !== !!b.pointsOnly) return a.pointsOnly ? 1 : -1;
      return stagePrio(a.stage) - stagePrio(b.stage);
    });

    const contractSets = {};
    for (const c of orderedContracts) contractSets[c.id] = [];

    const tryPushContract = (cid, rawName, evMode = 'score') => {
      const arr = contractSets[cid];
      if (!arr || arr.length >= maxArtSlots || arr.some(x => x.rawName === rawName)) return false;
      const item = takeBest(rawName, evMode);
      if (!item) return false;
      arr.push(item);
      return true;
    };

    const DRONE_ONLY_GLOBAL = new Set(['AURELIAN_BROOCH', 'NEODYMIUM_MEDALLION', 'CARVED_RAINSTICK', 'MERCURYS_LENS']);
    const getDynEarnCore = (c, isAway = false) => {
      const cRcb = Math.max(3, c.baseMaxRCB || 5);
      const eBase = c.eggBasePerSec || 0;
      const dBase = (!isAway && c.isEarnBoost) ? 0 : (c.droneBasePerSec || 0);
      const bestAvailCashMult = (rawName) => {
        const cands = (itemsByName[rawName] || []).filter(it => (remQty[it.itemId] || 0) > 0);
        if (!cands.length) return 0;
        return Math.max(...cands.map(it =>
          isAway ? (it.earnMultBase * it.awayMult) : activeCashRoiMult(it, cRcb, eBase, dBase)
        ));
      };
      return Object.keys(itemsByName)
        .filter(k => k !== 'TACHYON_DEFLECTOR' && k !== 'PUZZLE_CUBE' && k !== 'SHIP_IN_A_BOTTLE' &&
                     k !== 'DILITHIUM_MONOCLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'PHOENIX_FEATHER' &&
                     (isAway || (k !== 'LUNAR_TOTEM' && k !== 'BEAK_OF_MIDAS')) &&
                     (isAway || !c.isEarnBoost || !DRONE_ONLY_GLOBAL.has(k)) &&
                     bestAvailCashMult(k) > 1.001)
        .sort((a, b) => bestAvailCashMult(b) - bestAvailCashMult(a));
    };

    let homeSet = null;
    const homeFirst = homeMode === 'activePrestige' || homeMode === 'drones';
    const homeLast = homeMode === 'lunar' || homeMode === 'lunarIhr';
    if (homeFirst) homeSet = pickHome();

    // Points-only (replay) contracts are allocated last, after the passive
    // home farm, so they never take premium artifacts (Deflector etc.) first.
    const realContracts = orderedContracts.filter(c => !c.pointsOnly);
    const pointsContracts = orderedContracts.filter(c => c.pointsOnly);
    const contractEssentials = (c) => {
      const gotDef = tryPushContract(c.id, 'TACHYON_DEFLECTOR');
      if (!gotDef) tryPushContract(c.id, 'SHIP_IN_A_BOTTLE');
      const core = c.stage === 'research'
        ? getDynEarnCore(c, false)
        : c.stage === 'ihr'
          ? ['THE_CHALICE', 'DILITHIUM_MONOCLE']
          : (isGussetUseful(c.habPct ?? 0)
          ? ['QUANTUM_METRONOME', 'INTERSTELLAR_COMPASS', 'ORNATE_GUSSET', 'THE_CHALICE']
          : ['QUANTUM_METRONOME', 'INTERSTELLAR_COMPASS', 'THE_CHALICE', ...getDynEarnCore(c, false)]);
      for (const k of core) tryPushContract(c.id, k);
    };

    // Phase 2: Contract essentials (coop + stage core), real contracts only
    for (const c of realContracts) contractEssentials(c);

    // Phase 3: Passive Home Farm picks before contract filler slots (unless Home Farm is offline/lunar)
    if (!homeFirst && !homeLast) homeSet = pickHome();

    // Phase 4: Contract remaining filler slots (real contracts; points-only below)
    for (const c of realContracts) {
      const isAway = c.stage === 'ihr';
      const fill = c.stage === 'research'
        ? ['PUZZLE_CUBE', 'SHIP_IN_A_BOTTLE']
        : isAway
          ? [...getDynEarnCore(c, true), 'SHIP_IN_A_BOTTLE']
          : [...getDynEarnCore(c, false), 'PUZZLE_CUBE', 'SHIP_IN_A_BOTTLE'];
      for (const k of fill) tryPushContract(c.id, k, isAway ? 'lunar' : 'score');
    }

    // Phase 5: Offline/Lunar Home Farm picks from remaining inventory
    if (homeLast) homeSet = pickHome();

    // Phase 6: Points-only contracts get whatever premium artifacts remain
    for (const c of pointsContracts) {
      contractEssentials(c);
      const isAway = c.stage === 'ihr';
      const fill = c.stage === 'research'
        ? ['PUZZLE_CUBE', 'SHIP_IN_A_BOTTLE']
        : isAway
          ? [...getDynEarnCore(c, true), 'SHIP_IN_A_BOTTLE']
          : [...getDynEarnCore(c, false), 'PUZZLE_CUBE', 'SHIP_IN_A_BOTTLE'];
      for (const k of fill) tryPushContract(c.id, k, isAway ? 'lunar' : 'score');
    }

    const notesByFarm = {};
    const homeFallbacks = homeSet
      .filter(x => bestOwned[x.rawName] && x.score < bestOwned[x.rawName].score)
      .map(x => `${bestOwned[x.rawName].baseName} הוקצה לחוזה → משתמש ב-${x.baseName}`);
    if (homeFallbacks.length) notesByFarm.home = homeFallbacks.join(' • ');

    for (const c of orderedContracts) {
      const fb = contractSets[c.id]
        .filter(x => bestOwned[x.rawName] && x.score < bestOwned[x.rawName].score)
        .map(x => `${bestOwned[x.rawName].baseName} שמור לחווה/חוזה אחר → משתמש ב-${x.baseName}`);
      if (fb.length) notesByFarm[c.id] = fb.join(' • ');
    }

    return { homeSet, contractSets, notesByFarm };
  }

  return {
    maxArtSlots,
    isVirt,
    isEnl,
    equippedHome,
    equippedEmptySlots,
    emptyEquippedDetails,
    socketableStones,
    canSocketNow: equippedEmptySlots > 0 && socketableStones.length > 0,
    stoneSocketCostNote: (equippedEmptySlots > 0 && socketableStones.length > 0)
      ? 'שים לב: עלות שיבוץ אבן = 5% מעלות הייצור של הארטיפקט + 10% מעלות הייצור של האבן.'
      : '',
    setDilithium,
    potentialDilithiumMult,
    setPassiveHome,
    setActivePrestige,
    setLunar,
    setLunarIhr: (() => {
      const awayAll = Object.keys(itemsByName)
        .filter(k => k !== 'THE_CHALICE' && k !== 'DILITHIUM_MONOCLE' && k !== 'TACHYON_DEFLECTOR' &&
                     k !== 'SHIP_IN_A_BOTTLE' && k !== 'LIGHT_OF_EGGENDIL' && k !== 'PUZZLE_CUBE' &&
                     k !== 'BEAK_OF_MIDAS' && bestLunar[k] && ((bestLunar[k].earnMultBase || 1) * (bestLunar[k].awayMult || 1)) > 1.001)
        .sort((a, b) => ((bestLunar[b].earnMultBase || 1) * (bestLunar[b].awayMult || 1)) - ((bestLunar[a].earnMultBase || 1) * (bestLunar[a].awayMult || 1)));
      return pickSet(['THE_CHALICE', ...awayAll], bestLunar);
    })(),
    setIHR,
    setDrones,
    getEquippedForFarmIndex,
    getContractSetFor,
    allocateGlobalSets,
    beakEnlNote: isEnl && bestOwned.BEAK_OF_MIDAS && bestOwned.BEAK_OF_MIDAS.level === 'GREATER'
      ? (bestOwned.BEAK_OF_MIDAS.rarity === 'COMMON'
          ? 'ב-Enlightenment: מספיק לשבץ אבן Clarity T3 אחת (50%) ב-Beak T4C כדי להגיע ל-100% GE מרחפנים.'
          : 'ב-Enlightenment: מספיק לשבץ אבן Clarity T2 אחת (25%) ב-Beak T4R/E/L כדי להגיע ל-100% GE מרחפנים.')
      : '',
    prestigeStoneAdvice,
    demoteList,
    craftTargets,
    missingKeyArts
  };
}
