import { loadAccountState, normalizeEid } from './api.js';
import { fmt, COLLEGG_FALLBACK, EGG_ORDER, SHIP_NAMES } from './constants.js';
import { computeColleggtibles, getManualContractMods } from './farmMath.js';
import { planInfrastructure } from './research.js';
import { buildOptimalNextSteps } from './optimizer.js';

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Safe localStorage writes: private mode / full quota must never break the UI flow.
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
function lsRemove(k) { try { localStorage.removeItem(k); } catch (_) {} }
function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
// EID format: "EI" + digits (optionally pasted with the mk2! prefix, stripped by normalizeEid).
function isValidEid(raw) { return /^EI\d{8,20}$/.test(normalizeEid(raw)); }

function hrs(sec) {
  const s = Math.max(0, Number(sec) || 0);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} דק׳`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} ש׳`;
  return `${(s / 86400).toFixed(1)} ימים`;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s <= 0) return 'מוכן!';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = n => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}`;
  if (h > 0) return `${h}:${pad(m)}:${pad(ss)}`;
  return `${pad(m)}:${pad(ss)}`;
}

function countdownSpan(endMs, doneText = 'מוכן!', notifyTitle = '', notifyKey = '') {
  const rem = Math.max(0, (endMs - Date.now()) / 1000);
  const txt = rem <= 0 ? doneText : fmtClock(rem);
  const attrs = `data-cd-end="${Math.round(endMs)}" data-cd-done="${esc(doneText)}"${notifyTitle ? ` data-cd-notify="${esc(notifyTitle)}"` : ''}${notifyKey ? ` data-cd-key="${esc(notifyKey)}"` : ''}`;
  return `<span class="cd-timer" ${attrs}>${esc(txt)}</span>`;
}

function artRarityCls(rar) {
  if (rar === 'LEGENDARY' || rar === 3) return 'art-leg';
  if (rar === 'EPIC' || rar === 2) return 'art-epic';
  if (rar === 'RARE' || rar === 1) return 'art-rare';
  return '';
}

function renderArtChips(items, emptyTxt = 'לא מורכב כלום') {
  if (!items || !items.length) return `<span class="sub">${esc(emptyTxt)}</span>`;
  return `<span class="art-chips">${items.map(x => {
    const cls = artRarityCls(x.rarity);
    let label = x.baseName || x.name || x.title || '';
    let stHtml = '';
    const full = String(x.name || '');
    const m = full.match(/^(.*?)\s*\[([^\]]+)\]$/);
    if (m) {
      if (!x.baseName) label = m[1].trim();
      const parts = m[2].split(',').map(s => s.trim()).filter(Boolean);
      stHtml = parts.map(st => `<span class="st-tag">${esc(st)}</span>`).join('');
    }
    const emptyDots = x.emptySlots > 0 ? `<span class="st-empty" title="${x.emptySlots} סלוטים ריקים">${'○'.repeat(x.emptySlots)}</span>` : '';
    return `<span class="art-chip ${cls}">${esc(label)}${stHtml}${emptyDots}</span>`;
  }).join('')}</span>`;
}

function barHtml(pct, cls = '', sm = false) {
  const w = Math.max(0, Math.min(100, Number(pct) || 0)).toFixed(1);
  return `<div class="prog-bar${sm ? ' sm' : ''}"><div class="prog-fill ${cls}" style="width:${w}%"></div></div>`;
}

function isMobileView() {
  return typeof window !== 'undefined' && window.innerWidth <= 640;
}

const RES_CHK_KEY = 'egg_v2_res_checked';
function getResCheckedMap() {
  try { return JSON.parse(localStorage.getItem(RES_CHK_KEY) || '{}') || {}; } catch (_) { return {}; }
}
function setResCheckedMap(m) {
  try { localStorage.setItem(RES_CHK_KEY, JSON.stringify(m)); } catch (_) {}
}

const EPIC_GAME_ORDER = {
  hold_to_hatch: 0, epic_hatchery: 1, epic_internal_incubators: 2, video_doubler_time: 3,
  epic_clucking: 4, epic_multiplier: 5, cheaper_contractors: 6, bust_unions: 7,
  cheaper_research: 8, silo_capacity: 9, int_hatch_sharing: 10, int_hatch_calm: 11,
  accounting_tricks: 12, soul_eggs: 13, prestige_bonus: 14, drone_rewards: 15,
  epic_egg_laying: 16, transportation_lobbyist: 17, prophecy_bonus: 18,
  hold_to_research: 19, afx_mission_time: 20, afx_mission_capacity: 21
};

const EPIC_META = {
  hold_to_hatch: { ic: '👆', c: '#38bdf8' },
  epic_hatchery: { ic: '🐔', c: '#34d399' },
  epic_internal_incubators: { ic: '🐣', c: '#38bdf8' },
  video_doubler_time: { ic: '📺', c: '#818cf8' },
  epic_clucking: { ic: '📣', c: '#f472b6' },
  epic_multiplier: { ic: '⚡', c: '#fbbf24' },
  cheaper_contractors: { ic: '🏠', c: '#34d399' },
  bust_unions: { ic: '🚚', c: '#38bdf8' },
  cheaper_research: { ic: '🧪', c: '#34d399' },
  silo_capacity: { ic: '🗼', c: '#94a3b8' },
  int_hatch_sharing: { ic: '🤝', c: '#c084fc' },
  int_hatch_calm: { ic: '🌙', c: '#c084fc' },
  accounting_tricks: { ic: '💰', c: '#fbbf24' },
  soul_eggs: { ic: '💜', c: '#c084fc' },
  prestige_bonus: { ic: '✨', c: '#c084fc' },
  drone_rewards: { ic: '🛸', c: '#38bdf8' },
  epic_egg_laying: { ic: '🥚', c: '#34d399' },
  transportation_lobbyist: { ic: '🚛', c: '#818cf8' },
  prophecy_bonus: { ic: '👑', c: '#fbbf24' },
  hold_to_research: { ic: '🔬', c: '#34d399' },
  afx_mission_time: { ic: '⏱️', c: '#818cf8' },
  afx_mission_capacity: { ic: '🚀', c: '#818cf8' }
};

function tierColor(tier) {
  const t = Number(tier || 0);
  if (t <= 4) return { tc: '#6ee7b7', tb: 'rgba(52,211,153,.14)', td: 'rgba(52,211,153,.42)' };
  if (t <= 7) return { tc: '#7dd3fc', tb: 'rgba(56,189,248,.14)', td: 'rgba(56,189,248,.42)' };
  if (t <= 9) return { tc: '#d8b4fe', tb: 'rgba(192,132,252,.14)', td: 'rgba(192,132,252,.42)' };
  if (t === 10) return { tc: '#f9a8d4', tb: 'rgba(244,114,182,.14)', td: 'rgba(244,114,182,.42)' };
  return { tc: '#fde68a', tb: 'rgba(251,191,36,.15)', td: 'rgba(251,191,36,.45)' };
}

function effectLabel(r) {
  const cat = String(r?.category || r?.effect || r?.type || '').toLowerCase();
  if (/hatch|ihr|incubat/.test(cat)) return '🐣 IHR';
  if (/lay/.test(cat)) return '🥚 הטלה';
  if (/ship|veh|fleet|transport|storage|portal/.test(cat)) return '🚚 משלוח';
  if (/hab|coop|capacity|house/.test(cat)) return '🏠 לולים';
  if (/val|earn|money|profit|cash/.test(cat)) return '💰 רווחים';
  if (/cost|disc|price|cheaper/.test(cat)) return '🏷️ הנחה';
  return '🧪 שדרוג';
}

function buildLevelPips(fromLv, toLv, maxLv, color, extraMeta = '') {
  const cap = Math.min(maxLv || 20, 18);
  const ratio = maxLv > cap ? cap / maxLv : 1;
  const onN = Math.round(fromLv * ratio);
  const nextN = Math.max(onN + 1, Math.round(toLv * ratio));
  let dots = '';
  for (let i = 0; i < cap; i++) {
    const cls = i < onN ? 'on' : (i < nextN ? 'next' : '');
    dots += `<span class="ep-pip ${cls}"></span>`;
  }
  const extra = extraMeta ? `<span>• ${extraMeta}</span>` : '';
  return `<div class="cr-pips-wrap" style="--c:${color};"><span class="cr-pips-dots">${dots}</span><span class="ep-pip-meta ltr-num" style="margin:0;">${toLv}/${maxLv || '?'}</span>${extra}</div>`;
}

function heroDialSvg(pct, color = '#fbbf24') {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const off = Math.round(163 * (1 - p / 100));
  return `<div class="ht-dial"><svg viewBox="0 0 128 74" width="100%" height="100%"><path d="M 12 66 A 52 52 0 0 1 116 66" fill="none" stroke="rgba(255,255,255,.11)" stroke-width="10" stroke-linecap="round"/><path d="M 12 66 A 52 52 0 0 1 116 66" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="163" stroke-dashoffset="${off}"/></svg><div class="ht-pct ltr-num">${Math.round(p)}%</div></div>`;
}

function renderResearchRows(items, emptyMsg = 'אין כרגע מחקרים זמינים בתקציב.', nextItems = [], totalSpent = 0, scope = 'home', availCash = 0) {
  const chkMap = getResCheckedMap();
  const isDoneKey = (k) => !!chkMap[k];

  const buySorted = [...(items || [])].sort((a, b) => {
    const ta = Number(a.r?.tier || 99), tb = Number(b.r?.tier || 99);
    if (ta !== tb) return ta - tb;
    return Number(b.firstScore || 0) - Number(a.firstScore || 0);
  });

  // Planner order is the buy sequence: each step is the highest-ROI pick
  // available at that simulated state, respecting level prerequisites.
  // Do not re-sort: that hid earlier segments (e.g. Enlightened Chickens
  // 19->21) and showed a later segment (22->23) as if buyable now.
  const nxtSorted = [...(nextItems || [])].slice(0, 3);

  let checkedSpent = 0;
  let checkedBuy = 0;
  let checkedNxt = 0;

  const buyMeta = buySorted.map((item, idx) => {
    const r = item.r || {};
    const key = `${scope}:${r.id || r.name || idx}:${item.from}-${item.to}`;
    const done = isDoneKey(key);
    if (done) { checkedSpent += Number(item.cost || 0); checkedBuy++; }
    return { item, idx, key, done };
  });

  const nxtMeta = nxtSorted.map((item, idx) => {
    const r = item.r || {};
    const key = `${scope}:n:${r.id || r.name || idx}:${item.from}-${item.to}`;
    const done = isDoneKey(key);
    // V2.123: also deduct waiting items when checked off!
    if (done) { checkedSpent += Number(item.cost || 0); checkedNxt++; }
    return { item, idx, key, done };
  });

  const totalChecked = checkedBuy + checkedNxt;
  const totalItems = buyMeta.length + nxtMeta.length;
  const cashLeftNow = Math.max(0, Number(availCash || 0) - checkedSpent);

  const renderCard = (item, key, done, isWait = false, roiIdx = -1) => {
    const r = item.r || {};
    const maxLv = Number(r.levels || 0);
    const isMax = maxLv > 0 && item.to >= maxLv;
    const c = tierColor(r.tier);
    const eff = effectLabel(r);
    const hasEta = isWait && item.activeWaitMins > 0 && isFinite(item.activeWaitMins) && item.activeWaitMins < 600;
    const etaTxt = hasEta ? `⏱ ${Math.max(1, Math.round(item.activeWaitMins))} דק׳` : '';
    const subLbl = done ? 'נקנה ✓' : (isWait ? (etaTxt || 'סמן שקנית') : (isMax ? 'סיום מחקר' : 'סמן שקנית'));
    const roiTag = isWait
      ? (roiIdx === 0 ? '<span class="rm-roi">🔥 ROI #1</span>' : `<span class="rm-pct ltr-num">ROI #${roiIdx + 1}</span>`)
      : '';
    const tileInner = done
      ? '<b style="font-size:1.15rem;">✓</b>'
      : (r.tier ? `<small>דרג</small><b class="ltr-num">T${r.tier}</b>` : '<b>🧪</b>');
    const isTopWait = isWait && roiIdx === 0 && !done;
    return `
      <div class="cr-item${isWait ? ' wait' : ''}${isTopWait ? ' top' : ''}${done ? ' done' : ''}" style="--c:${c.tc};${isTopWait ? 'border-style:solid;border-color:rgba(251,191,36,.38);background:linear-gradient(90deg,rgba(255,255,255,.025),rgba(251,191,36,.06));' : ''}" data-rkey="${esc(key)}" role="checkbox" tabindex="0" aria-checked="${done ? 'true' : 'false'}" aria-label="${esc(r.name || 'מחקר')} ${item.from} עד ${item.to}, סמן כנקנה">
        <div class="cr-tile" style="--tb:${c.tb};--td:${c.td};--tc:${c.tc};--tg:${isWait ? 'transparent' : c.tb};">${tileInner}</div>
        <div class="cr-body">
          <div class="cr-name">
            <span class="cr-name-txt">${esc(r.name || '')}</span>
            <span class="${isMax ? 'rm-max' : 'ep-jump'} ltr-num">${item.from} → ${isMax ? 'MAX' : esc(item.to)}</span>
            ${roiTag}
            ${!isWait ? `<span class="cr-sub">${eff}</span>` : ''}
          </div>
          ${buildLevelPips(item.from, item.to, maxLv, c.tc, isWait ? eff : (item.note ? esc(item.note) : ''))}
        </div>
        <div class="cr-end">
          ${etaTxt && !done ? `<span class="cr-eta-pill">${etaTxt}</span>` : ''}
          <div class="cr-price"><span class="ltr-num">${fmt(item.cost)}</span><small class="${isWait ? 'cr-mob-eta' : ''}" dir="rtl">${subLbl}</small></div>
        </div>
      </div>`;
  };

  // Hero target card for first unchecked waiting item
  const nextTarget = nxtMeta.find(m => !m.done);
  const heroHtml = (nextTarget && availCash > 0 && Number(nextTarget.item.cost || 0) > 0)
    ? (() => {
        const ti = nextTarget.item;
        const tr = ti.r || {};
        const cost = Number(ti.cost || 0);
        const pct = Math.max(0, Math.min(100, (cashLeftNow / cost) * 100));
        const rem = Math.max(0, cost - cashLeftNow);
        const eta = ti.activeWaitMins > 0 && isFinite(ti.activeWaitMins) && ti.activeWaitMins < 600
          ? ` • <span dir="rtl">⏱ ${Math.max(1, Math.round(ti.activeWaitMins))} דק׳</span>` : '';
        return `
          <div class="cr-hero-wrap">
            <div class="cr-hero">
              <div class="ht-main">
                <div class="ht-kicker"><span>🎯 יעד ROI #${nextTarget.idx + 1}</span>${tr.tier ? `<span class="ht-tier ltr-num">T${tr.tier}</span>` : ''}</div>
                <div class="ht-name">${esc(tr.name || '')}</div>
                <div class="ht-lv">רמה <span class="ltr-num">${ti.from} → ${ti.to}</span></div>
                <div class="ht-mob-sub"><span class="ltr-num">${fmt(cashLeftNow)} / ${fmt(cost)}</span>${rem > 0 ? ` • חסר <b class="ltr-num">${fmt(rem)}</b>` : ' • מוכן!'}</div>
              </div>
              ${heroDialSvg(pct, '#fbbf24')}
              <div class="ht-metrics">
                <div class="ht-m"><small>יש כרגע</small><b class="ltr-num">${fmt(cashLeftNow)}</b></div>
                <div class="ht-m"><small>עלות יעד</small><b class="ltr-num">${fmt(cost)}</b></div>
              </div>
              <div class="ht-eta">${rem > 0 ? `חסר <b class="ltr-num">${fmt(rem)}</b>${eta}` : '✅ מוכן לקנייה!'}</div>
            </div>
          </div>`;
      })()
    : '';

  const headHtml = `
    <div class="cr-top">
      <div class="cr-wallet">${availCash > 0 ? `מזומן <b class="ltr-num">${fmt(cashLeftNow)}</b>` : 'מחקרים לקנייה'}</div>
      <div class="rm-stats">
        <span class="rm-chip ltr-num">${totalChecked}/${totalItems} בוצעו</span>
        ${totalChecked > 0 ? `<button type="button" class="rm-reset" data-rreset="${esc(scope)}">↺ איפוס</button>` : (buyMeta.length ? '<span style="font-size:.72rem;color:var(--mut);">סדר מלמעלה למטה במעבדה</span>' : '')}
      </div>
    </div>`;

  let listParts = '';
  if (!buyMeta.length) {
    listParts += `<div class="sub" style="margin:0 0 2px;">${esc(emptyMsg)}</div>`;
  } else {
    const limit = isMobileView() ? 6 : buyMeta.length;
    const visible = buyMeta.slice(0, limit);
    const hidden = buyMeta.slice(limit);
    listParts += visible.map(m => renderCard(m.item, m.key, m.done, false)).join('');
    if (hidden.length > 0) {
      listParts += `<details data-key="research-more:${esc(scope)}" style="margin-top:4px"><summary style="cursor:pointer;color:var(--acc);font-size:.79rem;font-weight:700;">הצג עוד ${hidden.length} מחקרים זמינים</summary><div class="cr-list" style="margin-top:6px;">${hidden.map(m => renderCard(m.item, m.key, m.done, false)).join('')}</div></details>`;
    }
    if (checkedBuy === buyMeta.length) {
      listParts += '<div class="rm-all-done">✅ כל המחקרים הזמינים סומנו! ממשיכים ליעד הבא.</div>';
    }
  }

  if (nxtMeta.length) {
    listParts += `<div class="rm-wall">💰 ${totalSpent > 0 ? `סה״כ לקנייה: <span class="ltr-num">${fmt(totalSpent)}</span> • ` : ''}הבאים בתור לפי ROI הכי גבוה</div>`;
    listParts += nxtMeta.map(m => renderCard(m.item, m.key, m.done, true, m.idx)).join('');
  }

  return `${totalItems > 0 ? headHtml : ''}<div class="cr-split${heroHtml ? '' : ' solo'}"><div class="cr-list-col">${listParts}</div>${heroHtml}</div>`;
}

function getActiveEventItems(ev) {
  if (!ev) return [];
  const et = ev.endTimes || {};
  const out = [];
  if (ev.prestigeMultiplier > 1) out.push({ icon: '✨', cls: 'ev-prestige', label: `${ev.prestigeMultiplier}x Prestige`, endMs: et.prestige || 0 });
  if (ev.commonResearchDiscount > 0) out.push({ icon: '🧪', cls: 'ev-research', label: `-${Math.round(ev.commonResearchDiscount * 100)}% מחקר`, endMs: et.commonResearch || 0 });
  if (ev.epicResearchDiscount > 0) out.push({ icon: '🔬', cls: 'ev-epic', label: `-${Math.round(ev.epicResearchDiscount * 100)}% Epic`, endMs: et.epicResearch || 0 });
  if (ev.craftingDiscount > 0) out.push({ icon: '🔨', cls: 'ev-craft', label: `-${Math.round(ev.craftingDiscount * 100)}% Crafting`, endMs: et.crafting || 0 });
  if (ev.droneMultiplier > 1) out.push({ icon: '🚁', cls: 'ev-drone', label: `${ev.droneMultiplier}x רחפנים`, endMs: et.drone || 0 });
  if (ev.missionCapacityMultiplier > 1) out.push({ icon: '🚀', cls: 'ev-ship', label: `${ev.missionCapacityMultiplier}x קיבולת ספינות`, endMs: et.missionCapacity || 0 });
  if (ev.earningsMultiplier > 1) out.push({ icon: '💵', cls: 'ev-earn', label: `${ev.earningsMultiplier}x רווחים`, endMs: et.earnings || 0 });
  if (ev.boostDurationMultiplier > 1) out.push({ icon: '⏱️', cls: 'ev-boost', label: `${ev.boostDurationMultiplier}x משך בוסטים`, endMs: et.boostDuration || 0 });
  if (ev.giftMultiplier > 1) out.push({ icon: '🎁', cls: 'ev-gift', label: `${ev.giftMultiplier}x מתנות`, endMs: et.gift || 0 });
  const extras = Array.isArray(ev.extraItems) && ev.extraItems.length
    ? ev.extraItems
    : (ev.extraLabels || []).filter(Boolean).map(label => ({ kind: label, label, endMs: 0 }));
  for (const x of extras) {
    if (!x || !x.label) continue;
    const k = String(x.kind || x.label).toLowerCase();
    let icon = '⚡', cls = 'ev-extra';
    if (k.includes('ship') || k.includes('ספינ')) { icon = '🚀'; cls = 'ev-ship'; }
    else if (k.includes('fuel') || k.includes('תדלוק')) { icon = '⛽'; cls = 'ev-ship'; }
    else if (k.includes('boost') || k.includes('בוסט')) { icon = '⏱️'; cls = 'ev-boost'; }
    else if (k.includes('piggy')) { icon = '🐷'; cls = 'ev-gift'; }
    out.push({ icon, cls, label: x.label, endMs: x.endMs || 0 });
  }
  return out;
}

function getManualCollegg() {
  try { return JSON.parse(localStorage.getItem('egg_v2_collegg') || '{}') || {}; } catch (_) { return {}; }
}

function getManualCustomEggs() {
  try { return JSON.parse(localStorage.getItem('egg_v2_ceggs') || '{}') || {}; } catch (_) { return {}; }
}

function getHomeOffline() {
  try { return localStorage.getItem('egg_v2_home_offline') === '1'; } catch (_) { return false; }
}

function setHomeOffline(val) {
  try { localStorage.setItem('egg_v2_home_offline', val ? '1' : '0'); } catch (_) {}
}

function getContractOfflineMap() {
  try { return JSON.parse(localStorage.getItem('egg_v2_contract_offline') || '{}') || {}; } catch (_) { return {}; }
}

function setContractOffline(cid, val) {
  if (!cid) return;
  try {
    const m = getContractOfflineMap();
    m[cid] = !!val;
    lsSet('egg_v2_contract_offline', JSON.stringify(m));
  } catch (_) {}
}

function setAllContractsOffline(cids) {
  try {
    const m = {};
    for (const cid of cids) { if (cid) m[cid] = true; }
    lsSet('egg_v2_contract_offline', JSON.stringify(m));
  } catch (_) {}
}

function clearContractOfflineOverrides() {
  try { localStorage.removeItem('egg_v2_contract_offline'); } catch (_) {}
}

function getSavedTab() {
  try {
    const t = localStorage.getItem('egg_v2_tab') || 'home';
    if (t === 'econ') return 'ships';
    return ['home', 'contracts', 'ships', 'progress'].includes(t) ? t : 'home';
  } catch (_) { return 'home'; }
}
function setSavedTab(t) {
  try { localStorage.setItem('egg_v2_tab', t); } catch (_) {}
}
function getNotifEnabled() {
  try { return localStorage.getItem('egg_v2_notif') === '1'; } catch (_) { return false; }
}
function setNotifEnabled(v) {
  try { localStorage.setItem('egg_v2_notif', v ? '1' : '0'); } catch (_) {}
}

let lastState = null;
let lastPlan = null;
let stateLoadedAtMs = Date.now();
let activeTab = getSavedTab();
const NOTIF_KEYS_STORAGE = 'egg_v2_notified_keys';
const notifiedKeys = new Set((() => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(NOTIF_KEYS_STORAGE) : null;
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-100) : [];
  } catch (_) {
    return [];
  }
})());
function markNotified(k) {
  notifiedKeys.add(k);
  try {
    if (typeof localStorage !== 'undefined') {
      lsSet(NOTIF_KEYS_STORAGE, JSON.stringify([...notifiedKeys].slice(-100)));
    }
  } catch (_) {}
}

export function renderTabHome(plan, state) {
  const hero = plan.actions[0];
  const rest = plan.actions.slice(1, 6);
  const p = plan.homePhys;
  const ep = plan.eggProg;
  const pr = plan.prestige;
  const v = plan.endgame.virtue;
  const se = Number(state.backup?.game?.soulEggsD || state.backup?.game?.soulEggs || 0);

  const secLabels = { egg: 'ביצה', prestige: 'Prestige', ships: 'ספינות', art: 'ארטיפקטים', research: 'מחקר', contracts: 'חוזים', epic: 'כלכלה', eot: 'EoT', home: 'חווה' };
  const navAttrs = a => {
    if (!a) return '';
    if (a.sec === 'research') return `class="step-jump" data-nav-scroll="home-research-card"`;
    if (a.sec === 'contracts') {
      const m = (plan.contracts?.activeList || []).find(c => c.name && String(a.title || '').includes(c.name));
      return `class="step-jump" data-nav-tab="contracts"${m ? ` data-nav-scroll="contract-card-${esc(m.id)}"` : ''}`;
    }
    if (a.sec === 'ships' || a.sec === 'art') return `class="step-jump" data-nav-tab="ships"`;
    if (a.sec === 'epic') return `class="step-jump" data-nav-tab="ships"`;
    return '';
  };
  const stepLi = (a, i) => `<li ${navAttrs(a)}><b><span class="num">${i + 2}</span><span class="badge" style="margin-inline-end:5px">${esc(secLabels[a.sec] || 'משימה')}</span>${esc(a.title)}</b><small>${esc(a.detail)}</small></li>`;
  const restVisible = rest.slice(0, 3);
  const restHidden = rest.slice(3);
  const restHtml = restVisible.length
    ? `<ol class="step-list">${restVisible.map((a, i) => stepLi(a, i)).join('')}</ol>${restHidden.length ? `<details data-key="home-steps" style="margin-bottom:9px"><summary style="cursor:pointer; color:var(--mut); font-size:.79rem;">הצג עוד ${restHidden.length} שלבים בתור</summary><ol class="step-list" style="margin-top:6px">${restHidden.map((a, i) => stepLi(a, i + 3)).join('')}</ol></details>` : ''}`
    : '';

  const pb = plan.prestigeBoosts;
  const readyToAdvanceEgg = !!(ep.canUpgradeEgg && !ep.stopForFuel);
  const prBlock = plan.prestige;
  const prestigeWaitNote = (!pb?.active && !pb?.readyToBoost && prBlock?.status !== 'ready' && prBlock?.blockingNext && prBlock.gainPct >= 20 && !readyToAdvanceEgg && !(plan.homeResPlan?.affordableList?.length > 0))
    ? `<div class="sub" style="margin:-2px 0 8px;color:var(--mut);font-size:.77rem;">לפני Prestige (+${prBlock.gainPct.toFixed(0)}% SE): ממתין ל-<b>${esc(prBlock.blockingNext.name)}</b> (~${Math.max(1, Math.round(prBlock.blockingNext.activeWaitMins))} דק׳).</div>`
    : '';
  const boostWaitNote = (pb && !pb.active && !pb.readyToBoost && pb.waitNote)
    ? `<div class="sub" style="margin:-2px 0 8px;color:var(--mut);font-size:.77rem;">בוסטים: ${esc(pb.waitNote)}</div>` : '';
  const pbBanner = pb && (pb.active || pb.readyToBoost)
    ? `<div class="banner ${pb.active ? 'do' : 'warn'}" style="margin-bottom:8px; padding:7px 9px;"><b>${esc(pb.summary)}</b><small>${esc(pb.detail)}</small></div>`
    : prestigeWaitNote + boostWaitNote;

  const ha = plan.homeArtCheck;
  const haBanner = ha
    ? (() => {
        const eqChips = renderArtChips(ha.equipped, 'לא מורכב כלום');
        const recChips = (ha.recommended || []).length ? renderArtChips(ha.recommended, '') : '';
        const offChips = (ha.offlineSet || []).length ? renderArtChips(ha.offlineSet, '') : '';
        const ho = getHomeOffline();
        const hoBtn = `<button type="button" class="btn-sm btn-ghost btn-icon btn-home-offline" aria-label="${ho ? 'חווה ראשית באופליין (לחץ למעבר לאונליין)' : 'חווה ראשית באונליין (לחץ למעבר לאופליין)'}" aria-pressed="${ho ? 'true' : 'false'}" title="${ho ? 'חווה ראשית באופליין — לחץ לחזור לאונליין' : 'חווה ראשית באונליין — לחץ למצב אופליין'}" style="${ho ? 'border-color:var(--acc);color:#b8cbff;background:#1e2a4a;' : ''}">${ho ? '🌙' : '☀️'}</button>`;
        return `<div class="banner ${ha.needsChange ? 'warn' : 'do'}" style="margin-bottom:8px; padding:7px 9px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <b>ארטיפקטים בחווה: ${ha.needsChange ? `מומלץ להחליף (${esc(ha.modeLabel)})` : 'סט תקין ✓'}</b>
            ${hoBtn}
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:.77rem;color:var(--mut);">
            <div>מורכב: ${eqChips}</div>
            ${ha.needsChange && recChips ? `<div>מומלץ: ${recChips}</div>` : ''}
            ${ha.allocNote ? `<div>${esc(ha.allocNote)}</div>` : ''}
            ${offChips ? `<div>לאופליין / מעבר לחוזה: ${offChips}</div>` : ''}
          </div>
        </div>`;
      })()
    : '';

  const fuelWarn = '';

  const resTop = readyToAdvanceEgg ? [] : (plan.homeResPlan?.affordableList || []);
  const resNext = readyToAdvanceEgg ? [] : (plan.homeResPlan?.nextList || []);
  const resHtml = readyToAdvanceEgg
    ? `<div class="sub">אין טעם לשדרג מחקרים בחווה הנוכחית — מומלץ לעבור ישר לביצה הבאה (${esc(ep.nextName)}).</div>`
    : renderResearchRows(resTop, 'אין כרגע מחקר משתלם שזמין בתקציב המזומן הנוכחי.', resNext, plan.homeResPlan?.totalSpent || 0, 'home', p.cash || 0);

  const infraAlerts = readyToAdvanceEgg ? [] : (plan.homeInfra || planInfrastructure(p) || []);
  const infraHtml = infraAlerts.length
    ? infraAlerts.map(a => `<div class="banner${a.trivial ? ' triv-tab' : ' warn'}"><b>${a.trivial ? '💡 ' : '⚠ '}${esc(a.title)}</b><small>${esc(a.detail)}</small></div>`).join('')
    : '';

  const vEggsHtml = v.perEgg.map(e => `• <b>${esc(e.name)}:</b> ${e.eot} EoT <small>(${esc(e.facility)})</small>`).join('<br>');
  const showVirtueProminent = v.totalEoT > 0 || p.isVirt || p.isEnl || se >= 5e16;
  const virtueInner = `
    <div class="banner">
      <b>מצב נוכחי: ${v.totalEoT}/490 EoT • גביעי יהלום: ${plan.endgame.trophies.completed}/18</b>
      <small>${esc(v.roadmapNote)}</small>
    </div>
    <div class="row-kv"><span>עלות Shift הבא ב-Virtue</span><b>~${fmt(v.nextShiftSECost)} SE (${v.shifts} החלפות)</b></div>
    <div class="sub" style="margin-top:6px">${vEggsHtml}</div>
  `;

  const virtueCard = showVirtueProminent
    ? `<div class="card"><h3>מפת הדרך ל-490 ביצי האמת (Path of Virtue)</h3>${virtueInner}</div>`
    : '';

  const heroNav = navAttrs(hero);
  return `
    <div class="hero${heroNav ? ' step-jump' : ''}" ${heroNav.replace('class="step-jump" ', '')}>
      <small>הצעד האופטימלי הבא • ${esc(ep.curName)}</small>
      <h2>${esc(hero.title)}</h2>
      <p>${esc(hero.detail)}</p>
    </div>
    ${pbBanner}
    ${haBanner}
    ${fuelWarn}
    ${restHtml}

    <div class="card" id="home-research-card">
      <h3>מחקרים מומלצים בחווה עכשיו <small>${fmt(p.cash)} זמין</small></h3>
      ${infraHtml}
      ${resHtml}
    </div>

    ${virtueCard}
  `;
}

export function renderTabContracts(plan) {
  const cData = plan.contracts;
  const sl = cData.slots;
  const seas = cData.seasonal;
  const seasTarget = seas.earnedCS >= seas.peTargetCS ? seas.maxTargetCS : seas.peTargetCS;
  const seasPct = Math.min(100, (seas.earnedCS / Math.max(1, seasTarget)) * 100);

  const orderedActive = [...cData.activeList].sort((a, b) => {
    if (!!a.waitingCoop !== !!b.waitingCoop) return a.waitingCoop ? 1 : -1;
    return (b.focus?.score ?? -999) - (a.focus?.score ?? -999);
  });
  const activeWorkCount = orderedActive.filter(x => !x.waitingCoop).length;

  const workingActive = orderedActive.filter(c => !c.waitingCoop);
  const waitingActive = orderedActive.filter(c => c.waitingCoop);
  const waitingHtml = waitingActive.length
    ? `<div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:8px; padding-top:8px; border-top:1px solid var(--line);">
        <span class="sub" style="margin:0;">ממתינים לסגירה:</span>
        ${waitingActive.map(c => `<span class="badge ok" style="opacity:.88;">${esc(c.name)} (${esc(c.grade || '?')}) ✓</span>`).join('')}
      </div>`
    : '';
  const activeHtml = workingActive.length
    ? workingActive.map(c => {
        const manMods = getManualContractMods()[c.id] || {};
        const manShip = manMods.SHIPPING_CAPACITY ?? 1;
        const manRes = manMods.RESEARCH_COST ?? 1;
        const coopPctTxt = c.liveCoop
          ? (c.liveCoop.pctDone >= 10 ? c.liveCoop.pctDone.toFixed(0) : c.liveCoop.pctDone >= 1 ? c.liveCoop.pctDone.toFixed(1) : c.liveCoop.pctDone > 0 ? (c.liveCoop.pctDone < 0.01 ? '<0.01' : c.liveCoop.pctDone.toFixed(2)) : '0')
          : '0';
        const lcRate = c.liveCoop?.effectiveTotalRate || c.liveCoop?.totalRate || 0;
        const rateTitle = (c.liveCoop?.myRateDelta || 0) > 0 ? ' title="כולל הקצב העדכני שלך לפני סנכרון שרת"' : '';
        const coopParts = [];
        const coopProgTxt = c.liveCoop?.finalGoal > 0
          ? `<span class="ltr-num">${coopPctTxt}% (${fmt(c.liveCoop.totalAmount)}/${fmt(c.liveCoop.finalGoal)})</span>`
          : `<span class="ltr-num">${fmt(c.liveCoop?.totalAmount || 0)}</span> ביצים${c.liveCoop?.goalDebug ? ` [${esc(c.liveCoop.goalDebug)}]` : ''}`;
        coopParts.push(`<span>קו-אופ <b>${esc(c.coop)}</b>: ${coopProgTxt}</span>`);
        const projOk = c.liveCoop?.finalGoal > 0 && c.liveCoop?.projectedTotal >= c.liveCoop.finalGoal;
        if (c.liveCoop?.finalGoal > 0 && c.liveCoop?.projectedTotal > 0 && c.liveCoop?.deadlineSec > 0) {
          coopParts.push(`<span style="color:${projOk ? 'var(--ok)' : 'var(--warn)'}">פרוג׳קשן: <b class="ltr-num">${fmt(c.liveCoop.projectedTotal)}/${fmt(c.liveCoop.finalGoal)}</b></span>`);
        }
        if (lcRate > 0) {
          coopParts.push(`<span${rateTitle}>קצב: <span class="ltr-num">${fmt(lcRate * 3600)}</span>/ש׳</span>`);
        }
        if (c.liveCoop?.etaSec > 0) {
          coopParts.push(`<span>סיום משוער: <b>${hrs(c.liveCoop.etaSec)}</b></span>`);
        }
        if (c.liveCoop?.deadlineSec > 0) {
          coopParts.push(`<span>נותרו: <b>${hrs(c.liveCoop.deadlineSec)}</b></span>`);
        }
        const gReachTxt = c.liveCoop?.nextReachableGoal
          ? ` (יעד ${c.liveCoop.nextReachableGoal.index} בר השגה${c.liveCoop.nextReachableGoal.hasPE ? ' — PE' : ''})`
          : '';
        const coopPaceBadge = c.liveCoop?.isExpired
          ? '<span style="color:var(--mut)">⌛ הזמן הסתיים — ממתין לסנכרון</span>'
          : c.liveCoop?.paceStatus === 'ON_TRACK'
            ? '<span style="color:var(--ok)">✓ בזמן</span>'
            : c.liveCoop?.paceStatus === 'EARLY'
              ? '<span style="color:var(--mut)">⏳ בתחילת חוזה (מוקדם להערכת פיגור)</span>'
              : c.liveCoop?.paceStatus === 'RECOVERABLE'
                ? `<span style="color:var(--warn)">⚠ בפיגור של ${hrs(c.liveCoop.behindBySec)} — בר השגה</span>`
                : c.liveCoop?.paceStatus === 'TEAM_DEPENDENT'
                  ? `<span style="color:var(--warn)">⚠ בפיגור של ${hrs(c.liveCoop.behindBySec)} — תלוי בקבוצה</span>`
                  : c.liveCoop?.paceStatus === 'UNREALISTIC'
                    ? `<span style="color:var(--bad,#ff6b6b)">✕ פער לא ריאלי (${hrs(c.liveCoop.behindBySec)} פיגור)${gReachTxt}</span>`
                    : '';
        if (coopPaceBadge) coopParts.push(coopPaceBadge);
        const coopLine = c.liveCoop
          ? `<div class="sub" style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;">${coopParts.join('')}</div>${barHtml(c.liveCoop.pctDone, '', true)}`
          : (c.coop ? `<div class="sub">קו-אופ: <b>${esc(c.coop)}</b></div>` : '<div class="sub">עדיין ללא קו-אופ</div>');

        const cp = c.physics;
        const modLabels = {
          EGG_VALUE: 'ערך ביצה', EARNINGS: 'הכנסות', EGG_LAYING_RATE: 'קצב הטלה',
          SHIPPING_CAPACITY: 'משלוח', HAB_CAPACITY: 'קיבולת לולים', INTERNAL_HATCHERY_RATE: 'IHR',
          AWAY_EARNINGS: 'אופליין', RESEARCH_COST: 'עלות מחקר', VEHICLE_COST: 'עלות רכבים', HAB_COST: 'עלות לולים'
        };
        const isBadMod = (dim, val) => (dim.endsWith('_COST') ? val > 1 : val < 1);
        const lc = c.liveCoop;
        const tbParts = [];
        if ((lc?.teamLayBuffPct || 0) > 0) tbParts.push(`הטלה +${lc.teamLayBuffPct}% (Deflector)`);
        else if ((lc?.deflectorCount || 0) > 0) tbParts.push(`${lc.deflectorCount}× Deflector`);
        if ((lc?.teamEarnBuffPct || 0) > 0) tbParts.push(`הכנסות +${lc.teamEarnBuffPct}% (SIAB)`);
        else if ((lc?.siabCount || 0) > 0) tbParts.push(`${lc.siabCount}× SIAB`);
        const teamBuffLine = tbParts.length
          ? `<div class="sub" style="color:var(--ok);margin-top:2px;"><b>באפים מהקבוצה:</b> ${esc(tbParts.join(' • '))}</div>`
          : '';
        const modsBadges = (cp?.contractModifiers || []).length
          ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:4px 0;">${cp.contractModifiers.map(m => `<span class="badge ${isBadMod(m.dimension, m.value) ? 'y' : 'ok'}">${esc(modLabels[m.dimension] || m.dimension)} ×${m.value}</span>`).join('')}</div>`
          : '';
        const physLine = cp
          ? `<div class="sub">כסף: <b>${fmt(cp.cash)}</b> • הטלה/משלוח: <b>${fmt(cp.layRatePerHour)}/${fmt(cp.shipCapPerHour)}</b> (${cp.rawShipUtilPct.toFixed(0)}%) • לולים: <b>${cp.habPct.toFixed(0)}%</b></div>`
          : '';

        const bp = c.boostPlan;
        const hasActualBoost = !!(bp && ((bp.combo && bp.combo.length > 0) || bp.stage === 'ACTIVE_HATCHERY_BOOST' || bp.stage === 'ACTIVE_EARNINGS_BOOST'));
        const wi = bp?.waitForInfo;
        const boostWait = (!hasActualBoost && wi)
          ? `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(165,180,252,.14);font-size:.78rem;line-height:1.45;">
              <div style="font-weight:700;color:var(--txt);margin-bottom:2px;">${esc(wi.head)}</div>
              <div style="color:var(--mut);">${esc(wi.body)}</div>
              ${wi.tachText ? `<div style="color:var(--mut);margin-top:3px;">${wi.tachPrefix === 'warn' ? '<span style="color:var(--warn);font-weight:600;">שים לב:</span> ' : (wi.tachPrefix === 'ok' ? '<span style="color:var(--ok);font-weight:600;">במלאי:</span> ' : '')}${esc(wi.tachText)}</div>` : ''}
            </div>`
          : ((!hasActualBoost && bp?.waitFor)
            ? `<div class="sub" style="margin:6px 0;color:var(--mut);font-size:.77rem;">בוסטים: ${esc(bp.waitFor)}</div>` : '');
        const boostBlock = hasActualBoost
          ? `<div class="banner" style="margin:6px 0; padding:6px 8px;"><b>בוסטים: ${esc(bp.summary)}</b>${(bp.detail || bp.tokenStatus) ? `<small>${esc(bp.detail)}${bp.detail && bp.tokenStatus ? ' • ' : ''}${esc(bp.tokenStatus || '')}</small>` : ''}</div>`
          : (bp?.stage === 'EXPAND_HABS' && bp.summary
            ? `<div class="banner warn" style="margin:6px 0; padding:6px 8px;"><b>${esc(bp.summary)}</b>${bp.detail ? `<small>${esc(bp.detail)}</small>` : ''}</div>` + boostWait
            : boostWait);

        const as = c.artSet;
        const eqChips = renderArtChips(as?.equipped, 'לא מורכב כלום');
        const recChips = (as?.recommended || []).length ? renderArtChips(as.recommended, '') : '';
        const artBlock = as
          ? `<div class="banner ${as.needsChange ? 'warn' : 'do'}" style="margin:6px 0; padding:6px 8px;">
              <b style="margin-bottom:4px;">ארטיפקטים: ${as.needsChange ? 'מומלץ להחליף' : 'סט תקין ✓'}</b>
              <div style="display:flex;flex-direction:column;gap:4px;font-size:.77rem;color:var(--mut);">
                <div>מורכב: ${eqChips}</div>
                ${as.needsChange && recChips ? `<div>מומלץ: ${recChips}</div>` : ''}
                ${as.allocNote ? `<div>${esc(as.allocNote)}</div>` : ''}
              </div>
            </div>`
          : '';

        const cInfraHtml = (c.infraAlerts || []).map(a => a.trivial
          ? `<div class="sub" style="color:var(--mut)">💡 <b>${esc(a.title)}</b> — ${esc(a.detail)}</div>`
          : `<div class="sub" style="color:var(--warn)">⚠ <b>${esc(a.title)}</b> — ${esc(a.detail)}</div>`).join('');
        const cRes = c.researchPlan?.affordableList || [];
        const cNext = (c.researchPlan?.nextList || []).slice(0, 3);
        const cResHtml = cp
          ? `<div style="margin-top:6px"><div class="sub" style="margin-bottom:2px"><b>מחקרים מומלצים בחוזה:</b></div>${renderResearchRows(cRes, 'אין כרגע מחקר משתלם בתקציב החוזה.', cNext, c.researchPlan?.totalSpent || 0, `c:${c.id}`, cp.cash || 0)}</div>`
          : '';

        const co = (c.artSet && typeof c.artSet.effectiveOffline === 'boolean') ? c.artSet.effectiveOffline : !!getContractOfflineMap()[c.id];
        const coAuto = c.artSet?.isAutoOffline !== false;
        const coModeTxt = coAuto ? 'אוטומטי' : 'ידני';
        const coBtn = !c.waitingCoop
          ? `<button type="button" class="btn-sm btn-ghost btn-icon btn-contract-offline" data-cid="${esc(c.id)}" aria-label="${co ? `חוזה באופליין (${coModeTxt}, לחץ למעבר לאונליין)` : `חוזה באונליין (${coModeTxt}, לחץ למעבר לאופליין)`}" aria-pressed="${co ? 'true' : 'false'}" title="${co ? `אופליין (${coModeTxt}) — לחץ למעבר לאונליין` : `אונליין (${coModeTxt}) — לחץ למעבר לאופליין`}" style="${co ? 'border-color:var(--acc);color:#b8cbff;background:#1e2a4a;' : ''}">${co ? '🌙' : '☀️'}</button>`
          : '';
        const fBadge = (!c.waitingCoop && c.focus && (activeWorkCount > 1 || c.focus.mode === 'OFFLINE'))
          ? `<span class="badge ${c.focus.mode === 'FIX_NOW' ? 'y' : c.focus.mode === 'OFFLINE' ? '' : c.focus.isPrimary ? 'ok' : 'acc'}" style="${c.focus.mode === 'OFFLINE' ? 'opacity:.82;' : ''}">${c.focus.isPrimary ? '🎯 ' : c.focus.mode === 'OFFLINE' ? '🌙 ' : c.focus.mode === 'FIX_NOW' ? '⚠ ' : ''}${esc(c.focus.label)}</span>`
          : '';
        const manCeVal = getManualCustomEggs()[c.id] || '';
        const cColBadge = c.isCustomEgg
          ? `<select class="cegg-sel badge ${c.customEggId && !c.colNeed ? 'ok' : 'y'}" data-cid="${esc(c.id)}" title="לחץ לבחירת/החלפת ביצת Colleggtible" style="cursor:pointer; border-width:1px; padding:1px 6px; font-size:.72rem; font-weight:700;">
              <option value="" ${manCeVal === '' ? 'selected' : ''}>${c.customEggId ? `${esc(c.colName || c.customEggId)}${c.colTier >= 0 ? ` T${c.colTier + 1}` : ''}` : 'Colleggtible?'}</option>
              ${Object.entries(COLLEGG_FALLBACK).map(([eid, meta]) => `<option value="${esc(eid)}" ${manCeVal === eid ? 'selected' : ''}>${esc(meta.name)}${eid === c.customEggId && c.colTier >= 0 ? ` T${c.colTier + 1}` : ''}</option>`).join('')}
            </select>`
          : (c.customEggId
            ? `<span class="badge ${c.colNeed ? 'y' : 'ok'}" title="Colleggtible: ${esc(c.colName || c.customEggId)}">${esc(c.colName || c.customEggId)}${c.colTier >= 0 ? ` T${c.colTier + 1}` : ''}</span>`
            : '');
        const cEggPicker = '';
        return `
          <div class="item-box" id="contract-card-${esc(c.id)}" style="${c.focus?.isPrimary && activeWorkCount > 1 ? 'border-color:var(--acc);' : ''}">
            <div class="item-top">
              <b>${esc(c.name)} <span class="badge">${esc(c.grade || '?')}</span> ${cColBadge} ${fBadge}</b>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${coBtn}
                <span class="badge ${c.waitingCoop ? 'ok' : c.hasPE ? 'y' : ''}">${c.waitingCoop ? 'ממתין לסגירה' : `${c.achieved}/${c.totGoals} יעדים`}</span>
              </div>
            </div>
            ${modsBadges}
            ${coopLine}
            ${teamBuffLine}
            <div class="sub" style="color:var(--ink); margin-top:4px;"><b>הבא:</b> ${esc(c.nextStep)}</div>
            ${!c.waitingCoop ? `
              ${physLine}
              ${boostBlock}
              ${artBlock}
              ${cInfraHtml}
              ${cResHtml}
              <details data-key="contract-adv:${esc(c.id)}" style="margin-top:6px">
                <summary style="cursor:pointer; color:var(--mut); font-size:.75rem;">הגדרות מתקדמות לחוזה</summary>
                <div class="sub" style="margin-top:4px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>מודיפייר משלוח ידני:</span>
                  <select class="cmod-ship cmod-sel" data-cid="${esc(c.id)}" data-dim="SHIPPING_CAPACITY" style="padding:2px 6px; font-size:.76rem;">
                    <option value="1" ${manShip === 1 ? 'selected' : ''}>רגיל (1x)</option>
                    <option value="0.5" ${manShip === 0.5 ? 'selected' : ''}>חצי (0.5x)</option>
                    <option value="0.25" ${manShip === 0.25 ? 'selected' : ''}>רבע (0.25x)</option>
                    <option value="2" ${manShip === 2 ? 'selected' : ''}>כפול (2x)</option>
                  </select>
                </div>
                <div class="sub" style="margin-top:4px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>מודיפייר עלות מחקר ידני:</span>
                  <select class="cmod-res cmod-sel" data-cid="${esc(c.id)}" data-dim="RESEARCH_COST" style="padding:2px 6px; font-size:.76rem;">
                    <option value="1" ${manRes === 1 ? 'selected' : ''}>רגיל (1x)</option>
                    <option value="0.5" ${manRes === 0.5 ? 'selected' : ''}>הנחה 50% (0.5x)</option>
                    <option value="2" ${manRes === 2 ? 'selected' : ''}>כפול (2x)</option>
                    <option value="3" ${manRes === 3 ? 'selected' : ''}>פי 3 (3x)</option>
                    <option value="4" ${manRes === 4 ? 'selected' : ''}>פי 4 (4x)</option>
                  </select>
                </div>
              </details>
            ` : ''}
          </div>
        `;
      }).join('')
    : '<div class="sub">אין כרגע חוזים פעילים.</div>';

  const visibleAvail = cData.availList.filter(av => !av.isReplay);
  const availHtml = visibleAvail.length
    ? visibleAvail.map(av => {
        const tag = av.colNeed
          ? '<span class="badge y">Colleggtible</span>'
          : (av.hasPE && !av.isReplay)
            ? '<span class="badge y">Prophecy Egg</span>'
            : av.isReplay
              ? `<span class="badge acc">Points Replay${av.isCurrentSeason ? ' (עונתי)' : ''}</span>`
              : '<span class="badge">חדש</span>';
        const bestTag = av.isBestReplay ? ' <span class="badge ok">הכי מומלץ לניקוד</span>' : '';
        const hideBtn = av.fromArchiveOnly ? ` <button class="btn-sm btn-ghost hide-replay" data-cid="${esc(av.id)}" title="הסתר אם נסגר במשחק">✕</button>` : '';
        const csCls = av.prevCS > 0 && av.prevCS < 6000 ? 'ok' : av.prevCS > 15000 ? '' : 'y';
        const csPill = av.isReplay ? `<span class="badge ${csCls}">${av.prevCS ? fmt(av.prevCS) + ' CS' : 'חדש לניקוד'}</span>` : '';
        return `
          <div class="item-box">
            <div class="item-top">
              <div><b>${esc(av.name)}</b> ${tag}${bestTag}</div>
              <div style="display:flex; align-items:center; gap:5px;">${csPill}${av.joinLeftSec > 0 ? `<small class="sub">${hrs(av.joinLeftSec)}</small>` : ''}${hideBtn}</div>
            </div>
            ${av.rewardsText ? `<div class="sub">פרסים: ${esc(av.rewardsText)}</div>` : ''}
            ${av.isReplay && av.gradeUpgraded ? `<div class="sub">עלית דרגה (${esc(av.prevGrade)}→${esc(av.curGrade)}) — פוטנציאל קפיצת ניקוד גבוה!</div>` : ''}
            ${av.guardWarning ? `<div class="sub" style="color:var(--warn)">⚠ ${esc(av.guardWarning)}</div>` : ''}
          </div>
        `;
      }).join('')
    : '<div class="sub">אין חוזים זמינים להצטרפות כרגע.</div>';

  return `
    <div class="card" style="padding:7px 11px; margin-bottom:8px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:.82rem;">
        <span>סלוטים: <b>${sl.slotsUsed}/${sl.maxSlots}</b>${sl.nextDrop ? ` • הבא: <b>${esc(sl.nextDrop.shortLabel)}</b> (${hrs(sl.nextDrop.secsLeft)})` : ''}</span>
        <span><b>${esc(seas.seasonName)}</b> • ${fmt(seas.earnedCS)}/${fmt(seas.earnedCS >= seas.peTargetCS ? seas.maxTargetCS : seas.peTargetCS)} CS</span>
      </div>
      <div class="prog-wrap" style="margin:4px 0 0;">${barHtml(seasPct, '', true)}</div>
    </div>

    ${(() => {
      const fp = cData.focusPlan;
      if (!fp || fp.recommendedAction === 'NONE') return '';
      if (activeWorkCount < 2 && fp.recommendedAction !== 'LEAVE_ALL_OFFLINE') return '';
      const cls = fp.recommendedAction === 'LEAVE_ALL_OFFLINE' ? 'warn' : 'do';
      const icon = fp.recommendedAction === 'LEAVE_ALL_OFFLINE' ? '🌙' : '🎯';
      const hasManual = Object.keys(getContractOfflineMap()).length > 0;
      const liveIdsAttr = orderedActive.filter(x => !x.waitingCoop).map(x => x.id).join(',');
      return `<div class="banner ${cls}" style="margin:0 0 9px; padding:8px 10px; display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
        <div style="flex:1; min-width:180px;">
          <b>${icon} ${esc(fp.headline)}</b>
          <small>${esc(fp.detail)}</small>
        </div>
        <div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">
          <button type="button" class="btn-sm btn-ghost btn-contracts-all-offline" data-cids="${esc(liveIdsAttr)}" title="סמן את כל החוזים כאופליין (למשל כשיוצאים מהמשחק)">🌙 הכל אופליין</button>
          ${hasManual ? `<button type="button" class="btn-sm btn-ghost btn-contracts-auto-mode" title="חזור למצב אוטומטי לפי ההמלצה">↺ אוטומטי</button>` : ''}
        </div>
      </div>`;
    })()}

    <div class="card">
      <h3><span>חוזים פעילים (${workingActive.length})</span>${waitingActive.length ? `<small>+${waitingActive.length} לסגירה</small>` : ''}</h3>
      <div class="desktop-grid-cards">${activeHtml}</div>
      ${waitingHtml}
    </div>

    <div class="card">
      <h3>חוזים זמינים להצטרפות (${visibleAvail.length})</h3>
      ${availHtml}
    </div>
  `;
}

export function renderTabShipsArt(plan) {
  const sh = plan.ships;
  const ar = plan.art;

  const activeMissions = (sh.activeMissions || []).map((m, idx) => {
    const ready = m.leftSec <= 0;
    const endMs = (m.endSec > 1e9) ? (m.endSec * 1000) : (stateLoadedAtMs + (Number(m.leftSec) || 0) * 1000);
    const nKey = `ship:${m.ship || idx}:${Math.round(endMs / 10000)}`;
    const nMsg = `הספינה ${m.ship || ''} (${m.duration || ''}) חזרה ומוכנה לאיסוף!`;
    return `
      <div class="item-box" style="padding:6px 9px; margin-bottom:5px;">
        <div class="item-top">
          <span><b>${esc(m.ship || '')}</b> <small class="sub">(${esc(m.duration || '')})</small></span>
          <b>${ready ? '<span class="badge ok">מוכן לאיסוף!</span>' : countdownSpan(endMs, 'מוכן לאיסוף!', nMsg, nKey)}</b>
        </div>
        ${ready ? barHtml(100, '', true) : ''}
      </div>
    `;
  }).join('') || '<div class="sub">אין ספינות בטיסה כרגע.</div>';

  const tankTotal = sh.tank?.total || 0;
  const tankCap = sh.tank?.capacity || 2e9;
  const tankPct = Math.min(100, (tankTotal / Math.max(1, tankCap)) * 100);
  const tankList = (sh.tank?.allStoredEggs || [])
    .map(e => `${esc(e.name)}: ${fmt(e.amount)}`).join(' • ') || 'מיכל ריק';

  const nu = sh.nextUnlock;
  const nextShipBlock = nu
    ? (() => {
        const lPct = nu.reqLaunches > 0 ? Math.min(100, (nu.curLaunches / nu.reqLaunches) * 100) : 100;
        return `
          <div class="prog-wrap">
            <div class="prog-head">
              <span>יעד שחרור הבא: <b>${esc(nu.name)}</b></span>
              <b>${nu.missingLaunches > 0 ? `חסרים ${nu.missingLaunches} שיגורים` : 'שיגורים ✓'}${nu.missingSE > 0 ? ` • +${fmt(nu.missingSE)} SE` : ''}</b>
            </div>
            ${barHtml(lPct, nu.missingLaunches === 0 ? '' : 'warn')}
          </div>
        `;
      })()
    : '<div class="sub">כל הספינות פתוחות!</div>';

  const loadouts = [
    ['פסיבי (כרגע / יציאה)', ar.setPassiveHome],
    ['פרסטיז׳ פעיל', ar.setActivePrestige],
    ['לונאר (Away)', ar.setLunar],
    ['רחפנים (GE)', ar.setDrones]
  ].map(([lbl, items]) => `<div class="row-kv" style="flex-wrap:wrap;"><span>${lbl}</span><span>${renderArtChips(items, 'אין במלאי')}</span></div>`).join('');

  const missingArts = (ar.missingKeyArts || []).filter(x => x.isMissing).map(x => `${x.n} (${x.ship})`).join(' • ');
  const ha = plan.homeArtCheck;
  const eqShipsChips = renderArtChips(ha?.equipped, 'לא מורכב כלום');
  const recShipsChips = (ha?.recommended || []).length ? renderArtChips(ha.recommended, '') : '';

  const optLines = [];
  if (ar.canSocketNow) optLines.push(ar.socketAdviceNote || `סלוטים ריקים לשבץ אבנים: ${(ar.emptyEquippedDetails || []).join(', ')}`);
  if ((ar.demoteList || []).length) optLines.push(`כפילויות Rare/Epic ל-Demote (GE): ${ar.demoteList.slice(0, 4).map(d => `${d.name} (×${d.excess})`).join(', ')}`);
  const optBlock = optLines.length
    ? `<div class="banner" style="margin-top:8px; padding:7px 9px;"><b>אופטימיזציית אבנים ו-Demote</b><small>${optLines.map(esc).join('<br>')}</small></div>`
    : '';

  const artStatusPill = ha
    ? `<span class="badge ${ha.needsChange ? 'y' : 'ok'}">${ha.needsChange ? 'מומלץ להחליף' : 'סט תקין ✓'}</span>`
    : '';
  return `
    <div class="card">
      <h3>ספינות ודלק <small>${sh.busyCount || 0}/${sh.shipSlots || 3} בטיסה</small></h3>
      ${sh.recommendedAction?.tankReady
        ? `<div class="sub" style="margin:0 0 6px;">מיכל דלק מלא ומוכן ל-Prestige הבא.</div>`
        : `<div class="banner ${sh.readyCount > 0 ? 'do' : ''}" style="padding:7px 10px; margin:0 0 6px;">
            <b>${esc(sh.recommendedAction?.title || 'מוכן לשיגור')}</b>
            <small>${esc(sh.recommendedAction?.detail || '')}${sh.tankFillPlan?.summary ? ` • ${esc(sh.tankFillPlan.summary)}` : ''}</small>
          </div>`}
      ${activeMissions}
      ${nextShipBlock}
      <div class="prog-wrap">
        <div class="prog-head">
          <span>מיכל דלק (${esc(tankList)})</span>
          <b>${fmt(tankTotal)} / ${fmt(tankCap)} (${tankPct.toFixed(0)}%)</b>
        </div>
        ${barHtml(tankPct)}
      </div>
    </div>

    <details class="card" data-key="ships-artifacts" style="padding:9px 12px;">
      <summary style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <span>סטים, ארטיפקטים ואבנים</span>
        ${artStatusPill}
      </summary>
      <div style="margin-top:8px;">
        ${ha ? `<div class="banner ${ha.needsChange ? 'warn' : 'do'}" style="margin-bottom:8px; padding:7px 9px;">
          <b style="margin-bottom:4px;">מורכב כרגע בחווה: ${ha.needsChange ? 'מומלץ להחליף' : 'סט תקין ✓'}</b>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:.82rem;color:var(--mut);">
            <div>${eqShipsChips}</div>
            ${ha.needsChange && recShipsChips ? `<div>מומלץ (${esc(ha.modeLabel)}): ${recShipsChips}</div>` : ''}
          </div>
        </div>` : ''}
        ${loadouts}
        ${ar.prestigeStoneAdvice ? `<div class="sub" style="margin-top:6px"><b>אבנים:</b> ${esc(ar.prestigeStoneAdvice)}</div>` : ''}
        ${missingArts ? `<div class="sub"><b>חסרים שכדאי להביא מספינות:</b> ${esc(missingArts)}</div>` : ''}
        ${optBlock}
      </div>
    </details>
  `;
}


const PROG_HIST_KEY = 'egg_v2_progress_hist';
function recordProgressSnapshot(se, pe, eb, trophies, epicPct) {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PROG_HIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const now = Date.now();
    const label = new Date(now).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const snap = {
      ts: now,
      label,
      se: Number(se) || 0,
      pe: Number(pe) || 0,
      eb: Number(eb) || 0,
      trophies: Number(trophies) || 0,
      epicPct: Number(epicPct) || 0
    };
    const last = list[list.length - 1];
    const changed = !last
      || Math.abs(snap.se - Number(last.se || 0)) > Math.max(1, Number(last.se || 0) * 0.001)
      || snap.pe !== Number(last.pe || 0)
      || Math.abs(snap.eb - Number(last.eb || 0)) > Math.max(1, Number(last.eb || 0) * 0.001);
    if (changed) {
      list.push(snap);
      const trimmed = list.slice(-40);
      lsSet(PROG_HIST_KEY, JSON.stringify(trimmed));
      return trimmed;
    }
    return list;
  } catch (_) {
    return [];
  }
}

function colorBarHtml(pct, color, height = 8) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const w = p.toFixed(1);
  const minW = p > 0 && p < 3 ? 'min-width:5px;' : '';
  const glow = p > 0 ? `box-shadow:0 0 8px ${color}66;` : '';
  return `<div class="prog-bar" style="height:${height}px;border-radius:999px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.06);"><div class="prog-fill" style="display:block;width:${w}%;${minW}height:100%;background:linear-gradient(90deg,${color}cc,${color});border-radius:999px;${glow}"></div></div>`;
}

function svgHalfArc(pct, color, width = 92, label = '', stroke = 8) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const h = Math.round(width * 0.56);
  const r = (width - stroke - 4) / 2;
  const cx = width / 2;
  const cy = h - 4;
  const len = Math.PI * r;
  const off = len * (1 - p / 100);
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return `
    <div style="position:relative;width:${width}px;height:${h + 2}px;flex:0 0 auto;margin:0 auto;">
      <svg width="${width}" height="${h + 2}" viewBox="0 0 ${width} ${h + 2}">
        <path d="${d}" fill="none" stroke="rgba(255,255,255,.11)" stroke-width="${stroke}" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
      </svg>
      <div class="ltr-num" style="position:absolute;left:0;right:0;bottom:2px;text-align:center;font-size:${width >= 88 ? 15 : 13}px;font-weight:700;color:${color};line-height:1;">${esc(label || `${p.toFixed(0)}%`)}</div>
    </div>`;
}

function pipMatrixHtml(done, total, color, shape = 'circle', cols = 9) {
  const d = Math.max(0, Math.min(total, Number(done) || 0));
  const items = [];
  for (let i = 0; i < total; i++) {
    const on = i < d;
    if (shape === 'diamond') {
      items.push(`<span style="display:inline-block;width:9px;height:9px;transform:rotate(45deg);border-radius:2px;background:${on ? color : 'rgba(255,255,255,.07)'};border:1px solid ${on ? color : 'rgba(255,255,255,.16)'};${on ? `box-shadow:0 0 6px ${color}88;` : ''}"></span>`);
    } else if (shape === 'egg') {
      items.push(`<span style="display:inline-block;width:8px;height:11px;border-radius:50% 50% 45% 45% / 60% 60% 40% 40%;background:${on ? color : 'rgba(255,255,255,.08)'};border:1px solid ${on ? color : 'rgba(255,255,255,.16)'};${on ? `box-shadow:0 0 5px ${color}66;` : ''}"></span>`);
    } else {
      items.push(`<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${on ? color : 'rgba(255,255,255,.08)'};border:1px solid ${on ? color : 'rgba(255,255,255,.18)'};${on ? `box-shadow:0 0 5px ${color}77;` : ''}"></span>`);
    }
  }
  return `<div dir="ltr" style="display:grid;grid-template-columns:repeat(${cols},max-content);gap:${shape === 'diamond' ? 7 : 5}px;align-items:center;padding:${shape === 'diamond' ? '3px 2px' : '1px 0'};">${items.join('')}</div>`;
}

function staircaseHtml(done, total, color) {
  const d = Math.max(0, Math.min(total, Number(done) || 0));
  const bars = [];
  for (let i = 0; i < total; i++) {
    const on = i < d;
    const h = 8 + Math.round((i / Math.max(1, total - 1)) * 20);
    bars.push(`<span style="display:inline-block;width:8px;height:${h}px;border-radius:3px 3px 2px 2px;background:${on ? `linear-gradient(180deg,${color},${color}99)` : 'rgba(255,255,255,.09)'};border:1px solid ${on ? color : 'rgba(255,255,255,.14)'};${on ? `box-shadow:0 0 6px ${color}55;` : ''}"></span>`);
  }
  return `<div dir="ltr" style="display:flex;align-items:flex-end;gap:4px;height:30px;">${bars.join('')}</div>`;
}

function svgRing(pct, color, size = 94, stroke = 9, labelTop = '', labelSub = '') {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - p / 100);
  return `
    <div style="position:relative;width:${size}px;height:${size}px;flex:0 0 auto;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="${stroke}" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" />
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.15;">
        <b class="ltr-num" style="font-size:${size >= 96 ? 22 : 16}px;color:${color};">${esc(labelTop || `${p.toFixed(1)}%`)}</b>
        ${labelSub ? `<small style="font-size:12px;color:var(--mut);margin-top:2px;">${esc(labelSub)}</small>` : ''}
      </div>
    </div>`;
}

function smoothCurvePath(xy) {
  if (xy.length <= 1) return '';
  if (xy.length === 2) {
    const [x0, y0] = xy[0], [x1, y1] = xy[1];
    const cx = (x0 + x1) / 2;
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  let d = `M ${xy[0][0].toFixed(1)} ${xy[0][1].toFixed(1)}`;
  for (let i = 0; i < xy.length - 1; i++) {
    const p0 = xy[Math.max(0, i - 1)];
    const p1 = xy[i];
    const p2 = xy[i + 1];
    const p3 = xy[Math.min(xy.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function splitDateTime(label) {
  const s = String(label || '').trim();
  const parts = s.split(/,\s*|\s+/);
  if (parts.length >= 2) return [parts[0], parts[1]];
  return [s, ''];
}

function svgSingleMetricChart(pts, key, title, color, gradId, fmtVal, fmtTick = fmtVal) {
  const vals = pts.map(p => Math.max(0, Number(p[key] || 0)));
  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (maxV === minV) {
    const pad = key === 'pe' ? 1 : Math.max(1, maxV * 0.12);
    minV = Math.max(0, minV - pad);
    maxV = maxV + pad;
  } else {
    const pad = (maxV - minV) * 0.18;
    minV = Math.max(0, minV - pad);
    maxV = maxV + pad;
  }
  const span = Math.max(1e-9, maxV - minV);
  const midV = (minV + maxV) / 2;

  const W = 380, H = 122, padL = 62, padR = 16, padT = 18, padB = 12, plotInset = 14;
  const innerW = W - padL - padR - plotInset * 2;
  const innerH = H - padT - padB;
  const baseY = padT + innerH;
  const xStart = padL + plotInset;
  const xy = vals.map((v, i) => {
    const x = xStart + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW);
    const y = padT + innerH - ((v - minV) / span) * innerH;
    return [x, y, v, pts[i].label || ''];
  });
  const curvePath = smoothCurvePath(xy);
  const areaPath = `${curvePath} L ${xy[xy.length - 1][0].toFixed(1)} ${baseY.toFixed(1)} L ${xy[0][0].toFixed(1)} ${baseY.toFixed(1)} Z`;

  const last = xy[xy.length - 1];
  const dots = xy.slice(0, -1).map(([x, y, v, lbl]) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${xy.length <= 12 ? 3.4 : 2.2}" fill="#0d1021" stroke="${color}" stroke-width="2"><title>${esc(lbl)}: ${esc(fmtVal(v))}</title></circle>`
  ).join('');
  const endDot = `
    <line x1="${last[0].toFixed(1)}" y1="${last[1].toFixed(1)}" x2="${last[0].toFixed(1)}" y2="${baseY.toFixed(1)}" stroke="${color}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.45"/>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="8.5" fill="${color}" opacity="0.22"/>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4.4" fill="${color}" stroke="#ffffff" stroke-width="1.5"><title>${esc(last[3])}: ${esc(fmtVal(last[2]))}</title></circle>`;

  const [d0, t0] = splitDateTime(pts[0]?.label || '');
  const midPt = pts.length >= 3 ? pts[Math.floor((pts.length - 1) / 2)] : null;
  const [dm, tm] = midPt ? splitDateTime(midPt.label || '') : ['', ''];
  const [d1, t1] = splitDateTime(pts[pts.length - 1]?.label || '');

  const curVal = vals[vals.length - 1];
  const firstVal = vals[0];
  const deltaTxt = key === 'pe'
    ? `${curVal - firstVal >= 0 ? '+' : ''}${Math.round(curVal - firstVal)}`
    : `${firstVal > 0 ? `${curVal - firstVal >= 0 ? '+' : ''}${(((curVal - firstVal) / firstVal) * 100).toFixed(1)}%` : '0%'}`;

  const yTick = (y, val) => `
    <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#9ca3af" font-family="system-ui, sans-serif">${esc(fmtTick(val))}</text>`;

  const xAxisCell = (d, t, align, highlight = false) => `
    <div style="text-align:${align};line-height:1.25;">
      <div style="font-size:11px;font-weight:600;color:${highlight ? '#e5e7eb' : '#cbd5e1'};">${esc(d)}</div>
      ${t ? `<div style="font-size:10.5px;color:${highlight ? '#cbd5e1' : '#9ca3af'};">${esc(t)}</div>` : ''}
    </div>`;

  return `
    <div style="background:linear-gradient(180deg, rgba(255,255,255,.04), rgba(0,0,0,.25));border:1px solid rgba(255,255,255,.09);border-top:2px solid ${color};border-radius:12px;padding:10px 10px 8px;margin-top:10px;overflow:hidden;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;font-size:13.5px;">
        <span style="color:${color};font-weight:700;white-space:nowrap;">● <span class="ltr-num">${esc(title)}</span></span>
        <span class="ltr-num" style="font-size:13px;color:#f3f4f6;white-space:nowrap;"><b>${esc(fmtVal(curVal))}</b> <span style="background:rgba(255,255,255,.09);color:${color};padding:1px 7px;border-radius:999px;font-size:11.5px;margin-inline-start:4px;">${esc(deltaTxt)}</span></span>
      </div>
      <div dir="ltr">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;max-height:132px;display:block;">
          <defs>
            <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${color}" stop-opacity="0.34"/>
              <stop offset="75%" stop-color="${color}" stop-opacity="0.08"/>
              <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="rgba(255,255,255,.07)" stroke-dasharray="3 4"/>
          <line x1="${padL}" y1="${(padT + innerH / 2).toFixed(1)}" x2="${W - padR}" y2="${(padT + innerH / 2).toFixed(1)}" stroke="rgba(255,255,255,.07)" stroke-dasharray="3 4"/>
          <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="rgba(255,255,255,.2)"/>
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${baseY}" stroke="rgba(255,255,255,.15)"/>
          ${yTick(padT, maxV)}
          ${yTick(padT + innerH / 2, midV)}
          ${yTick(baseY, minV)}
          <path d="${areaPath}" fill="url(#${gradId})"/>
          <path d="${curvePath}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.22"/>
          <path d="${curvePath}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          ${dots}
          ${endDot}
        </svg>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:3px 10px 0 16%;gap:6px;">
          ${xAxisCell(d0, t0, 'left', false)}
          ${midPt ? xAxisCell(dm, tm, 'center', false) : ''}
          ${xAxisCell(d1, t1, 'right', true)}
        </div>
      </div>
    </div>`;
}

function svgGrowthChart(hist) {
  if (!Array.isArray(hist) || hist.length < 2) {
    return '<div class="sub" style="margin-top:6px;">הגרפים ייווצרו אוטומטית מהשינוי הבא ב-SE, PE או EB% (נרשמת נקודה חדשה בכל עדכון שבו אחד מהם משתנה).</div>';
  }
  const pts = [...hist].sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0)).slice(-24);
  return [
    svgSingleMetricChart(pts, 'se', 'SE (Soul Eggs)', '#c084fc', 'grad-se', v => fmt(v)),
    svgSingleMetricChart(pts, 'pe', 'PE (Prophecy Eggs)', '#fbbf24', 'grad-pe', v => `${Math.round(v)}`),
    svgSingleMetricChart(pts, 'eb', 'EB% (Earnings Bonus)', '#38bdf8', 'grad-eb', v => `${fmt(v)}%`, v => fmt(v))
  ].join('');
}

const ROLE_TIERS = [
  { name: 'Farmer', min: 0, max: 1e3 },
  { name: 'Kilofarmer', min: 1e3, max: 1e6 },
  { name: 'Megafarmer', min: 1e6, max: 1e9 },
  { name: 'Gigafarmer', min: 1e9, max: 1e12 },
  { name: 'Terafarmer', min: 1e12, max: 1e15 },
  { name: 'Petafarmer', min: 1e15, max: 1e18 },
  { name: 'Exafarmer', min: 1e18, max: 1e21 },
  { name: 'Zettafarmer', min: 1e21, max: 1e24 },
  { name: 'Yottafarmer', min: 1e24, max: 1e27 },
  { name: 'Xennafarmer', min: 1e27, max: 1e30 },
  { name: 'Weccafarmer', min: 1e30, max: 1e33 },
  { name: 'Vendafarmer+', min: 1e33, max: 1e36 }
];

export function renderTabProgress(plan, state) {
  const b = state.backup || {};
  const g = b.game || {};
  const p = plan.homePhys || {};
  const ep = plan.eggProg || {};
  const pr = plan.prestige || {};
  const eg = plan.epicGE || {};
  const sh = plan.ships || {};
  const tr = plan.endgame?.trophies || { completed: 0, nextTrophy: null };
  const v = plan.endgame?.virtue || { totalEoT: 0, shifts: 0, nextShiftSECost: 0, perEgg: [], roadmapNote: '' };

  const se = Number(g.soulEggsD || g.soulEggs || 0);
  const pe = Number(g.eggsOfProphecy || 0);
  const eb = Number(p.ebPercent || 0);

  // 1. Eggs unlocked (non-linear endgame weighting: cubed so midgame eggs don't inflate total %)
  const rawMaxEgg = g.maxEggReached;
  let highestEggIdx = -1;
  if (typeof rawMaxEgg === 'string') highestEggIdx = EGG_ORDER.indexOf(rawMaxEgg);
  else if (typeof rawMaxEgg === 'number' && Number.isFinite(rawMaxEgg)) highestEggIdx = Math.floor(rawMaxEgg);
  const curEggIdx = Math.max(0, EGG_ORDER.indexOf(p.eggType || 'EDIBLE'));
  const eggsUnlocked = Math.min(EGG_ORDER.length, Math.max(0, highestEggIdx, curEggIdx) + 1);
  const eggsPct = (eggsUnlocked / EGG_ORDER.length) * 100;
  const eggsWeightedPct = Math.pow(eggsUnlocked / EGG_ORDER.length, 3) * 100;

  // 2. Ships unlocked (squared weighting toward Atreggies Henliner)
  const shipKeys = Object.keys(SHIP_NAMES);
  const targetShipIdx = Math.max(0, shipKeys.indexOf(sh.targetShip || sh.recommendedAction?.ship || 'CHICKEN_ONE'));
  const shipsUnlocked = Math.min(shipKeys.length, targetShipIdx + 1);
  const shipsPct = (shipsUnlocked / shipKeys.length) * 100;
  const shipsWeightedPct = Math.pow(shipsUnlocked / shipKeys.length, 2) * 100;

  // 3. Diamond Trophies (35% weight — true endgame core)
  const trophiesDone = Number(tr.completed || 0);
  const trophiesPct = (trophiesDone / 18) * 100;

  // 4. PE progress toward ~225 endgame cap (20% weight)
  const PE_ENDGAME_REF = 225;
  const pePct = Math.min(100, (pe / PE_ENDGAME_REF) * 100);

  // 5. Colleggtibles (5% weight)
  const colleggMap = computeColleggtibles(b, state.periodicals, getManualCollegg())?.tierById || {};
  const colleggTotal = Math.max(Object.keys(COLLEGG_FALLBACK).length, Object.keys(colleggMap).length, 1);
  const colleggMaxed = Object.values(colleggMap).filter(t => Number(t) >= 3).length;
  const colleggPct = (colleggMaxed / colleggTotal) * 100;

  // 6. GE Budget: Epic Research + Hyperloop ONLY (no Fuel Tank — Pro Permit only) (20% weight)
  const epicTotalGE = Number(eg.epicTotalGE || 0);
  const epicSpentGE = Number(eg.epicSpentGE || 0);
  const epicRemGE = Number(eg.epicRemGE || Math.max(0, epicTotalGE - epicSpentGE));
  const hlCost = Number(eg.hyperloopCost || 50000);
  const hlSpent = eg.hasHyperloop ? hlCost : 0;
  const geTotalNeeded = epicTotalGE + hlCost;
  const geTotalSpent = epicSpentGE + hlSpent;
  const geTotalRem = Math.max(0, geTotalNeeded - geTotalSpent);
  const gePct = geTotalNeeded > 0 ? Math.min(100, (geTotalSpent / geTotalNeeded) * 100) : 0;
  const epicPct = epicTotalGE > 0 ? Math.min(100, (epicSpentGE / epicTotalGE) * 100) : 0;
  const walletGE = Number(eg.availGE || 0);
  const nextUpCost = eg.buyList?.[0]?.sum || eg.topPriority?.[0]?.price || (eg.hasHyperloop ? 0 : hlCost);
  const walletPct = nextUpCost > 0 ? Math.min(100, (walletGE / nextUpCost) * 100) : 100;

  // Realistic endgame-weighted overall %
  const overallPct = (
    trophiesPct * 0.35 +
    pePct * 0.20 +
    gePct * 0.20 +
    eggsWeightedPct * 0.10 +
    shipsWeightedPct * 0.10 +
    colleggPct * 0.05
  );

  // Farmer role log-scale progress
  let roleIdx = ROLE_TIERS.findIndex(r => eb < r.max);
  if (roleIdx < 0) roleIdx = ROLE_TIERS.length - 1;
  const curRole = ROLE_TIERS[roleIdx];
  const nextRole = ROLE_TIERS[roleIdx + 1] || null;
  let rolePct = 100;
  if (nextRole && eb > 0) {
    const lo = Math.max(1, curRole.min);
    const hi = curRole.max;
    rolePct = Math.max(0, Math.min(100, ((Math.log10(Math.max(eb, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * 100));
  }

  // Event-driven history snapshots (only appended when SE, PE, or EB changes)
  const hist = recordProgressSnapshot(se, pe, eb, trophiesDone, gePct);
  const firstSnap = hist[0] || { se, pe, eb };
  const dSePct = firstSnap.se > 0 ? ((se - firstSnap.se) / firstSnap.se) * 100 : 0;
  const dPe = pe - Number(firstSnap.pe || 0);
  const dEbPct = firstSnap.eb > 0 ? ((eb - firstSnap.eb) / firstSnap.eb) * 100 : 0;

  // Closest milestones (compact visual 2x2 cards)
  const milestones = [];
  if (ep.nextName) milestones.push({ icon: '🥚', kind: 'ביצה הבאה', title: ep.nextName, pct: Math.min(100, Number(ep.pct || 0)), note: `${Number(ep.pct || 0).toFixed(1)}%`, color: '#34d399' });
  if (nextRole) milestones.push({ icon: '👑', kind: 'דרגה הבאה', title: nextRole.name, pct: rolePct, note: `${fmt(eb)}% / ${fmt(nextRole.min)}%`, color: '#fbbf24' });
  if (tr.nextTrophy) {
    const tLabel = typeof tr.nextTrophy === 'string' ? tr.nextTrophy : (tr.nextTrophy.name || tr.nextTrophy.egg || 'גביע הבא');
    milestones.push({ icon: '🏆', kind: 'גביע יהלום', title: tLabel, pct: trophiesPct, note: `${trophiesDone}/18`, color: '#38bdf8' });
  }
  if (sh.targetName && shipsUnlocked < shipKeys.length) {
    milestones.push({ icon: '🚀', kind: 'ספינת יעד', title: sh.targetName, pct: shipsPct, note: `${shipsUnlocked}/${shipKeys.length}`, color: '#818cf8' });
  }

  const statTile = (title, val, sub, color) => `
    <div style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-top:3px solid ${color};border-radius:12px;padding:12px 13px;">
      <div style="font-size:13px;color:var(--mut);">${title}</div>
      <div class="ltr-num" style="font-size:21px;font-weight:700;color:${color};margin-top:4px;">${val}</div>
      <div style="font-size:12px;color:var(--mut);margin-top:4px;line-height:1.35;">${sub}</div>
    </div>`;

  const catVisualCard = (icon, title, sub, ratio, pct, color, visualHtml) => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.075);border-right:3px solid ${color};border-radius:12px;padding:10px 12px;">
      <div style="display:flex;align-items:center;gap:9px;min-width:0;flex:1;">
        <span style="font-size:18px;flex:0 0 auto;">${icon}</span>
        <div style="min-width:0;">
          <div style="font-size:13.5px;font-weight:700;color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${title}</div>
          <div style="font-size:11px;color:var(--mut);display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:1px;">
            ${ratio ? `<span class="ltr-num" style="color:${color};font-weight:600;">${ratio}</span>` : ''}
            ${sub ? `<span>${sub}</span>` : ''}
          </div>
        </div>
      </div>
      <div style="flex:0 0 auto;">${visualHtml}</div>
    </div>`;

  const gePill = (label, valHtml, subHtml = '') => `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:7px 10px;">
      <div style="min-width:0;">
        <div style="font-size:12px;color:var(--mut);white-space:nowrap;">${label}</div>
        ${subHtml ? `<div style="font-size:10.5px;color:var(--mut);opacity:.85;">${subHtml}</div>` : ''}
      </div>
      <div class="ltr-num" style="font-size:13px;font-weight:700;color:#f8fafc;white-space:nowrap;">${valHtml}</div>
    </div>`;

  const milestoneTile = (m) => `
    <div style="background:radial-gradient(circle at 50% 0%,${m.color}1e,rgba(255,255,255,.025) 70%);border:1px solid ${m.color}33;border-radius:14px;padding:11px 10px 10px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;min-width:0;">
      <div style="font-size:11px;color:var(--mut);white-space:nowrap;">${m.icon} ${m.kind}</div>
      ${svgHalfArc(m.pct, m.color, 96, `${m.pct.toFixed(0)}%`, 8)}
      <div class="ltr-num" style="font-size:13.5px;font-weight:700;color:#f8fafc;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;" title="${esc(m.title)}">${esc(m.title)}</div>
      <div class="ltr-num" style="font-size:11px;color:var(--mut);">${esc(m.note)}</div>
    </div>`;

  const walletReady = nextUpCost > 0 && walletGE >= nextUpCost;
  const walletRatio = nextUpCost > 0 ? walletGE / nextUpCost : 0;

  const showVirtueProminent = v.totalEoT > 0 || p.isVirt || p.isEnl || se >= 5e16;
  const virtueBlock = showVirtueProminent
    ? `<div class="card"><h3>Enlightenment ו-Path of Virtue</h3>
        <div class="prog-wrap"><div class="prog-head"><span>ביצי האמת (EoT)</span><b>${v.totalEoT}/490</b></div>${colorBarHtml((v.totalEoT / 490) * 100, '#c084fc')}</div>
        <div class="row-kv"><span>עלות Shift הבא</span><b>~${fmt(v.nextShiftSECost)} SE (${v.shifts} החלפות)</b></div>
      </div>`
    : '';

  return `
    <div class="card">
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
        ${svgRing(overallPct, '#38bdf8', 112, 10, `${overallPct.toFixed(1)}%`, 'סיום משחק')}
        <div style="flex:1;min-width:170px;">
          <h3 style="margin:0 0 4px;">התקדמות ריאלית לסוף המשחק</h3>
          <div style="font-size:13.5px;color:var(--mut);line-height:1.5;">משוקלל לפי היעדים האמיתיים של האנדגיים: גביעי יהלום (35%), PE (20%), GE אפיק+Hyperloop (20%), ביצים לא-לינארי (10%), ספינות לא-לינארי (10%), Colleggtibles (5%).</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">
        ${statTile('Soul Eggs (SE)', fmt(se), `+${fmt(pr.unclaimedSE || 0)} ב-Prestige (+${Number(pr.gainPct || 0).toFixed(1)}%)`, '#c084fc')}
        ${statTile('Prophecy Eggs (PE)', `${pe} / ${PE_ENDGAME_REF}`, `${pePct.toFixed(1)}% מאנדגיים`, '#fbbf24')}
        ${statTile('Earnings Bonus (EB%)', `${fmt(eb)}%`, `${esc(curRole.name)} (${rolePct.toFixed(0)}% להבא)`, '#38bdf8')}
        ${statTile('תקציב GE שהושקע', `${gePct.toFixed(1)}%`, `${fmt(geTotalSpent)} / ${fmt(geTotalNeeded)} GE`, '#34d399')}
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px;margin-bottom:4px;"><h3 style="margin:0;">גרפי גדילה</h3><small style="color:var(--mut);font-size:12px;">${hist.length} עדכונים</small></div>
      ${svgGrowthChart(hist)}
    </div>

    <div class="card">
      <h3 style="margin-bottom:10px;">פירוק לפי קטגוריה</h3>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${catVisualCard('🏆', 'גביעי יהלום', '', `${trophiesDone}/18`, trophiesPct, '#38bdf8', pipMatrixHtml(trophiesDone, 18, '#38bdf8', 'diamond', 6))}
        ${catVisualCard('🥚', 'ביצים', `משקל ${eggsWeightedPct.toFixed(0)}%`, `${eggsUnlocked}/${EGG_ORDER.length}`, eggsPct, '#34d399', pipMatrixHtml(eggsUnlocked, EGG_ORDER.length, '#34d399', 'egg', 10))}
        ${catVisualCard('🚀', 'ספינות', `משקל ${shipsWeightedPct.toFixed(0)}%`, `${shipsUnlocked}/${shipKeys.length}`, shipsPct, '#818cf8', staircaseHtml(shipsUnlocked, shipKeys.length, '#818cf8'))}
        ${catVisualCard('⭐', 'Colleggtibles', 'רמה 3+', `${colleggMaxed}/${colleggTotal}`, colleggPct, '#f472b6', pipMatrixHtml(colleggMaxed, colleggTotal, '#f472b6', 'circle', 5))}
        ${catVisualCard('👑', esc(curRole.name), nextRole ? `→ ${esc(nextRole.name)}` : 'מקסימום', '', rolePct, '#fbbf24', svgHalfArc(rolePct, '#fbbf24', 76, `${rolePct.toFixed(0)}%`, 7))}
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;">
        <h3 style="margin:0;">תקציב GE ומחקר אפיק</h3>
        <span class="ltr-num" style="font-size:12px;font-weight:700;color:#fbbf24;background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.35);border-radius:999px;padding:2px 8px;">${gePct.toFixed(1)}%</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        ${svgRing(gePct, '#f59e0b', 88, 8, `${gePct.toFixed(0)}%`, 'GE')}
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
          ${gePill('מחקר אפיק', `${fmt(epicSpentGE)} / ${fmt(epicTotalGE)}`, `רמות <span class="ltr-num">${eg.epicDoneLevels || 0}/${eg.epicTotalLevels || 0}</span>`)}
          ${gePill('Hyperloop', eg.hasHyperloop ? '<span style="color:#34d399;">✅ נרכש</span>' : '<span style="color:#fbbf24;">⏳ 50K</span>')}
          ${gePill('נשאר סה״כ', `${fmt(geTotalRem)} GE`)}
        </div>
      </div>
      <div style="font-size:11px;color:var(--mut);margin-top:8px;opacity:.85;">* לא כולל שדרוגי Fuel Tank (לפי Standard Permit)</div>
      ${nextUpCost > 0 ? `
        <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:${walletReady ? 'rgba(52,211,153,.09)' : 'rgba(245,158,11,.08)'};border:1px solid ${walletReady ? 'rgba(52,211,153,.3)' : 'rgba(245,158,11,.25)'};border-radius:12px;padding:9px 12px;">
          <div>
            <div style="font-size:12.5px;font-weight:700;color:${walletReady ? '#6ee7b7' : '#fde68a'};">${walletReady ? '✅ מוכן לשדרוג הבא' : '⏳ צובר לשדרוג הבא'}</div>
            <div class="ltr-num" style="font-size:11.5px;color:var(--mut);margin-top:2px;">${fmt(walletGE)} / ${fmt(nextUpCost)} GE</div>
          </div>
          <div class="ltr-num" style="font-size:13px;font-weight:700;color:${walletReady ? '#34d399' : '#fbbf24'};background:${walletReady ? 'rgba(52,211,153,.16)' : 'rgba(245,158,11,.16)'};border-radius:999px;padding:4px 10px;white-space:nowrap;">${walletReady ? `${walletRatio.toFixed(1)}× כיסוי` : `חסר ${fmt(nextUpCost - walletGE)}`}</div>
        </div>` : ''}
    </div>

    <div class="card">
      <h3 style="margin-bottom:10px;">אבני הדרך הקרובות</h3>
      ${milestones.length ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">${milestones.map(milestoneTile).join('')}</div>` : '<div class="sub">כל אבני הדרך הראשיות הושלמו.</div>'}
    </div>

    ${virtueBlock}
  `;
}

export function renderTabEconomy(plan, state) {
  const ge = plan.epicGE.geRecommendation;
  const col = computeColleggtibles(state.backup, state.periodicals, getManualCollegg());
  const manualCol = getManualCollegg();
  const dimLabels = {
    SHIPPING_CAPACITY: 'משלוח', AWAY_EARNINGS: 'רווח אופליין', INTERNAL_HATCHERY_RATE: 'IHR',
    EARNINGS: 'רווחים', VEHICLE_COST: 'עלות רכבים', EGG_LAYING_RATE: 'הטלה',
    RESEARCH_COST: 'עלות מחקר', HAB_COST: 'עלות לולים', HAB_CAPACITY: 'קיבולת לולים'
  };

  const nextCost = plan.epicGE.buyList?.[0]?.sum || plan.epicGE.topPriority?.[0]?.price || 0;
  const gePct = nextCost > 0 ? Math.min(100, (plan.epicGE.availGE / nextCost) * 100) : 100;

  const chkMapEp = getResCheckedMap();
  const buildEpicPips = (fromLv, toLv, maxLv, color) => {
    const cap = Math.min(maxLv || 20, 25);
    const ratio = maxLv > cap ? cap / maxLv : 1;
    const onN = Math.round(fromLv * ratio);
    const nextN = Math.max(onN + 1, Math.round(toLv * ratio));
    let out = '';
    for (let i = 0; i < cap; i++) {
      const cls = i < onN ? 'on' : (i < nextN ? 'next' : '');
      out += `<span class="ep-pip ${cls}"></span>`;
    }
    return `<div class="ep-pips" style="--c:${color};" dir="ltr">${out}<span class="ep-pip-meta">${toLv}/${maxLv || '?'}</span></div>`;
  };

  const epicBuySorted = [...(plan.epicGE.buyList || [])].sort((a, b) => {
    const ia = EPIC_GAME_ORDER[a.r?.id] ?? 999;
    const ib = EPIC_GAME_ORDER[b.r?.id] ?? 999;
    return ia - ib;
  }).slice(0, 8);

  const epicTop = epicBuySorted.length
    ? `<div class="ep-top"><div class="ep-wallet">GE פנוי <b class="ltr-num">${fmt(plan.epicGE.availGE)}</b></div><span class="rm-chip">✅ ${epicBuySorted.length} לפי סדר בתפריט</span></div><div class="ep-list">` +
      epicBuySorted.map(item => {
        const rid = item.r?.id || '';
        const meta = EPIC_META[rid] || { ic: '⚡', c: '#fbbf24' };
        const key = `epic:${rid}:${item.from}-${item.to}`;
        const done = !!chkMapEp[key];
        const maxLv = Number(item.r?.levels || 0);
        const isMax = maxLv > 0 && item.to >= maxLv;
        return `
          <div class="ep-item${done ? ' done' : ''}" data-rkey="${esc(key)}" role="checkbox" tabindex="0" aria-checked="${done ? 'true' : 'false'}" aria-label="${esc(item.r?.name || 'Epic')} ${item.from} עד ${item.to}, סמן כנקנה">
            <div class="ep-icon" style="--ic-bg:${meta.c}22;--ic-bd:${meta.c}5c;">${done ? '✓' : meta.ic}</div>
            <div class="ep-body">
              <div class="ep-name"><span class="ep-name-txt">${esc(item.r?.name || '')}</span><span class="ep-jump ltr-num">${item.from} → ${isMax ? 'MAX' : item.to}</span>${isMax ? '<span class="rm-max">MAX</span>' : ''}</div>
              ${buildEpicPips(item.from, item.to, maxLv, meta.c)}
            </div>
            <div class="ep-price ltr-num">${fmt(item.sum)}<small>${done ? 'נקנה ✓' : 'GE'}</small></div>
          </div>`;
      }).join('') + `</div>`
    : ((plan.epicGE.topPriority || []).slice(0, 5).map(row => {
        const rid = row.r?.id || '';
        const meta = EPIC_META[rid] || { ic: '⚡', c: '#fbbf24' };
        return `
          <div class="ep-item" style="margin-bottom:6px;cursor:default;">
            <div class="ep-icon" style="--ic-bg:${meta.c}22;--ic-bd:${meta.c}5c;">${meta.ic}</div>
            <div class="ep-body">
              <div class="ep-name"><span class="ep-name-txt">${esc(row.r?.name || '')}</span><span class="ep-jump ltr-num">${row.L} → ${row.L + 1}</span></div>
              ${buildEpicPips(row.L, row.L + 1, Number(row.r?.levels || 0), meta.c)}
            </div>
            <div class="ep-price ltr-num" style="opacity:.78;">${fmt(row.price)}<small>היעד הבא</small></div>
          </div>`;
      }).join('') || '<div class="sub">כל מחקרי ה-Epic החשובים הושלמו!</div>');

  const st = plan.epicGE.saveTarget;
  const stPct = (st && st.price > 0) ? Math.min(100, (Number(plan.epicGE.remGE || 0) / st.price) * 100) : 0;
  const saveNote = (st && !st.pureHold)
    ? `<div class="cr-hero-wrap">
        <div class="cr-hero">
          <div class="ht-main">
            <div class="ht-kicker"><span>🎯 יעד חיסכון הבא</span></div>
            <div class="ht-name">${esc(st.r?.name || '')}</div>
            <div class="ht-lv">רמה <span class="ltr-num">${st.L} → ${st.L + 1}</span></div>
            <div class="ht-mob-sub"><span class="ltr-num">${fmt(plan.epicGE.remGE)} / ${fmt(st.price)} GE</span></div>
          </div>
          ${heroDialSvg(stPct, '#fbbf24')}
          <div class="ht-metrics">
            <div class="ht-m"><small>יתרה שמורה</small><b class="ltr-num">${fmt(plan.epicGE.remGE)}</b></div>
            <div class="ht-m"><small>עלות יעד</small><b class="ltr-num">${fmt(st.price)}</b></div>
          </div>
          <div class="ht-eta">${st.price > plan.epicGE.remGE ? `חסר <b class="ltr-num">${fmt(st.price - plan.epicGE.remGE)} GE</b>` : '✅ מוכן לקנייה!'}</div>
        </div>
      </div>`
    : '';

  const activeColPills = Object.entries(COLLEGG_FALLBACK)
    .filter(([id]) => col.tierById[id] !== undefined && col.tierById[id] >= 0)
    .map(([id, meta]) => `<span class="badge ok" style="margin:2px">${esc(meta.name)} T${col.tierById[id] + 1}</span>`)
    .join('') || '<span class="sub">לא זוהו Colleggtibles פעילים עדיין</span>';

  const colRows = Object.entries(COLLEGG_FALLBACK).map(([id, meta]) => {
    const curTier = col.tierById[id] !== undefined && col.tierById[id] >= 0 ? col.tierById[id] + 1 : 0;
    const saved = manualCol[id];
    const val = saved !== undefined ? saved : '';
    const statLabel = dimLabels[meta.dim] || meta.dim || '';
    return `
      <div class="row-kv">
        <span>${esc(meta.name)} (${esc(statLabel)} • T${curTier})</span>
        <select class="col-sel" data-colid="${esc(id)}" style="padding:2px 6px; font-size:.76rem;">
          <option value="" ${val === '' ? 'selected' : ''}>אוטומטי</option>
          <option value="-1" ${val === -1 ? 'selected' : ''}>ללא (כבוי)</option>
          <option value="0" ${val === 0 ? 'selected' : ''}>10M (T1)</option>
          <option value="1" ${val === 1 ? 'selected' : ''}>100M (T2)</option>
          <option value="2" ${val === 2 ? 'selected' : ''}>1B (T3)</option>
          <option value="3" ${val === 3 ? 'selected' : ''}>10B (T4)</option>
        </select>
      </div>
    `;
  }).join('');

  return `
    <div class="card">
      <h3>כלכלת GE ומחקרי Epic <small>פנוי: ${fmt(plan.epicGE.availGE)} GE</small></h3>
      <div class="banner">
        <b>${esc(ge.title)}</b>
        <small>${esc(ge.detail)}</small>
      </div>
      ${nextCost > 0 ? `<div class="prog-wrap"><div class="prog-head"><span>תקציב מול עלות שדרוג</span><b>${fmt(plan.epicGE.availGE)} / ${fmt(nextCost)} GE</b></div>${barHtml(gePct)}</div>` : ''}
      <div class="ep-split${saveNote ? '' : ' solo'}"><div class="ep-list-col">${epicTop}</div>${saveNote}</div>
      ${plan.droneGeThreshold && !plan.droneGeThreshold.unlocked && plan.droneGeThreshold.spent > 0 ? `<div class="sub" style="margin-top:6px">סף 152.5K GE רחפנים: הוצאת <span class="ltr-num">${fmt(plan.droneGeThreshold.spent)}</span> (נותרו <span class="ltr-num">${fmt(plan.droneGeThreshold.remaining)}</span> GE).</div>` : ''}
      ${plan.prestigeStrategy ? `<div class="sub" style="margin-top:4px">שיטת Prestige נוכחית: <b>${esc(plan.prestigeStrategy.label)}</b></div>` : ''}
    </div>

    <details class="card" data-key="colleggtibles" style="padding:9px 12px;">
      <summary style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <span>Colleggtibles <small class="sub" style="margin:0;">(לחץ לעריכה ידנית)</small></span>
        <span style="display:inline-flex; flex-wrap:wrap; gap:3px;">${activeColPills}</span>
      </summary>
      <div class="sub" style="margin:6px 0 4px;">עדכן כאן אם השלמת 10M/100M/1B/10B בחוזי עבר:</div>
      ${colRows}
    </details>
  `;
}

function captureFocusKey() {
  if (typeof document === 'undefined') return null;
  const ae = document.activeElement;
  const appEl = $('app');
  if (!ae || !appEl || !appEl.contains(ae)) return null;
  if (ae.id) return { type: 'id', val: ae.id };
  if (ae.dataset?.tab) return { type: 'tab', val: ae.dataset.tab };
  if (ae.dataset?.cid && ae.classList.contains('hide-replay')) return { type: 'hide', val: ae.dataset.cid };
  if (ae.classList.contains('btn-home-offline')) return { type: 'offline', val: '1' };
  if (ae.dataset?.cid && ae.classList.contains('btn-contract-offline')) return { type: 'coff', val: ae.dataset.cid };
  if (ae.dataset?.rkey) return { type: 'rkey', val: ae.dataset.rkey };
  if (ae.tagName === 'SUMMARY') {
    const dk = ae.closest('details')?.dataset?.key;
    return dk ? { type: 'summary', val: dk } : { type: 'summary-text', val: ae.textContent?.trim() || '' };
  }
  if (ae.dataset?.colid) return { type: 'col', val: ae.dataset.colid };
  if (ae.dataset?.cid && ae.dataset?.dim) return { type: 'cmod', val: `${ae.dataset.cid}|${ae.dataset.dim}` };
  return null;
}

function restoreFocusKey(fk) {
  if (!fk || typeof document === 'undefined') return;
  const appEl = $('app');
  if (!appEl) return;
  let target = null;
  if (fk.type === 'id') target = $(fk.val);
  else if (fk.type === 'tab') target = appEl.querySelector(`.tab[data-tab="${CSS.escape(fk.val)}"]`);
  else if (fk.type === 'hide') target = appEl.querySelector(`.hide-replay[data-cid="${CSS.escape(fk.val)}"]`);
  else if (fk.type === 'offline') target = appEl.querySelector('.btn-home-offline');
  else if (fk.type === 'coff') target = appEl.querySelector(`.btn-contract-offline[data-cid="${CSS.escape(fk.val)}"]`);
  else if (fk.type === 'col') target = appEl.querySelector(`.col-sel[data-colid="${CSS.escape(fk.val)}"]`);
  else if (fk.type === 'cmod') {
    const [cid, dim] = fk.val.split('|');
    target = appEl.querySelector(`.cmod-sel[data-cid="${CSS.escape(cid)}"][data-dim="${CSS.escape(dim)}"]`);
  } else if (fk.type === 'rkey') {
    target = appEl.querySelector(`[data-rkey="${CSS.escape(fk.val)}"]`);
  } else if (fk.type === 'summary') {
    target = appEl.querySelector(`details[data-key="${CSS.escape(fk.val)}"] > summary`);
  } else if (fk.type === 'summary-text') {
    for (const s of appEl.querySelectorAll('summary')) {
      if ((s.textContent?.trim() || '') === fk.val) { target = s; break; }
    }
  }
  if (target && target.offsetParent !== null) {
    try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
  }
}

function renderAll(state) {
  const focusKey = captureFocusKey();
  const openDetailsKeys = new Set();
  if (typeof document !== 'undefined') {
    for (const d of document.querySelectorAll('#app details[open]')) {
      const k = d.dataset?.key || d.querySelector('summary')?.textContent?.trim();
      if (k) openDetailsKeys.add(k);
    }
  }
  lastState = state;
  const collegg = computeColleggtibles(state.backup, state.periodicals, getManualCollegg());
  const plan = buildOptimalNextSteps(state, { collegg, activeTab, homeOffline: getHomeOffline(), contractOffline: getContractOfflineMap(), manualCustomEggs: getManualCustomEggs() });
  lastPlan = plan;
  syncBackgroundAlerts(plan);
  const p = plan.homePhys;
  const v = plan.endgame.virtue;
  const se = Number(state.backup?.game?.soulEggsD || state.backup?.game?.soulEggs || 0);
  const pe = Number(state.backup?.game?.eggsOfProphecy || 0);

  const evItems = getActiveEventItems(state.periodicals?.events);
  const evPills = evItems.map(it => {
    const cd = it.endMs > Date.now()
      ? `<span class="cd-timer ev-cd" data-cd-end="${it.endMs}" data-cd-done="הסתיים">${fmtClock((it.endMs - Date.now()) / 1000)}</span>`
      : '';
    return `<span class="pill ev-pill ${it.cls}">${it.icon} <b>${esc(it.label)}</b>${cd}</span>`;
  }).join('');
  const ep = plan.eggProg;
  const pr = plan.prestige;
  const miniBar = (pct, cls = '') => `<span class="pill-bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, Number(pct) || 0)).toFixed(0)}%"></i></span>`;
  const shipCls = p.rawShipUtilPct >= 98 ? 'err' : p.rawShipUtilPct >= 85 ? 'warn' : '';
  const habCls = p.habPct >= 95 ? 'err' : p.habPct >= 80 ? 'warn' : '';
  const artPill = plan.homeArtCheck
    ? (plan.homeArtCheck.needsChange
        ? '<span class="pill" style="border-color:rgba(251,191,36,.5); color:var(--warn)">⚠ החלף ארטיפקט</span>'
        : '<span class="pill" style="border-color:rgba(74,222,128,.4); color:var(--ok)">✓ ארטיפקטים</span>')
    : '';
  const pillsHtml = `
    <div class="pills-stack">
      <div class="pills">
        <span class="pill">💰 <b>${fmt(p.cash)}</b></span>
        <span class="pill">🥚 ${esc(ep.nextName || ep.curName)} <b>${ep.pct.toFixed(0)}%</b>${miniBar(ep.pct)}</span>
        <span class="pill">${p.fuelDivertFrac > 0 ? '⛽' : '🚚'} <b>${p.rawShipUtilPct.toFixed(0)}%</b>${miniBar(p.rawShipUtilPct, shipCls)}</span>
        <span class="pill">🏠 <b>${p.habPct.toFixed(0)}%</b>${miniBar(p.habPct, habCls)}</span>
        <span class="pill">✨ Prestige: <b>+${fmt(pr.unclaimedSE)}</b> (${pr.gainPct.toFixed(0)}%)</span>
        ${artPill}
      </div>
      <div class="pills">
        ${evPills}
        <span class="pill"><b>${esc(p.farmerRole)}</b> (${fmt(p.ebPercent)}%)</span>
        <span class="pill">SE: <b>${fmt(se)}</b></span>
        <span class="pill">PE: <b>${pe}</b></span>
        <span class="pill">EoT: <b>${v.totalEoT}/490</b></span>
        <span class="pill">GE: <b>${fmt(plan.epicGE.availGE)}</b></span>
      </div>
    </div>
  `;

  const hasContractAlert = !!(
    plan.contracts.slots.inGoldenWindow ||
    plan.contracts.activeList.some(c => c.artSet?.needsChange || c.boostPlan?.stage === 'ACTIVE_HATCHERY_BOOST' || c.boostPlan?.stage === 'ACTIVE_EARNINGS_BOOST')
  );
  const hasShipAlert = !!(plan.ships.readyCount > 0 || (plan.ships.freeSlots > 0 && plan.ships.canLaunchNow));

  $('app').innerHTML = `
    ${pillsHtml}
    <nav class="tabs" id="main-tabs" role="tablist">
      <button class="tab ${activeTab === 'home' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'home'}" data-tab="home">🎯 הצעד הבא</button>
      <button class="tab ${activeTab === 'contracts' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'contracts'}" data-tab="contracts">📜 חוזים (${plan.contracts.activeList.length})${hasContractAlert ? '<span class="tab-dot warn"></span>' : ''}</button>
      <button class="tab ${activeTab === 'ships' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'ships'}" data-tab="ships">🚀 ספינות וכלכלה${hasShipAlert ? '<span class="tab-dot ok"></span>' : ''}</button>
      <button class="tab ${activeTab === 'progress' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'progress'}" data-tab="progress">📈 התקדמות</button>
      <span id="tabs-backup-dot" class="tabs-backup-dot" role="button" tabindex="0" aria-label="חזרה למעלה לגיבוי אחרון" title="גיבוי אחרון"><span class="live-dot"></span></span>
    </nav>
    <section id="pane-home" class="pane ${activeTab === 'home' ? 'active' : ''}">${renderTabHome(plan, state)}</section>
    <section id="pane-contracts" class="pane ${activeTab === 'contracts' ? 'active' : ''}">${renderTabContracts(plan)}</section>
    <section id="pane-ships" class="pane ${activeTab === 'ships' ? 'active' : ''}">${renderTabShipsArt(plan)}${renderTabEconomy(plan, state)}</section>
    <section id="pane-progress" class="pane ${activeTab === 'progress' ? 'active' : ''}">${renderTabProgress(plan, state)}</section>
  `;

  const stickyDot = $('tabs-backup-dot');
  if (stickyDot) {
    stickyDot.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (openDetailsKeys.size && typeof document !== 'undefined') {
    for (const d of document.querySelectorAll('#app details')) {
      const k = d.dataset?.key || d.querySelector('summary')?.textContent?.trim();
      if (k && openDetailsKeys.has(k)) d.open = true;
    }
  }
  syncStickyTabsState();
  updateBackupBar();

  const TAB_ORDER_V125 = ['home', 'contracts', 'ships', 'progress'];
  let paneAxisTimer = 0;
  const applyPaneAxis = (cls) => {
    const pn = $('pane-' + activeTab);
    if (!pn) return;
    if (paneAxisTimer) { clearTimeout(paneAxisTimer); paneAxisTimer = 0; }
    const hadCls = pn.classList.contains('enter-left') || pn.classList.contains('enter-right');
    pn.classList.remove('enter-left', 'enter-right');
    if (hadCls) void pn.offsetWidth;
    pn.classList.add(cls);
    const clearCls = () => {
      pn.classList.remove('enter-left', 'enter-right');
      if (paneAxisTimer) { clearTimeout(paneAxisTimer); paneAxisTimer = 0; }
    };
    pn.addEventListener('animationend', clearCls, { once: true });
    paneAxisTimer = setTimeout(clearCls, 900);
  };
  for (const btn of $('app').querySelectorAll('.tab')) {
    btn.onclick = () => {
      const prevTab = activeTab;
      if (prevTab === btn.dataset.tab) return;
      const goingHigher = TAB_ORDER_V125.indexOf(btn.dataset.tab) > TAB_ORDER_V125.indexOf(prevTab);
      const axisCls = goingHigher ? 'enter-left' : 'enter-right';
      const prevWasContracts = prevTab === 'contracts';
      activeTab = btn.dataset.tab;
      setSavedTab(activeTab);
      const nowIsContracts = activeTab === 'contracts';
      if (lastState && prevWasContracts !== nowIsContracts) {
        renderAll(lastState);
        applyPaneAxis(axisCls);
        return;
      }
      for (const b2 of $('app').querySelectorAll('.tab')) { b2.classList.toggle('active', b2 === btn); b2.setAttribute('aria-selected', String(b2 === btn)); }
      for (const pn of $('app').querySelectorAll('.pane')) {
        pn.classList.remove('enter-left', 'enter-right');
        pn.classList.toggle('active', pn.id === `pane-${activeTab}`);
      }
      applyPaneAxis(axisCls);
    };
  }

  for (const btn of $('app').querySelectorAll('.btn-home-offline')) {
    btn.onclick = () => {
      setHomeOffline(!getHomeOffline());
      if (lastState) renderAll(lastState);
    };
  }

  for (const row of $('app').querySelectorAll('[data-rkey]')) {
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
    });
    row.addEventListener('click', () => {
      const k = row.dataset.rkey;
      if (!k) return;
      const m = getResCheckedMap();
      const turningOn = !m[k];
      if (turningOn) m[k] = 1; else delete m[k];
      setResCheckedMap(m);
      if (lastState) renderAll(lastState);
      if (turningOn) {
        const el = $('app').querySelector(`[data-rkey="${CSS.escape ? CSS.escape(k) : k.replace(/"/g, '\\"')}"]`);
        if (el) {
          el.classList.remove('just-done');
          void el.offsetWidth;
          el.classList.add('just-done');
          setTimeout(() => el.classList.remove('just-done'), 650);
          // V2.129: auto-scroll to the next unchecked research so the user
          // can keep tapping down the list without scrolling manually.
          if (el.classList.contains('cr-item')) {
            const rows = [...$('app').querySelectorAll('.cr-item[data-rkey]')];
            const idx = rows.indexOf(el);
            const next = rows.slice(idx + 1).find(r => r.getAttribute('aria-checked') !== 'true')
              || rows.find(r => r.getAttribute('aria-checked') !== 'true');
            if (next) {
              const det = next.closest('details');
              if (det && !det.open) det.open = true;
              setTimeout(() => {
                next.scrollIntoView({ behavior: 'smooth', block: 'center' });
                next.focus({ preventScroll: true });
              }, 350);
            }
          }
        }
      }
    });
  }
  for (const rbtn of $('app').querySelectorAll('[data-rreset]')) {
    rbtn.addEventListener('click', () => {
      const prefix = rbtn.dataset.rreset + ':';
      const m = getResCheckedMap();
      for (const k of Object.keys(m)) if (k.startsWith(prefix)) delete m[k];
      setResCheckedMap(m);
      if (lastState) renderAll(lastState);
    });
  }
  for (const btn of $('app').querySelectorAll('.btn-contract-offline')) {
    btn.onclick = () => {
      const cid = btn.dataset.cid;
      const cur = btn.getAttribute('aria-pressed') === 'true';
      setContractOffline(cid, !cur);
      if (lastState) renderAll(lastState);
    };
  }

  for (const btn of $('app').querySelectorAll('.btn-contracts-all-offline')) {
    btn.onclick = () => {
      const cids = (btn.dataset.cids || '').split(',').filter(Boolean);
      setAllContractsOffline(cids);
      setHomeOffline(true);
      if (lastState) renderAll(lastState);
    };
  }

  for (const btn of $('app').querySelectorAll('.btn-contracts-auto-mode')) {
    btn.onclick = () => {
      clearContractOfflineOverrides();
      if (lastState) renderAll(lastState);
    };
  }

  for (const btn of $('app').querySelectorAll('.hide-replay')) {
    btn.onclick = () => {
      let arr = [];
      try { arr = JSON.parse(localStorage.getItem('egg_v2_hidden_replays') || '[]') || []; } catch (_) {}
      if (!arr.includes(btn.dataset.cid)) arr.push(btn.dataset.cid);
      lsSet('egg_v2_hidden_replays', JSON.stringify(arr));
      if (lastState) renderAll(lastState);
    };
  }

  for (const sel of $('app').querySelectorAll('.cmod-sel')) {
    sel.onchange = () => {
      const cur = getManualContractMods();
      const cid = sel.dataset.cid;
      const dim = sel.dataset.dim || 'SHIPPING_CAPACITY';
      const val = Number(sel.value);
      const entry = { ...(cur[cid] || {}) };
      if (val === 1) delete entry[dim];
      else entry[dim] = val;
      if (Object.keys(entry).length) cur[cid] = entry;
      else delete cur[cid];
      lsSet('egg_v2_cmods', JSON.stringify(cur));
      if (lastState) renderAll(lastState);
    };
  }

  for (const sel of $('app').querySelectorAll('.col-sel')) {
    sel.onchange = () => {
      const cur = getManualCollegg();
      if (sel.value === '') delete cur[sel.dataset.colid];
      else cur[sel.dataset.colid] = Number(sel.value);
      lsSet('egg_v2_collegg', JSON.stringify(cur));
      if (lastState) renderAll(lastState);
    };
  }

  for (const sel of $('app').querySelectorAll('.cegg-sel')) {
    sel.onchange = () => {
      const cur = getManualCustomEggs();
      const cid = sel.dataset.cid;
      if (sel.value === '') delete cur[cid];
      else cur[cid] = sel.value;
      lsSet('egg_v2_ceggs', JSON.stringify(cur));
      if (lastState) renderAll(lastState);
    };
  }

  for (const el of $('app').querySelectorAll('[data-nav-tab], [data-nav-scroll]')) {
    el.onclick = () => {
      const targetTab = el.dataset.navTab;
      const targetScroll = el.dataset.navScroll;
      const jumped = !!(targetTab && activeTab !== targetTab);
      if (jumped) {
        const goingHigher = TAB_ORDER_V125.indexOf(targetTab) > TAB_ORDER_V125.indexOf(activeTab);
        activeTab = targetTab;
        setSavedTab(activeTab);
        if (lastState) renderAll(lastState);
        applyPaneAxis(goingHigher ? 'enter-left' : 'enter-right');
      }
      if (targetScroll) {
        setTimeout(() => {
          const dest = document.getElementById(targetScroll);
          if (dest) {
            dest.scrollIntoView({ behavior: 'smooth', block: 'center' });
            dest.classList.remove('jump-hl');
            void dest.offsetWidth;
            dest.classList.add('jump-hl');
            setTimeout(() => dest.classList.remove('jump-hl'), 1300);
          }
        }, jumped ? 260 : 40);
      }
    };
  }

  restoreFocusKey(focusKey);
}

let nextPollAt = 0;
let pollTimer = null;
let isBusy = false;
let pollFailures = 0;
const POLL_BASE_MS = 20000;
const POLL_MAX_MS = 300000;
// Success: back to the 20s cadence. Failure: exponential backoff (20s,40s,80s… cap 5min) with jitter.
function scheduleNextPoll(ok) {
  if (ok) {
    pollFailures = 0;
    nextPollAt = Date.now() + POLL_BASE_MS + Math.round(Math.random() * 2000);
  } else {
    pollFailures += 1;
    const base = Math.min(POLL_MAX_MS, POLL_BASE_MS * Math.pow(2, pollFailures - 1));
    nextPollAt = Date.now() + Math.round(base * (0.8 + Math.random() * 0.4));
  }
}

function fmtAge(sec) {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `לפני ${s} שנ׳`;
  const m = Math.floor(s / 60);
  if (m < 60) return `לפני ${m} דק׳`;
  return `לפני ${(s / 3600).toFixed(1)} ש׳`;
}

let backupBarOutOfView = false;
function syncStickyTabsState() {
  const tabsEl = $('main-tabs');
  if (tabsEl) tabsEl.classList.toggle('is-stuck', backupBarOutOfView);
}

if (typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined') {
  const barEl = $('backup-bar');
  if (barEl) {
    const obs = new IntersectionObserver(entries => {
      const e = entries[0];
      backupBarOutOfView = !!e && !e.isIntersecting && e.boundingClientRect.top < 0;
      syncStickyTabsState();
    }, { threshold: 0 });
    obs.observe(barEl);
  }
}

function updateBackupBar() {
  const bar = $('backup-bar');
  if (!bar || !lastState?.backup) return;
  const approx = Number(lastState.backup.approxTime || 0);
  const ageSec = approx > 1e9 ? Math.max(0, Math.floor(Date.now() / 1000 - approx)) : 0;
  const dotCls = ageSec > 180 ? 'stale' : ageSec >= 60 ? 'mid' : '';
  bar.className = `backup-bar${ageSec > 180 ? ' stale' : ''}`;
  bar.style.display = 'flex';
  const tsStr = approx > 1e9
    ? new Date(approx * 1000).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
    : '';
  const remSec = Math.max(0, Math.ceil((nextPollAt - Date.now()) / 1000));
  const sf = lastState?.staleFlags || {};
  const staleParts = [];
  if (sf.periodicals) staleParts.push('אירועים/חוזים');
  if (sf.coopStatuses) staleParts.push('סטטוס קו-אופ');
  const errHint = sf.coopStatuses && sf.coopError ? ` (${esc(sf.coopError)})` : '';
  const staleNote = staleParts.length ? ` <small style="color:var(--warn)">• לא עודכן: ${staleParts.join(', ')}${errHint}</small>` : '';
  const pollLabel = isBusy ? 'בודק עדכון...' : `בדיקה בעוד ${remSec} שנ׳`;
  bar.innerHTML = `<span><span class="live-dot ${dotCls}"></span><b>גיבוי אחרון: ${fmtAge(ageSec)}</b>${tsStr ? ` <small style="color:var(--mut)">(${tsStr})</small>` : ''}${staleNote}</span><small style="color:var(--mut)">${pollLabel}</small>`;

  const stickyDot = $('tabs-backup-dot');
  if (stickyDot) {
    stickyDot.title = `גיבוי אחרון: ${fmtAge(ageSec)}${tsStr ? ` (${tsStr})` : ''}`;
    const dot = stickyDot.querySelector('.live-dot');
    if (dot) dot.className = `live-dot ${dotCls}`;
  }
}

function updateLiveCountdowns() {
  if (typeof document === 'undefined') return;
  const now = Date.now();
  const notifOn = getNotifEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted';
  for (const el of document.querySelectorAll('.cd-timer[data-cd-end]')) {
    const endMs = Number(el.dataset.cdEnd || 0);
    const remSec = (endMs - now) / 1000;
    if (remSec <= 0) {
      el.textContent = el.dataset.cdDone || 'מוכן!';
      el.classList.add('badge', 'ok');
      const nMsg = el.dataset.cdNotify;
      const nKey = el.dataset.cdKey || nMsg;
      if (notifOn && nMsg && !notifiedKeys.has(nKey)) {
        markNotified(nKey);
        try { new Notification('Egg Inc V2', { body: nMsg }); } catch (_) {}
      }
    } else {
      el.textContent = fmtClock(remSec);
    }
  }
}

const SW_SCHED_CACHE = 'egg-v2-notify-v1';
const SW_SCHED_KEY = '/__chicken_run_schedule.json';
let swRegPromise = null;

function ensureServiceWorker() {
  if (swRegPromise) return swRegPromise;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  swRegPromise = navigator.serviceWorker.register('./sw.js').then(async reg => {
    try {
      if (getNotifEnabled() && 'periodicSync' in reg) {
        await reg.periodicSync.register('check-chicken-runs', { minInterval: 15 * 60 * 1000 });
      }
    } catch (_) {}
    return reg;
  }).catch(() => null);
  return swRegPromise;
}

async function syncBackgroundAlerts(plan) {
  if (!getNotifEnabled()) {
    // Notifications off: make sure no stale schedule remains for the SW to fire.
    try { if (typeof caches !== 'undefined') { const c = await caches.open(SW_SCHED_CACHE); await c.delete(SW_SCHED_KEY); } } catch (_) {}
    return;
  }
  if (!plan || typeof caches === 'undefined') return;
  const alerts = [];
  const nowMs = Date.now();
  const bucket3h = Math.floor(nowMs / (3 * 3600 * 1000));

  for (const c of (plan.contracts?.activeList || [])) {
    if (c.waitingCoop) continue;
    // 2. Contract deadline 2h warning
    const dlSec = Number(c.liveCoop?.deadlineSec || 0);
    if (dlSec > 7200 && !c.liveCoop?.onTrack) {
      const warnMs = nowMs + (dlSec - 7200) * 1000;
      alerts.push({ key: `cdl:${c.id}:2h`, atMs: warnMs, msg: `⚠️ החוזה ${c.name} מסתיים בעוד שעתיים!` });
    }
  }

  // 3. Ships returning
  for (const m of (plan.ships?.activeMissions || [])) {
    const endMs = Number(m?.endSec || 0) * 1000;
    if (endMs > nowMs) {
      alerts.push({ key: `ship:${m.ship}:${Math.round(m.endSec)}`, atMs: endMs, msg: `🚀 הספינה ${m.ship} (${m.duration || ''}) חזרה!` });
    }
  }

  // 4. Events ending — dynamic strategic lead-time + expiresAtMs so stale warnings never fire late
  const evItems = getActiveEventItems(lastState?.periodicals?.events);
  for (const ev of evItems) {
    const endMs = Number(ev?.endMs || 0);
    if (endMs <= nowMs) continue;
    const lbl = String(ev?.label || '');
    const cls = String(ev?.cls || '');
    let leadMin = 30;
    let tip = '';
    if (cls === 'ev-ship' || /קיבולת|Mission|Capacity/i.test(lbl)) {
      const sh = plan.ships || {};
      const act = sh.recommendedAction || {};
      const shipName = act.shipName || sh.targetName || 'ספינה';
      const needsRefuel = act.type === 'REFUEL' || sh.activePadNeedsCurEgg || (sh.padMissingCurEgg || 0) > 0;
      if (needsRefuel || act.tankReady) {
        leadMin = 120;
        tip = ` — זמן ל-Prestige / תדלוק ולשגר ${shipName} אחרונה לפני סיום ה-2x`;
      } else if ((sh.freeSlots || 0) > 0) {
        leadMin = 30;
        tip = ` — שגר ${shipName} לפני סיום ה-2x`;
      } else {
        const soonest = (sh.activeMissions || []).map(m => Number(m.endSec || 0) * 1000).filter(t => t > nowMs && t < endMs).sort((a, b) => a - b)[0];
        if (soonest) {
          const minsBeforeEnd = Math.round((endMs - soonest) / 60000);
          leadMin = Math.max(20, Math.min(120, minsBeforeEnd));
          tip = ` — תתפנה ספינה לפני סוף ה-2x, היכנס לשגר`;
        } else {
          leadMin = 45;
        }
      }
    } else if (cls === 'ev-prestige' || /פרסטיז|Prestige/i.test(lbl)) {
      const waitMin = Number(plan.prestige?.blockingNext?.activeWaitMins || 0);
      const boostMin = plan.prestigeBoosts?.readyToBoost ? 15 : 0;
      leadMin = Math.max(45, Math.min(180, Math.round(waitMin + boostMin + 30)));
      tip = ` — זמן להספיק בוסט ולעשות Prestige לפני סיום האירוע`;
    } else if (/מחקר|Research|Crafting|קראפטינג/i.test(lbl)) {
      leadMin = 45;
      tip = ` — זמן לנצל את ההנחה לפני סיום האירוע`;
    }
    const warnMs = endMs - leadMin * 60 * 1000;
    const expMs = endMs - 60 * 1000;
    if (warnMs > nowMs && warnMs < expMs) {
      const timeTxt = leadMin >= 120 ? `${(leadMin / 60).toFixed(leadMin % 60 === 0 ? 0 : 1)} שעות` : `${leadMin} דקות`;
      alerts.push({
        key: `evwarn:${lbl}:${Math.round(endMs / 60000)}:${leadMin}`,
        atMs: warnMs,
        expiresAtMs: expMs,
        msg: `⏰ האירוע ${lbl} מסתיים בעוד ${timeTxt}${tip}`
      });
    }
    alerts.push({
      key: `evend:${lbl}:${Math.round(endMs / 60000)}`,
      atMs: endMs,
      expiresAtMs: endMs + 20 * 60 * 1000,
      msg: `🏁 האירוע ${lbl} הסתיים.`
    });
  }

  alerts.sort((a, b) => a.atMs - b.atMs);
  try {
    const cache = await caches.open(SW_SCHED_CACHE);
    const prevRes = await cache.match(SW_SCHED_KEY);
    const prevSent = prevRes ? ((await prevRes.json())?.sent || []) : [];
    await cache.put(SW_SCHED_KEY, new Response(JSON.stringify({ alerts, sent: prevSent }), {
      headers: { 'Content-Type': 'application/json' }
    }));
    const notifOn = getNotifEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted';
    if (notifOn) {
      const reg = await ensureServiceWorker();
      if (reg?.active) reg.active.postMessage({ type: 'CHECK_ALERTS' });
      else {
        for (const al of alerts) {
          if (al.atMs <= nowMs && !(al.expiresAtMs && nowMs > al.expiresAtMs) && !notifiedKeys.has(al.key)) {
            markNotified(al.key);
            try { new Notification('Egg Inc V2', { body: al.msg, tag: al.key }); } catch (_) {}
          }
        }
      }
      const eid = normalizeEid($('eid')?.value || lsGet('egg_v2_eid') || '');
      if (reg && eid) import('./push.js').then(m => m.syncPushAlerts?.(reg, eid, alerts)).catch(() => {});
    }
  } catch (_) {}
}

// Turning notifications off must actually stop them: clear the worker schedule,
 // unsubscribe this device's push subscription, and wipe the SW schedule cache.
async function disableNotifications() {
  setNotifEnabled(false);
  syncNotifBtn();
  try { if (typeof caches !== 'undefined') { const c = await caches.open(SW_SCHED_CACHE); await c.delete(SW_SCHED_KEY); } } catch (_) {}
  try {
    const reg = await ensureServiceWorker();
    reg?.active?.postMessage({ type: 'NOTIF_OFF' });
    const eid = normalizeEid($('eid')?.value || lsGet('egg_v2_eid') || '');
    const m = await import('./push.js');
    await m.disablePush?.(reg, eid);
  } catch (_) {}
}

function syncNotifBtn() {
  const btn = $('btn-notif');
  if (!btn) return;
  const ok = getNotifEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted';
  btn.textContent = '🔔';
  btn.title = ok ? 'התראות פעילות (לחץ לכיבוי)' : 'התראות מדויקות לספינות, חוזים ואירועים';
  btn.setAttribute('aria-label', ok ? 'התראות פעילות' : 'התראות');
  btn.setAttribute('aria-pressed', ok ? 'true' : 'false');
  btn.style.borderColor = ok ? 'var(--ok)' : '';
  btn.style.color = ok ? 'var(--ok)' : '';
}


function buildDiagnosticsSnapshot(state, plan) {
  if (!state || !plan) return null;
  const b = state.backup || {};
  const g = b.game || {};
  const home = (b.farms || []).find(f => f.farmType === 'HOME') || b.sim || {};
  const p = plan.homePhys || {};
  const nowSec = Date.now() / 1000;
  const refTime = Number(home.lastStepTime || b.approxTime || 0);
  const backupAgeSec = refTime > 1e9 ? Math.round(Math.max(0, nowSec - refTime)) : null;
  return {
    ts: new Date().toISOString(),
    backupAgeSec,
    events: state.periodicals?.events || {},
    game: {
      se: Number(g.soulEggsD || g.soulEggs || 0),
      pe: Number(g.eggsOfProphecy || 0),
      ebPercent: p.ebPercent,
      permitLevel: g.permitLevel,
      hyperloopStation: !!g.hyperloopStation,
      videoDoublerTimeRemaining: Number(g.videoDoublerTimeRemaining || 0),
      boosts: (g.boosts || []).filter(x => (x.count || 0) > 0).map(x => ({ id: x.boostId || x.id, count: x.count }))
    },
    home: {
      eggType: p.eggType,
      cash: p.cash,
      farmValue: p.farmValue,
      rawPop: (home.habPopulation || []).reduce((s, x) => s + (Number(x) || 0), 0),
      estPopNow: p.estPopNow,
      habPct: p.habPct,
      maxCap: p.maxCap,
      habs: home.habs,
      silosOwned: home.silosOwned,
      vehicles: home.vehicles,
      rawShipUtilPct: p.rawShipUtilPct,
      ihrOnlinePerMin: p.ihrOnlinePerMin,
      ihrOfflinePerMin: p.ihrOfflinePerMin,
      layRatePerMin: p.layRatePerMin,
      baseMaxRCB: p.baseMaxRCB,
      maxRCB: p.maxRCB,
      eggActivePerSec: p.eggActivePerSec,
      droneCashWaitPerSec: p.droneCashWaitPerSec,
      giftCashWaitPerSec: p.giftCashWaitPerSec,
      videoCashWaitPerSec: p.videoCashWaitPerSec,
      activeIncomePerSec: p.activeIncomePerSec,
      idleIncomePerSec: p.idleIncomePerSec,
      droneStruggleS: p.droneStruggleS,
      activeBoosts: home.activeBoosts || [],
      equippedArts: (plan.homeArtCheck?.equipped || []).map(x => x.rawName || x.name),
      recommendedArts: (plan.homeArtCheck?.recommended || []).map(x => x.rawName || x.name),
      nextEgg: plan.eggProg?.nextEgg,
      nextEggPct: plan.eggProg?.pct,
      canUpgradeEgg: plan.eggProg?.canUpgradeEgg,
      stopForFuel: plan.eggProg?.stopForFuel
    },
    research: {
      affordableCount: plan.homeResPlan?.affordableList?.length || 0,
      nextList: (plan.homeResPlan?.nextList || []).map(x => ({ name: x.r?.name, cost: x.cost, activeWaitMins: x.activeWaitMins, idleWaitMins: x.idleWaitMins }))
    },
    prestige: {
      curSE: plan.prestige?.curSE,
      unclaimedSE: plan.prestige?.unclaimedSE,
      gainPct: plan.prestige?.gainPct,
      status: plan.prestige?.status,
      hitTimeWall: plan.prestige?.hitTimeWall,
      withinReach: plan.prestige?.withinReach,
      evBigReady: plan.prestige?.evBigReady,
      blockingNext: plan.prestige?.blockingNext,
      boostsActive: plan.prestigeBoosts?.active,
      boostsReady: plan.prestigeBoosts?.readyToBoost,
      boostsSummary: plan.prestigeBoosts?.summary
    },
    ships: {
      targetName: plan.ships?.targetName,
      freeSlots: plan.ships?.freeSlots,
      readyCount: plan.ships?.readyCount,
      activePadNeedsCurEgg: plan.ships?.activePadNeedsCurEgg,
      activePadShipName: plan.ships?.activePadShipName,
      padMissingCurEgg: plan.ships?.padMissingCurEgg,
      missionsSummary: plan.ships?.missionsSummary || [],
      tank: plan.ships?.tank ? {
        level: plan.ships.tank.level,
        total: plan.ships.tank.total,
        capacity: plan.ships.tank.capacity,
        freeSpace: plan.ships.tank.freeSpace,
        allStoredEggs: plan.ships.tank.allStoredEggs
      } : null,
      recommendedAction: plan.ships?.recommendedAction
    },
    contracts: (plan.contracts?.activeList || []).filter(c => !c.waitingCoop).map(c => ({
      id: c.id,
      name: c.name,
      pointsOnly: c.pointsOnly,
      hasPE: c.hasPE,
      habPct: c.physics?.habPct,
      rawPop: c.physics?.rawPop,
      estPopNow: c.physics?.estPopNow,
      awayMins: c.physics?.awayMins,
      ihrOfflinePerMin: c.physics?.ihrOfflinePerMin,
      maxCap: c.physics?.maxCap,
      rawShipUtilPct: c.physics?.rawShipUtilPct,
      cash: c.physics?.cash,
      affordableCount: c.researchPlan?.affordableList?.length || 0,
      nextTop: c.researchPlan?.nextList?.[0] ? { name: c.researchPlan.nextList[0].r?.name, cost: c.researchPlan.nextList[0].cost, waitMin: c.researchPlan.nextList[0].activeWaitMins } : null,
      boostStage: c.boostPlan?.stage,
      boostSummary: c.boostPlan?.summary,
      tokens: c.boostPlan?.walletTokens,
      artStage: c.artSet?.stage,
      isEarnBoost: c.artSet?.isEarnBoost,
      teamLayBuffPct: c.liveCoop?.teamLayBuffPct || 0,
      teamEarnBuffPct: c.liveCoop?.teamEarnBuffPct || 0,
      liveCoop: c.liveCoop ? {
        totalAmount: c.liveCoop.totalAmount,
        finalGoal: c.liveCoop.finalGoal,
        totalRate: c.liveCoop.totalRate,
        effectiveTotalRate: c.liveCoop.effectiveTotalRate,
        projectedTotal: c.liveCoop.projectedTotal,
        myProjEggs: c.liveCoop.myProjEggs,
        othersProjEggs: c.liveCoop.othersProjEggs,
        hasTeamParams: !!c.liveCoop.hasTeamParams,
        teamParamsCount: Array.isArray(c.liveCoop.teamParams) ? c.liveCoop.teamParams.length : 0,
        teamParamsSample: Array.isArray(c.liveCoop.teamParams) ? c.liveCoop.teamParams.slice(0, 3) : [],
        deadlineSec: c.liveCoop.deadlineSec,
        etaSec: c.liveCoop.etaSec,
        linearEtaSec: c.liveCoop.linearEtaSec,
        paceStatus: c.liveCoop.paceStatus,
        memberCount: c.liveCoop.memberCount
      } : null,
      nextStep: c.nextStep
    })),
    topActions: (plan.actions || []).slice(0, 6).map(a => ({ prio: a.prio, sec: a.sec, title: a.title }))
  };
}

let lastPeriodicalsAt = 0;
let lastArchiveAt = 0;
let lastCoopAt = 0;
let requestSeq = 0;
let lastRenderFingerprint = '';

function stateFingerprint(st) {
  const b = st?.backup || {};
  const f = b.farms?.[0] || {};
  const contracts = (b.contracts?.contracts || []).map(c => `${c.contractIdentifier || c.contract?.identifier || ''}:${c.coopIdentifier || ''}:${c.coopContributionFinalized ? 1 : 0}`).join('|');
  const missions = (b.artifactsDb?.missionInfos || []).map(m => `${m.ship}:${m.status}:${Math.round(m.startTimeDerived || 0)}`).join('|');
  const coopSum = Object.entries(st?.coopStatuses || {}).map(([k, v]) => `${k}:${Math.round(v?.totalAmount || 0)}`).join('|');
  const evRaw = Object.keys(st?.periodicals?.events || {}).join(',');
  const popSum = (f.habPopulation || []).reduce((s, x) => s + (Number(x) || 0), 0);
  const liveBoostKey = (b.farms || []).some(fm => (fm?.activeBoosts || []).some(ab => (ab?.boostId || ab?.id) && Number(ab?.timeRemaining || 0) > 0))
    ? Math.floor(Date.now() / 15000)
    : 0;
  return [b.approxTime || 0, Math.round(popSum), f.eggType || '', contracts, missions, coopSum, evRaw, liveBoostKey].join('||');
}


// V2.125: 3D Atomic Egg Refresh Loader (4 intersecting rings tx=0, 8 chasing chickens 180° apart, yaw=-0.07, pitch=-0.04, speed=3.0)
let atomRaf = 0, atomRunning = false, atomT = 0, atomLastTs = 0;
function ensureAtomOverlay() {
  let ov = document.getElementById('atom-loader-overlay');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.id = 'atom-loader-overlay';
  ov.innerHTML = `<canvas id="atom-loader-canvas" style="width:min(88vw, 68vh, 560px);height:min(82vw, 64vh, 520px);display:block;"></canvas><div class="atom-txt">טוען נתונים מהגיבוי...</div><div class="atom-sub">בודק חוזים, ספינות ומחקרים</div>`;
  document.body.appendChild(ov);
  return ov;
}
function startAtomFrame(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const vCross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const vNorm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c }; };
  const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c }; };
  const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z }; };
  const makeO = (tz, color, deg) => ({ r: 108, color, phase: deg * Math.PI / 180, tr: p => rotZ(p, tz) });
  const ORBITS = [
    makeO(0, '#fbbf24', 0),
    makeO(Math.PI * 0.5, '#34d399', 45),
    makeO(Math.PI * 0.25, '#38bdf8', 90),
    makeO(-Math.PI * 0.25, '#c084fc', 135)
  ];
  const YAW = -0.07, PITCH = -0.04, SPEED = 3.0, CAM_DIST = 415;
  const tick = (ts) => {
    if (!atomRunning) return;
    const dt = Math.min(0.05, (ts - atomLastTs) / 1000);
    atomLastTs = ts;
    atomT += dt;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(260, Math.round(rect.width || 460));
    const H = Math.max(240, Math.round(rect.height || 430));
    if (canvas.width !== Math.round(W * DPR) || canvas.height !== Math.round(H * DPR)) {
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const FOV = 355 * 1.08 * (Math.min(W, H) / 310);
    const project = p => {
      let q = rotY(p, YAW); q = rotX(q, PITCH);
      const z = q.z + CAM_DIST; const s = FOV / Math.max(80, z);
      return { x: W * 0.5 + q.x * s, y: H * 0.5 - q.y * s, s, z };
    };
    const drawBall = (p, rx, ry, cL, cM, cD, spec = 0.36) => {
      const pr = project(p); const rw = rx * pr.s, rh = ry * pr.s;
      ctx.save(); ctx.translate(pr.x, pr.y);
      const g = ctx.createRadialGradient(-rw * 0.3, -rh * 0.34, rw * 0.05, 0, 0, Math.max(rw, rh) * 1.15);
      g.addColorStop(0, cL); g.addColorStop(0.55, cM); g.addColorStop(1, cD);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, Math.max(.5, rw), Math.max(.5, rh), 0, 0, Math.PI * 2); ctx.fill();
      if (spec > 0) { ctx.fillStyle = `rgba(255,255,255,${spec})`; ctx.beginPath(); ctx.ellipse(-rw * 0.3, -rh * 0.3, rw * 0.22, rh * 0.14, -0.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    };
    const drawCap = (a, b, rad, col) => {
      const pa = project(a), pb = project(b);
      ctx.save(); ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.2, rad * ((pa.s + pb.s) * 0.5) * 2);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke(); ctx.restore();
    };
    const q = [];
    q.push({ z: project({ x: 0, y: 0, z: 0 }).z, draw: () => {
      const c = project({ x: 0, y: 0, z: 0 }); const sc = c.s;
      const aura = ctx.createRadialGradient(c.x, c.y, 10 * sc, c.x, c.y, 88 * sc);
      aura.addColorStop(0, 'rgba(251,191,36,.42)'); aura.addColorStop(0.55, 'rgba(56,189,248,.12)'); aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(c.x, c.y, 88 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(c.x, c.y + 3 * sc);
      const w = 42 * sc, h = 56 * sc;
      const pEgg = () => {
        ctx.beginPath(); ctx.moveTo(0, -h * 0.96);
        ctx.bezierCurveTo(w * 0.68, -h * 0.95, w * 1.12, -h * 0.14, w * 1.0, h * 0.38);
        ctx.bezierCurveTo(w * 0.90, h * 0.84, w * 0.46, h * 0.96, 0, h * 0.96);
        ctx.bezierCurveTo(-w * 0.46, h * 0.96, -w * 0.90, h * 0.84, -w * 1.0, h * 0.38);
        ctx.bezierCurveTo(-w * 1.12, -h * 0.14, -w * 0.68, -h * 0.95, 0, -h * 0.96);
        ctx.closePath();
      };
      const g = ctx.createRadialGradient(-w * 0.35, -h * 0.4, w * 0.08, w * 0.06, h * 0.06, h * 1.18);
      g.addColorStop(0, '#fffbeb'); g.addColorStop(0.38, '#fbbf24'); g.addColorStop(0.84, '#b45309'); g.addColorStop(1, '#241404');
      pEgg(); ctx.fillStyle = g; ctx.fill();
      ctx.save(); pEgg(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.58)';
      ctx.beginPath(); ctx.ellipse(-w * 0.34, -h * 0.32, w * 0.21, h * 0.28, -0.32, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      pEgg(); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = Math.max(1, 1.2 * sc); ctx.stroke();
      ctx.restore();
    }});
    const stride = atomT * 14 * (SPEED / 1.3), bounce = Math.abs(Math.sin(stride * 0.5)) * 2.4, flap = atomT * 18 * (SPEED / 1.3), S = 0.48;
    for (const orb of ORBITS) {
      const segs = 56;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = project(orb.tr({ x: Math.cos(a0) * orb.r, y: 0, z: Math.sin(a0) * orb.r }));
        const p1 = project(orb.tr({ x: Math.cos(a1) * orb.r, y: 0, z: Math.sin(a1) * orb.r }));
        const mz = (p0.z + p1.z) * 0.5;
        q.push({ z: mz, draw: () => { ctx.save(); ctx.strokeStyle = orb.color; ctx.globalAlpha = mz < CAM_DIST ? 0.78 : 0.32; ctx.lineWidth = Math.max(1.5, (mz < CAM_DIST ? 2.5 : 1.7) * ((p0.s + p1.s) * 0.5)); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.restore(); } });
      }
      for (const off of [0, Math.PI]) {
        const theta = orb.phase + off + atomT * SPEED;
        const cosT = Math.cos(theta), sinT = Math.sin(theta);
        for (let s = 1; s <= 9; s++) {
          const ta = theta - s * 0.065;
          const pr = project(orb.tr({ x: Math.cos(ta) * orb.r, y: 0, z: Math.sin(ta) * orb.r }));
          const al = (1 - s / 10) * 0.7;
          q.push({ z: pr.z, draw: () => { ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = orb.color; ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(1, (4.2 - s * 0.3) * pr.s), 0, Math.PI * 2); ctx.fill(); ctx.restore(); } });
        }
        const pos = orb.tr({ x: cosT * orb.r, y: 0, z: sinT * orb.r });
        const fwd = vNorm(orb.tr({ x: -sinT, y: 0, z: cosT }));
        const up = vNorm(orb.tr({ x: cosT, y: 0, z: sinT }));
        const right = vNorm(vCross(fwd, up));
        const toW = (f, u, r) => { const uf = (u + bounce) * S; return { x: pos.x + fwd.x * f * S + up.x * uf + right.x * r * S, y: pos.y + fwd.y * f * S + up.y * uf + right.y * r * S, z: pos.z + fwd.z * f * S + up.z * uf + right.z * r * S }; };
        const pB = (f, u, r, rx, ry, cL, cM, cD, sp = 0.36) => { const wp = toW(f, u, r); q.push({ z: project(wp).z, draw: () => drawBall(wp, rx * S, ry * S, cL, cM, cD, sp) }); };
        const pC = (a, b, rad, col) => { const wa = toW(a[0], a[1], a[2]), wb = toW(b[0], b[1], b[2]); q.push({ z: (project(wa).z + project(wb).z) * 0.5, draw: () => drawCap(wa, wb, rad * S, col) }); };
        const sw = Math.sin(stride) * 10, wy = Math.sin(flap) * 4;
        pC([-2, 16, -6], [-2 + sw, 2 + Math.max(0, Math.cos(stride)) * 5, -6], 2.5, '#f59e0b');
        pC([-2, 16, 6], [-2 - sw, 2 + Math.max(0, -Math.cos(stride)) * 5, 6], 2.5, '#f59e0b');
        pB(-1, 26, 0, 19, 15, '#ffffff', '#f1f5f9', '#94a3b8');
        pB(-18, 34, 0, 7, 10, '#fffdf5', '#e2e8f0', '#94a3b8', 0.2);
        pB(-1, 28 + wy, 13, 10, 6.5, '#ffffff', '#e2e8f0', '#94a3b8', 0.25);
        pB(-1, 28 - wy, -13, 10, 6.5, '#ffffff', '#e2e8f0', '#94a3b8', 0.25);
        pB(15, 40, 0, 11.5, 11, '#ffffff', '#f8fafc', '#94a3b8', 0.42);
        pB(14, 52, 0, 4.5, 5.5, '#f87171', '#ef4444', '#991b1b', 0.35);
        pB(19, 50, 0, 3.6, 4.5, '#f87171', '#dc2626', '#7f1d1d', 0.3);
        pC([24, 40, 0], [33, 39, 0], 3.8, '#f59e0b');
        pB(21, 42.5, 8.2, 2.3, 2.4, '#334155', '#0f172a', '#020617', 0.85);
        pB(21, 42.5, -8.2, 2.3, 2.4, '#334155', '#0f172a', '#020617', 0.85);
      }
    }
    q.sort((a, b) => b.z - a.z);
    for (const it of q) it.draw();
    atomRaf = requestAnimationFrame(tick);
  };
  atomLastTs = performance.now();
  atomRaf = requestAnimationFrame(tick);
}
function showAtomLoader() {
  const ov = ensureAtomOverlay();
  atomT = 0;
  ov.classList.add('show');
  if (!atomRunning) {
    atomRunning = true;
    const cv = document.getElementById('atom-loader-canvas');
    if (cv) startAtomFrame(cv);
  }
}
function hideAtomLoader() {
  atomRunning = false;
  cancelAnimationFrame(atomRaf);
  document.getElementById('atom-loader-overlay')?.classList.remove('show');
}

async function runLoad(silent = false) {
  const eid = normalizeEid($('eid').value);
  if (!eid || (silent && isBusy)) return;
  if (!isValidEid(eid)) {
    // Never overwrite a stored good EID with a typo.
    if (!silent) $('app').innerHTML = '<div class="card err">ה-EID לא תקין (צריך להתחיל ב-EI ואחריו ספרות). ה-EID השמור לא שונה.</div>';
    return;
  }
  if (typeof window !== 'undefined' && !window.protobuf) {
    scheduleNextPoll(false);
    ensurePollTimer();
    if (!silent) $('app').innerHTML = '<div class="card err">טעינת ספריית protobufjs מה-CDN נכשלה, אז אי אפשר לפענח את הגיבוי. בדוק חיבור לאינטרנט / חסימת CDN ורענן.</div>';
    return;
  }
  const mySeq = ++requestSeq;
  isBusy = true;
  updateBackupBar();
  if (!silent) showAtomLoader();
  try {
    const nowMs = Date.now();
    const opts = {};
    if (silent && lastState?.periodicals && nowMs - lastPeriodicalsAt < 10 * 60 * 1000) opts.cachedPeriodicals = lastState.periodicals;
    if (silent && lastState?.archive && nowMs - lastArchiveAt < 30 * 60 * 1000) opts.cachedArchive = lastState.archive;
    if (silent && lastState?.coopStatuses && nowMs - lastCoopAt < 60 * 1000) opts.cachedCoopStatuses = lastState.coopStatuses;
    const state = await loadAccountState(eid, opts);
    if (mySeq !== requestSeq) return;
    // Persist the EID only after a successful load, and only cache timestamps
    // for sources that actually succeeded (a failure must not suppress retries).
    lsSet('egg_v2_eid', eid);
    lsSet('eid', eid);
    if (!opts.cachedPeriodicals && state.periodicals?.ok) lastPeriodicalsAt = Date.now();
    if (!opts.cachedArchive && state.archive?.ok) lastArchiveAt = Date.now();
    if (!opts.cachedCoopStatuses && !state.staleFlags?.coopStatuses) lastCoopAt = Date.now();
    stateLoadedAtMs = Date.now();
    scheduleNextPoll(true);
    const fp = stateFingerprint(state);
    if (!silent || fp !== lastRenderFingerprint) {
      lastRenderFingerprint = fp;
      renderAll(state);
    } else {
      lastState = state;
    }
    updateLiveCountdowns();
  } catch (err) {
    scheduleNextPoll(false);
    if (!silent) $('app').innerHTML = `<div class="card err">${esc(err.message)}</div>`;
  } finally {
    isBusy = false;
    if (!silent) hideAtomLoader();
    ensurePollTimer();
    updateBackupBar();
  }
}

function ensurePollTimer() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (document.hidden) return;
    updateBackupBar();
    updateLiveCountdowns();
    const ae = document.activeElement;
    const editing = ae && $('app')?.contains(ae) && /INPUT|SELECT/.test(ae.tagName);
    if (!editing && nextPollAt && Date.now() >= nextPollAt) runLoad(true);
  }, 1000);
}


function isSmartTvUA() {
  if (typeof navigator === 'undefined') return false;
  return /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|AppleTV|Roku|AFT|Android TV|GoogleTV|HbbTV|Viera|CrKey|Xbox|PlayStation/i.test(navigator.userAgent || '');
}

function getTvMode() {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(location.search).get('tv');
  if (q === '1' || q === 'true') return true;
  if (q === '0' || q === 'false') return false;
  try {
    const saved = localStorage.getItem('egg_v2_tv_mode');
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch (_) {}
  return isSmartTvUA();
}

function syncTvMode() {
  if (typeof document === 'undefined') return;
  const on = getTvMode();
  document.body.classList.toggle('tv-mode', on);
  // Scale the root font so every rem-based card (incl. .cr-*/.ep-*/.rm-*/.ht-*) grows on TV.
  document.documentElement.classList.toggle('tv-root', on);
  const btn = $('btn-tv');
  if (btn) {
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = '📺';
    btn.title = on ? 'מצב טלוויזיה פעיל (לחץ לכיבוי)' : 'מצב טלוויזיה וניווט עם שלט';
    btn.setAttribute('aria-label', on ? 'מצב טלוויזיה פעיל' : 'מצב טלוויזיה');
  }
}

function getNavFocusable() {
  const selector = 'button, a[href], input, select, textarea, summary, [tabindex="0"], [role="checkbox"]';
  const els = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.disabled) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    // Skip elements inside a hidden pane
    const pane = el.closest('.pane');
    if (pane && !pane.classList.contains('active')) continue;
    // Skip elements inside a closed <details> except its own direct <summary>
    const det = el.closest('details');
    if (det && !det.open) {
      const ownSum = el.tagName === 'SUMMARY' && el.parentElement === det;
      if (!ownSum) continue;
    }
    els.push(el);
  }
  return els;
}

function findSpatialNext(cur, dir, list) {
  const cr = cur.getBoundingClientRect();
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;
  let best = null;
  let bestScore = Infinity;

  for (const el of list) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === 'right') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (dir === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (dir === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (dir === 'up') {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }
    // Strongly prefer aligned neighbors in the same row/column
    const score = primary + secondary * 2.6;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

function focusNavElement(el) {
  if (!el) return;
  try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
  try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (_) { el.scrollIntoView(); }
}

function initRemoteNavigation() {
  if (typeof document === 'undefined') return;
  document.addEventListener('keydown', e => {
    const key = e.key;
    const ae = document.activeElement;
    const tag = ae?.tagName || '';
    const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA';
    const isSelect = tag === 'SELECT';

    // Quick tab switching (1-4) and refresh (r) when not typing
    if (!isTextInput && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tabMap = { '1': 'home', '2': 'contracts', '3': 'ships', '4': 'progress' };
      if (tabMap[key]) {
        const t = document.querySelector(`.tab[data-tab="${tabMap[key]}"]`);
        if (t) { e.preventDefault(); t.click(); focusNavElement(t); return; }
      }
      if ((key === 'r' || key === 'R' || key === 'ר') && $('btn-ref')) {
        e.preventDefault();
        runLoad(false);
        return;
      }
    }

    // Back / Escape / Backspace outside text inputs
    if (key === 'Escape' || (key === 'Backspace' && !isTextInput) || key === 'GoBack' || key === 'BrowserBack') {
      const openDet = ae?.closest('details[open]');
      if (openDet) {
        e.preventDefault();
        openDet.open = false;
        focusNavElement(openDet.querySelector('summary'));
        return;
      }
      const eidBar = $('eid-bar');
      if (eidBar && eidBar.style.display !== 'none' && eidBar.contains(ae)) {
        e.preventDefault();
        eidBar.style.display = 'none';
        focusNavElement($('btn-eid'));
        return;
      }
      const activeTabBtn = document.querySelector('.tab.active');
      if (activeTabBtn && ae !== activeTabBtn) {
        e.preventDefault();
        focusNavElement(activeTabBtn);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      return;
    }

    // Enter/Space on custom focusable non-native buttons (e.g. sticky dot)
    if ((key === 'Enter' || key === ' ') && ae?.id === 'tabs-backup-dot') {
      e.preventDefault();
      ae.click();
      return;
    }

    // D-pad / Arrow keys spatial navigation
    const dirMap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    const dir = dirMap[key];
    if (!dir) return;
    if (isTextInput && (dir === 'left' || dir === 'right')) return;
    if (isSelect && (dir === 'up' || dir === 'down')) return;

    const list = getNavFocusable();
    if (!list.length) return;
    if (!ae || ae === document.body || !list.includes(ae)) {
      e.preventDefault();
      const first = document.querySelector('.tab.active') || list[0];
      focusNavElement(first);
      return;
    }

    const next = findSpatialNext(ae, dir, list);
    if (next) {
      e.preventDefault();
      focusNavElement(next);
    }
  });
}

if (typeof document !== 'undefined') {
  const hideEidBar = () => {
    if ($('eid-bar')) $('eid-bar').style.display = 'none';
    if ($('settings-bar')) $('settings-bar').style.display = 'none';
  };
  const toggleEidBar = () => {
    const bar = $('eid-bar');
    if (!bar) return;
    const open = bar.style.display === 'none';
    bar.style.display = open ? 'flex' : 'none';
    const setBar = $('settings-bar');
    if (setBar) setBar.style.display = open ? 'flex' : 'none';
    if (open) {
      const sec = $('push-secret');
      if (sec) sec.value = lsGet('egg_v2_push_secret') || '';
      $('eid')?.focus();
    }
  };
  syncTvMode();
  initRemoteNavigation();
  $('btn-tv')?.addEventListener('click', () => {
    const next = !document.body.classList.contains('tv-mode');
    try { localStorage.setItem('egg_v2_tv_mode', next ? '1' : '0'); } catch (_) {}
    syncTvMode();
    if (next) {
      const first = document.querySelector('.tab.active') || $('btn-tv');
      if (first) focusNavElement(first);
    }
  });
  syncNotifBtn();
  if (getNotifEnabled()) ensureServiceWorker();
  $('btn-notif')?.addEventListener('click', async () => {
    if (typeof Notification === 'undefined') return;
    if (getNotifEnabled() && Notification.permission === 'granted') {
      await disableNotifications();
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    setNotifEnabled(perm === 'granted');
    syncNotifBtn();
    if (perm === 'granted') {
      const reg = await ensureServiceWorker();
      reg?.active?.postMessage({ type: 'NOTIF_ON' });
      if (lastPlan) syncBackgroundAlerts(lastPlan);
    }
  });
  $('btn-eid')?.addEventListener('click', toggleEidBar);
  $('btn-forget-eid')?.addEventListener('click', async () => {
    await disableNotifications();
    lsRemove('egg_v2_eid');
    lsRemove('eid');
    if ($('eid')) $('eid').value = '';
    nextPollAt = 0;
    lastState = null;
    lastPlan = null;
    if ($('backup-bar')) $('backup-bar').style.display = 'none';
    if ($('app')) $('app').innerHTML = '<div class="card">ה-EID נמחק מהמכשיר. הזן EID חדש כדי לטעון.</div>';
    $('eid')?.focus();
  });
  $('btn-push-secret')?.addEventListener('click', async () => {
    const v = ($('push-secret')?.value || '').trim();
    if (v) lsSet('egg_v2_push_secret', v); else lsRemove('egg_v2_push_secret');
    const btn = $('btn-push-secret');
    if (btn) { const t = btn.textContent; btn.textContent = v ? 'נשמר ✓' : 'נמחק ✓'; setTimeout(() => { btn.textContent = t; }, 1500); }
    // Re-sync with the new secret right away if notifications are on.
    if (getNotifEnabled() && lastPlan) syncBackgroundAlerts(lastPlan);
  });
  $('btn-ref')?.addEventListener('click', () => runLoad(false));
  $('btn-diag')?.addEventListener('click', async () => {
    const btn = $('btn-diag');
    const snap = buildDiagnosticsSnapshot(lastState, lastPlan);
    if (!snap) { if (btn) { const t = btn.textContent; btn.textContent = '!'; setTimeout(() => { btn.textContent = t; }, 1500); } return; }
    const txt = JSON.stringify(snap, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (__) {}
      document.body.removeChild(ta);
    }
    if (btn) { const t = btn.textContent; btn.textContent = '✓'; setTimeout(() => { btn.textContent = t; }, 1800); }
  });
  $('go').onclick = () => { hideEidBar(); runLoad(false); };
  $('eid').onkeydown = e => { if (e.key === 'Enter') { hideEidBar(); runLoad(false); } };
  const params = new URLSearchParams(location.search);
  const urlEid = params.get('eid');
  if (urlEid && typeof history !== 'undefined' && history.replaceState) {
    params.delete('eid');
    const cleanQ = params.toString();
    history.replaceState(null, '', location.pathname + (cleanQ ? '?' + cleanQ : '') + location.hash);
  }
  const saved = normalizeEid(urlEid || lsGet('egg_v2_eid') || lsGet('eid') || '');
  if (saved && isValidEid(saved)) {
    $('eid').value = saved;
    hideEidBar();
    runLoad(false);
  } else if (saved) {
    $('eid').value = saved;
  }
}
