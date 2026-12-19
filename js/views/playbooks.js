// Life Playbooks: plans for Study, Food, Gym, Duty & Sleep and Life & Habits, with live maths on top
// and rules that know the day (duty, post-call, Sunday), the clock and your numbers. The maths and
// rule evaluation live in ../playbooks.js; this file is the screen, the editor and the taps.
import { S, h, DEFAULT_NORTH_STAR, today, dur, hm, touch, uid, showName, day, stampDay, addEvent, removeEvent } from '../core.js';
import { bar, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, INPUT, commit, app } from '../act.js';
import { card, sec } from './kit.js';
import { pgUrl } from '../pg27.js';
import { addTask } from '../tasks.js';
import { MODES, CONDS, ANCHORS, METRICS, PILLAR_METRICS, MODE_LABEL, pillarMath, planFor, plansOf, STARTERS, fmtMins, metricUnit, targets } from '../playbooks.js';
import { active } from '../core.js';

const PILLARS = [
  ['study', '📚 Study', 'Daily schedule, focus rules, revision rules'],
  ['food', '🍗 Food', 'Breakfast, lunch, pre/post-gym shake, dinner'],
  ['gym', '🏋️ Gym', 'Training rules & progression plan'],
  ['duty', '🩺 Duty & Sleep', 'Duty-day & post-call recovery protocol'],
  ['life', '🧭 Life & Habits', 'Daily non-negotiables & wind-down rules'],
];
const EMPTY_HINTS = {
  study: 'Add your daily schedule, focus blocks, or revision rules.',
  food: 'Add your meal slots: Breakfast, Lunch, Shake, Dinner.',
  gym: 'Add your split rules, progression targets, or warm-up cues.',
  duty: 'Add your duty-day and post-call sleep/recovery protocol.',
  life: 'Add your daily non-negotiables, social caps, or wind-down rules.',
};

const statRow = (label, right, frac, cls = '') =>
  `<div><div class="pb-stat-h"><b>${label}</b><span class="num">${right}</span></div>${bar(Math.max(0, Math.min(1, frac || 0)), cls)}</div>`;
const pill = (t, cls = '') => `<span class="pb-badge num ${cls}">${t}</span>`;
const clock = ms => hm(Math.round((ms - new Date(ms).setHours(0, 0, 0, 0)) / 6e4) % 1440);
const eq = t => `<div class="pb-eq num">${t}</div>`;
const sgn = n => (n > 0 ? '+' : '') + n;

/* ---------- the cockpit ---------- */
function cockpit(p, d, now) {
  const m = pillarMath(p, d, now), T = targets();
  const edit = p === 'life' ? '' : `<button type="button" class="pb-edit-t" data-act="pb-tg" data-p="${p}">Edit targets</button>`;
  const head = `<div class="pb-ch"><span class="pb-mode">${MODE_LABEL[m.mode]}</span>${pill(`Bed ${clock(m.fb.bedMs)} · ${fmtMins(m.fb.freeMinsLeft)} free`, 'teal')}${edit}</div>`;
  if (p === 'study') {
    const diff = m.done - m.pace, link = pgUrl();
    return `${card(`${head}<div class="pb-stats">${statRow('PG27 week', `${dur(m.done)} / ${dur(m.goal)}`, m.goal ? m.done / m.goal : 0, diff >= 0 ? '' : 'warn')}
      ${statRow('Today', `${fmtMins(m.studyToday)} / ${fmtMins(m.requiredToday)}`, m.requiredToday ? m.studyToday / m.requiredToday : 1, m.fits ? '' : 'warn')}</div>
      ${eq(`${fmtMins(m.remWeek)} left ÷ ${m.daysLeft} day${m.daysLeft > 1 ? 's' : ''} = <b>${fmtMins(m.rate)}</b>/day`)}
      ${eq(`Today: ${fmtMins(m.todayRem)} to go · ${fmtMins(m.fb.freeMinsLeft)} free before bed`)}
      <div class="pb-meta">${pill(m.fits ? '✓ Fits' : `⚠ ${m.feas}`, m.fits ? 'teal' : 'warn')}${pill(diff >= 0 ? `Ahead ${dur(Math.round(diff))}` : `Behind ${dur(Math.round(-diff))}`, diff >= 0 ? 'teal' : '')}${pill('Bat weight ×3', 'gold')}</div>`, 'pb-live-study')}
    <div class="pb-btns"><button class="btn primary grow" data-act="pb-go" data-id="study">Open Study ${ICON.chev}</button>${link ? `<a class="btn" href="${h(link)}">PG27 ↗</a>` : ''}</div>`;
  }
  if (p === 'food') {
    const a = m.audit;
    const aud = a.n ? `<div class="pb-audit" data-key="pb-audit"><div class="pb-stat-h"><b>Plan audit · ${a.n} meal${a.n > 1 ? 's' : ''}</b><span class="num">${a.p}g P${m.kcalGoal ? ` · ${a.kcal} kcal` : ''}</span></div>
      ${bar(m.proteinGoal ? a.p / m.proteinGoal : 0, a.dP < -10 ? 'warn' : '')}
      <div class="pb-meta">${pill(`Protein ${sgn(a.dP)}g vs goal`, Math.abs(a.dP) <= 10 ? 'teal' : 'warn')}${a.dK != null ? pill(`Calories ${sgn(a.dK)} vs goal`, Math.abs(a.dK) <= 150 ? 'teal' : 'warn') : ''}${pill(`${a.cb}g C · ${a.ft}g F`)}</div></div>` : '';
    return `${card(`${head}<div class="pb-stats">
        ${statRow('Protein today', `${m.pr} / ${m.proteinGoal} g`, m.proteinGoal ? m.pr / m.proteinGoal : 0)}
        ${m.kcalGoal ? statRow('Calories', `${m.kc} / ${m.kcalGoal} kcal`, m.kc / m.kcalGoal, m.kc > m.kcalGoal ? 'warn' : '') : statRow('Calories', `${m.kc} kcal`, 0)}
        ${statRow('Water', `${(m.wt / 1000).toFixed(1)} / ${(m.waterGoal / 1000).toFixed(1)} L`, m.waterGoal ? m.wt / m.waterGoal : 0)}</div>
      ${eq(`${m.remP}g left ÷ ${m.remMeals} meal${m.remMeals > 1 ? 's' : ''} = <b>${m.perMealP}g</b>${m.kcalGoal ? ` · ${m.perMealK} kcal` : ''} each`)}
      ${eq(`Water: ${m.remW} mL ÷ ${Math.max(1, Math.round(m.fb.hoursToBed))}h = <b>${m.waterPerHour} mL/h</b>`)}${aud}`, 'pb-live-food')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="fuel">Log Fuel ${ICON.chev}</button>`;
  }
  if (p === 'gym') {
    const c = m.cue;
    return `${card(`${head}<div class="pb-stats">${statRow('Sessions (7 days)', `${m.s7} / ${m.goal}`, m.goal ? m.s7 / m.goal : 0)}</div>
      ${eq(`${m.left} session${m.left === 1 ? '' : 's'} left · ${fmtMins(m.gymMins)} session ${m.fits ? 'fits' : `won't fit (biggest gap ${fmtMins(m.fb.largestGapMins)})`}`)}
      <div class="pb-mus" data-key="pb-mus">${m.sets.map(x => `<div class="pb-mu${x.under ? ' under' : ''}"><b class="num">${x.n}<small>/${m.per}</small></b><span>${h(x.m)}</span></div>`).join('')}</div>
      <div class="pb-meta">${m.planName ? pill(`Next: ${h(m.planName)}`, 'teal') : ''}${c ? pill(`${h(c.name)} ${c.kg != null ? `${c.kg} kg × ${c.reps}` : `${c.reps} reps`}${c.up ? ' ▲' : ''}`, c.up ? 'gold' : '') : ''}${pill(m.fits ? '✓ Fits before bed' : '⚠ No gap', m.fits ? 'teal' : 'warn')}${pill('Bat weight ×2', 'gold')}</div>`, 'pb-live-gym')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="gym">Open Gym ${ICON.chev}</button>`;
  }
  if (p === 'duty') {
    const live = (ms, f) => (ms ? clock(ms) : '—');
    return `${card(`${head}<div class="pb-stats">${statRow('Last night', m.last != null ? `${m.last.toFixed(1)} / ${m.goal} h` : `Waiting · goal ${m.goal} h`, m.last ? m.last / m.goal : 0, m.last && m.last < m.goal - 1 ? 'warn' : '')}</div>
      <div class="pb-grid3">
        <div class="pb-cell"><b class="num${m.debt > 3 ? ' warn' : ''}">${m.debt}h</b><span>7-night debt</span></div>
        <div class="pb-cell"><b class="num${m.projected != null && m.projected < m.goal - 0.5 ? ' warn' : ''}">${m.projected != null ? `${m.projected}h` : '—'}</b><span>tonight</span></div>
        <div class="pb-cell"><b class="num">${live(m.bedMs)}</b><span>lights out</span></div></div>
      ${eq(`${live(m.bedMs)} → ${live(m.wakeMs)} = ${m.projected != null ? `<b>${m.projected}h</b> in bed` : 'set a wake time'}`)}
      <div class="pb-meta">${pill(`☕ ${m.caff}`, m.caffOpen ? 'teal' : 'warn')}${pill(m.windMins > 0 ? `Wind-down in ${fmtMins(m.windMins)}` : `Wind-down since ${clock(m.windMs)}`, m.windMins > 0 ? '' : 'gold')}${m.vitals?.hrv ? pill(`HRV ${Math.round(m.vitals.hrv)}`) : ''}${m.vitals?.rhr ? pill(`RHR ${Math.round(m.vitals.rhr)}`) : ''}</div>`, 'pb-live-duty')}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="ideal">Sleep & Ideal Day ${ICON.chev}</button>`;
  }
  const ns = String(S.settings.northStar ?? DEFAULT_NORTH_STAR).trim(), t = m.tight, r = m.risk;
  const riskTxt = r ? (r.mins === 0 ? 'Inside your risk window now' : `Risk window in ${fmtMins(r.mins)}`) : '';
  return `${card(`${head}<div class="pb-stats">${statRow('The Floor today', `${m.floorDone} / ${m.floorN}`, m.floorN ? m.floorDone / m.floorN : 0)}${statRow('Bat score', `${m.bat}%`, m.bat / 100)}</div>
    <div class="pb-meta">${pill(`${m.floorLeft} Floor item${m.floorLeft === 1 ? '' : 's'} left`, m.floorLeft ? '' : 'teal')}${t ? pill(`${h(showName(t.hb))} ${t.used}/${t.cap} · ${Math.max(0, t.left)} left`, t.left <= 0 ? 'warn' : '') : ''}${riskTxt ? pill(`⏳ ${riskTxt}`, r.mins === 0 ? 'warn' : 'gold') : ''}</div>
    ${ns ? `<p class="hint" style="margin:10px 0 0">“${h(ns)}”</p>` : ''}`, 'pb-live-life')}
  <button class="btn primary block" style="margin:0 0 14px" data-act="pb-floor">Customize Floor ${ICON.chev}</button>`;
}

/* ---------- the rules ---------- */
const anchorText = r => {
  const o = +r.off || 0, off = o ? ` ${o > 0 ? '+' : '−'}${Math.abs(o)}m` : '';
  return { fixed: 'Fixed', wake: `Wake${off}`, bed: `Bedtime${off}`, duty_start: `Duty start${off}`, duty_end: `Duty end${off}`, free: 'Next free slot' }[r.anchor] || '';
};
function ruleRow(p, x, now) {
  const { rule: r, ev } = x, st = ev.status, hasM = !!(r.metric && r.metric !== 'none' && ev.progress != null);
  const when = [ev.resolvedMs != null ? clock(ev.resolvedMs) : '', anchorText(r), r.dur ? fmtMins(r.dur) : ''].filter(Boolean).join(' · ');
  const lead = hasM
    ? `<span class="pb-ring${ev.checked ? ' on' : ''}" style="--p:${Math.round(ev.progress * 100)}%" aria-label="${Math.round(ev.progress * 100)}%"></span>`
    : `<button type="button" class="pb-ck${ev.checked ? ' on' : ''}" data-act="pb-chk" data-p="${p}" data-id="${h(r.id)}" aria-label="${ev.checked ? 'Not done' : 'Done'}">${ev.checked ? '✓' : ''}</button>`;
  const acts = [];
  if (st !== 'done' && !(r.anchor === 'free' && ev.resolvedMs == null)) acts.push(`<button type="button" class="pb-pill" data-act="pb-flow" data-p="${p}" data-id="${h(r.id)}">+ Flow</button>`);
  if (p === 'food' && r.macros && !ev.checked) acts.push(`<button type="button" class="pb-pill on" data-act="pb-log" data-p="${p}" data-id="${h(r.id)}">Log</button>`);
  return `<div class="pb-r s-${st}" data-key="pb-r-${h(r.id)}">${lead}
    <button type="button" class="pb-main" data-act="pb-edit" data-p="${p}" data-id="${h(r.id)}"><span class="t">${h(r.t)}</span>
      ${when ? `<span class="pb-when num">${h(when)}</span>` : ''}${ev.badge ? `<span class="pb-bd ${st}">${h(ev.badge)}</span>` : ''}${r.sub ? `<span class="s">${h(r.sub)}</span>` : ''}</button>
    ${acts.length ? `<div class="pb-acts">${acts.join('')}</div>` : ''}</div>`;
}
function rulesCard(p, d, now) {
  const P = planFor(p, d, now), hint = EMPTY_HINTS[p] || 'Add a rule or step.';
  const addBtn = `<button class="link" data-act="pb-add" data-p="${p}">+ Add rule / step</button>`;
  let body;
  if (!P.total) body = `<p class="pb-empty">${h(hint)}</p><div class="pb-starter"><button type="button" class="btn sm" data-act="pb-starter" data-p="${p}">Load starter blueprint</button></div>`;
  else body = (P.active.length ? P.active.map(x => ruleRow(p, x, now)).join('') : '<p class="pb-empty">Nothing in this plan applies today.</p>')
    + (P.inactive.length ? `<details class="pb-inact"><summary>Inactive today · ${P.inactive.length} rule${P.inactive.length > 1 ? 's' : ''}</summary>${P.inactive.map(x => `<button type="button" class="row" data-act="pb-edit" data-p="${p}" data-id="${h(x.rule.id)}"><span class="grow"><div class="t">${h(x.rule.t)}</div><div class="s">${h([x.rule.mode && x.rule.mode !== 'all' ? MODES.find(m => m[0] === x.rule.mode)?.[1] : '', x.rule.cond && x.rule.cond !== 'always' ? CONDS.find(c => c[0] === x.rule.cond)?.[1] : ''].filter(Boolean).join(' · ') || 'Not today')}</div></span><span class="faint">${ICON.chev}</span></button>`).join('')}</details>` : '');
  return `${sec('Your Plan', 'pb-plan', addBtn)}<div class="card flush pb-rules" data-key="pb-rules-${p}">${body}</div>`;
}

/* ---------- the rule editor ---------- */
let E = null; // { p, id, mode, op }
const val = id => document.getElementById(id)?.value ?? '';
const num = id => { const v = parseFloat(val(id)); return Number.isFinite(v) ? v : null; };
const chips = (act, cur, list) => `<div class="chips flat">${list.map(([k, l]) => `<button type="button" class="chip${cur === k ? ' on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
const macVal = (r, k) => r?.macros?.[k] ?? '';
function macroTotal() { const g = id => parseFloat(val(id)) || 0; return `${g('pb-mp')}g P · ${g('pb-mk')} kcal · ${g('pb-mc')}g C · ${g('pb-mf')}g F · ${g('pb-mw')} mL`; }
function editSheet() {
  if (!E) return '';
  const L = plansOf(E.p), i = E.id ? L.findIndex(x => x.id === E.id) : -1, it = i >= 0 ? L[i] : null;
  const label = (PILLARS.find(x => x[0] === E.p) || [])[1] || 'Playbook';
  const mets = [['none', 'No live tracking'], ...PILLAR_METRICS[E.p].map(k => [k, METRICS[k][0]]), ...(E.p === 'life' ? active('habits').filter(hb => !hb.vault).map(hb => [`habit:${hb.id}`, `${showName(hb)} today`]) : [])];
  const curMetric = it?.metric || 'none', anchor = it?.anchor || 'any';
  const sect = (t, inner, open = false) => `<details class="pb-sx"${open ? ' open' : ''}><summary>${t}</summary>${inner}</details>`;
  return `<div class="shead"><h3>${it ? 'Edit' : 'Add'} · ${label}</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    ${sect('Core', `<label class="flbl">Title</label><input class="in" id="pb-t" maxlength="100" value="${h(it?.t || '')}" placeholder="e.g. Morning Anki before ward">
      <label class="flbl" style="margin-top:10px">Details (optional)</label><textarea class="in" id="pb-sub" rows="3" maxlength="400" placeholder="Short, clear cues you want to follow…">${h(it?.sub || '')}</textarea>`, true)}
    ${sect('When & context', `<label class="flbl">Day type</label>${chips('pb-mode', E.mode, MODES)}
      <label class="flbl" style="margin-top:10px">Only when</label><select class="in" id="pb-cond">${CONDS.map(([k, l]) => `<option value="${k}"${(it?.cond || 'always') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}
    ${sect('Time & flow', `<label class="flbl">Anchor</label><select class="in" id="pb-anchor">${ANCHORS.map(([k, l]) => `<option value="${k}"${anchor === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="pb-g3"><label class="field"><span>Time (fixed)</span><input class="in" type="time" id="pb-at" value="${h(it?.at || '')}"></label>
      <label class="field"><span>Offset (min)</span><input class="in" type="number" inputmode="numeric" step="5" id="pb-off" value="${it?.off ?? ''}" placeholder="−60 / +30"></label>
      <label class="field"><span>Duration (min)</span><input class="in" type="number" inputmode="numeric" min="0" id="pb-dur" value="${it?.dur ?? ''}"></label></div>`, !!(it && (it.anchor || it.dur)))}
    ${sect('Math & live tracking', `<label class="flbl">Track</label><select class="in" id="pb-metric">${mets.map(([k, l]) => `<option value="${h(k)}"${curMetric === k ? ' selected' : ''}>${h(l)}</option>`).join('')}</select>
      <div class="pb-g3"><label class="field"><span>Target</span><input class="in" type="number" inputmode="decimal" id="pb-target" value="${it?.target ?? ''}"></label>
      <div class="field"><span>Goal is</span>${chips('pb-op', E.op, [['>=', '≥ at least'], ['<=', '≤ at most']])}</div></div>
      ${E.p === 'food' ? `<label class="flbl" style="margin-top:10px">Meal blueprint</label><div class="pb-g3 pb-g5">
        ${[['pb-mp', 'Protein g', 'p'], ['pb-mk', 'Kcal', 'kcal'], ['pb-mc', 'Carbs g', 'cb'], ['pb-mf', 'Fat g', 'ft'], ['pb-mw', 'Water mL', 'water']].map(([id, l, k]) => `<label class="field"><span>${l}</span><input class="in" type="number" inputmode="decimal" id="${id}" data-in="pb-mac" value="${macVal(it, k)}"></label>`).join('')}</div>
        <p class="hint num" id="pb-mtot" style="margin:6px 0 0">${it?.macros ? `${it.macros.p || 0}g P · ${it.macros.kcal || 0} kcal · ${it.macros.cb || 0}g C · ${it.macros.ft || 0}g F · ${it.macros.water || 0} mL` : 'Totals show here'}</p>` : ''}`, !!(it && (it.metric || it.macros)) || E.p === 'food')}
    ${sect('Order & actions', `<div class="pb-g3"><button type="button" class="btn sm" data-act="pb-mv" data-d="-1"${i <= 0 ? ' disabled' : ''}>↑ Up</button><button type="button" class="btn sm" data-act="pb-mv" data-d="1"${i < 0 || i >= L.length - 1 ? ' disabled' : ''}>↓ Down</button><button type="button" class="btn sm" data-act="pb-dup"${it ? '' : ' disabled'}>Duplicate</button></div>`)}
    <button class="btn primary block" style="margin-top:14px" data-act="pb-save">${it ? 'Save' : 'Add to playbook'}</button>
    ${it ? `<button class="btn block tm-del" style="margin-top:8px" data-act="pb-del">Delete</button>` : ''}`;
}
// What's typed in the sheet, as a rule. Only what differs from the default is written, so old { id, t, sub } rules stay as they were.
function readRule(base = {}) {
  const t = val('pb-t').trim(); if (!t) return null;
  const r = { ...base, id: base.id || uid(), t }, sub = val('pb-sub').trim();
  const set = (k, v, def) => { if (v == null || v === '' || v === def) delete r[k]; else r[k] = v; };
  if (sub) r.sub = sub; else delete r.sub;
  set('mode', E.mode, 'all'); set('cond', val('pb-cond'), 'always'); set('anchor', val('pb-anchor'), 'any');
  set('at', r.anchor === 'fixed' ? val('pb-at') : '', ''); set('off', r.anchor && !['fixed', 'free'].includes(r.anchor) ? num('pb-off') : null, 0);
  const dr = num('pb-dur'); set('dur', dr > 0 ? Math.round(dr) : null);
  const mt = val('pb-metric'), tg = num('pb-target');
  if (mt && mt !== 'none' && tg > 0) { r.metric = mt; r.target = tg; set('op', E.op, '>='); } else { delete r.metric; delete r.target; delete r.op; }
  if (E.p === 'food') {
    const g = id => num(id) || 0, m = { p: g('pb-mp'), kcal: g('pb-mk'), cb: g('pb-mc'), ft: g('pb-mf'), water: g('pb-mw') };
    if (Object.values(m).some(v => v > 0)) r.macros = m; else delete r.macros;
  }
  return r;
}
const open = (p, id) => { const it = id ? plansOf(p).find(x => x.id === id) : null; E = { p, id, mode: it?.mode || 'all', op: it?.op || '>=' }; haptic(); openSheet(editSheet, { onClose: () => { E = null; } }); };
const saved = () => { touch('settings'); commit(); app.render(); };
const list = p => (S.settings.plans ||= {})[p] = plansOf(p).slice();
ACT['pb-mode'] = el => { if (!E) return; E.mode = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); haptic(); };
ACT['pb-op'] = el => { if (!E) return; E.op = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); haptic(); };
INPUT['pb-mac'] = () => { const e = document.getElementById('pb-mtot'); if (e) e.textContent = macroTotal(); };
ACT['pb-tab'] = el => { S.ui.pbTab = el.dataset.v; haptic(); app.render(); };
ACT['pb-go'] = el => { haptic(); push(el.dataset.id); };
ACT['pb-floor'] = () => { haptic(); import('./editor.js').then(m => m.openEditor('floor')); };
ACT['pb-add'] = el => open(el.dataset.p, null);
ACT['pb-edit'] = el => open(el.dataset.p, el.dataset.id);
ACT['pb-save'] = () => {
  if (!E) return;
  const L = list(E.p), i = E.id ? L.findIndex(x => x.id === E.id) : -1, r = readRule(i >= 0 ? L[i] : {});
  if (!r) { toast('Add a short title first'); return; }
  if (i >= 0) L[i] = r; else L.push(r);
  haptic(); closeSheet(); saved();
};
ACT['pb-del'] = () => {
  if (!E || !E.id) return;
  const p = E.p, id = E.id, L = list(p), i = L.findIndex(x => x.id === id);
  if (i < 0) return;
  const [gone] = L.splice(i, 1);
  haptic(); closeSheet(); saved();
  toast(`Removed · ${gone.t}`, () => { list(p).splice(i, 0, gone); saved(); });
};
// Move and duplicate act on the saved rule (typed changes are saved first).
function keepEdits() { if (!E?.id) return null; const L = list(E.p), i = L.findIndex(x => x.id === E.id); if (i < 0) return null; const r = readRule(L[i]); if (r) L[i] = r; return { L, i }; }
ACT['pb-mv'] = el => {
  const k = keepEdits(); if (!k) return; const j = k.i + +el.dataset.d; if (j < 0 || j >= k.L.length) return;
  [k.L[k.i], k.L[j]] = [k.L[j], k.L[k.i]]; touch('settings'); haptic(); commit(); refreshSheet(); app.render();
};
ACT['pb-dup'] = () => {
  const k = keepEdits(); if (!k) return; const c = { ...k.L[k.i], id: uid(), t: `${k.L[k.i].t} (copy)` };
  k.L.splice(k.i + 1, 0, c); E.id = c.id; touch('settings'); haptic(); commit(); refreshSheet(); app.render(); toast('Duplicated');
};
ACT['pb-starter'] = el => {
  const p = el.dataset.p, L = list(p); if (L.length) return;
  for (const x of STARTERS[p] || []) L.push({ id: uid(), ...x });
  haptic(); saved(); toast('Starter blueprint loaded. Tap any rule to change it.', () => { S.settings.plans[p] = []; saved(); });
};
ACT['pb-chk'] = el => {
  const d = today(), k = `pb:${el.dataset.id}`, r = day(d);
  if (r.c[k]) delete r.c[k]; else r.c[k] = 1;
  stampDay(d); haptic(); commit(); app.render();
};
const hmOf = ms => { const m = Math.round((ms - new Date(ms).setHours(0, 0, 0, 0)) / 6e4); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
ACT['pb-flow'] = el => {
  const d = today(), r = plansOf(el.dataset.p).find(x => x.id === el.dataset.id); if (!r) return;
  const x = planFor(el.dataset.p, d).active.find(y => y.rule.id === r.id), ms = x?.ev.resolvedMs ?? x?.ev.fb.freeWindows[0]?.ms ?? null;
  const t = addTask(d, r.t, r.dur || 30, null, { ...(ms != null ? { at: hmOf(Math.max(ms, Date.now())) } : {}), ...(r.sub ? { note: r.sub } : {}) });
  haptic(); commit(); app.render();
  toast(`Added to Flow${t.at ? ` · ${hm(+t.at.slice(0, 2) * 60 + +t.at.slice(3))}` : ''}`, () => { const R = day(d); R.tasks = (R.tasks || []).filter(y => y.id !== t.id); stampDay(d); commit(); app.render(); });
};
ACT['pb-log'] = el => {
  const d = today(), r = plansOf(el.dataset.p).find(x => x.id === el.dataset.id); if (!r?.macros) return;
  const m = r.macros, ids = [], n = Date.now();
  const e = addEvent('meal', 1, { f: 'pb', name: r.t, p: +m.p || 0, kcal: +m.kcal || 0, cb: +m.cb || 0, ft: +m.ft || 0, meal: (+m.p || 0) >= 20, at: n });
  if (e) ids.push(e.id);
  if (+m.water > 0) { const w = addEvent('water', Math.round(+m.water), { at: n + 1 }); if (w) ids.push(w.id); }
  const R = day(d); R.c[`pb:${r.id}`] = 1; stampDay(d); haptic(2); commit(); app.render();
  toast(`Logged · ${r.t}`, () => { ids.forEach(removeEvent); const Q = day(d); delete Q.c[`pb:${r.id}`]; stampDay(d); commit(); app.render(); });
};

/* ---------- targets ---------- */
const TG = {
  study: [['studyWeek', 'Weekly study goal (hours)', 1, 14]],
  food: [['proteinGoal', 'Protein goal (g)', 5, 140], ['kcalGoal', 'Calorie goal (kcal)', 50, ''], ['waterGoal', 'Water goal (mL)', 250, 3000]],
  gym: [['gymGoal', 'Sessions per week', 1, 4], ['muscleSetGoal', 'Sets per muscle per week', 1, 10], ['gymMins', 'Typical session (min)', 5, 60]],
  duty: [['sleepGoal', 'Sleep goal (hours)', 0.25, 7.5], ['caffHours', 'Caffeine cutoff (hours before bed)', 1, 8], ['windDownMins', 'Wind-down (min before bed)', 5, 45]],
};
let TP = null;
function tgSheet() {
  if (!TP) return '';
  const T = targets();
  return `<div class="shead"><h3>Targets · ${(PILLARS.find(x => x[0] === TP) || [])[1] || ''}</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    ${(TG[TP] || []).map(([k, l, st, def]) => `<label class="field"><span>${l}</span><input class="in" type="number" inputmode="decimal" step="${st}" min="0" id="pbt-${k}" value="${h(String(k === 'kcalGoal' ? (+S.settings.kcalGoal || T.kcalGoal || '') : T[k] ?? def))}"></label>`).join('')}
    <button class="btn primary block" style="margin-top:14px" data-act="pb-tg-save">Save targets</button>`;
}
ACT['pb-tg'] = el => { TP = el.dataset.p; haptic(); openSheet(tgSheet, { onClose: () => { TP = null; } }); };
ACT['pb-tg-save'] = () => {
  if (!TP) return;
  for (const [k] of TG[TP] || []) { const v = parseFloat(document.getElementById(`pbt-${k}`)?.value); if (Number.isFinite(v) && v > 0) S.settings[k] = v; }
  haptic(); closeSheet(); saved(); toast('Targets saved');
};

SCREENS.playbooks = {
  title: () => 'Life Playbooks',
  render() {
    const d = today(), now = Date.now(), p = PILLARS.some(x => x[0] === S.ui.pbTab) ? S.ui.pbTab : 'study';
    const tabs = `<div class="chips scroll pb-tabs" data-key="pb-tabs">${PILLARS.map(([k, lbl]) => `<button type="button" class="chip${p === k ? ' on' : ''}" data-act="pb-tab" data-v="${k}">${lbl}</button>`).join('')}</div>`;
    return `${tabs}${cockpit(p, d, now)}${rulesCard(p, d, now)}`;
  },
};
