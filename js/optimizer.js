import { EGG_ORDER, EGG_NAMES, EGG_DISCOVER_FV, EGG_UPGRADE_FV, HAB_NAMES, HAB_BASE_PRICES, getHabCopyBasePrice, VIRTUE_KEYS, fmt, fmtWait } from './constants.js';
import { lvMap, calcFarmPhysics, getActiveBoostsWithLiveRemaining } from './farmMath.js';
import { planCommonResearch, planInfrastructure, findTrivialInfraAlerts, planEpicAndGE, hasFastResearch } from './research.js';
import { analyzeArtifacts } from './artifacts.js';
import { analyzeShipsAndFuel, SHIP_ORDER } from './ships.js';
import { analyzeContracts, getBoostInfo } from './contracts.js';

const VIRT_FACILITY = {
  CURIOSITY: 'מחקר רגיל (Common Research) בלבד',
  INTEGRITY: 'לולים (Habitats) בלבד',
  KINDNESS: 'רכבי משלוח (Shipping Vehicles) בלבד',
  RESILIENCE: 'ממגורות (Silos / זמן אופליין) בלבד',
  HUMILITY: 'ספינות וארטיפקטים (Path of Virtue) בלבד'
};

export function calcVirtueShiftSECost(shifts, curSE) {
  const s = Math.max(0, Number(curSE) || 0);
  const n = Math.max(0, Number(shifts) || 0) + 1;
  const f = (s / 250000) * (Math.pow(n, 3) / 1728 + 5);
  return Math.floor(1e11 + 3 * f + Math.pow(2 * f, 0.9));
}

function analyzeEggProgression(backup, homePhys, ships) {
  const g = backup.game || {};
  const curEgg = homePhys.eggType || 'EDIBLE';
  const curIdx = EGG_ORDER.indexOf(curEgg);
  const fv = homePhys.farmValue || 0;

  if (homePhys.isVirt || curIdx < 0) {
    return { curEgg, curName: homePhys.eggName, canUpgradeEgg: false, highestEgg: null, stopForFuel: null, pct: 100 };
  }

  let highestIdx = curIdx;
  for (let i = curIdx + 1; i < EGG_ORDER.length; i++) {
    if (fv >= (EGG_UPGRADE_FV[i] || Infinity)) highestIdx = i;
    else break;
  }

  const nextIdx = curIdx < EGG_ORDER.length - 1 ? curIdx + 1 : -1;
  const nextEgg = nextIdx >= 0 ? EGG_ORDER[nextIdx] : null;
  const reqUpgradeFV = nextIdx >= 0 ? (EGG_UPGRADE_FV[nextIdx] || 0) : 0;
  const reqDiscoverFV = nextIdx >= 0 ? (EGG_DISCOVER_FV[nextIdx] || 0) : 0;
  const pct = reqUpgradeFV > 0 ? Math.min(100, (fv / reqUpgradeFV) * 100) : 100;

  // Check if curEgg or any intermediate egg up to highestIdx is needed by tankFillPlan ONLY when we can actually upgrade past curEgg!
  let stopForFuel = null;
  if (highestIdx > curIdx && ships.activePadNeedsCurEgg) {
    const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
    stopForFuel = {
      egg: curEgg,
      eggName: EGG_NAMES[curEgg] || curEgg,
      isCurrentEgg: true,
      holdForActivePad: true,
      highestName: targetName,
      reason: `יש ספינת ${ships.activePadShipName} באמצע תדלוק על כן השיגור שחסרים לה עוד ${fmt(ships.padMissingCurEgg)} ${EGG_NAMES[curEgg] || curEgg} — סיים לתדלק אותה${(ships.hasFuelTank && (ships.tank?.freeSpace || 0) >= 1e7) ? ` (ואם נשאר מקום במיכל, מלא עוד ${EGG_NAMES[curEgg] || curEgg})` : ''} לפני קפיצה ל-${targetName}.`
    };
  }
  if (!stopForFuel && highestIdx > curIdx && ships.hasFuelTank && ships.tankFillPlan?.targets?.length) {
    const curIsTankTarget = ships.tankFillPlan.targets.some(t => t.egg === curEgg);
    const otherStored = (ships.tank?.allStoredEggs || []).filter(x => x.egg !== curEgg && x.amount > 1e7);
    if (curIsTankTarget && otherStored.length && (ships.tank?.freeSpace || 0) < 1e7) {
      const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
      const curName = EGG_NAMES[curEgg] || curEgg;
      const otherNames = otherStored.map(x => `${fmt(x.amount)} ${x.name}`).join(' + ');
      stopForFuel = {
        egg: curEgg,
        eggName: curName,
        isCurrentEgg: true,
        holdForTankSwap: true,
        highestName: targetName,
        reason: `אתה על ${curName} שנדרשת במיכל ל-${ships.targetName}, והמיכל מלא כרגע ב-${otherNames}. רוקן את ה-${otherNames} (או העבר לספינה שחוזרת), מלא ${curName} במיכל, ורק אז קפוץ ל-${targetName}.`
      };
    }
  }
  if (!stopForFuel && highestIdx > curIdx && ships.hasFuelTank && ships.tank.freeSpace >= 1e7 && ships.tankFillPlan?.targets?.length) {
    const neededEggs = ships.tankFillPlan.targets.filter(t => t.toAdd > 0).map(t => t.egg);
    for (let i = curIdx; i <= highestIdx; i++) {
      if (neededEggs.includes(EGG_ORDER[i])) {
        const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
        const eName = EGG_NAMES[EGG_ORDER[i]] || EGG_ORDER[i];
        const isHighestEgg = i === highestIdx;
        stopForFuel = {
          egg: EGG_ORDER[i],
          eggName: eName,
          isCurrentEgg: i === curIdx,
          isHighestEgg,
          highestName: targetName,
          reason: i === curIdx
            ? `מלא קודם ${eName} במיכל לפני קפיצה ל-${targetName}.`
            : isHighestEgg
              ? `שדרג ל-${eName} ומלא בו את המיכל עבור ${ships.targetName}.`
              : `עצור ב-${eName} בדרך ל-${targetName} ומלא את המיכל.`
        };
        break;
      }
    }
  }
  if (!stopForFuel && highestIdx > curIdx && ships.hasFuelTank && ships.tankFillPlan?.sitEgg && !ships.holdShipForSE) {
    const sitIdx = EGG_ORDER.indexOf(ships.tankFillPlan.sitEgg);
    const sitLaunches = ships.tankFillPlan.tankOnlyLaunches || 0;
    if (ships.tankFillPlan.needPreFuelSitOnPad && sitIdx === curIdx) {
      const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
      stopForFuel = {
        egg: ships.tankFillPlan.sitEgg,
        eggName: ships.tankFillPlan.sitEggName,
        isCurrentEgg: true,
        holdForPreFuel: true,
        highestName: targetName,
        reason: (() => {
          const tCap = ships.tank?.capacity || 2e9;
          const tNames = (ships.tankFillPlan.targets || []).map(t => t.name).join(' + ');
          const extra = (ships.freeSlots >= 2 && tNames)
            ? ` (טריק מיכל: מלא גם את המיכל ב-${fmt(tCap)} ${ships.tankFillPlan.sitEggName} לפני הקפיצה; אחרי השיגור למעלה רוקן אותו לספינה #2 עם ${tNames} מייצור, ורק אז מלא את המיכל ב-${tNames}.)`
            : '';
          return `התחל ספינת ${ships.targetName} על כן השיגור ומלא בה את ה-${ships.tankFillPlan.sitEggName} (ישירות לספינה, לא למיכל של ${fmt(tCap)}) לפני קפיצה ל-${targetName} — שם תשלים את הדלק, תשגר ותמלא את המיכל.${extra}`;
        })()
      };
    } else if (sitLaunches >= 1 && sitIdx === curIdx) {
      const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
      stopForFuel = {
        egg: ships.tankFillPlan.sitEgg,
        eggName: ships.tankFillPlan.sitEggName,
        isCurrentEgg: true,
        holdForLaunches: sitLaunches,
        highestName: targetName,
        reason: `הישאר על ${ships.tankFillPlan.sitEggName} ושגר ${ships.targetName} (${sitLaunches} שיגורים זמינים במיכל) לפני קפיצה ל-${targetName}.`
      };
    } else if (ships.recommendedAction?.tankReady && sitIdx > curIdx && sitIdx <= highestIdx) {
      const targetName = EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx];
      stopForFuel = {
        egg: ships.tankFillPlan.sitEgg,
        eggName: ships.tankFillPlan.sitEggName,
        isCurrentEgg: false,
        highestName: targetName,
        reason: `המיכל מוכן! עצור ב-${ships.tankFillPlan.sitEggName} בדרך ל-${targetName} לשגר ${ships.targetName}.`
      };
    }
  }

  // Detect if user already upgraded past a required fuel tank egg with <1 launch stored
  let missedFuelEgg = null;
  if (ships?.hasFuelTank && ships?.tankFillPlan?.targets?.length) {
    const tankLaunches = Number(ships.tankFillPlan.tankOnlyLaunches ?? ships.tankOnlyLaunches ?? 0);
    if (tankLaunches < 1) {
      const missed = ships.tankFillPlan.targets.find(t => {
        const tIdx = EGG_ORDER.indexOf(t.egg);
        return tIdx >= 0 && tIdx < curIdx && Number(t.toAdd || 0) > 0;
      });
      if (missed) {
        missedFuelEgg = {
          egg: missed.egg,
          name: missed.name || EGG_NAMES[missed.egg] || missed.egg,
          toAdd: Number(missed.toAdd || 0)
        };
      }
    }
  }

  return {
    curEgg,
    curIdx,
    curName: EGG_NAMES[curEgg] || curEgg,
    nextEgg,
    nextName: nextEgg ? (EGG_NAMES[nextEgg] || nextEgg) : null,
    highestEgg: highestIdx > curIdx ? EGG_ORDER[highestIdx] : null,
    highestName: highestIdx > curIdx ? (EGG_NAMES[EGG_ORDER[highestIdx]] || EGG_ORDER[highestIdx]) : null,
    canUpgradeEgg: highestIdx > curIdx,
    reqDiscoverFV,
    reqUpgradeFV,
    pct,
    stopForFuel,
    missedFuelEgg
  };
}

function findCheapHabForFV(homeFarm, homePhys, eggProg, elv) {
  if (!homePhys || homePhys.isEnl || homePhys.isVirt) return null;
  if (!eggProg?.nextEgg || eggProg.canUpgradeEgg || eggProg.pct < 50 || eggProg.pct >= 100) return null;
  const habs = Array.isArray(homeFarm?.habs) ? homeFarm.habs : [];
  const maxTier = Math.min(HAB_BASE_PRICES.length - 1, HAB_NAMES.length - 1);
  const disc = Math.pow(0.95, Math.min(10, Number(elv?.cheaper_contractors || 0))) * Number(homePhys.habCostMods || 1);
  const cash = Number(homePhys.cash || 0);
  if (cash <= 0) return null;
  let best = null;
  for (let i = 0; i < Math.min(4, habs.length); i++) {
    const raw = Number(habs[i]);
    if (raw === 19 || !isFinite(raw)) continue;
    const curTier = Math.max(0, Math.floor(raw));
    if (curTier >= maxTier) continue;
    const nextTier = curTier + 1;
    const ownedNextTier = habs.filter(t => Number(t) === nextTier).length;
    const baseCost = Number(getHabCopyBasePrice(nextTier, ownedNextTier) || 0);
    if (baseCost <= 0) continue;
    const cost = baseCost * disc;
    if (cost <= cash * 0.5 && (!best || cost < best.cost)) {
      best = { slot: i + 1, curTier, nextTier, fromName: HAB_NAMES[curTier] || `Tier ${curTier}`, name: HAB_NAMES[nextTier] || `Tier ${nextTier}`, cost };
    }
  }
  return best;
}

function analyzePrestige(backup, homeFarm, homePhys, homeResPlan, eggProg, ships, events, elv, art = null) {
  const g = backup.game || {};
  const curSE = Number(g.soulEggsD || g.soulEggs || 0);
  const pMultEv = Number(events?.prestigeMultiplier || 1);
  const rawUnclaimedBase = Math.max(0, Number(homeFarm.unclaimedSoulEggsD || homeFarm.unclaimedSoulEggs || g.unclaimedSoulEggsD || g.unclaimedSoulEggs || 0));
  const prestigeCash = Math.max(Number(g.prestigeCashEarned || 0), Number(homeFarm.cashEarned || 0));
  const prestigeMult = 1 + 0.10 * (elv.prestige_bonus || 0);

  let estSE = 0;
  if (!homePhys.isEnl && !homePhys.isVirt && rawUnclaimedBase <= 0 && prestigeCash > 1e6) {
    const x = prestigeCash;
    let term = 0;
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e12), 0.15) - Math.pow(1e-6, 0.15));
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e21), 0.16) - Math.pow(1e6, 0.16));
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e30), 0.17) - Math.pow(1e15, 0.17));
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e39), 0.18) - Math.pow(1e24, 0.18));
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e48), 0.19) - Math.pow(1e33, 0.19));
    term += Math.max(0, Math.pow(1e-6 * Math.min(x, 1e60), 0.20) - Math.pow(1e42, 0.20));
    term += Math.max(0, Math.pow(1e-6 * x, 0.21) - Math.pow(1e54, 0.21));
    estSE = Math.floor(prestigeMult * pMultEv * term);
  }

  const unclaimedBaseSE = (homePhys.isEnl || homePhys.isVirt) ? 0 : Math.floor(rawUnclaimedBase);
  const seSource = rawUnclaimedBase > 0 ? 'backup' : 'estimate';
  // Phoenix Feather multiplies SE collected at Prestige; use the best feather
  // that would be equipped for the prestige set, else the equipped one.
  const featherItem = (art?.setActivePrestige || []).find(x => x.rawName === 'PHOENIX_FEATHER');
  const featherMult = Math.max(1, Number(featherItem?.featherMult || homePhys?.featherMult || 1));
  const unclaimedSE = (homePhys.isEnl || homePhys.isVirt)
    ? 0
    : Math.floor((rawUnclaimedBase > 0 ? rawUnclaimedBase * pMultEv : estSE) * featherMult);
  const totalAfter = curSE + unclaimedSE;
  const isFirstPrestige = curSE <= 0 && unclaimedSE > 0;
  const gainPct = curSE > 0 ? (unclaimedSE / curSE) * 100 : (unclaimedSE > 0 ? 100 : 0);
  // Decision gain: a first prestige (curSE=0) is an unbounded relative gain.
  const decisionGainPct = isFirstPrestige ? Infinity : gainPct;

  // Milestones that unlock major EoT speedups immediately upon Prestige
  const unlocksPad = !homePhys.isVirt && curSE < 10000 && totalAfter >= 10000;
  const unlocksTank = !homePhys.isVirt && curSE < 100000 && totalAfter >= 100000;
  const unlocksNextShip = !homePhys.isVirt && ships.nextUnlock && ships.nextUnlock.missingLaunches === 0 && ships.nextUnlock.missingSE > 0 && unclaimedSE >= ships.nextUnlock.missingSE;

  // Fix from v114: check wait time to the CHEAPEST meaningful upgrade in nextList (not only the most expensive top-ROI one!)
  const hasAffordable = homeResPlan.affordableList.length > 0;
  const nextList = homeResPlan.nextList || [];
  let cheapestNext = null;
  for (const item of nextList) {
    if (!cheapestNext || item.cost < cheapestNext.cost) cheapestNext = item;
  }
  const activeMinsToCheapest = cheapestNext ? (cheapestNext.activeWaitMins ?? Infinity) : 0;
  const idleMinsToCheapest = cheapestNext ? (cheapestNext.idleWaitMins ?? Infinity) : 0;

  const withinReach = !hasAffordable && cheapestNext && isFinite(activeMinsToCheapest) && (activeMinsToCheapest < 4 || homePhys.cash >= cheapestNext.cost * 0.75);
  const wallActMin = homePhys.habPct < 35 ? 20 : 10;
  const wallIdleMin = homePhys.habPct < 35 ? 120 : 60;
  const hitTimeWall = homePhys.estPopNow >= 1000 && !hasAffordable && !withinReach && cheapestNext && eggProg.pct < 88 && (activeMinsToCheapest >= wallActMin || idleMinsToCheapest >= wallIdleMin);
  const pMult = events.prestigeMultiplier || 1;
  const prestigeEndMs = Number(events?.endTimes?.prestige || 0);
  const prestigeEvRemSec = (pMult > 1 && prestigeEndMs > 0) ? Math.max(0, (prestigeEndMs - Date.now()) / 1000) : null;
  const prestigeEvEndingSoon = prestigeEvRemSec !== null && prestigeEvRemSec > 0 && prestigeEvRemSec <= 45 * 60;
  const evEndingMinPct = pMult >= 3 ? 5 : 8;
  const evEndingReady = prestigeEvEndingSoon && unclaimedSE > 0 && decisionGainPct >= evEndingMinPct;
  const bigGainThreshold = pMult > 1 ? 25 : 35;
  const evBigReady = pMult > 1 && homePhys.estPopNow >= 1000 && !hasAffordable && eggProg.pct < 80 && (
    (pMult >= 3 && decisionGainPct >= 50) || (decisionGainPct >= 40 && activeMinsToCheapest >= 3)
  );
  const bigGainReady = evBigReady || (homePhys.estPopNow >= 1000 && !hasAffordable && !withinReach && eggProg.pct < 88 && activeMinsToCheapest >= 8 && decisionGainPct >= bigGainThreshold);

  const isLate = homePhys.ebPercent >= 1e19;
  const minGainPct = isLate ? 10 : (curSE < 1000 ? 50 : (curSE < 1e6 ? 20 : 12));
  // Absolute-gain condition: with no next research to wait for, a large SE
  // gain alone justifies prestiging (previously hitTimeWall/bigGainReady
  // both required a cheapestNext, so this state never recommended prestige).
  const absoluteGainReady = homePhys.estPopNow >= 1000 && !hasAffordable && !cheapestNext
    && unclaimedSE > 0 && decisionGainPct >= Math.max(minGainPct, 25);

  let status = 'push', title = 'המשך בריצה הנוכחית', reason = '';
  if (homePhys.isEnl || homePhys.isVirt) {
    status = 'hold';
    title = homePhys.isEnl ? 'דחיפת Enlightenment 10B (ללא Prestige)' : 'עבודה בתוך Path of Virtue (ללא Prestige)';
    reason = 'אל תבצע Prestige עד להשלמת היעד הנוכחי.';
  } else if (unlocksNextShip) {
    status = 'ready';
    title = `בצע Prestige עכשיו לפתיחת ${ships.nextUnlock.name}! (+${fmt(unclaimedSE)} SE)`;
    reason = `ביצוע Prestige יביא אותך ל-${fmt(totalAfter)} SE ויפתח מיד את הספינה הבאה (${ships.nextUnlock.name}).`;
  } else if (unlocksTank) {
    status = 'ready';
    title = `בצע Prestige עכשיו לפתיחת מיכל הדלק! (+${fmt(unclaimedSE)} SE)`;
    reason = `ביצוע Prestige יחצה את רף 100K SE ויפתח את מיכל הדלק.`;
  } else if (unlocksPad) {
    status = 'ready';
    title = `בצע Prestige עכשיו לפתיחת כן השיגור! (+${fmt(unclaimedSE)} SE)`;
    reason = `ביצוע Prestige יחצה את רף 10K SE ויפתח שיגור ספינות.`;
  } else if (evEndingReady) {
    const bestLens = (art?.setDrones || []).find(x => x.rawName === 'MERCURYS_LENS') ||
      (art?.equippedHome || []).find(x => x.rawName === 'MERCURYS_LENS') || null;
    const curLensMult = Math.max(1, Number(homePhys?.mercurysLensMult || 1));
    const estLensMult = bestLens ? Math.max(curLensMult, 1.10) : curLensMult;
    const fvWithLens = Number(homePhys?.farmValue || 0) * (estLensMult / curLensMult);
    const lensCanUnlockNextEgg = !!(eggProg?.nextEgg && !eggProg.canUpgradeEgg && bestLens && curLensMult < estLensMult && fvWithLens >= Number(eggProg.reqUpgradeFV || Infinity));
    const nearNextEggAtEnd = !!(eggProg?.nextEgg && !eggProg.canUpgradeEgg && eggProg.pct >= 75);
    status = 'ready';
    if (lensCanUnlockNextEgg) {
      title = `שים Mercury's Lens עכשיו ועלה ל-${eggProg.nextName} לפני ש-×${pMult} נגמר!`;
      reason = `השווי שלך (${fmt(homePhys.farmValue)}) קרוב מאוד ל-${fmt(eggProg.reqUpgradeFV)} — הרכבת העדשה תקפיץ אותך לביצה הבאה מיד. בצע Prestige לפני סיום ה-×${pMult} (בעוד ~${fmtWait(prestigeEvRemSec / 60)}).`;
    } else if (nearNextEggAtEnd) {
      title = `אוונט ×${pMult} מסתיים בעוד ~${fmtWait(prestigeEvRemSec / 60)} — בצע Prestige עכשיו (+${fmt(unclaimedSE)} SE • +${gainPct.toFixed(0)}%)`;
      reason = `אתה כבר ב-${eggProg.pct.toFixed(0)}% ל-${eggProg.nextName}, אבל אם לא תספיק לעלות (אפילו עם Mercury's Lens) לפני סוף האוונט תפסיד מכפיל ×${pMult} ותצטרך פי ${pMult} רווח רק כדי לחזור לאותה נקודה.`;
    } else {
      title = `אוונט ×${pMult} מסתיים בעוד ~${fmtWait(prestigeEvRemSec / 60)} — בצע Prestige עכשיו (+${fmt(unclaimedSE)} SE • +${gainPct.toFixed(0)}%)`;
      reason = `נותר מעט זמן למכפיל ה-×${pMult} — עדיף לנעול רווח של +${gainPct.toFixed(0)}% עכשיו במקום להפסיד את האוונט.`;
    }
  } else if ((hitTimeWall && decisionGainPct >= minGainPct) || bigGainReady || absoluteGainReady) {
    status = 'ready';
    title = evBigReady && !(hitTimeWall && decisionGainPct >= minGainPct)
      ? `אירוע ×${pMult} Prestige — בצע Prestige עכשיו (+${fmt(unclaimedSE)} SE • +${gainPct.toFixed(0)}%)`
      : `הגעת לקיר — בצע Prestige עכשיו (+${fmt(unclaimedSE)} SE • +${gainPct.toFixed(0)}%)`;
    reason = cheapestNext
      ? `השדרוג הזול הקרוב (${cheapestNext.r.name}) בעוד ~${fmtWait(activeMinsToCheapest)} אקטיבי — ${pMult > 1 ? `עדיף כבר לנצל ×${pMult} SE` : `וכבר צברת תוספת יפה של SE (+${gainPct.toFixed(0)}%)`}.`
      : `צברת תוספת יפה של SE (+${gainPct.toFixed(0)}%).`;
  } else if (eggProg.missedFuelEgg && !withinReach) {
    status = 'ready';
    title = `פרסטיז׳ מוקדם לתדלוק ${eggProg.missedFuelEgg.name} (+${fmt(unclaimedSE)} SE)`;
    reason = `עלית מעל ${eggProg.missedFuelEgg.name} בלי למלא את המיכל (חסרים ${fmt(eggProg.missedFuelEgg.toAdd)}), ואין מספיק דלק לשיגור אחד — עדיף לרדת עכשיו כדי לא להשאיר את הספינות מושבתות.`;
  } else if (withinReach) {
    title = `המשך בריצה — שדרוג בהישג יד (${cheapestNext.r.name})`;
    reason = `השדרוג הקרוב במרחק ~${fmtWait(activeMinsToCheapest)} אקטיבי • צבור בריצה: +${fmt(unclaimedSE)} SE (+${gainPct.toFixed(1)}%).`;
  } else {
    reason = `צבור בריצה: +${fmt(unclaimedSE)} SE (+${gainPct.toFixed(1)}%)${cheapestNext && isFinite(activeMinsToCheapest) ? ` • שדרוג קרוב בעוד ~${fmtWait(activeMinsToCheapest)}` : ''}.`;
  }

  const blockingNext = cheapestNext && isFinite(activeMinsToCheapest)
    ? { name: cheapestNext.r.name, activeWaitMins: activeMinsToCheapest, cost: cheapestNext.cost }
    : null;
  return { curSE, unclaimedSE, unclaimedBaseSE, seSource, featherMult, isFirstPrestige, absoluteGainReady, totalAfter, gainPct, status, title, reason, unlocksNextShip, hitTimeWall, withinReach, evBigReady, evEndingReady, prestigeEvRemSec, prestigeEvEndingSoon, missedFuelEgg: eggProg.missedFuelEgg || null, blockingNext };
}

function analyzeEndgameAndVirtue(backup, homePhys, art, collegg) {
  const g = backup.game || {};
  const curSE = Number(g.soulEggsD || g.soulEggs || 0);
  const peCount = Number(g.eggsOfProphecy || 0);

  // Diamond Trophies (10B)
  const levels = Array.isArray(g.trophyLevels) ? g.trophyLevels : [];
  let completedTrophies = 0;
  let nextTrophy = null;
  for (let i = 17; i >= 0; i--) {
    if ((levels[i] || 0) >= 5) completedTrophies++;
    else if (!nextTrophy) nextTrophy = { idx: i, eggId: EGG_ORDER[i], name: EGG_NAMES[EGG_ORDER[i]] };
  }

  // Enlightenment 10B readiness
  const habCol = collegg?.mults?.habCap || 1;
  const bestGusset = art.equippedHome.find(x => x.rawName === 'ORNATE_GUSSET') || null;
  const enlPossible = homePhys.ebPercent >= 1e20; // rough rule-of-thumb readiness for 10B Enlightenment

  // Path of Virtue (Eggs of Truth - EoT)
  const virtue = backup.virtue || {};
  const eovArr = Array.isArray(virtue.eovEarned) ? virtue.eovEarned.map(Number) : [];
  const totalEoT = eovArr.reduce((s, x) => s + (x || 0), 0);
  const shifts = Number(virtue.shiftCount ?? virtue.shifts ?? 0);
  const nextShiftSECost = calcVirtueShiftSECost(shifts, curSE);
  const minEoTPerShift = shifts < 15 ? 3 : shifts < 35 ? 2 : 1;

  const virtPerEgg = VIRTUE_KEYS.map((k, idx) => ({
    egg: k,
    name: k.charAt(0) + k.slice(1).toLowerCase(),
    eot: eovArr[idx] || 0,
    facility: VIRT_FACILITY[k]
  }));

  // Readiness for Path of Virtue (fastest route to all 490 EoT)
  const virtueUnlocked = curSE >= 100000;
  let eotRoadmapNote = '';
  if (homePhys.isVirt) {
    eotRoadmapNote = `אתה בתוך Path of Virtue (${totalEoT}/490 EoT, ${shifts} Shifts). צבור לפחות +${minEoTPerShift} EoT לפני Shift (עלות Shift הבא: ${fmt(nextShiftSECost)} SE).`;
  } else if (homePhys.ebPercent < 1e15) {
    eotRoadmapNote = `בניית בסיס ל-EoT: כרגע אתה ב-${fmt(homePhys.ebPercent)}% EB (${peCount} PE). הגדל SE דרך Prestige, פתח את Quintillion → Henerprise/Henliner לארטיפקטים, ואסוף PE מחוזים לפני כניסה רצינית ל-Virtue.`;
  } else if (completedTrophies < 18) {
    eotRoadmapNote = `שלב הגביעים (Diamond Trophies): השלמת ${completedTrophies}/18 — השלם גביעי יהלום (Universe → Edible) ל-PE קלים לפני/במקביל ל-Virtue.`;
  } else {
    eotRoadmapNote = `מוכן ל-Path of Virtue! יש לך ${totalEoT}/490 EoT. עלות Shift ראשון: ${fmt(nextShiftSECost)} SE.`;
  }

  return {
    trophies: { eligible: homePhys.ebPercent >= 1e13, completed: completedTrophies, nextTrophy },
    enlPossible,
    virtue: {
      unlocked: virtueUnlocked,
      inVirtue: homePhys.isVirt,
      totalEoT,
      shifts,
      nextShiftSECost,
      minEoTPerShift,
      perEgg: virtPerEgg,
      roadmapNote: eotRoadmapNote
    }
  };
}

function planHomePrestigeBoosts(backup, homeFarm, homePhys, prestige, art, events, hasAffordable = false) {
  const g = backup.game || {};
  const maxSlots = g.permitLevel >= 1 ? 5 : 2;
  const nowSec = Date.now() / 1000;
  const active = getActiveBoostsWithLiveRemaining(homeFarm, backup, nowSec)
    .map(ab => ({ ...getBoostInfo(ab.id), timeRemaining: ab.timeRemaining, endMs: ab.endMs }));
  const seNow = Math.round(Number(g.soulEggsD || g.soulEggs || 0));
  if (active.length) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('egg_v2_boosted_se', String(seNow)); } catch (_) {}
    const desc = active.map(x => `${x.name} (${Math.max(1, Math.round(x.timeRemaining / 60))} דק׳)`).join(' + ');
    return {
      active: true,
      readyToBoost: false,
      combo: [],
      summary: `בוסט פעיל בחווה (${desc}) — הרץ תרנגולות ידנית!`,
      detail: `הרכב סט פרסטיז׳ פעיל (${(art.setActivePrestige || []).map(x => x.name).join(' + ') || 'הכי טוב שיש'}) ושמור את הבוסטים הנדירים להמשך.`
    };
  }

  let boostedRunSE = 0;
  try { boostedRunSE = Number((typeof localStorage !== 'undefined' && localStorage.getItem('egg_v2_boosted_se')) || 0); } catch (_) {}
  if (boostedRunSE > 0 && Math.abs(seNow - boostedRunSE) < 10) {
    return {
      active: false,
      readyToBoost: false,
      alreadyBoostedRun: true,
      combo: [],
      summary: 'סבב הבוסטים לריצה זו כבר הושלם — בצע Prestige!',
      detail: 'הבוסטים כבר הופעלו בריצה הנוכחית; אל תפעיל סבב נוסף לפני Prestige.'
    };
  }

  const se = Number(g.soulEggsD || g.soulEggs || 0);
  const is2x = (events?.prestigeMultiplier || 1) > 1;
  const owned = (g.boosts || []).filter(bo => (bo.boostId || bo.id) && (bo.count || 0) > 0)
    .map(bo => ({ ...getBoostInfo(bo.boostId || bo.id), count: Number(bo.count || 0) }));

  // Reserve guard: never burn ultra-rare 500x Soul Beacon or 50x Boost Beacon early; always keep >=1 of mid-rare boosts
  const allow500x = se >= 1e12 || (is2x && owned.some(x => x.cat === 'soul' && x.power >= 500 && x.count >= 3));
  const allowMidRare = is2x || se >= 1e7;

  const pickSafe = (cat, minP, maxP, keepOne = false) => owned
    .filter(x => x.cat === cat && x.power >= minP && x.power <= maxP && (!keepOne || x.count > 1))
    .sort((a, b) => b.power - a.power)[0] || null;

  const soul = (allow500x ? pickSafe('soul', 500, 9999, true) : null)
    || (allowMidRare ? pickSafe('soul', 50, 499, true) : null)
    || pickSafe('soul', 1, 49, false);

  const feed = (allowMidRare ? pickSafe('feed', 50, 999, true) : null)
    || pickSafe('feed', 1, 49, false);

  const beacon = (allow500x ? pickSafe('beacon', 50, 999, true) : null)
    || (allowMidRare ? pickSafe('beacon', 10, 49, true) : null)
    || pickSafe('beacon', 2, 9, false);

  const combo = [];
  if (soul) combo.push(soul);
  if (feed && combo.length < maxSlots) combo.push(feed);
  if (beacon && combo.length < maxSlots) combo.push(beacon);

  const readyToBoost = !homePhys.isVirt && !homePhys.isEnl && prestige.status === 'ready' && !hasAffordable && (!prestige.withinReach || !!prestige.evBigReady);
  if (!readyToBoost || !combo.length) {
    let waitNote;
    if (!combo.length) waitNote = 'אין כרגע בוסטים מתאימים במלאי; שמור בוסטים נדירים לאירוע Prestige כפול.';
    else if (homePhys.isVirt || homePhys.isEnl) waitNote = 'לא מפעילים בוסטים עכשיו כי אתה ביעד מיוחד בלי Prestige; הם יהיו משתלמים רק בסוף ריצה רגילה, ממש לפני Prestige.';
    else if (hasAffordable) waitNote = 'לא מפעילים בוסטים עכשיו כי יש מחקר זמין לקנייה; קודם קנה אותו, והבוסטים יהיו משתלמים בסוף הריצה, ממש לפני Prestige.';
    else if (prestige.withinReach && prestige.blockingNext) waitNote = `לא מפעילים בוסטים עכשיו כי המחקר הבא (${prestige.blockingNext.name}) קרוב, בעוד כ-${Math.max(1, Math.round(prestige.blockingNext.activeWaitMins))} דקות; קנה אותו קודם. הבוסטים יהיו משתלמים כשהריצה תיתקע ותהיה מוכן ל-Prestige.`;
    else if (prestige.status !== 'ready') waitNote = `לא מפעילים בוסטים עכשיו כי הריצה עדיין מתקדמת והרווח מהם יגדל בהמשך; כרגע צברת +${prestige.gainPct.toFixed(0)}% SE. הם יהיו משתלמים כשההתקדמות תאט ותהיה מוכן ל-Prestige.`;
    else waitNote = 'הבוסטים יהיו משתלמים ממש לפני Prestige, כשאין עוד מחקר קרוב לקנות.';
    return {
      active: false,
      readyToBoost: false,
      combo: [],
      waitNote,
      summary: combo.length ? `שמור בוסטים לרגע שלפני Prestige (${combo.map(x => x.name).join(' + ')})` : 'שמור בוסטים נדירים (50x/500x) לאירועי 2x Prestige',
      detail: 'הבוסטים הנדירים שמורים אוטומטית (נשמר לפחות עותק רזרבי במלאי).'
    };
  }

  const setNames = (art.setActivePrestige || []).map(x => x.name).join(' + ') || 'הכי טוב במלאי';
  return {
    active: false,
    readyToBoost: true,
    combo,
    summary: `לפני Prestige: הפעל ${combo.map(x => x.name).join(' + ')}`,
    detail: `הרכב ${setNames}, הרץ תרנגולות ידנית כל זמן הבוסט, ואז בצע Prestige (בוסטים נדירים שמורים בצד).`
  };
}

export function buildOptimalNextSteps(state, manualOpts = {}) {
  const b = state.backup || {};
  const g = b.game || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};
  const isVirt = VIRTUE_KEYS.includes(homeFarm.eggType);

  const collegg = manualOpts.collegg;
  const events = { ...(state.periodicals?.events || {}), ...(manualOpts.eventsOverride || {}) };
  const customEggs = state.periodicals?.customEggs || [];
  const serverContracts = state.periodicals?.serverContracts || [];
  const elv = lvMap(g.epicResearch);

  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs });
  const art = analyzeArtifacts(b, state.researches, homeFarm, homePhys, isVirt);
  const homeResPlan = planCommonResearch(state.researches, homeFarm, elv, homePhys, events, { keepOneWD: !homePhys.isEnl });
  const homeInfra = [...planInfrastructure(homePhys), ...findTrivialInfraAlerts(homeFarm, homePhys, b, elv, 1)];
  const ships = analyzeShipsAndFuel(b, homeFarm, homePhys, events, { shipTarget: manualOpts.shipTarget || 'auto' });
  const epicGE = planEpicAndGE(b, state.researches, homePhys, events, {
    curSE: Number(g.soulEggsD || g.soulEggs || 0),
    shipIdx: Math.max(0, SHIP_ORDER.indexOf(ships.target)),
    permitTier: g.permitLevel >= 1 ? 3 : 1
  });
  const contracts = analyzeContracts(state, art, collegg, homePhys, manualOpts.contractOffline || {}, manualOpts.manualCustomEggs || {});
  const eggProg = analyzeEggProgression(b, homePhys, ships);
  const prestige = analyzePrestige(b, homeFarm, homePhys, homeResPlan, eggProg, ships, events, elv, art);
  const cheapHabForFV = findCheapHabForFV(homeFarm, homePhys, eggProg, elv);
  const endgame = analyzeEndgameAndVirtue(b, homePhys, art, collegg);

  // Unified priority queue (lower prio = do first!)
  const actions = [];

  if ((g.unclaimedEggsOfProphecy || 0) > 0 || (g.uncliamedGoldenEggs || 0) > 0) {
    actions.push({ prio: 5, sec: 'home', title: 'אסוף Prophecy / Golden Eggs שממתינות בחווה', detail: 'מוכנות לאיסוף מיידי.' });
  }

  // Egg upgrade or Fuel Stop on the way up
  if (eggProg.stopForFuel) {
    const sf = eggProg.stopForFuel;
    actions.push({
      prio: 9,
      sec: 'ships',
      title: sf.holdForTankSwap
        ? `הישאר על ${sf.eggName} למילוי המיכל עבור ${ships.targetName} (לפני קפיצה ל-${sf.highestName})`
        : sf.holdForActivePad
        ? `סיים תדלוק ${sf.eggName} לספינה על כן השיגור (לפני קפיצה ל-${sf.highestName})`
        : sf.holdForPreFuel
        ? `לפני קפיצה ל-${sf.highestName}: תדלק ${sf.eggName} לספינה על כן השיגור`
        : sf.holdForLaunches
        ? `הישאר על ${sf.eggName} לשיגור ${ships.targetName} (${sf.holdForLaunches} שיגורים במיכל)`
        : sf.isCurrentEgg
          ? `מלא קודם ${sf.eggName} במיכל לפני קפיצה ל-${sf.highestName}`
          : sf.isHighestEgg
            ? `שדרג ל-${sf.eggName} ומלא בו את המיכל (${ships.targetName})`
            : `עצור ב-${sf.eggName} בדרך למעלה למילוי המיכל (לפני ${sf.highestName})`,
      detail: sf.reason
    });
  } else if (eggProg.canUpgradeEgg) {
    actions.push({
      prio: 10,
      sec: 'home',
      title: `שדרג ביצה ל-${eggProg.highestName}`,
      detail: `שווי החווה (${fmt(homePhys.farmValue)}) עבר את הסף — מעבר ביצה יקפיץ משמעותית את ההכנסות וה-SE.`
    });
  }

  const readyToAdvanceEgg = !!(eggProg.canUpgradeEgg && !eggProg.stopForFuel);
  const prestigeBoosts = planHomePrestigeBoosts(b, homeFarm, homePhys, prestige, art, events, homeResPlan.affordableList.length > 0);

  const boostBeforePrestige = !!(prestigeBoosts.active || (prestigeBoosts.readyToBoost && !readyToAdvanceEgg));
  if (boostBeforePrestige) {
    actions.push({ prio: prestigeBoosts.active ? 10 : 11, sec: 'prestige', title: prestigeBoosts.summary, detail: prestigeBoosts.detail });
  }

  // Prestige milestone / wall (always after active/recommended boosts)
  if (prestige.status === 'ready') {
    const pTitle = boostBeforePrestige
      ? `אחרי סיום הבוסטים: בצע Prestige (+${fmt(prestige.unclaimedSE)} SE • +${prestige.gainPct.toFixed(0)}%)`
      : prestige.title;
    actions.push({ prio: 12, sec: 'prestige', title: pTitle, detail: prestige.reason });
  }

  // Cheap habitat upgrade to boost Farm Value toward next egg
  if (cheapHabForFV) {
    actions.push({
      prio: 13,
      sec: 'home',
      title: `שדרג לול ${cheapHabForFV.fromName} ל-${cheapHabForFV.name} (${fmt(cheapHabForFV.cost)}) לדחיפת Farm Value`,
      detail: `אתה ב-${eggProg.pct.toFixed(0)}% מ-${eggProg.nextName} — הגדלת קיבולת לולים זולה מעלה את ה-Farm Value (וגם כסף מרחפנים ומתנות) גם כשיש עדיין מקום פנוי.`
    });
  }

  // Returned ships or ready launches
  if (ships.readyCount > 0) {
    actions.push({ prio: 14, sec: 'ships', title: `אסוף ${ships.readyCount} ספינות שחזרו`, detail: 'פנה מקום לשיגור הבא.' });
  }
  if (ships.freeSlots > 0 && (ships.recommendedAction.type === 'LAUNCH_BEST' || ships.recommendedAction.type === 'LAUNCH_SAFE_FALLBACK')) {
    actions.push({ prio: 16, sec: 'ships', title: ships.recommendedAction.title, detail: ships.recommendedAction.detail });
  } else if (ships.freeSlots > 0 && ships.recommendedAction.type === 'REFUEL' && !ships.recommendedAction.tankReady && ships.tankFillPlan && !readyToAdvanceEgg && !eggProg.stopForFuel && !eggProg.missedFuelEgg) {
    actions.push({ prio: 21, sec: 'ships', title: ships.recommendedAction.title, detail: ships.recommendedAction.detail });
  }


  // Home Farm + Active Contracts Global Unique-Artifact Allocation
  const droneEv = (events?.droneMultiplier || 1) > 1;
  const usePrestigeArt = !!(prestigeBoosts.active || (prestigeBoosts.readyToBoost && !readyToAdvanceEgg)) && (art.setActivePrestige?.length > 0);
  const homeOffline = !!manualOpts.homeOffline;
  const liveHomeBoosts = getActiveBoostsWithLiveRemaining(homeFarm, b, Date.now() / 1000);
  const hasActiveHomeTachyon = liveHomeBoosts.some(ab => String(ab.id || '').startsWith('tachyon'));
  const hasChaliceOwned = !homePhys.isEnl && (art.setIHR || []).some(x => x.rawName === 'THE_CHALICE');
  const hasLunarTotem = !homePhys.isEnl && (art.setLunar || []).some(x => x.rawName === 'LUNAR_TOTEM');
  const homeHasFastRes = hasFastResearch(homeResPlan);
  const preferOfflineIhr = hasChaliceOwned && (hasActiveHomeTachyon || (homePhys.habPct < 40 && !prestige.withinReach && !homeHasFastRes));
  const homeMode = usePrestigeArt
    ? 'activePrestige'
    : (homeOffline && !homePhys.isEnl && preferOfflineIhr)
      ? 'lunarIhr'
      : (homeOffline && hasLunarTotem)
        ? 'lunar'
        : ((droneEv && art.setDrones?.length) ? 'drones' : 'passive');
  const homeCtx = {
    baseMaxRCB: homePhys.baseMaxRCB || 5,
    eggBasePerSec: homePhys.eggActiveBasePerSec || 0,
    droneBasePerSec: homePhys.droneCashRealisticBasePerSec || homePhys.droneCashBasePerSec || 0,
    hasActiveTachyon: hasActiveHomeTachyon
  };
  const dronesDominateHome = !usePrestigeArt && !homeOffline && !droneEv &&
    homeCtx.droneBasePerSec > homeCtx.eggBasePerSec * 2;

  const alloc = art.allocateGlobalSets
    ? art.allocateGlobalSets({
        homeMode,
        homeCtx,
        contracts: contracts.activeList
          .filter(c => !c.waitingCoop && c.artSet)
          .map(c => ({ id: c.id, stage: c.artSet.stage, isEarnBoost: !!c.artSet.isEarnBoost, hasPE: c.hasPE, pointsOnly: c.pointsOnly, habPct: c.physics?.habPct || 0, baseMaxRCB: c.physics?.baseMaxRCB || 5, eggBasePerSec: c.physics?.eggActiveBasePerSec || 0, droneBasePerSec: c.physics?.droneCashRealisticBasePerSec || c.physics?.droneCashBasePerSec || 0 }))
      })
    : null;

  if (alloc) {
    for (const c of contracts.activeList) {
      if (!c.waitingCoop && c.artSet && alloc.contractSets[c.id]) {
        const rec = alloc.contractSets[c.id];
        const cEqSig = (c.artSet.equipped || []).map(x => `${x.rawName}:${x.score}`).sort().join('|');
        const cRecSig = rec.map(x => `${x.rawName}:${x.score}`).sort().join('|');
        c.artSet.recommended = rec;
        c.artSet.needsChange = !!(rec.length && cEqSig !== cRecSig);
        c.artSet.allocNote = alloc.notesByFarm?.[c.id] || '';
      }
    }
  }

  const targetArtSet = alloc?.homeSet
    ? alloc.homeSet
    : (usePrestigeArt
      ? art.setActivePrestige
      : (homeMode === 'lunarIhr'
        ? (art.setLunarIhr || art.setIHR || [])
        : (homeMode === 'lunar'
          ? (art.setLunar || [])
          : ((droneEv && art.setDrones?.length) ? art.setDrones : (art.setPassiveHome || [])))));
  const artModeLabel = usePrestigeArt
    ? (prestigeBoosts.active ? 'בוסט פרסטיז׳ פעיל' : 'הכנה ל-Prestige')
    : (homeMode === 'lunarIhr'
      ? (hasActiveHomeTachyon ? 'סט אופליין (Tachyon פעיל — דגירה + הכנסה)' : 'סט אופליין (לולים נמוכים — דגירה + הכנסה)')
      : (homeMode === 'lunar'
        ? 'סט אופליין (כסף ו-SE)'
        : (droneEv ? 'איוונט רחפנים פעיל' : (dronesDominateHome ? 'סט אונליין (רחפנים מובילים הכנסה)' : 'סט אונליין (הרצת תרנגולות)'))));
  const eqSig = (art.equippedHome || []).map(x => `${x.rawName}:${x.score}`).sort().join('|');
  const recSig = targetArtSet.map(x => `${x.rawName}:${x.score}`).sort().join('|');
  const homeArtNeedsChange = !!(targetArtSet.length && eqSig !== recSig);
  const previewOfflineSet = (homeMode === 'lunar' || homeMode === 'lunarIhr' || homePhys.isEnl)
    ? []
    : (preferOfflineIhr && art.setLunarIhr?.length ? art.setLunarIhr : (hasLunarTotem ? art.setLunar : []));
  const homeArtCheck = {
    modeLabel: artModeLabel,
    equipped: art.equippedHome || [],
    recommended: targetArtSet,
    offlineSet: previewOfflineSet,
    needsChange: homeArtNeedsChange,
    allocNote: alloc?.notesByFarm?.home || ''
  };


  // Infrastructure alerts on Home Farm (skip if leaving this egg right now)
  if (!readyToAdvanceEgg) {
    for (const inf of homeInfra) {
      actions.push({ prio: inf.level === 'alert' ? 15 : 22, sec: 'research', title: inf.title, detail: inf.detail });
    }
  }

  // Common Research on Home Farm (skip if leaving this egg right now)
  if (!readyToAdvanceEgg && homeResPlan.affordableList.length > 0) {
    const top3 = homeResPlan.affordableList.slice(0, 3).map(x => `${x.r.name} → ${x.to}`).join(' • ');
    actions.push({
      prio: 18,
      sec: 'research',
      title: `שדרג מחקרים בחווה (${homeResPlan.totalLevelsBought} רמות)`,
      detail: top3
    });
  }

  // Active running contracts (aligned with focusPlan active-vs-offline recommendation)
  const fpPrimaryId = contracts.focusPlan?.primaryId || null;
  for (const c of contracts.activeList) {
    if (c.waitingCoop) continue;
    const fMode = c.focus?.mode || '';
    const isPrimary = !!(fpPrimaryId && c.id === fpPrimaryId);
    const cPrio = c.boostPlan?.stage === 'ACTIVE_EARNINGS_BOOST'
      ? 8
      : c.physics?.shipBottleneck
        ? 13
        : (isPrimary && fMode !== 'OFFLINE')
          ? 16
          : fMode === 'OFFLINE'
            ? 32
            : (c.hasPE ? 20 : 26);
    const tag = (contracts.activeList.filter(x => !x.waitingCoop).length > 1 && c.focus?.label)
      ? ` [${c.focus.label}]`
      : '';
    actions.push({
      prio: cPrio,
      sec: 'contracts',
      title: `חוזה ${c.name}${tag}: ${c.nextStep}`,
      detail: `יעדים: ${c.achieved}/${c.totGoals}${c.liveCoop ? ` • קבוצה ${c.liveCoop.pctDone.toFixed(0)}%` : ''}${c.focus?.reason && isPrimary ? ` • ${c.focus.reason}` : ''}`
    });
  }

  // Available priority contracts (Colleggtibles / PE / New)
  const topAvail = contracts.availList.find(av => av.prio <= 2);
  if (topAvail && contracts.slots.slotsFree > 0) {
    actions.push({
      prio: 17,
      sec: 'contracts',
      title: `הצטרף לחוזה: ${topAvail.name}`,
      detail: `פרסים: ${topAvail.rewardsText || 'פרסים חדשים'} (מומלץ דרך קבוצה ב-Discord/Reddit).`
    });
  }

  // Epic / GE recommendation
  if (epicGE.geRecommendation.action === 'BUY_EPIC_NOW' || epicGE.geRecommendation.action === 'BUY_HYPERLOOP') {
    actions.push({ prio: 19, sec: 'epic', title: epicGE.geRecommendation.title, detail: epicGE.geRecommendation.detail });
  }

  // Stone Slotting ROI Gate (only promote to Home when worthwhile vs Epic Research)
  const hasStrongLooseStone = (art.looseStones || []).some(s =>
    (s.level === 'NORMAL' || s.level === 'GREATER') ||
    (s.rawName === 'DILITHIUM_STONE' && s.level !== 'INFERIOR')
  );
  const epicNeedsGE = (epicGE.buyList || []).length > 0 || (epicGE.saveTarget && !epicGE.saveTarget.pureHold);
  const socketWorthNow = !!(art.canSocketNow && (hasStrongLooseStone || !epicNeedsGE));
  if (art.canSocketNow) {
    art.socketWorthNow = socketWorthNow;
    art.socketAdviceNote = socketWorthNow
      ? `סלוטים ריקים לשבץ אבנים: ${(art.emptyEquippedDetails || []).join(', ')}`
      : `עדיף כרגע לשמור GE ל-Epic Research לפני שיבוץ (${(art.emptyEquippedDetails || []).join(', ')})`;
    if (socketWorthNow) {
      actions.push({
        prio: 28,
        sec: 'ships',
        title: 'שבץ אבנים בסלוטים הריקים',
        detail: art.socketAdviceNote
      });
    }
  }

  // Diamond Trophies
  if (endgame.trophies.eligible && endgame.trophies.nextTrophy && !homePhys.isVirt && !homePhys.isEnl) {
    actions.push({
      prio: 35,
      sec: 'eot',
      title: `גביע יהלום (10B): ${endgame.trophies.nextTrophy.name} (${endgame.trophies.completed}/18)`,
      detail: 'השלם גביעי יהלום מהסוף להתחלה לצבירת PE מהירה בדרך ל-Virtue.'
    });
  }

  actions.sort((a, b2) => a.prio - b2.prio);
  if (!actions.length) {
    actions.push({ prio: 99, sec: 'home', title: 'המשך לצבור מזומן ו-SE', detail: prestige.reason });
  }

  const ebPct = Number(homePhys?.ebPercent || 0);
  const hasPro = (b.game?.permitLevel || 0) >= 1;
  const prestigeStrategy = (() => {
    if (!hasPro || ebPct < 1e18) return { id: 'single', label: 'Preload / Single-stige', reason: 'מתאים ל-EB נמוך מ-100Q% או Standard Permit — עדיף למלא לולים עם טקיון ואז לבצע בוסט רווחים אחד.' };
    if (ebPct >= 1e19 && eggProg.curIdx >= 17) {
      const legs = ebPct >= 3.5e22 ? '4' : ebPct >= 1e21 ? '3' : '2';
      return { id: 'multistige', label: `Multistige (${legs} ריצות)`, reason: `ב-EB גבוה (${ebPct >= 1e21 ? '≥100s%' : '≥1s%'}) על Universe עם Pro Permit, עדיף לבצע ${legs} ריצות קצרות בתוך בוסט 10 דק׳ עם סט Dilithium.` };
    }
    return { id: 'preload', label: 'Preload (קרוב ל-Multistige)', reason: 'ב-EB של 100Q%–1s%, מומלץ להתחיל להתרגל ל-Multistige עם סט Dilithium או להמשיך ב-Preload.' };
  })();

  const lifetimeGESpent = Number(b.game?.goldenEggsSpent || b.stats?.goldenEggsSpent || b.stats?.lifetimeGeSpent || 0);
  const droneGeThreshold = {
    spent: lifetimeGESpent,
    target: 152500,
    unlocked: lifetimeGESpent >= 152500,
    remaining: Math.max(0, 152500 - lifetimeGESpent)
  };

  return {
    homePhys,
    droneGeThreshold,
    prestigeStrategy,
    art,
    homeArtCheck,
    homeResPlan,
    homeInfra,
    ships,
    epicGE,
    contracts,
    eggProg,
    prestige,
    prestigeBoosts,
    endgame,
    actions
  };
}
