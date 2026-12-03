import { loadAccountState } from './api.js';
import {
  EGG_ORDER, EGG_NAMES, VIRTUE_KEYS, TANK_CAPACITIES,
  HAB_NAMES, VEHICLE_NAMES, SHIP_NAMES, TIER_MAP, STONE_TIER_MAP, RARITY_MAP, fmt
} from './constants.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function niceName(raw) {
  return String(raw || '')
    .split('_')
    .map(w => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

function getHomeFarm(b) {
  const farms = b.farms || [];
  return farms.find(f => f.farmType === 'HOME') || farms[0] || b.sim || {};
}

function getTankStorage(b, isVirt) {
  const art = b.artifacts || {};
  const adb = b.artifactsDb || {};
  const virt = b.virtue || {};
  const vafx = virt.afx || {};
  const srcs = isVirt
    ? [{ k: 'virtue.afx', o: vafx }, { k: 'virtue', o: virt }, { k: 'artifacts', o: art }, { k: 'artifactsDb', o: adb }]
    : [{ k: 'artifacts', o: art }, { k: 'artifactsDb', o: adb }];

  let fuels = [];
  let src = 'none';
  let lvl = 0;
  let fuelOn = false;
  let lastShip = null;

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
    if (typeof s.o.fuelingEnabled === 'boolean') fuelOn = s.o.fuelingEnabled;
    if (!lastShip && s.o.lastFueledShip) lastShip = s.o.lastFueledShip;
  }

  return {
    fuels,
    level: lvl,
    capacity: TANK_CAPACITIES[Math.min(lvl, TANK_CAPACITIES.length - 1)] || 2e9,
    fuelingEnabled: fuelOn,
    lastFueledShip: lastShip,
    source: src
  };
}

function formatArtifactSpec(sp, stones = []) {
  const name = niceName(sp?.name || 'UNKNOWN');
  const isStone = String(sp?.name || '').includes('STONE');
  const tLbl = isStone ? (STONE_TIER_MAP[sp?.level] || sp?.level || '') : (TIER_MAP[sp?.level || 'INFERIOR'] || '');
  const rLbl = RARITY_MAP[sp?.rarity || 'COMMON'] || '';
  const stoneStr = (stones || [])
    .filter(st => st?.name)
    .map(st => `${niceName(st.name).replace(' Stone', '')} ${STONE_TIER_MAP[st.level] || ''}`.trim())
    .join(', ');
  return `${name} (${tLbl}${rLbl})${stoneStr ? ` [${stoneStr}]` : ''}`;
}

function parseFarmDetails(farm, resMeta) {
  const cash = Math.max(0, Number(farm.cashEarned || 0) - Number(farm.cashSpent || 0));
  const habs = (farm.habs || []).map((tier, idx) => ({
    slot: idx + 1,
    tier,
    name: tier >= 0 && tier < HAB_NAMES.length ? HAB_NAMES[tier] : 'ריק',
    population: Number((farm.habPopulation || [])[idx] || 0)
  }));
  const population = habs.reduce((a, x) => a + x.population, 0);

  const trainLens = farm.trainLength || [];
  let hlIdx = 0;
  const vehicles = (farm.vehicles || []).filter(v => v >= 0).map((v, idx) => {
    const isHL = v === 11;
    const cars = isHL ? (trainLens[hlIdx++] || 5) : null;
    return { slot: idx + 1, typeId: v, name: VEHICLE_NAMES[v] || `רכב #${v}`, cars };
  });

  const commonResearch = (farm.commonResearch || []).map(r => ({
    id: r.id,
    name: resMeta[r.id]?.name || r.id,
    tier: resMeta[r.id]?.tier || null,
    level: r.level || 0,
    maxLevel: resMeta[r.id]?.levels || null
  }));

  const activeBoosts = (farm.activeBoosts || [])
    .filter(ab => (ab.timeRemaining || 0) > 0)
    .map(ab => ({ id: ab.boostId || ab.id, secRemaining: Math.round(ab.timeRemaining) }));

  return {
    eggType: farm.eggType || 'EDIBLE',
    eggName: EGG_NAMES[farm.eggType] || farm.eggType || 'EDIBLE',
    cash,
    population,
    silosOwned: Number(farm.silosOwned || 1),
    unclaimedBoostTokens: Number(farm.unclaimedBoostTokens || 0),
    habs,
    vehicles,
    activeBoosts,
    commonResearch
  };
}

function extractColleggtibles(b, periodicals, archiveList) {
  const fromCustomEggInfo = (b.contracts?.customEggInfo || []).map(ce => ({
    source: 'backup.contracts.customEggInfo',
    id: ce.identifier || ce.id || '',
    name: ce.name || ce.identifier || '',
    maxPopulation: Number(ce.maxPopulation || ce.population || 0),
    buffs: ce.buffs || []
  }));

  const customEggsServer = (periodicals?.customEggs || []).map(ce => ({
    id: ce.identifier || ce.id || '',
    name: ce.name || ce.identifier || '',
    buffs: ce.buffs || []
  }));

  const fromArchive = [];
  const seen = new Set(fromCustomEggInfo.map(x => x.id));
  const mergedArchive = [...(b.contracts?.archive || []), ...(archiveList || [])];
  for (const c of mergedArchive) {
    const k = c?.contract || {};
    const cid = k.customEggId || (k.egg === 'CUSTOM_EGG' ? (k.identifier || c.contractIdentifier || '') : '');
    if (cid && !seen.has(cid)) {
      seen.add(cid);
      fromArchive.push({
        source: 'archive',
        id: cid,
        contractId: c.contractIdentifier || k.identifier || '',
        name: k.name || cid,
        maxPopulation: Number(c.maxPopulation || c.evaluation?.maxPopulation || 0),
        numGoalsAchieved: Number(c.numGoalsAchieved || 0)
      });
    }
  }

  const archiveSummary = mergedArchive.map(c => ({
    id: c.contractIdentifier || c.contract?.identifier || '',
    egg: c.contract?.egg || null,
    customEggId: c.contract?.customEggId || null,
    goals: c.numGoalsAchieved || 0,
    cxp: Math.round(Number(c.evaluation?.cxp || c.cxp || 0))
  }));

  return {
    customEggInfo: fromCustomEggInfo,
    customEggsServer,
    fromArchive,
    archiveSummary
  };
}

export function extractStage1Summary(state) {
  const b = state.backup || {};
  const g = b.game || {};
  const resMeta = {};
  for (const r of state.researches || []) resMeta[r.id] = r;

  const homeRaw = getHomeFarm(b);
  const homeParsed = parseFarmDetails(homeRaw, resMeta);
  const isVirt = VIRTUE_KEYS.includes(homeRaw.eggType);

  const virtue = b.virtue || {};
  const eovEarned = Array.isArray(virtue.eovEarned) ? virtue.eovEarned.map(Number) : [];
  const eotTotal = eovEarned.reduce((a, x) => a + (x || 0), 0);

  const geAvail = Math.max(0, Number(g.goldenEggsEarned || 0) - Number(g.goldenEggsSpent || 0));
  const piggyBase = Number(g.piggyBank || 0);
  const piggyLv = Math.max(1, Number(g.piggyLevel || ((b.stats?.numPiggyBreaks) ? b.stats.numPiggyBreaks + 1 : 1)));
  const piggyBonusPct = piggyLv >= 3 ? (piggyLv + 1) * 10 : (piggyLv === 2 ? 25 : 2);
  const piggyTotal = Math.floor(piggyBase * (1 + piggyBonusPct / 100));

  const epicResearch = (g.epicResearch || [])
    .filter(r => resMeta[r.id])
    .map(r => ({
      id: r.id,
      name: resMeta[r.id].name,
      level: r.level || 0,
      maxLevel: resMeta[r.id].levels
    }));

  const boostsInventory = (g.boosts || [])
    .filter(bo => (bo.boostId || bo.id) && (bo.count || 0) > 0)
    .map(bo => ({ id: bo.boostId || bo.id, count: bo.count }));

  const db = isVirt ? (virtue.afx || {}) : (b.artifactsDb || {});
  const inv = db.inventoryItems || [];
  const byId = {};
  for (const it of inv) byId[it.itemId] = it;

  const sets = db.activeArtifactSets || [];
  const getEquippedForSet = (setIdx) => (sets[setIdx]?.slots || [])
    .filter(sl => sl?.occupied && byId[sl.itemId])
    .map(sl => {
      const comp = byId[sl.itemId].artifact || {};
      return formatArtifactSpec(comp.spec, comp.stones);
    });

  const inventoryGrouped = inv
    .filter(it => (it.quantity || 0) > 0)
    .map(it => {
      const comp = it.artifact || {};
      return {
        label: formatArtifactSpec(comp.spec, comp.stones),
        qty: it.quantity,
        isStone: String(comp.spec?.name || '').includes('STONE')
      };
    });

  const tank = getTankStorage(b, isVirt);
  const tankBreakdown = EGG_ORDER.map((eg, i) => ({
    egg: eg,
    name: EGG_NAMES[eg] || eg,
    amount: Number(tank.fuels[i] || 0)
  })).filter(x => x.amount > 0);

  const now = Date.now() / 1000;
  const activeMissions = (db.missionInfos || []).map(m => {
    const end = (m.startTimeDerived || 0) + (m.durationSeconds || 0);
    const leftMin = Math.max(0, Math.round((end - now) / 60));
    return {
      ship: SHIP_NAMES[m.ship] || m.ship,
      status: m.status,
      durationType: m.durationType,
      minutesRemaining: m.status === 'EXPLORING' ? leftMin : 0
    };
  });

  const shipArchiveCounts = {};
  for (const m of db.missionArchive || []) {
    const k = SHIP_NAMES[m.ship] || m.ship || 'Unknown';
    shipArchiveCounts[k] = (shipArchiveCounts[k] || 0) + 1;
  }

  const farms = b.farms || [];
  const allBackupContracts = b.contracts?.contracts || [];
  const activeContracts = allBackupContracts
    .filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized)
    .map(c => {
      const k = c.contract || {};
      const cid = c.contractIdentifier || k.identifier || '';
      const fIdx = farms.findIndex(f => f.farmType === 'CONTRACT' && f.contractId === cid);
      const cFarm = fIdx >= 0 ? parseFarmDetails(farms[fIdx], resMeta) : null;
      const live = state.coopStatuses?.[`${cid}:${c.coopIdentifier}`] || null;
      return {
        id: cid,
        name: state.periodicals?.contractNames?.[cid] || k.name || cid,
        coop: c.coopIdentifier || null,
        grade: String(c.grade || '').replace('GRADE_', ''),
        goalsAchieved: c.numGoalsAchieved || 0,
        customEggId: k.customEggId || null,
        equippedArtifacts: fIdx >= 0 ? getEquippedForSet(fIdx) : [],
        farm: cFarm,
        liveCoop: live
      };
    });

  const activeIds = new Set(activeContracts.map(c => c.id));
  const archivedIds = new Set([
    ...(b.contracts?.archive || []).map(c => c.contractIdentifier || c.contract?.identifier),
    ...(state.archive?.list || []).map(c => c.contractIdentifier || c.contract?.identifier)
  ].filter(Boolean));

  const availMap = new Map();
  for (const c of allBackupContracts) {
    const k = c.contract || {};
    const cid = c.contractIdentifier || k.identifier || '';
    if (!cid || activeIds.has(cid) || (c.accepted && !c.cancelled) || (c.coopContributionFinalized && !c.cancelled)) continue;
    let exp = Number(k.expirationTime || 0);
    if (exp > 1e12) exp /= 1000;
    if (exp > 0 && exp <= now) continue;
    availMap.set(cid, {
      id: cid,
      name: state.periodicals?.contractNames?.[cid] || k.name || cid,
      isReplay: !!c.pointsReplay || archivedIds.has(cid),
      customEggId: k.customEggId || null,
      seasonId: k.seasonId || null
    });
  }
  for (const k of state.periodicals?.serverContracts || []) {
    const cid = k.identifier || '';
    if (!cid || activeIds.has(cid) || availMap.has(cid)) continue;
    let exp = Number(k.expirationTime || 0);
    if (exp > 1e12) exp /= 1000;
    if (exp > 0 && exp <= now) continue;
    availMap.set(cid, {
      id: cid,
      name: k.name || cid,
      isReplay: archivedIds.has(cid),
      customEggId: k.customEggId || null,
      seasonId: k.seasonId || null
    });
  }
  const availContracts = Array.from(availMap.values());

  const colleggtibles = extractColleggtibles(b, state.periodicals, state.archive?.list || []);
  const contractsDiag = {
    nowSec: Math.floor(now),
    backupContractsRaw: allBackupContracts.map(c => ({
      id: c.contractIdentifier || c.contract?.identifier || '',
      accepted: !!c.accepted,
      cancelled: !!c.cancelled,
      finalized: !!c.coopContributionFinalized,
      pointsReplay: !!c.pointsReplay,
      goals: c.numGoalsAchieved || 0,
      exp: c.contract?.expirationTime || 0,
      egg: c.contract?.egg || null,
      customEggId: c.contract?.customEggId || null
    })),
    periodicalsContractsRaw: (state.periodicals?.serverContracts || []).map(k => ({
      id: k.identifier || '',
      name: k.name || '',
      exp: k.expirationTime || 0,
      egg: k.egg || null,
      customEggId: k.customEggId || null,
      seasonId: k.seasonId || null
    })),
    colleggtibles
  };

  const trophyLevels = Array.isArray(g.trophyLevels) ? g.trophyLevels : [];
  const diamondDone = trophyLevels.filter(l => l >= 5).length;

  return {
    sync: {
      backupApproxTime: b.approxTime || null,
      backupAgeSec: b.approxTime ? Math.max(0, Math.floor(Date.now() / 1000 - b.approxTime)) : null,
      periodicalsOk: !!state.periodicals?.ok,
      archiveOk: !!state.archive?.ok,
      archiveCount: (state.archive?.list || []).length,
      researchesCount: Array.isArray(state.researches) ? state.researches.length : 0
    },
    account: {
      soulEggs: Number(g.soulEggsD || g.soulEggs || 0),
      prophecyEggs: Number(g.eggsOfProphecy || 0),
      truthEggsTotal: eotTotal,
      truthEggsByVirtue: VIRTUE_KEYS.map((k, idx) => ({ egg: k, eot: eovEarned[idx] || 0 })),
      virtueShifts: Number(virtue.shifts || 0),
      goldenEggsAvailable: geAvail,
      piggyBankBase: piggyBase,
      piggyLevel: piggyLv,
      piggyTotalWithBonus: piggyTotal,
      proPermit: g.permitLevel === 1,
      hyperloopStation: !!g.hyperloopStation,
      maxEggReached: g.maxEggReached || 'EDIBLE',
      diamondTrophiesDone: `${diamondDone}/18`,
      boostsInventory
    },
    homeFarm: {
      ...homeParsed,
      isVirtueFarm: isVirt,
      epicResearch
    },
    shipsAndTank: {
      tankSource: tank.source,
      tankLevel: tank.level,
      tankCapacity: tank.capacity,
      tankTotal: tankBreakdown.reduce((s, x) => s + x.amount, 0),
      tankBreakdown,
      fuelingEnabled: tank.fuelingEnabled,
      lastFueledShip: tank.lastFueledShip,
      activeMissions,
      archivedMissionsTotal: (db.missionArchive || []).length,
      archivedByShip: shipArchiveCounts
    },
    artifacts: {
      equippedHome: getEquippedForSet(0),
      inventoryItemsCount: inventoryGrouped.length,
      inventoryGrouped
    },
    contractsAndEvents: {
      activeContracts,
      availContracts,
      colleggtibles,
      contractsDiag,
      serverEvents: state.periodicals?.events || null,
      currentSeason: state.periodicals?.currentSeason?.name || state.periodicals?.currentSeason?.id || null
    }
  };
}

let lastSummary = null;

function render(s) {
  lastSummary = s;
  const ageTxt = s.sync.backupAgeSec !== null ? `${s.sync.backupAgeSec} שנ׳` : 'לא ידוע';
  const vList = s.account.truthEggsByVirtue
    .map(v => `${v.egg.charAt(0) + v.egg.slice(1).toLowerCase()}: <b>${v.eot}</b>`)
    .join(' • ');

  const habsHtml = s.homeFarm.habs
    .map(h => `לול ${h.slot}: <b>${esc(h.name)}</b> (${fmt(h.population)})`)
    .join('<br>');

  const vehHtml = s.homeFarm.vehicles
    .map(v => `${esc(v.name)}${v.cars ? ` (${v.cars} קרונות)` : ''}`)
    .join(' • ');

  const boostsInvHtml = s.account.boostsInventory.length
    ? s.account.boostsInventory.map(b => `${esc(b.id)} ×<b>${b.count}</b>`).join(' • ')
    : '<span class="mut">אין בוסטים במלאי</span>';

  const tankHtml = s.shipsAndTank.tankBreakdown.length
    ? s.shipsAndTank.tankBreakdown.map(t => `${esc(t.name)}: <b>${fmt(t.amount)}</b>`).join(' • ')
    : '<span class="mut">ריק / לא דווח</span>';

  const missionsHtml = s.shipsAndTank.activeMissions.length
    ? s.shipsAndTank.activeMissions.map(m => `${esc(m.ship)} (${esc(m.durationType)}) — ${esc(m.status)}${m.minutesRemaining ? ` • ${m.minutesRemaining} דק׳` : ''}`).join('<br>')
    : 'אין ספינות באוויר';

  const eqHtml = s.artifacts.equippedHome.length
    ? s.artifacts.equippedHome.map(x => `• ${esc(x)}`).join('<br>')
    : '<span class="mut">לא מורכבים ארטיפקטים</span>';

  const col = s.contractsAndEvents.colleggtibles;
  const colDetected = [...col.customEggInfo, ...col.fromArchive];
  const colNames = colDetected.map(c => `${c.name} (${c.id})`).join(', ');

  const activeContractsHtml = s.contractsAndEvents.activeContracts.length
    ? s.contractsAndEvents.activeContracts.map(c => {
        const cf = c.farm;
        const cHabs = cf ? cf.habs.map(h => `${h.name} (${fmt(h.population)})`).join(', ') : '—';
        const cVeh = cf ? cf.vehicles.map(v => `${v.name}${v.cars ? ` (${v.cars})` : ''}`).join(', ') : '—';
        const cEq = c.equippedArtifacts.length ? c.equippedArtifacts.join(' + ') : 'ללא';
        return `<div style="border-top:1px solid var(--line);padding:6px 0">
          <b>${esc(c.name)}</b> [${c.grade}] • יעדים: ${c.goalsAchieved} • טוקנים בארנק: <b>${c.liveCoop?.myBoostTokens ?? '?'}</b><br>
          ${cf ? `מזומן: <b>${fmt(cf.cash)}</b> • אוכלוסייה: <b>${fmt(cf.population)}</b> • סילואים: ${cf.silosOwned} • מחקרים: ${cf.commonResearch.length}<br>
          לולים: ${esc(cHabs)}<br>רכבים: ${esc(cVeh)}<br>ארטיפקטים: ${esc(cEq)}` : ''}
        </div>`;
      }).join('')
    : '<span class="mut">אין חוזים פעילים</span>';

  const availHtml = s.contractsAndEvents.availContracts.length
    ? s.contractsAndEvents.availContracts.map(c => `${esc(c.name)}${c.isReplay ? ' <b>(Points Replay)</b>' : ' <b>(חדש)</b>'}`).join(' • ')
    : '<span class="mut">אין</span>';

  const ev = s.contractsAndEvents.serverEvents;
  const evList = ev ? (ev.rawTypes.length ? ev.rawTypes.join(', ') : 'אין אירועים מיוחדים פעילים') : 'לא סונכרן';

  $('out').innerHTML = `
    <div class="card">
      <h3>1. מצב סנכרון מול שרתי המשחק <span class="badge ok">מחובר ✓</span></h3>
      <div class="row-kv"><span>עדכניות הגיבוי (approxTime)</span><b>לפני ${ageTxt}</b></div>
      <div class="row-kv"><span>אירועי היום (Periodicals)</span><b>${s.sync.periodicalsOk ? 'סונכרן מהשרת ✓' : 'לא זמין'}</b></div>
      <div class="row-kv"><span>ארכיון חוזים היסטורי</span><b>${s.sync.archiveOk ? `סונכרן (${s.sync.archiveCount} חוזים) ✓` : 'לא זמין'}</b></div>
      <div class="row-kv"><span>מאגר מחקרים (researches.json)</span><b>${s.sync.researchesCount} מחקרים נטענו ✓</b></div>
    </div>

    <div class="card">
      <h3>2. חשבון, משאבים ומלאי בוסטים</h3>
      <div class="row-kv"><span>Soul Eggs (SE)</span><b>${fmt(s.account.soulEggs)}</b></div>
      <div class="row-kv"><span>Prophecy Eggs (PE)</span><b>${s.account.prophecyEggs}</b></div>
      <div class="row-kv"><span>Truth Eggs (EoT) סה"כ</span><b>${s.account.truthEggsTotal} / 490</b></div>
      <div class="sub">${vList} (Shifts: <b>${s.account.virtueShifts}</b>)</div>
      <div class="row-kv"><span>Golden Eggs פנויות</span><b>${fmt(s.account.goldenEggsAvailable)}</b></div>
      <div class="row-kv"><span>Piggy Bank (בסיס / כולל בונוס רמה ${s.account.piggyLevel})</span><b>${fmt(s.account.piggyBankBase)} / ${fmt(s.account.piggyTotalWithBonus)}</b></div>
      <div class="row-kv"><span>רישיון / Hyperloop / גביעי יהלום</span><b>${s.account.proPermit ? 'Pro' : 'רגיל'} • ${s.account.hyperloopStation ? 'Hyperloop ✓' : 'ללא'} • ${s.account.diamondTrophiesDone}</b></div>
      <details class="fold">
        <summary>מלאי בוסטים בחשבון (${s.account.boostsInventory.length} סוגים) ▼</summary>
        <div class="sub">${boostsInvHtml}</div>
      </details>
    </div>

    <div class="card">
      <h3>3. חווה ראשית — ${esc(s.homeFarm.eggName)}</h3>
      <div class="row-kv"><span>מזומן פנוי</span><b>${fmt(s.homeFarm.cash)}</b></div>
      <div class="row-kv"><span>אוכלוסייה כוללת / ממגורות</span><b>${fmt(s.homeFarm.population)} • ${s.homeFarm.silosOwned} Silos</b></div>
      <details class="fold">
        <summary>לולים (${s.homeFarm.habs.length}) ורכבים (${s.homeFarm.vehicles.length}) ▼</summary>
        <div class="sub">${habsHtml}<br><br><b>רכבים:</b> ${esc(vehHtml || 'אין')}</div>
      </details>
      <details class="fold">
        <summary>מחקרים (Common: ${s.homeFarm.commonResearch.length} | Epic: ${s.homeFarm.epicResearch.length}) ▼</summary>
        <div class="sub">
          <b>Common:</b> ${s.homeFarm.commonResearch.map(r => `${esc(r.name)}: ${r.level}/${r.maxLevel ?? '?'}`).join(' • ')}
          <br><br>
          <b>Epic:</b> ${s.homeFarm.epicResearch.map(r => `${esc(r.name)}: ${r.level}/${r.maxLevel ?? '?'}`).join(' • ')}
        </div>
      </details>
    </div>

    <div class="card">
      <h3>4. ספינות, מיכל דלק וארטיפקטים</h3>
      <div class="row-kv"><span>מיכל דלק (רמה ${s.shipsAndTank.tankLevel})</span><b>${fmt(s.shipsAndTank.tankTotal)} / ${fmt(s.shipsAndTank.tankCapacity)}</b></div>
      <div class="sub">${tankHtml}</div>
      <div class="row-kv"><span>ספינות באוויר (${s.shipsAndTank.activeMissions.length}) / ארכיון (${s.shipsAndTank.archivedMissionsTotal})</span><b>${esc(s.shipsAndTank.lastFueledShip || '—')}</b></div>
      <div class="sub">${missionsHtml}</div>
      <details class="fold">
        <summary>ארטיפקטים מורכבים (${s.artifacts.equippedHome.length}) ומלאי (${s.artifacts.inventoryItemsCount} סוגים) ▼</summary>
        <div class="sub">
          <b>מורכב בחווה:</b><br>${eqHtml}
          <br><br><b>מלאי:</b><br>
          ${s.artifacts.inventoryGrouped.map(x => `${esc(x.label)} ×${x.qty}`).join(' • ')}
        </div>
      </details>
    </div>

    <div class="card">
      <h3>5. חוזים, חוות חוזים, Colleggtibles ואירועים</h3>
      <div class="row-kv"><span>חוזים פעילים / זמינים (כולל Replay)</span><b>${s.contractsAndEvents.activeContracts.length} / ${s.contractsAndEvents.availContracts.length}</b></div>
      <div class="row-kv"><span>Colleggtibles שזוהו</span><b>${colDetected.length} ${colNames ? `(${esc(colNames)})` : ''}</b></div>
      <div class="row-kv"><span>אירועים פעילים מהשרת</span><b>${esc(evList)}</b></div>
      <details class="fold" open>
        <summary>פירוט חוות חוזים פעילים וזמינים ▼</summary>
        <div class="sub">
          ${activeContractsHtml}
          <div style="border-top:1px solid var(--line);padding-top:6px;margin-top:6px">
            <b>זמינים (כולל Points Replay):</b> ${availHtml}
          </div>
        </div>
      </details>
    </div>

    <button id="copy-cdiag" class="btn-full">העתק אבחון חוזים ו-Colleggtibles (קצר)</button>
    <button id="copy-s1" class="btn-full">העתק JSON מלא של שלב 1 (ללא EID)</button>
    <details class="card">
      <summary style="cursor:pointer;font-weight:700">הצג JSON גולמי לאימות</summary>
      <pre id="raw-json">${esc(JSON.stringify(s, null, 2))}</pre>
    </details>
  `;

  $('copy-cdiag').onclick = async () => {
    const txt = JSON.stringify(lastSummary.contractsAndEvents.contractsDiag, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-cdiag').textContent = '✓ אבחון חוזים הועתק!';
      setTimeout(() => ($('copy-cdiag').textContent = 'העתק אבחון חוזים ו-Colleggtibles (קצר)'), 1800);
    } catch (_) {
      prompt('העתק את הנתונים:', txt);
    }
  };

  $('copy-s1').onclick = async () => {
    const txt = JSON.stringify(lastSummary, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s1').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s1').textContent = 'העתק JSON מלא של שלב 1 (ללא EID)'), 1800);
    } catch (_) {
      prompt('העתק את הנתונים:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען נתונים משרתי המשחק...</div>';
  try {
    const state = await loadAccountState(eid);
    const summary = extractStage1Summary(state);
    render(summary);
  } catch (err) {
    $('out').innerHTML = `<div class="card err">${esc(err.message)}</div>`;
  }
}

$('go').onclick = runLoad;
$('eid').onkeydown = e => { if (e.key === 'Enter') runLoad(); };

const saved = localStorage.getItem('egg_v2_eid');
if (saved) {
  $('eid').value = saved;
  runLoad();
}
