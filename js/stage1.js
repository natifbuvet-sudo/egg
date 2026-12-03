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

function extractColleggtibles(b, archiveList) {
  const fromCustomEggInfo = (b.contracts?.customEggInfo || []).map(ce => ({
    source: 'backup.contracts.customEggInfo',
    id: ce.identifier || ce.id || '',
    name: ce.name || ce.identifier || '',
    maxPopulation: Number(ce.maxPopulation || ce.population || 0),
    buffs: ce.buffs || []
  }));

  const fromContracts = [];
  const seen = new Set(fromCustomEggInfo.map(x => x.id));
  const allContracts = [...(b.contracts?.contracts || []), ...(archiveList || [])];
  for (const c of allContracts) {
    const k = c?.contract || {};
    const cid = k.customEggId || (k.egg === 'CUSTOM_EGG' ? (k.identifier || '') : '');
    if (cid && !seen.has(cid)) {
      seen.add(cid);
      fromContracts.push({
        source: 'contracts/archive',
        id: cid,
        name: k.name || cid,
        maxPopulation: Number(c.maxPopulation || 0),
        numGoalsAchieved: Number(c.numGoalsAchieved || 0)
      });
    }
  }

  // Diagnostic: check any keys in backup.contracts or backup.game mentioning custom/egg
  const contractKeys = Object.keys(b.contracts || {});
  const gameCustomKeys = Object.keys(b.game || {}).filter(k => /custom|egg|piggy|virtue/i.test(k));

  return {
    customEggInfoCount: fromCustomEggInfo.length,
    customEggInfo: fromCustomEggInfo,
    fromContractsCount: fromContracts.length,
    fromContracts,
    debug: { contractKeys, gameCustomKeys }
  };
}

export function extractStage1Summary(state) {
  const b = state.backup || {};
  const g = b.game || {};
  const home = getHomeFarm(b);
  const isVirt = VIRTUE_KEYS.includes(home.eggType);
  const virtue = b.virtue || {};
  const eovEarned = Array.isArray(virtue.eovEarned) ? virtue.eovEarned.map(Number) : [];
  const eotTotal = eovEarned.reduce((a, x) => a + (x || 0), 0);

  const geAvail = Math.max(0, Number(g.goldenEggsEarned || 0) - Number(g.goldenEggsSpent || 0));
  const piggyBase = Number(g.piggyBank || 0);
  const piggyLv = Math.max(1, Number(g.piggyLevel || ((b.stats?.numPiggyBreaks) ? b.stats.numPiggyBreaks + 1 : 1)));
  const piggyBonusPct = piggyLv >= 3 ? (piggyLv + 1) * 10 : (piggyLv === 2 ? 25 : 2);
  const piggyTotal = Math.floor(piggyBase * (1 + piggyBonusPct / 100));

  const homeCash = Math.max(0, Number(home.cashEarned || 0) - Number(home.cashSpent || 0));
  const habsDetailed = (home.habs || []).map((tier, idx) => ({
    slot: idx + 1,
    tier,
    name: tier >= 0 && tier < HAB_NAMES.length ? HAB_NAMES[tier] : 'ריק',
    population: Number((home.habPopulation || [])[idx] || 0)
  }));
  const pop = habsDetailed.reduce((a, x) => a + x.population, 0);

  const trainLens = home.trainLength || [];
  let hlIdx = 0;
  const vehiclesDetailed = (home.vehicles || []).filter(v => v >= 0).map((v, idx) => {
    const isHL = v === 11;
    const cars = isHL ? (trainLens[hlIdx++] || 5) : null;
    return {
      slot: idx + 1,
      typeId: v,
      name: VEHICLE_NAMES[v] || `רכב #${v}`,
      cars
    };
  });

  // Researches breakdown
  const resMeta = {};
  for (const r of state.researches || []) resMeta[r.id] = r;

  const commonResearch = (home.commonResearch || []).map(r => ({
    id: r.id,
    name: resMeta[r.id]?.name || r.id,
    tier: resMeta[r.id]?.tier || null,
    level: r.level || 0,
    maxLevel: resMeta[r.id]?.levels || null
  }));

  const epicResearch = (g.epicResearch || []).map(r => ({
    id: r.id,
    name: resMeta[r.id]?.name || r.id,
    level: r.level || 0,
    maxLevel: resMeta[r.id]?.levels || null
  }));

  // Artifacts & Stones breakdown
  const db = isVirt ? (virtue.afx || {}) : (b.artifactsDb || {});
  const inv = db.inventoryItems || [];
  const byId = {};
  for (const it of inv) byId[it.itemId] = it;

  const sets = db.activeArtifactSets || [];
  const equippedHome = (sets[0]?.slots || [])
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

  // Tank & Ships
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

  // Contracts
  const allC = b.contracts?.contracts || [];
  const activeContracts = allC
    .filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized)
    .map(c => {
      const k = c.contract || {};
      const cid = c.contractIdentifier || k.identifier || '';
      const live = state.coopStatuses?.[`${cid}:${c.coopIdentifier}`] || null;
      return {
        id: cid,
        name: state.periodicals?.contractNames?.[cid] || k.name || cid,
        coop: c.coopIdentifier || null,
        grade: String(c.grade || '').replace('GRADE_', ''),
        goalsAchieved: c.numGoalsAchieved || 0,
        customEggId: k.customEggId || null,
        liveCoop: live
      };
    });

  const availContracts = allC
    .filter(c => !c.accepted && !c.cancelled)
    .map(c => {
      const k = c.contract || {};
      const cid = c.contractIdentifier || k.identifier || '';
      return {
        id: cid,
        name: state.periodicals?.contractNames?.[cid] || k.name || cid,
        customEggId: k.customEggId || null,
        seasonId: k.seasonId || null
      };
    });

  const colleggtibles = extractColleggtibles(b, state.archive?.list || []);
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
      diamondTrophiesDone: `${diamondDone}/18`
    },
    homeFarm: {
      eggType: home.eggType || 'EDIBLE',
      eggName: EGG_NAMES[home.eggType] || home.eggType || 'EDIBLE',
      isVirtueFarm: isVirt,
      cash: homeCash,
      population: pop,
      silosOwned: Number(home.silosOwned || 1),
      habs: habsDetailed,
      vehicles: vehiclesDetailed,
      activeBoosts: (home.activeBoosts || [])
        .filter(ab => (ab.timeRemaining || 0) > 0)
        .map(ab => ({ id: ab.boostId || ab.id, secRemaining: Math.round(ab.timeRemaining) })),
      commonResearch,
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
      equippedHome,
      inventoryItemsCount: inventoryGrouped.length,
      inventoryGrouped
    },
    contractsAndEvents: {
      activeContracts,
      availContracts,
      colleggtibles,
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
  const colTotal = Math.max(col.customEggInfoCount, col.fromContractsCount);
  const colNames = [...col.customEggInfo, ...col.fromContracts].map(c => `${c.name} (${c.id})`).join(', ');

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
      <h3>2. חשבון וביצי האמת (EoT)</h3>
      <div class="row-kv"><span>Soul Eggs (SE)</span><b>${fmt(s.account.soulEggs)}</b></div>
      <div class="row-kv"><span>Prophecy Eggs (PE)</span><b>${s.account.prophecyEggs}</b></div>
      <div class="row-kv"><span>Truth Eggs (EoT) סה"כ</span><b>${s.account.truthEggsTotal} / 490</b></div>
      <div class="sub">${vList} (Shifts: <b>${s.account.virtueShifts}</b>)</div>
      <div class="row-kv"><span>Golden Eggs פנויות</span><b>${fmt(s.account.goldenEggsAvailable)}</b></div>
      <div class="row-kv"><span>Piggy Bank (בסיס / כולל בונוס רמה ${s.account.piggyLevel})</span><b>${fmt(s.account.piggyBankBase)} / ${fmt(s.account.piggyTotalWithBonus)}</b></div>
      <div class="row-kv"><span>רישיון / Hyperloop / גביעי יהלום</span><b>${s.account.proPermit ? 'Pro' : 'רגיל'} • ${s.account.hyperloopStation ? 'Hyperloop ✓' : 'ללא'} • ${s.account.diamondTrophiesDone}</b></div>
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
        <summary>מחקרים שנרכשו (Common: ${s.homeFarm.commonResearch.length} | Epic: ${s.homeFarm.epicResearch.length}) ▼</summary>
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
          <br><br><b>מלאי (${s.artifacts.inventoryItemsCount} שורות):</b><br>
          ${s.artifacts.inventoryGrouped.slice(0, 40).map(x => `${esc(x.label)} ×${x.qty}`).join(' • ')}
          ${s.artifacts.inventoryGrouped.length > 40 ? ` ... (+${s.artifacts.inventoryGrouped.length - 40} נוספים)` : ''}
        </div>
      </details>
    </div>

    <div class="card">
      <h3>5. חוזים, Colleggtibles ואירועים</h3>
      <div class="row-kv"><span>חוזים פעילים / זמינים</span><b>${s.contractsAndEvents.activeContracts.length} / ${s.contractsAndEvents.availContracts.length}</b></div>
      <div class="row-kv"><span>Colleggtibles שזוהו</span><b>${colTotal} ${colNames ? `(${esc(colNames)})` : ''}</b></div>
      <div class="row-kv"><span>אירועים פעילים מהשרת</span><b>${esc(evList)}</b></div>
      <details class="fold">
        <summary>פירוט חוזים פעילים וזמינים ▼</summary>
        <div class="sub">
          <b>פעילים:</b> ${s.contractsAndEvents.activeContracts.map(c => `${esc(c.name)} [${c.grade}] (${c.goalsAchieved} יעדים)`).join(' • ') || 'אין'}
          <br><br><b>זמינים:</b> ${s.contractsAndEvents.availContracts.map(c => esc(c.name)).join(' • ') || 'אין'}
        </div>
      </details>
    </div>

    <button id="copy-s1" class="btn-full">העתק JSON מלא של שלב 1 (ללא EID)</button>
    <details class="card">
      <summary style="cursor:pointer;font-weight:700">הצג JSON גולמי לאימות</summary>
      <pre id="raw-json">${esc(JSON.stringify(s, null, 2))}</pre>
    </details>
  `;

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
