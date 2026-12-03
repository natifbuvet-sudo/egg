import { loadAccountState } from './api.js';
import { EGG_ORDER, EGG_NAMES, VIRTUE_KEYS, TANK_CAPACITIES, SHIP_NAMES, fmt } from './constants.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

  return { fuels, level: lvl, capacity: TANK_CAPACITIES[Math.min(lvl, TANK_CAPACITIES.length - 1)] || 2e9, fuelingEnabled: fuelOn, lastFueledShip: lastShip, source: src };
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
  const homeCash = Math.max(0, Number(home.cashEarned || 0) - Number(home.cashSpent || 0));
  const pop = (home.habPopulation || []).reduce((a, x) => a + (Number(x) || 0), 0);

  const tank = getTankStorage(b, isVirt);
  const tankBreakdown = EGG_ORDER.map((eg, i) => ({
    egg: eg,
    name: EGG_NAMES[eg] || eg,
    amount: Number(tank.fuels[i] || 0)
  })).filter(x => x.amount > 0);

  const db = isVirt ? (virtue.afx || {}) : (b.artifactsDb || {});
  const activeContracts = (b.contracts?.contracts || []).filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized);
  const availContracts = (b.contracts?.contracts || []).filter(c => !c.accepted && !c.cancelled);

  return {
    sync: {
      backupApproxTime: b.approxTime || null,
      backupAgeSec: b.approxTime ? Math.max(0, Math.floor(Date.now() / 1000 - b.approxTime)) : null,
      periodicals: state.periodicals?.syncNote || 'unknown',
      contractsArchive: state.archive?.syncNote || 'unknown',
      researchesCount: Array.isArray(state.researches) ? state.researches.length : 0
    },
    account: {
      soulEggs: Number(g.soulEggsD || g.soulEggs || 0),
      prophecyEggs: Number(g.eggsOfProphecy || 0),
      truthEggsTotal: eotTotal,
      truthEggsByVirtue: VIRTUE_KEYS.map((k, idx) => ({ egg: k, eot: eovEarned[idx] || 0 })),
      virtueShifts: Number(virtue.shifts || 0),
      goldenEggsAvailable: geAvail,
      piggyBank: Number(g.piggyBank || 0),
      piggyLevel: Number(g.piggyLevel || 1),
      proPermit: g.permitLevel === 1,
      hyperloopStation: !!g.hyperloopStation,
      maxEggReached: g.maxEggReached || 'EDIBLE'
    },
    homeFarm: {
      eggType: home.eggType || 'EDIBLE',
      eggName: EGG_NAMES[home.eggType] || home.eggType || 'EDIBLE',
      isVirtueFarm: isVirt,
      cash: homeCash,
      population: pop,
      silosOwned: Number(home.silosOwned || 1),
      habs: home.habs || [],
      vehiclesCount: (home.vehicles || []).filter(v => v >= 0).length,
      activeBoostsCount: (home.activeBoosts || []).filter(ab => (ab.timeRemaining || 0) > 0).length,
      commonResearchCount: (home.commonResearch || []).length,
      epicResearchCount: (g.epicResearch || []).length
    },
    shipsAndTank: {
      tankSource: tank.source,
      tankLevel: tank.level,
      tankCapacity: tank.capacity,
      tankTotal: tankBreakdown.reduce((s, x) => s + x.amount, 0),
      tankBreakdown,
      fuelingEnabled: tank.fuelingEnabled,
      lastFueledShip: tank.lastFueledShip,
      activeMissions: (db.missionInfos || []).map(m => ({
        ship: SHIP_NAMES[m.ship] || m.ship,
        status: m.status,
        durationType: m.durationType
      })),
      archivedMissionsCount: (db.missionArchive || []).length
    },
    artifacts: {
      inventoryItemsCount: (db.inventoryItems || []).length,
      activeSetsCount: (db.activeArtifactSets || []).length
    },
    contractsAndEvents: {
      activeContractsCount: activeContracts.length,
      availableContractsCount: availContracts.length,
      liveCoopStatusesCount: Object.keys(state.coopStatuses || {}).length,
      archiveCount: (state.archive?.list || []).length,
      colleggtiblesCount: (b.contracts?.customEggInfo || []).length,
      serverEvents: state.periodicals?.events || null,
      currentSeason: state.periodicals?.currentSeason?.name || state.periodicals?.currentSeason?.id || null
    }
  };
}

let lastSummary = null;

function render(summary) {
  lastSummary = summary;
  const ageTxt = summary.sync.backupAgeSec !== null ? `${summary.sync.backupAgeSec} שנ׳` : 'לא ידוע';
  const vList = summary.account.truthEggsByVirtue
    .map(v => `${v.egg.charAt(0) + v.egg.slice(1).toLowerCase()}: <b>${v.eot}</b>`)
    .join(' • ');

  const tankHtml = summary.shipsAndTank.tankBreakdown.length
    ? summary.shipsAndTank.tankBreakdown.map(t => `${esc(t.name)}: <b>${fmt(t.amount)}</b>`).join(' • ')
    : '<span class="mut">ריק / לא דווח</span>';

  const ev = summary.contractsAndEvents.serverEvents;
  const evList = ev ? (ev.rawTypes.length ? ev.rawTypes.join(', ') : 'אין אירועים פעילים כרגע') : 'לא סונכרן מהשרת';

  $('out').innerHTML = `
    <div class="card">
      <h3>1. מצב סנכרון (שלב 1) <span class="badge ok">נטען בהצלחה</span></h3>
      <div class="row-kv"><span>גיל גיבוי (approxTime)</span><b>${ageTxt}</b></div>
      <div class="row-kv"><span>Periodicals (אירועים)</span><b>${esc(summary.sync.periodicals)}</b></div>
      <div class="row-kv"><span>Contracts Archive</span><b>${esc(summary.sync.contractsArchive)}</b></div>
      <div class="row-kv"><span>Researches JSON</span><b>${summary.sync.researchesCount} מחקרים</b></div>
    </div>

    <div class="card">
      <h3>2. חשבון וביצי האמת (EoT)</h3>
      <div class="row-kv"><span>Soul Eggs (SE)</span><b>${fmt(summary.account.soulEggs)}</b></div>
      <div class="row-kv"><span>Prophecy Eggs (PE)</span><b>${summary.account.prophecyEggs}</b></div>
      <div class="row-kv"><span>Truth Eggs (EoT) סה"כ</span><b>${summary.account.truthEggsTotal} / 490</b></div>
      <div class="sub">${vList} (Shifts: <b>${summary.account.virtueShifts}</b>)</div>
      <div class="row-kv"><span>Golden Eggs פנויות</span><b>${fmt(summary.account.goldenEggsAvailable)}</b></div>
      <div class="row-kv"><span>Piggy Bank</span><b>${fmt(summary.account.piggyBank)} (רמה ${summary.account.piggyLevel})</b></div>
      <div class="row-kv"><span>רישיון / Hyperloop</span><b>${summary.account.proPermit ? 'Pro Permit' : 'רגיל'} • ${summary.account.hyperloopStation ? 'Hyperloop ✓' : 'ללא Hyperloop'}</b></div>
    </div>

    <div class="card">
      <h3>3. חווה ראשית (${esc(summary.homeFarm.eggName)})</h3>
      <div class="row-kv"><span>מזומן פנוי</span><b>${fmt(summary.homeFarm.cash)}</b></div>
      <div class="row-kv"><span>אוכלוסייה</span><b>${fmt(summary.homeFarm.population)}</b></div>
      <div class="row-kv"><span>ממגורות / רכבים / בוסטים</span><b>${summary.homeFarm.silosOwned} / ${summary.homeFarm.vehiclesCount} / ${summary.homeFarm.activeBoostsCount}</b></div>
      <div class="row-kv"><span>מחקרים שנרכשו (Common / Epic)</span><b>${summary.homeFarm.commonResearchCount} / ${summary.homeFarm.epicResearchCount}</b></div>
    </div>

    <div class="card">
      <h3>4. ספינות, מיכל דלק וארטיפקטים</h3>
      <div class="row-kv"><span>מיכל דלק (רמה ${summary.shipsAndTank.tankLevel} • ${esc(summary.shipsAndTank.tankSource)})</span><b>${fmt(summary.shipsAndTank.tankTotal)} / ${fmt(summary.shipsAndTank.tankCapacity)}</b></div>
      <div class="sub">${tankHtml}</div>
      <div class="row-kv"><span>ספינות באוויר / היסטוריה</span><b>${summary.shipsAndTank.activeMissions.length} / ${summary.shipsAndTank.archivedMissionsCount}</b></div>
      <div class="row-kv"><span>פריטי ארטיפקטים / סטים</span><b>${summary.artifacts.inventoryItemsCount} / ${summary.artifacts.activeSetsCount}</b></div>
    </div>

    <div class="card">
      <h3>5. חוזים ואירועים חיים</h3>
      <div class="row-kv"><span>חוזים פעילים / זמינים</span><b>${summary.contractsAndEvents.activeContractsCount} / ${summary.contractsAndEvents.availableContractsCount}</b></div>
      <div class="row-kv"><span>סטטוס קו-אופ חי / ארכיון</span><b>${summary.contractsAndEvents.liveCoopStatusesCount} / ${summary.contractsAndEvents.archiveCount}</b></div>
      <div class="row-kv"><span>Colleggtibles רשומים</span><b>${summary.contractsAndEvents.colleggtiblesCount}</b></div>
      <div class="row-kv"><span>אירועים פעילים מהשרת</span><b>${esc(evList)}</b></div>
    </div>

    <button id="copy-s1" class="btn-full">העתק JSON של שלב 1 (ללא EID)</button>
    <details class="card">
      <summary style="cursor:pointer;font-weight:700">הצג JSON גולמי לאימות</summary>
      <pre id="raw-json">${esc(JSON.stringify(summary, null, 2))}</pre>
    </details>
  `;

  $('copy-s1').onclick = async () => {
    const txt = JSON.stringify(lastSummary, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s1').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s1').textContent = 'העתק JSON של שלב 1 (ללא EID)'), 1800);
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
