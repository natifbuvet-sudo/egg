import { loadAccountState } from './api.js';
import { VIRTUE_KEYS, fmt } from './constants.js';
import { computeColleggtibles, calcFarmPhysics, getManualContractMods } from './farmMath.js';
import { analyzeArtifacts } from './artifacts.js';
import { analyzeContracts } from './contracts.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hrs(sec) {
  if (!sec || sec <= 0) return '0 דק׳';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h >= 48 ? `${Math.round(h / 24)} ימים` : `${h} ש׳ ו-${m} דק׳`;
}

function getManualCollegg() {
  try { return JSON.parse(localStorage.getItem('egg_v2_collegg') || '{}') || {}; } catch (_) { return {}; }
}

let cachedState = null;

function renderAll(state) {
  cachedState = state;
  const b = state.backup || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};
  const isVirt = VIRTUE_KEYS.includes(homeFarm.eggType);

  const collegg = computeColleggtibles(b, state.periodicals, getManualCollegg());
  const events = state.periodicals?.events || {};
  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs: state.periodicals?.customEggs || [] });
  const art = analyzeArtifacts(b, state.researches, homeFarm, homePhys, isVirt);
  const cData = analyzeContracts(state, art, collegg, homePhys);

  const sl = cData.slots;
  const seas = cData.seasonal;
  const seasTarget = seas.earnedCS >= seas.peTargetCS ? seas.maxTargetCS : seas.peTargetCS;
  const seasPct = Math.min(100, (seas.earnedCS / Math.max(1, seasTarget)) * 100);

  const activeHtml = cData.activeList.length
    ? cData.activeList.map(c => {
        const manShip = getManualContractMods()[c.id]?.SHIPPING_CAPACITY ?? 1;
        const lc = c.liveCoop;
        const badgeCls = c.waitingCoop ? 'ok' : (c.physics?.shipBottleneck ? 'bad' : 'hold');
        return `
          <div class="sub-box">
            <div class="row-kv" style="border-top:0">
              <b>${esc(c.name)} [${esc(c.grade)}]</b>
              <span class="tag ${badgeCls}">${c.waitingCoop ? 'ממתין לסגירה ✓' : `${c.achieved}/${c.totGoals} יעדים`}</span>
            </div>
            ${c.physics ? `<div class="sub">אוכלוסייה: <b>${fmt(c.physics.estPopNow)}</b> (${c.physics.habPct.toFixed(0)}%) • משלוחים: <b>${c.physics.rawShipUtilPct.toFixed(0)}%</b></div>` : ''}
            ${lc ? `<div class="sub">קו-אופ (${lc.memberCount}): <b>${lc.pctDone.toFixed(1)}%</b>${lc.etaSec > 0 ? ` • סיום בעוד ${hrs(lc.etaSec)}` : ''} • בארנק: <b>${lc.myBoostTokens ?? '?'}</b> טוקנים</div>` : ''}
            ${!c.waitingCoop ? `
              <div class="banner ${c.physics?.shipBottleneck ? 'alert' : 'do'}" style="margin:6px 0">
                <b>הצעד הבא:</b><small>${esc(c.nextStep)}</small>
              </div>
              ${c.boostPlan?.tokenStatus ? `<div class="sub">טוקנים לבוסט: <b>${esc(c.boostPlan.tokenStatus)}</b></div>` : ''}
              ${lc?.tokenSinkRisk ? `<div class="sub" style="color:#f5b82e">⚠ אזהרת Token Sink: אל תשלח טוקנים מיותרים בסוף חוזה.</div>` : ''}
              <div class="sub">מודיפייר משלוחים:
                <select data-cmod-id="${esc(c.id)}" style="padding:2px 6px;font-size:.76rem">
                  <option value="1" ${manShip === 1 ? 'selected' : ''}>100%</option>
                  <option value="0.65" ${manShip === 0.65 ? 'selected' : ''}>65%</option>
                  <option value="0.5" ${manShip === 0.5 ? 'selected' : ''}>50%</option>
                </select>
              </div>
            ` : `<div class="sub">${esc(c.nextStep)}</div>`}
          </div>
        `;
      }).join('')
    : '<div class="sub">אין חוזים פעילים כרגע.</div>';

  const availHtml = cData.availList.length
    ? cData.availList.map(av => `
        <div class="sub-box">
          <div class="row-kv" style="border-top:0">
            <b>${esc(av.name)}</b>
            <span>
              <span class="tag ${av.prio === 1 ? 'ok' : 'wait'}">${av.isReplay ? 'Points Replay' : (av.colNeed ? 'Colleggtible' : av.hasPE ? 'PE' : 'פרסים')}</span>
              ${av.fromArchiveOnly ? `<button type="button" class="hide-btn" data-hide-rep="${esc(av.id)}" title="הסתר אם כבר פג תוקף במשחק" style="padding:1px 6px;font-size:.7rem;margin-inline-start:4px;background:var(--line);color:var(--ink)">✕</button>` : ''}
            </span>
          </div>
          ${av.isReplay ? `<div class="sub">${av.isBestReplay ? '<b style="color:#6dd58c">★ מומלץ ל-Points Replay</b> • ' : ''}${av.isCurrentSeason ? 'עונתי (Fall 2026) • ' : ''}${av.gradeUpgraded ? `שדרוג דרגה ${esc(av.prevGrade)} → ${esc(av.curGrade)} • ` : ''}${av.prevCS > 0 ? `שיא קודם: <b>${fmt(av.prevCS)} CS</b>` : 'ללא שיא קודם'}</div>` : (av.rewardsText ? `<div class="sub">פרסים: ${esc(av.rewardsText)}</div>` : '')}
          ${av.guardWarning ? `<div class="sub" style="color:#f5b82e">⚠ ${esc(av.guardWarning)}</div>` : ''}
        </div>
      `).join('')
    : '<div class="sub">אין חוזים זמינים חדשים או Points Replay ב-Periodicals כרגע.</div>';

  const outJson = {
    slots: { used: sl.slotsUsed, free: sl.slotsFree, nextDrop: sl.nextDrop?.shortLabel, inGoldenWindow: sl.inGoldenWindow },
    seasonal: seas,
    activeContracts: cData.activeList.map(c => ({ id: c.id, waitingCoop: c.waitingCoop, nextStep: c.nextStep, boostPlan: c.boostPlan?.summary })),
    availContracts: cData.availList,

  };

  $('out').innerHTML = `
    <div class="card">
      <h3>סלוטים ועונה (${esc(seas.seasonName)}) <small>${sl.slotsUsed}/${sl.maxSlots} תפוסים</small></h3>
      ${sl.inGoldenWindow ? '<div class="banner do"><b>חלון זהב פתוח!</b><small>חוזה חדש יצא לפני פחות מ-6 שעות.</small></div>' : ''}
      ${sl.nextDrop ? `<div class="row-kv"><span>שחרור החוזה הבא</span><b>${esc(sl.nextDrop.shortLabel)} (בעוד ${hrs(sl.nextDrop.secsLeft)})</b></div>` : ''}
      <div class="row-kv"><span>עונה (${esc(seas.startGrade)} → ${esc(seas.grade)}) • PE: ${fmt(seas.peTargetCS)}${seas.earnedCS >= seas.peTargetCS ? ' ✓' : ''} • סוף עונה: ${fmt(seas.maxTargetCS)}${seas.earnedCS >= seas.maxTargetCS ? ' ✓' : ''}</span><b>${fmt(seas.earnedCS)} CS (${seasPct.toFixed(0)}%)</b></div>
      <div class="prog-bar"><div class="prog-fill" style="width:${seasPct.toFixed(1)}%"></div></div>
    </div>

    <div class="card">
      <h3>חוזים פעילים (${cData.activeList.length})</h3>
      ${activeHtml}
    </div>

    <div class="card">
      <h3>חוזים זמינים להצטרפות (${cData.availList.length})</h3>
      ${availHtml}
    </div>

    <button id="copy-s6" class="btn-full">העתק נתוני שלב 6 (JSON)</button>
  `;

  document.querySelectorAll('button[data-hide-rep]').forEach(btn => {
    btn.onclick = () => {
      let arr = [];
      try { arr = JSON.parse(localStorage.getItem('egg_v2_hidden_replays') || '[]') || []; } catch (_) {}
      if (!arr.includes(btn.dataset.hideRep)) arr.push(btn.dataset.hideRep);
      localStorage.setItem('egg_v2_hidden_replays', JSON.stringify(arr));
      if (cachedState) renderAll(cachedState);
    };
  });

  document.querySelectorAll('select[data-cmod-id]').forEach(sel => {
    sel.onchange = () => {
      const cur = getManualContractMods();
      const v = Number(sel.value);
      if (v === 1) delete cur[sel.dataset.cmodId];
      else cur[sel.dataset.cmodId] = { SHIPPING_CAPACITY: v };
      localStorage.setItem('egg_v2_cmods', JSON.stringify(cur));
      if (cachedState) renderAll(cachedState);
    };
  });

  $('copy-s6').onclick = async () => {
    const txt = JSON.stringify(outJson, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s6').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s6').textContent = 'העתק נתוני שלב 6 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען ומנתח חוזים...</div>';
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
