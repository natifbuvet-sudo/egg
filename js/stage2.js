import { loadAccountState } from './api.js';
import { COLLEGG_FALLBACK, fmt, fmtWait } from './constants.js';
import { computeColleggtibles, calcFarmPhysics } from './farmMath.js';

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

function setManualCollegg(id, val) {
  const cur = getManualCollegg();
  if (val === '' || val === null || Number(val) < 0) delete cur[id];
  else cur[id] = Number(val);
  localStorage.setItem('egg_v2_collegg', JSON.stringify(cur));
}

let cachedState = null;

function renderFarmCard(title, phys, isHome) {
  const shipCls = phys.shipBottleneck ? 'bad' : (phys.shipUtilPct >= 75 ? 'warn' : 'ok');
  const nextEggLine = isHome && phys.nextEggName
    ? `<div class="row-kv"><span>שווי חווה (${esc(phys.nextEggName)})</span><b>${fmt(phys.farmValue)} / ${fmt(phys.reqUpgradeFV)} (${phys.nextEggPct.toFixed(1)}%)</b></div>`
    : `<div class="row-kv"><span>שווי חווה (Farm Value)</span><b>${fmt(phys.farmValue)}</b></div>`;

  const modsHtml = phys.contractModifiers?.length
    ? `<div class="row-kv"><span>מודיפיירים של החוזה</span><b>${phys.contractModifiers.map(m => `${esc(m.dimension)}: ×${m.value}`).join(' • ')}</b></div>`
    : '';

  return `
    <div class="card">
      <h3>${esc(title)} <span class="badge ${shipCls}">משלוח ${phys.rawShipUtilPct.toFixed(0)}%</span></h3>
      ${modsHtml}
      <div class="row-kv"><span>אוכלוסייה (עכשיו / קיבולת)</span><b>${fmt(phys.estPopNow)} / ${fmt(phys.maxCap)} (${phys.habPct.toFixed(1)}%)</b></div>
      <div class="row-kv"><span>קצב הטלה (ELR)</span><b>${fmt(phys.layRatePerMin)}/דק׳ <small>(${fmt(phys.layRatePerSec)}/שנ׳)</small></b></div>
      <div class="row-kv"><span>קיבולת משלוח (Shipping)</span><b>${fmt(phys.shipCapPerMin)}/דק׳ <small>(${fmt(phys.shipCapPerSec)}/שנ׳)</small></b></div>
      <div class="row-kv"><span>עומס משלוחים • רכבים פנויים</span><b>${phys.rawShipUtilPct.toFixed(1)}% • ${phys.unusedVehSlots} פנויים</b></div>
      <div class="row-kv"><span>דגירה פנימית (IHR אונליין / אופליין)</span><b>+${fmt(phys.ihrOnlinePerMin)} / +${fmt(phys.ihrOfflinePerMin)} לדק׳</b></div>
      <div class="row-kv"><span>זמן למילוי לולים • מגבלת סילואים</span><b>${fmtWait(phys.minsToFullHabs)} • ${fmtWait(phys.maxSiloMins)} (${phys.silosOwned}/${phys.maxPossibleSilos})</b></div>
      <div class="row-kv"><span>הכנסה/שנ׳ (בסיס 1× / שיא ריצה ${phys.maxRCB.toFixed(0)}× / אופליין ${phys.lunarMult.toFixed(1)}×)</span><b>${fmt(phys.baseIncomePerSec)} / ${fmt(phys.activeIncomePerSec)} / ${fmt(phys.idleIncomePerSec)}</b></div>
      ${nextEggLine}
    </div>
  `;
}

function renderAll(state) {
  cachedState = state;
  const b = state.backup || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};

  const manCollegg = getManualCollegg();
  const collegg = computeColleggtibles(b, state.periodicals, manCollegg);
  const events = state.periodicals?.events || {};
  const customEggs = state.periodicals?.customEggs || [];

  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs });

  const activeContracts = (b.contracts?.contracts || [])
    .filter(c => c.accepted && !c.cancelled && !c.coopContributionFinalized);

  const contractResults = [];
  const contractCards = activeContracts.map(c => {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    const fIdx = farms.findIndex(f => f.farmType === 'CONTRACT' && f.contractId === cid);
    if (fIdx < 0) return '';
    const cName = state.periodicals?.contractNames?.[cid] || c.contract?.name || cid;
    const cPhys = calcFarmPhysics(b, farms[fIdx], fIdx, state.researches, collegg, events, { localContract: c, customEggs });
    contractResults.push({ id: cid, name: cName, physics: cPhys });
    return renderFarmCard(`חוזה: ${cName}`, cPhys, false);
  }).join('');

  const colRows = Object.entries(COLLEGG_FALLBACK).map(([id, info]) => {
    const cur = collegg.tierById[id] ?? -1;
    return `
      <div class="col-item">
        <span>${esc(info.name)}</span>
        <select data-col-id="${esc(id)}">
          <option value="-1" ${cur < 0 ? 'selected' : ''}>לא הושג</option>
          <option value="0" ${cur === 0 ? 'selected' : ''}>10M</option>
          <option value="1" ${cur === 1 ? 'selected' : ''}>100M</option>
          <option value="2" ${cur === 2 ? 'selected' : ''}>1B</option>
          <option value="3" ${cur === 3 ? 'selected' : ''}>10B</option>
        </select>
      </div>
    `;
  }).join('');

  const colSummary = collegg.unlocked.length
    ? collegg.unlocked.map(x => `${x.name} (${x.tier})`).join(' • ')
    : 'לא הוגדרו עדיין';

  const summaryObj = {
    ebPercent: Number(homePhys.ebPercent.toExponential(3)),
    farmerRole: homePhys.farmerRole,
    colleggtibles: collegg.unlocked,
    homePhysics: homePhys,
    contractsPhysics: contractResults
  };

  $('out').innerHTML = `
    <div class="card">
      <h3>חשבון ו-Earning Bonus (שלב 2.1) <span class="badge ok">${esc(homePhys.farmerRole)}</span></h3>
      <div class="row-kv"><span>Earning Bonus (EB%)</span><b>${fmt(homePhys.ebPercent)}%</b></div>
      <div class="row-kv"><span>Colleggtibles פעילים (${collegg.unlocked.length})</span><b>${esc(colSummary)}</b></div>
      <details class="fold">
        <summary>הגדרת Colleggtibles (נשמר מקומית אם השרת לא דיווח) ▼</summary>
        <div class="col-grid">${colRows}</div>
      </details>
    </div>

    ${renderFarmCard(`חווה ראשית: ${homePhys.eggName}`, homePhys, true)}
    ${contractCards}

    <button id="copy-s2" class="btn-full">העתק נתוני שלב 2 (JSON)</button>
  `;

  document.querySelectorAll('select[data-col-id]').forEach(sel => {
    sel.onchange = () => {
      setManualCollegg(sel.dataset.colId, sel.value);
      if (cachedState) renderAll(cachedState);
    };
  });

  $('copy-s2').onclick = async () => {
    const txt = JSON.stringify(summaryObj, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s2').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s2').textContent = 'העתק נתוני שלב 2 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען ומחשב פיזיקת חווה...</div>';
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
