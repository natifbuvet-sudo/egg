import { loadAccountState } from './api.js';
import { fmt } from './constants.js';
import { computeColleggtibles, calcFarmPhysics } from './farmMath.js';
import { SHIP_META, analyzeShipsAndFuel } from './ships.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtSecs(sec) {
  if (!sec || sec <= 0) return '0 דק׳';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h >= 48 ? `${Math.round(h / 24)} ימים` : `${h} ש׳ ו-${m} דק׳`;
}

let cachedState = null;

function renderAll(state) {
  cachedState = state;
  const b = state.backup || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};
  const customEggs = state.periodicals?.customEggs || [];
  const collegg = computeColleggtibles(b, state.periodicals, {});
  const events = state.periodicals?.events || {};

  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs });
  const shipTarget = $('shipTarget').value || 'auto';
  const sh = analyzeShipsAndFuel(b, homeFarm, homePhys, events, { shipTarget });

  const tankPct = sh.tank.capacity > 0 ? Math.min(100, (sh.tank.total / sh.tank.capacity) * 100) : 0;
  const rec = sh.recommendedAction;
  const recCls = (rec.type === 'LAUNCH_BEST' || rec.type === 'LAUNCH_SAFE_FALLBACK') ? 'do' : 'hold';

  const missionsHtml = sh.activeMissions.length
    ? sh.activeMissions.map(m => `<div class="row-kv"><span><b>${esc(m.ship)}</b> (${esc(m.duration)})</span><span>${esc(m.statusText)}</span></div>`).join('')
    : '<div class="sub">אין ספינות באוויר — כל 3 הסלוטים פנויים לשיגור!</div>';

  const unlockHtml = sh.nextUnlock
    ? `<div class="banner ${sh.nextUnlock.missingLaunches === 0 && sh.nextUnlock.missingSE === 0 ? 'do' : 'hold'}">
        <b>הספינה הבאה לפתיחה: ${esc(sh.nextUnlock.name)}</b>
        <small>שיגורים: <b>${sh.nextUnlock.curLaunches}/${sh.nextUnlock.reqLaunches}</b>${sh.nextUnlock.missingLaunches > 0 ? ` (נותרו ${sh.nextUnlock.missingLaunches} • ~${fmtSecs(sh.nextUnlock.estUnlockSec)})` : ' ✓'} •
        ${sh.nextUnlock.missingSE > 0 ? `חסרים <b>${fmt(sh.nextUnlock.missingSE)} SE</b>` : 'סף SE הושג ✓'}</small>
      </div>`
    : '<div class="banner do"><b>צי מלא (11/11):</b><small>פתחת את Atreggies Henliner!</small></div>';

  // Show fuel breakdown for the ACTUALLY recommended ship (or nextUnlock if holding)
  const displayShipKey = rec.ship || sh.target;
  const displayMeta = SHIP_META[displayShipKey] || SHIP_META[sh.target];
  const displayFuels = displayMeta.fuels[rec.type === 'LAUNCH_SAFE_FALLBACK' ? 'SHORT' : (sh.missionDur.startsWith('Extended') ? 'EXTENDED' : 'SHORT')] || {};

  const fuelRows = Object.entries(displayFuels).map(([eg, reqAmt]) => {
    const stored = sh.tank.allStoredEggs.find(x => x.egg === eg)?.amount || 0;
    const launches = Math.floor(stored / reqAmt);
    const eName = sh.tank.fuelBreakdown.find(x => x.egg === eg)?.name || eg;
    return `
      <div class="row-kv">
        <span>${esc(eName)} <small>(נדרש ${fmt(reqAmt)} ל-${esc(displayMeta.name)})</small></span>
        <span class="tag ${launches > 0 ? 'ok' : 'wait'}">${fmt(stored)} (${launches} שיגורים)</span>
      </div>
    `;
  }).join('');

  const outJson = {
    recommendedAction: rec,
    currentBestShip: sh.targetName,
    freeSlots: `${sh.freeSlots}/${sh.shipSlots}`,
    nextUnlock: sh.nextUnlock,
    tank: {
      level: sh.tank.level,
      used: fmt(sh.tank.total),
      capacity: fmt(sh.tank.capacity),
      storedEggs: sh.tank.allStoredEggs.map(e => ({ egg: e.egg, amount: fmt(e.amount) }))
    }
  };

  $('out').innerHTML = `
    <div class="card">
      <h3>המלצת שיגור עכשיו <small>${sh.busyCount}/${sh.shipSlots} באוויר</small></h3>
      <div class="banner ${recCls}">
        <b>${esc(rec.title)}</b>
        <small>${esc(rec.detail)}</small>
      </div>
      ${unlockHtml}
      ${missionsHtml}
    </div>

    <div class="card">
      <h3>מיכל דלק (רמה ${sh.tank.level}) <small>${fmt(sh.tank.total)} / ${fmt(sh.tank.capacity)} (${tankPct.toFixed(0)}%)</small></h3>
      <div class="prog-bar"><div class="prog-fill" style="width:${tankPct.toFixed(1)}%"></div></div>
      ${sh.tankFillPlan ? `<div class="banner do"><b>תוכנית מילוי מיכל (${sh.tankFillPlan.isNextShipPrep ? 'הכנה לספינה הבאה' : 'לספינה הנוכחית'}):</b><small>${esc(sh.tankFillPlan.summary)}<br>${sh.tankFillPlan.targets.map(t => `• ${esc(t.name)}: יש ${fmt(t.stored)} / יעד ${fmt(t.ideal)}${t.toAdd > 0 ? ` (להוסיף +${fmt(t.toAdd)})` : ' ✓'}`).join('<br>')}</small></div>` : ''}
      ${fuelRows}
      ${sh.tank.allStoredEggs.length ? `<div class="sub" style="margin-top:6px"><b>כל הביצים במיכל:</b> ${sh.tank.allStoredEggs.map(e => `${esc(e.name)}: ${fmt(e.amount)}`).join(' • ')}</div>` : ''}
    </div>

    <button id="copy-s5" class="btn-full">העתק נתוני שלב 5 (JSON)</button>
  `;

  $('copy-s5').onclick = async () => {
    const txt = JSON.stringify(outJson, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s5').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s5').textContent = 'העתק נתוני שלב 5 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען ומחשב ספינות ודלק...</div>';
  try {
    const state = await loadAccountState(eid);
    renderAll(state);
  } catch (err) {
    $('out').innerHTML = `<div class="card err">${esc(err.message)}</div>`;
  }
}

$('go').onclick = runLoad;
$('eid').onkeydown = e => { if (e.key === 'Enter') runLoad(); };
$('shipTarget').onchange = () => { if (cachedState) renderAll(cachedState); };

const saved = localStorage.getItem('egg_v2_eid');
if (saved) {
  $('eid').value = saved;
  runLoad();
}
