import { loadAccountState } from './api.js';
import { fmt, fmtWait } from './constants.js';
import { lvMap, computeColleggtibles, calcFarmPhysics } from './farmMath.js';
import { planCommonResearch, planInfrastructure, planEpicAndGE } from './research.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getManualCollegg() {
  try {
    return JSON.parse(localStorage.getItem('egg_v2_collegg') || '{}') || {};
  } catch (_) {
    return {};
  }
}

let cachedState = null;

function renderResearchBlock(title, plan, infraAlerts, cash) {
  const alertsHtml = infraAlerts.map(al =>
    `<div class="banner ${al.level}"><b>${esc(al.title)}</b><small>${esc(al.detail)}</small></div>`
  ).join('');

  const bridgeHtml = plan.tierBridge
    ? `<div class="banner do"><b>גישור לפתיחת Tier ${plan.tierBridge.toTier}:</b><small>נרכשו ${plan.tierBridge.levels} רמות זולות (${fmt(plan.tierBridge.cost)}) לפתיחת מחקרים משתלמים יותר.</small></div>`
    : '';

  const buyHtml = plan.affordableList.length
    ? plan.affordableList.slice(0, 15).map(x => `
        <div class="row-kv">
          <span><span class="pill">T${x.r.tier}</span> <b>${esc(x.r.name)}</b> <small>(${x.from} → ${x.to >= x.r.levels ? `מקס (${x.to})` : x.to})</small></span>
          <span class="tag ok">${fmt(x.cost)}</span>
        </div>
      `).join('') + (plan.affordableList.length > 15 ? `<div class="sub">+ עוד ${plan.affordableList.length - 15} מחקרים זמינים</div>` : '')
    : '<div class="sub">אין מחקרים זמינים בתקציב הנוכחי.</div>';

  const nextHtml = plan.nextList.length
    ? `<div class="sub" style="margin-top:8px"><b>הבאים בתור:</b></div>` + plan.nextList.map(x => `
        <div class="row-kv">
          <span><span class="pill">T${x.r.tier}</span> ${esc(x.r.name)} <small>(${x.from} → ${x.to})</small></span>
          <span class="tag wait">${fmt(x.cost)}${isFinite(x.activeWaitMins) ? ` • ~${fmtWait(x.activeWaitMins)}` : ''}</span>
        </div>
      `).join('')
    : '';

  return `
    <div class="card">
      <h3>${esc(title)} <small>תקציב: ${fmt(cash)}</small></h3>
      ${alertsHtml}
      ${bridgeHtml}
      ${plan.affordableList.length ? `<div class="sub">סה"כ לקנייה עכשיו: <b>${plan.totalLevelsBought}</b> רמות ב-${fmt(plan.totalSpent)} (יישארו ${fmt(plan.remCash)})</div>` : ''}
      ${buyHtml}
      ${nextHtml}
    </div>
  `;
}

function renderAll(state) {
  cachedState = state;
  const b = state.backup || {};
  const g = b.game || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};

  const collegg = computeColleggtibles(b, state.periodicals, getManualCollegg());
  const events = { ...(state.periodicals?.events || {}) };
  if ($('sim-common-sale').checked) events.commonResearchDiscount = Math.max(events.commonResearchDiscount || 0, 0.70);
  if ($('sim-epic-sale').checked) events.epicResearchDiscount = Math.max(events.epicResearchDiscount || 0, 0.35);

  const customEggs = state.periodicals?.customEggs || [];
  const serverContracts = state.periodicals?.serverContracts || [];
  const elv = lvMap(g.epicResearch);

  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs });
  const homePlan = planCommonResearch(state.researches, homeFarm, elv, homePhys, events, { keepOneWD: !homePhys.isEnl });
  const homeInfra = planInfrastructure(homePhys);

  // Epic & GE plan
  const shipIdx = (b.artifactsDb?.missionArchive || []).length > 0 ? 3 : 0;
  const epicPlan = planEpicAndGE(b, state.researches, homePhys, events, {
    curSE: Number(g.soulEggsD || g.soulEggs || 0),
    shipIdx,
    permitTier: g.permitLevel === 1 ? 3 : 1
  });

  // Contract research plans
  const activeContracts = (b.contracts?.contracts || [])
    .filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized);

  const contractBlocks = activeContracts.map(c => {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    const fIdx = farms.findIndex(f => f.farmType === 'CONTRACT' && f.contractId === cid);
    if (fIdx < 0) return '';
    const cName = state.periodicals?.contractNames?.[cid] || c.contract?.name || cid;
    const cFarm = farms[fIdx];
    const cPhys = calcFarmPhysics(b, cFarm, fIdx, state.researches, collegg, events, { localContract: c, customEggs, serverContracts });
    const cPlan = planCommonResearch(state.researches, cFarm, elv, cPhys, events, { keepOneWD: cPhys.habPct < 95 });
    const cInfra = planInfrastructure(cPhys);
    return renderResearchBlock(`חוזה: ${cName}`, cPlan, cInfra, cPhys.cash);
  }).join('');

  const epicStepsHtml = epicPlan.steps.length
    ? epicPlan.steps.slice(0, 15).map((st, idx) => `
        <div class="row-kv">
          <span><span class="pill">${idx + 1}</span> <b>${esc(st.r.name)}</b> <small>(${st.from} → ${st.to}/${st.r.levels})</small></span>
          <span class="tag ok">${st.price.toLocaleString()} GE</span>
        </div>
      `).join('')
    : epicPlan.topPriority.slice(0, 4).map(x => `
        <div class="row-kv">
          <span>${esc(x.r.name)} <small>(${x.L}/${x.r.levels})</small></span>
          <span class="tag wait">${x.price.toLocaleString()} GE</span>
        </div>
      `).join('');

  const hasDroneWarn = epicPlan.steps.some(s => s.r.id === 'drone_rewards') || epicPlan.topPriority.slice(0, 3).some(x => x.r.id === 'drone_rewards');

  const outJson = {
    homeResearch: {
      labDiscountMult: Number(homePlan.labDiscountMult.toFixed(4)),
      affordableLevels: homePlan.totalLevelsBought,
      totalSpent: homePlan.totalSpent,
      topAffordable: homePlan.affordableList.slice(0, 8).map(x => ({ id: x.r.id, from: x.from, to: x.to, cost: x.cost })),
      nextOutOfBudget: homePlan.nextList.map(x => ({ id: x.r.id, from: x.from, to: x.to, cost: x.cost }))
    },
    epicAndGE: {
      availGE: epicPlan.availGE,
      epicDiscountPct: epicPlan.epicDiscountPct,
      recommendation: epicPlan.geRecommendation,
      plannedSteps: epicPlan.steps.slice(0, 15).map(s => ({ id: s.r.id, from: s.from, to: s.to, price: s.price }))
    }
  };

  $('out').innerHTML = `
    ${renderResearchBlock(`מחקר בחווה ראשית (${homePhys.eggName})`, homePlan, homeInfra, homePhys.cash)}
    ${contractBlocks}
    <div class="card">
      <h3>מחקר Epic וכלכלת GE <small>${epicPlan.availGE.toLocaleString()} GE</small></h3>
      <div class="banner ${epicPlan.geRecommendation.action === 'BUY_EPIC_NOW' || epicPlan.geRecommendation.action === 'BUY_HYPERLOOP' ? 'do' : 'hold'}">
        <b>${esc(epicPlan.geRecommendation.title)}</b>
        <small>${esc(epicPlan.geRecommendation.detail)}</small>
      </div>
      ${hasDroneWarn ? '<div class="banner hold"><b>שים לב לבאג Drone Rewards:</b><small>רמות 1–9 ו-11–19 לא משפיעות במשחק — ההשפעה קופצת רק ברמות 10 ו-20.</small></div>' : ''}
      ${epicStepsHtml}
    </div>
    <button id="copy-s3" class="btn-full">העתק נתוני שלב 3 (JSON)</button>
  `;

  $('copy-s3').onclick = async () => {
    const txt = JSON.stringify(outJson, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s3').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s3').textContent = 'העתק נתוני שלב 3 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען ומחשב מחקרים...</div>';
  try {
    const state = await loadAccountState(eid);
    renderAll(state);
  } catch (err) {
    $('out').innerHTML = `<div class="card err">${esc(err.message)}</div>`;
  }
}

$('go').onclick = runLoad;
$('eid').onkeydown = e => { if (e.key === 'Enter') runLoad(); };
$('sim-common-sale').onchange = () => { if (cachedState) renderAll(cachedState); };
$('sim-epic-sale').onchange = () => { if (cachedState) renderAll(cachedState); };

const saved = localStorage.getItem('egg_v2_eid');
if (saved) {
  $('eid').value = saved;
  runLoad();
}
