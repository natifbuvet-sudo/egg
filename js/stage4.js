import { loadAccountState } from './api.js';
import { VIRTUE_KEYS, fmt } from './constants.js';
import { computeColleggtibles, calcFarmPhysics, getManualContractMods } from './farmMath.js';
import { analyzeArtifacts } from './artifacts.js';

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

let cachedState = null;

function renderSetRow(label, list) {
  const txt = list.length ? list.map(x => esc(x.name)).join(' + ') : '<span class="mut">אין במלאי</span>';
  return `<div class="row-kv"><span>${esc(label)}</span><b>${txt}</b></div>`;
}

function renderAll(state) {
  cachedState = state;
  const b = state.backup || {};
  const farms = b.farms || [];
  const homeIdx = Math.max(0, farms.findIndex(f => f.farmType === 'HOME'));
  const homeFarm = farms[homeIdx] || b.sim || {};
  const isVirt = VIRTUE_KEYS.includes(homeFarm.eggType);

  const collegg = computeColleggtibles(b, state.periodicals, getManualCollegg());
  const events = state.periodicals?.events || {};
  const customEggs = state.periodicals?.customEggs || [];
  const serverContracts = state.periodicals?.serverContracts || [];

  const homePhys = calcFarmPhysics(b, homeFarm, homeIdx, state.researches, collegg, events, { customEggs });
  const art = analyzeArtifacts(b, state.researches, homeFarm, homePhys, isVirt);

  // Filter strictly running contracts (exclude waiting/finished)
  const activeRunning = (b.contracts?.contracts || []).filter(c => {
    if (!c.accepted || c.cancelled || c.coopContributionFinalized) return false;
    if ((c.coopSimulationEndTime || 0) > 0 || c.clearedForExit) return false;
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    const live = state.coopStatuses?.[`${cid}:${c.coopIdentifier}`];
    if (live?.allGoalsAchieved || live?.clearedForExit) return false;
    return true;
  });

  const contractRows = activeRunning.map(c => {
    const cid = c.contractIdentifier || c.contract?.identifier || '';
    const fIdx = farms.findIndex(f => f.farmType === 'CONTRACT' && f.contractId === cid);
    if (fIdx < 0) return '';
    const cName = state.periodicals?.contractNames?.[cid] || c.contract?.name || cid;
    const cPhys = calcFarmPhysics(b, farms[fIdx], fIdx, state.researches, collegg, events, { localContract: c, customEggs, serverContracts });
    const stage = cPhys.estPopNow < 5e7 ? 'research' : (cPhys.habPct < 80 ? 'ihr' : 'prod');
    const eq = art.getEquippedForFarmIndex(fIdx);
    const rec = art.getContractSetFor(cid, stage);
    const manShip = getManualContractMods()[cid]?.SHIPPING_CAPACITY ?? 1;

    return `
      <div class="sub-box">
        <b>חוזה: ${esc(cName)}</b> <small>(עומס משלוחים: ${cPhys.rawShipUtilPct.toFixed(0)}%)</small><br>
        <small>מורכב כרגע: ${eq.length ? esc(eq.map(x => x.name).join(' + ')) : 'כלום'}</small><br>
        <small>מומלץ (${stage}): <b>${rec.length ? esc(rec.map(x => x.name).join(' + ')) : 'אין'}</b></small>
        <div class="mod-row">
          <label>מודיפייר משלוחים ידני (אם השרת לא שלח):
            <select data-cmod-id="${esc(cid)}">
              <option value="1" ${manShip === 1 ? 'selected' : ''}>רגיל (100%)</option>
              <option value="0.65" ${manShip === 0.65 ? 'selected' : ''}>65% Shipping (×0.65)</option>
              <option value="0.5" ${manShip === 0.5 ? 'selected' : ''}>50% Shipping (×0.50)</option>
              <option value="0.75" ${manShip === 0.75 ? 'selected' : ''}>75% Shipping (×0.75)</option>
            </select>
          </label>
        </div>
      </div>
    `;
  }).join('');

  const sockHtml = art.canSocketNow
    ? `<div class="banner do"><b>ניתן לשבץ אבנים עכשיו!</b><small>יש ${art.equippedEmptySlots} סלוטים ריקים (${esc(art.emptyEquippedDetails.join(', '))}) ואבנים פנויות: ${esc(art.socketableStones.slice(0, 4).map(s => `${s.name} ×${s.qty}`).join(', '))}</small></div>`
    : '';

  const gapsHtml = art.missingKeyArts.length
    ? art.missingKeyArts.map(g => `<div class="row-kv"><span><b>${esc(g.name)}</b> <small>(${esc(g.status)})</small></span><small>${esc(g.ship)}</small></div>`).join('')
    : '<div class="sub">כל ארטיפקטי המפתח קיימים!</div>';

  const craftHtml = art.craftTargets.filter(ct => !ct.hasT4).slice(0, 6).map(ct => `
    <div class="row-kv">
      <span><b>${esc(ct.name)}</b> <small>(${ct.reqs.map(r => `${r.label}: ${r.have}/${r.need}`).join(' • ')})</small></span>
      <span class="tag ${ct.readyToCraft ? 'ok' : 'wait'}">${ct.readyToCraft ? 'מוכן!' : `${ct.pct}%`}</span>
    </div>
  `).join('');

  const demoteHtml = art.demoteList.length
    ? `<div class="banner hold"><b>כפילויות לפירוק (Demote לפני Consume ל-GE):</b><small>${esc(art.demoteList.map(d => `${d.name} ×${d.excess}`).join(', '))}</small></div>`
    : '';

  const outJson = {
    maxArtSlots: art.maxArtSlots,
    equippedHome: art.equippedHome.map(x => x.name),
    recommendedSets: {
      passiveHome: art.setPassiveHome.map(x => x.name),
      activePrestige: art.setActivePrestige.map(x => x.name),
      lunarPrestige: art.setLunar.map(x => x.name),
      ihr: art.setIHR.map(x => x.name),
      drones: art.setDrones.map(x => x.name)
    },
    prestigeStoneAdvice: art.prestigeStoneAdvice,
    missingKeyArts: art.missingKeyArts,
    craftProgress: art.craftTargets.filter(c => !c.hasT4).map(c => ({ name: c.name, pct: c.pct }))
  };

  $('out').innerHTML = `
    <div class="card">
      <h3>סטים מומלצים בחווה הראשית <small>(${art.maxArtSlots} סלוטים)</small></h3>
      <div class="banner hold"><b>מורכב עכשיו בחווה:</b><small>${art.equippedHome.length ? esc(art.equippedHome.map(x => x.name).join(' + ')) : 'כלום'}</small></div>
      ${sockHtml}
      ${renderSetRow('פאסיבי (בלי ריצת תרנגולות)', art.setPassiveHome)}
      ${renderSetRow('Prestige אקטיבי (ריצת תרנגולות)', art.setActivePrestige)}
      ${renderSetRow('אופליין / Lunar', art.setLunar)}
      ${renderSetRow('מילוי לולים מהיר (IHR)', art.setIHR)}
      ${renderSetRow('ציד רחפנים (GE)', art.setDrones)}
      ${art.setDilithium.length ? renderSetRow('לפני בוסט (Dilithium)', art.setDilithium) : ''}
    </div>

    <div class="card">
      <h3>סטים בחוזים פעילים <small>(מסנן חוזים שהסתיימו)</small></h3>
      ${contractRows || '<div class="sub">אין חוזים פעילים שמחכים לעבודה.</div>'}
    </div>

    <div class="card">
      <h3>אבנים, פערים ו-Crafting</h3>
      <div class="banner hold"><b>אופטימיזציית אבנים ל-Prestige:</b><small>${esc(art.prestigeStoneAdvice)}</small></div>
      ${demoteHtml}
      <div class="sub"><b>ארטיפקטים חסרים/לשדרוג (השגה מספינות — לא לבזבז GE על Craft T1–T3):</b></div>
      ${gapsHtml}
      <div class="sub" style="margin-top:8px"><b>יעדי Crafting עתידיים (T4):</b></div>
      ${craftHtml}
    </div>

    <button id="copy-s4" class="btn-full">העתק נתוני שלב 4 (JSON)</button>
  `;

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

  $('copy-s4').onclick = async () => {
    const txt = JSON.stringify(outJson, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      $('copy-s4').textContent = '✓ הועתק!';
      setTimeout(() => ($('copy-s4').textContent = 'העתק נתוני שלב 4 (JSON)'), 1800);
    } catch (_) {
      prompt('העתק:', txt);
    }
  };
}

async function runLoad() {
  const eid = $('eid').value.trim();
  if (!eid) return;
  localStorage.setItem('egg_v2_eid', eid);
  $('out').innerHTML = '<div class="card">טוען ומנתח ארטיפקטים...</div>';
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
