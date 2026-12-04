import { loadAccountState } from './api.js';
import { fmt } from './constants.js';
import { computeColleggtibles } from './farmMath.js';
import { buildOptimalNextSteps } from './optimizer.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getManualCollegg() {
  try { return JSON.parse(localStorage.getItem('egg_v2_collegg') || '{}') || {}; } catch (_) { return {}; }
}

function renderAll(state) {
  const collegg = computeColleggtibles(state.backup, state.periodicals, getManualCollegg());
  const plan = buildOptimalNextSteps(state, { collegg });

  const hero = plan.actions[0];
  const rest = plan.actions.slice(1, 6);

  const restHtml = rest.length
    ? `<ol class="step-list">${rest.map((a, i) => `<li><b><span class="num">${i + 2}</span>${esc(a.title)}</b><small>${esc(a.detail)}</small></li>`).join('')}</ol>`
    : '';

  const v = plan.endgame.virtue;
  const vEggsHtml = v.perEgg.map(e => `• <b>${esc(e.name)}:</b> ${e.eot} EoT <small>(${esc(e.facility)})</small>`).join('<br>');

  const outJson = {
    heroAction: hero,
    nextActions: rest,
    eggProgression: {
      current: plan.eggProg.curName,
      highestByFV: plan.eggProg.highestName,
      pctToNext: Number(plan.eggProg.pct.toFixed(1)),
      stopForFuel: plan.eggProg.stopForFuel
    },
    prestige: {
      status: plan.prestige.status,
      title: plan.prestige.title,
      unclaimedSE: plan.prestige.unclaimedSE,
      gainPct: Number(plan.prestige.gainPct.toFixed(1))
    },
    eotRoadmap: {
      totalEoT: v.totalEoT,
      shifts: v.shifts,
      nextShiftSECost: v.nextShiftSECost,
      trophiesDone: `${plan.endgame.trophies.completed}/18`,
      note: v.roadmapNote
    }
  };

  $('out').innerHTML = `
    <div class="hero">
      <small>הצעד האופטימלי הבא ליעד ביצי האמת (EoT)</small>
      <h2>${esc(hero.title)}</h2>
      <p>${esc(hero.detail)}</p>
    </div>

    ${restHtml}

    <div class="card">
      <h3>סטטוס Prestige ודילוג ביצים</h3>
      <div class="row-kv"><span>ביצה נוכחית / התקדמות לבאה</span><b>${esc(plan.eggProg.curName)} (${plan.eggProg.pct.toFixed(1)}% ל-${esc(plan.eggProg.nextName || 'מקס')})</b></div>
      <div class="row-kv"><span>Prestige צבור</span><b>+${fmt(plan.prestige.unclaimedSE)} SE (+${plan.prestige.gainPct.toFixed(1)}%)</b></div>
      <div class="sub">${esc(plan.prestige.reason)}</div>
    </div>

    <div class="card">
      <h3>מפת הדרך ל-490 ביצי האמת (Path of Virtue)</h3>
      <div class="banner hold">
        <b>מצב נוכחי: ${v.totalEoT}/490 EoT • גביעי יהלום: ${plan.endgame.trophies.completed}/18</b>
        <small>${esc(v.roadmapNote)}</small>
      </div>
      <div class="row-kv"><span>עלות Shift הבא ב-Virtue</span><b>~${fmt(v.nextShiftSECost)} SE (בוצעו ${v.shifts} החלפות)</b></div>
      <div class="sub" style="margin-top:6px">${vEggsHtml}</div>
    </div>

    <button id="copy-s7" class="btn-full">העתק נתוני שלב 7 (JSON)</button>
  `;

  $('copy-s7').onclick = async () => {
    const txt = JSON.stringify(outJson, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s7').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s7').textContent = 'העתק נתוני שלב 7 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">מחשב את הצעד האופטימלי הבא...</div>';
  try {
    const state = await loadAccountState(eid);
    renderAll(state);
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
