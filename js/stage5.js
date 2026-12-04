import { loadAccountState } from './api.js';
import { fmt } from './constants.js';
import { computeColleggtibles, calcFarmPhysics } from './farmMath.js';
import { analyzeShipsAndFuel } from './ships.js';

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

  const adviceHtml = sh.nextFuelAdvice
    ? `<div class="banner hold"><b>אסטרטגיית שיגור אופטימלית:</b><small>${esc(sh.nextFuelAdvice.verdict)}</small></div>`
    : '';

  const fallbackHtml = sh.safeFallbackShip
    ? `<div class="banner do"><b>אפשר לשגר בינתיים בלי לבזבז דלק לספינה הבאה:</b><small>${esc(sh.safeFallbackShip.name)} (Short) — יש דלק במיכל ל-<b>${sh.safeFallbackShip.launches}</b> שיגורים (${esc(sh.safeFallbackShip.fuels)}) בלי לגעת ב-Fusion ובלי Prestige!</small></div>`
    : '';

  const fuelRows = sh.tank.fuelBreakdown.map(fb => `
    <div class="row-kv">
      <span>${esc(fb.name)} <small>(נדרש ${fmt(fb.reqAmt)})</small></span>
      <span class="tag ${fb.missingAmt === 0 ? 'ok' : 'wait'}">${fmt(fb.stored)} (${fb.launches} שיגורים)</span>
    </div>
  `).join('');

  const splitRows = sh.tank.maxEqualLaunches > 0
    ? sh.tank.tankSplits.map(sp => {
        const st = sp.toAdd > 0 ? `חוסר -${fmt(sp.toAdd)}` : (sp.excess > 0 ? `עודף +${fmt(sp.excess)}` : 'מלא ✓');
        return `<div class="sub">• ${esc(sp.name)}: יעד <b>${fmt(sp.ideal)}</b> (${st})</div>`;
      }).join('')
    : '<div class="sub">נדרשת ישיבה על הביצה הגבוהה של הספינה + אגירת הביצה הקודמת במיכל (מגבלת מיכל 2B).</div>';

  const prestigeFuelWarn = sh.needsPrestigeForFuel
    ? `<div class="banner alert"><b>נדרש Prestige לתדלוק:</b><small>אתה בביצת ${esc(homePhys.eggName)}, והספינה דורשת ${sh.missingBelow.map(x => esc(x.name)).join(', ')} שנמצאות אחורה יותר.</small></div>`
    : (sh.holdShipForSE
      ? `<div class="banner hold"><b>אין צורך ב-Prestige מיוחד לתדלוק ${esc(sh.targetName)}:</b><small>התמקד בהשגת ${fmt(sh.nextUnlock.missingSE)} SE לפתיחת ${esc(sh.nextUnlock.name)} — ובתדלוק הבא לאחר Prestige תעבור ישר אליה.</small></div>`
      : '');

  const outJson = {
    currentBestShip: sh.targetName,
    missionDur: sh.missionDur,
    freeSlots: `${sh.freeSlots}/${sh.shipSlots}`,
    holdShipForSE: sh.holdShipForSE,
    safeFallbackShip: sh.safeFallbackShip,
    needsPrestigeForFuel: sh.needsPrestigeForFuel,
    nextUnlock: sh.nextUnlock,
    tank: {
      level: sh.tank.level,
      used: fmt(sh.tank.total),
      capacity: fmt(sh.tank.capacity),
      minLaunchesInTank: sh.tank.minLaunchesInTank,
      maxEqualLaunches: sh.tank.maxEqualLaunches
    }
  };

  $('out').innerHTML = `
    <div class="card">
      <h3>ספינות ושיגורים <small>${sh.busyCount}/${sh.shipSlots} באוויר</small></h3>
      <div class="row-kv"><span>הספינה הפתוחה המתקדמת ביותר</span><b>${esc(sh.targetName)} (${esc(sh.missionDur)} • ${fmt(sh.fundCost)})</b></div>
      <div class="row-kv"><span>כוכבים</span><b>${sh.stars.curStars}/${sh.stars.maxStars} ★ (${sh.stars.curXP} XP${sh.stars.remStarLaunches > 0 ? ` • עוד ${sh.stars.remStarLaunches} לכוכב הבא` : ''})</b></div>
      ${sh.cappedReason ? `<div class="sub">הערה: ${esc(sh.cappedReason)}</div>` : ''}
      ${unlockHtml}
      ${adviceHtml}
      ${fallbackHtml}
      ${missionsHtml}
    </div>

    <div class="card">
      <h3>מיכל דלק (רמה ${sh.tank.level}) <small>${fmt(sh.tank.total)} / ${fmt(sh.tank.capacity)} (${tankPct.toFixed(0)}%)</small></h3>
      <div class="prog-bar"><div class="prog-fill" style="width:${tankPct.toFixed(1)}%"></div></div>
      ${prestigeFuelWarn}
      ${fuelRows}
      <div class="sub" style="margin-top:8px"><b>חלוקת Equal Load מקסימלית (${sh.tank.maxEqualLaunches} שיגורים):</b>${splitRows}</div>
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
