// Life Playbooks: clean, structured plans for Study, Food, Gym, Duty & Sleep, and Life & Habits,
// wired to real live targets. Zero circular imports, zero clutter, 1 card per section.
import { S, h, DEFAULT_NORTH_STAR, today, addDays, active, dur, hm, touch, uid, showName, protein, kcal, water, floorDone, floorOn, sumOn } from '../core.js';
import { bar, ICON, haptic, toast, openSheet, closeSheet } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, commit, app } from '../act.js';
import { card, sec } from './kit.js';
import { studyWeek } from '../coach.js';
import { pgUrl, sleepHours } from '../pg27.js';
import { kcalGoal, sessions7, nextPlan } from '../body.js';
import { ideal, lightsOutFor, wakeFor } from '../ideal.js';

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

const plansOf = p => {
  S.settings.plans ||= {};
  return Array.isArray(S.settings.plans[p]) ? S.settings.plans[p] : [];
};

const statRow = (label, right, frac, cls = '') =>
  `<div><div class="pb-stat-h"><b>${label}</b><span class="num">${right}</span></div>${bar(Math.max(0, Math.min(1, frac || 0)), cls)}</div>`;

function liveCard(p, d) {
  if (p === 'study') {
    const sw = studyWeek(d), diff = Math.round(sw.done - sw.pace);
    const daily = Math.round(sw.goal / 7);
    const status = diff >= 0 ? `Ahead ${dur(diff)}` : `Behind ${dur(-diff)}`;
    const link = pgUrl();
    return `${card(
      `<div class="pb-stats">
        ${statRow('PG27 week', `${dur(sw.done)} / ${dur(sw.goal)}`, sw.goal ? sw.done / sw.goal : 0, diff >= 0 ? '' : 'warn')}
      </div>
      <div class="pb-meta">
        <span class="pb-badge gold">Bat weight ×3</span>
        <span class="pb-badge num">Daily ${dur(daily)}</span>
        <span class="pb-badge ${diff >= 0 ? 'teal' : ''}">${status}</span>
      </div>`,
      'pb-live-study'
    )}
    <div class="row-btns" style="margin:0 0 14px;display:flex;gap:8px">
      <button class="btn primary grow" data-act="pb-go" data-id="study">Open Study ${ICON.chev}</button>
      ${link ? `<a class="btn" href="${h(link)}">PG27 ↗</a>` : ''}
    </div>`;
  }
  if (p === 'food') {
    const pr = Math.round(protein(d)), pg = +S.settings.proteinGoal || 140;
    const kc = Math.round(kcal(d)), kg = kcalGoal() || 0;
    const wt = Math.round(water(d)), wg = +S.settings.waterGoal || 3000;
    return `${card(
      `<div class="pb-stats">
        ${statRow('Protein today', `${pr} / ${pg} g`, pg ? pr / pg : 0)}
        ${kg ? statRow('Calories', `${kc} / ${kg} kcal`, kc / kg, kc > kg ? 'warn' : '') : statRow('Calories', `${kc} kcal`, 0)}
        ${statRow('Water', `${(wt / 1000).toFixed(1)} / ${(wg / 1000).toFixed(1)} L`, wg ? wt / wg : 0)}
      </div>`,
      'pb-live-food'
    )}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="fuel">Log Fuel ${ICON.chev}</button>`;
  }
  if (p === 'gym') {
    const s7 = sessions7(d), goal = 4, np = nextPlan(d);
    const nextLbl = np?.name || np?.[1] || 'Ready when you are';
    return `${card(
      `<div class="pb-stats">
        ${statRow('Sessions (7 days)', `${s7} / ${goal}`, s7 / goal)}
      </div>
      <div class="pb-meta">
        <span class="pb-badge gold">Bat weight ×2</span>
        <span class="pb-badge teal">Next: ${h(nextLbl)}</span>
      </div>`,
      'pb-live-gym'
    )}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="gym">Open Gym ${ICON.chev}</button>`;
  }
  if (p === 'duty') {
    const I = ideal(), lo = I ? lightsOutFor(d, I) : null, wk = I ? wakeFor(addDays(d, 1), I) : null;
    const sl = sleepHours(d), slGoal = +S.settings.sleepGoal || 7.5;
    const winTxt = lo != null && wk != null ? `${hm(lo % 1440)} → ${hm(wk % 1440)}` : 'Not set yet';
    return `${card(
      `<div class="pb-stats">
        ${statRow('Last night sleep', sl ? `${sl.h.toFixed(1)} / ${slGoal} h` : `Waiting · goal ${slGoal} h`, sl ? sl.h / slGoal : 0, sl && sl.h < slGoal - 1 ? 'warn' : '')}
      </div>
      <div class="pb-meta">
        <span class="pb-badge teal">Everyday window: ${winTxt}</span>
      </div>`,
      'pb-live-duty'
    )}
    <button class="btn primary block" style="margin:0 0 14px" data-act="pb-go" data-id="ideal">Sleep & Ideal Day ${ICON.chev}</button>`;
  }
  // life
  const F = floorOn(d), fDn = F.filter(f => floorDone(d, f)).length;
  const H = active('habits');
  const caps = H.map(hb => `${showName(hb)} ${sumOn(d, hb.id)}/${hb.cap ?? '∞'}`).slice(0, 4);
  const ns = String(S.settings.northStar ?? DEFAULT_NORTH_STAR).trim();
  return `${card(
    `<div class="pb-stats">
      ${statRow('The Floor today', `${fDn} / ${F.length}`, F.length ? fDn / F.length : 0)}
    </div>
    ${caps.length ? `<div class="pb-meta">${caps.map(c => `<span class="pb-badge num">${h(c)}</span>`).join('')}</div>` : ''}
    ${ns ? `<p class="hint" style="margin:10px 0 0">“${h(ns)}”</p>` : ''}`,
    'pb-live-life'
  )}
  <button class="btn primary block" style="margin:0 0 14px" data-act="pb-floor">Customize Floor ${ICON.chev}</button>`;
}

function rulesCard(p) {
  const L = plansOf(p), hint = EMPTY_HINTS[p] || 'Add a rule or step.';
  const body = L.length
    ? L.map(it => `<button type="button" class="row" data-act="pb-edit" data-p="${p}" data-id="${h(it.id)}"><span class="grow"><div class="t">${h(it.t)}</div>${it.sub ? `<div class="s">${h(it.sub)}</div>` : ''}</span><span class="faint">${ICON.chev}</span></button>`).join('')
    : `<p class="pb-empty">${h(hint)}</p>`;
  return `${sec('Your Plan', 'pb-plan', `<button class="link" data-act="pb-add" data-p="${p}">+ Add rule / step</button>`)}
    <div class="card flush" data-key="pb-rules-${p}">${body}</div>`;
}

let E = null; // { p, id }
function editSheet() {
  if (!E) return '';
  const L = plansOf(E.p), it = E.id ? L.find(x => x.id === E.id) : null;
  const label = (PILLARS.find(x => x[0] === E.p) || [])[1] || 'Playbook';
  return `<div class="shead"><h3>${it ? 'Edit' : 'Add'} · ${label}</h3><button class="navbtn" data-act="sheet-close">Cancel</button></div>
    <label class="flbl">Title</label>
    <input class="in" id="pb-t" maxlength="100" value="${h(it?.t || '')}" placeholder="e.g. Morning Anki before ward" autofocus>
    <label class="flbl" style="margin-top:10px">Details (optional)</label>
    <textarea class="in" id="pb-sub" rows="3" maxlength="400" placeholder="Short, clear cues you want to follow…">${h(it?.sub || '')}</textarea>
    <button class="btn primary block" style="margin-top:14px" data-act="pb-save">${it ? 'Save' : 'Add to playbook'}</button>
    ${it ? `<button class="btn block tm-del" style="margin-top:8px" data-act="pb-del">Delete</button>` : ''}`;
}

ACT['pb-tab'] = el => { S.ui.pbTab = el.dataset.v; haptic(); app.render(); };
ACT['pb-go'] = el => { haptic(); push(el.dataset.id); };
ACT['pb-floor'] = () => { haptic(); import('./editor.js').then(m => m.openEditor('floor')); };
ACT['pb-add'] = el => { E = { p: el.dataset.p, id: null }; haptic(); openSheet(editSheet, { onClose: () => { E = null; } }); };
ACT['pb-edit'] = el => { E = { p: el.dataset.p, id: el.dataset.id }; haptic(); openSheet(editSheet, { onClose: () => { E = null; } }); };
ACT['pb-save'] = () => {
  if (!E) return;
  const t = (document.getElementById('pb-t')?.value || '').trim();
  const sub = (document.getElementById('pb-sub')?.value || '').trim();
  if (!t) { toast('Add a short title first'); return; }
  S.settings.plans ||= {};
  const L = (S.settings.plans[E.p] ||= []);
  if (E.id) {
    const it = L.find(x => x.id === E.id);
    if (it) { it.t = t; if (sub) it.sub = sub; else delete it.sub; }
  } else {
    L.push({ id: uid(), t, ...(sub ? { sub } : {}) });
  }
  touch('settings'); haptic(); closeSheet(); commit(); app.render();
};
ACT['pb-del'] = () => {
  if (!E || !E.id) return;
  const p = E.p, id = E.id, L = plansOf(p), i = L.findIndex(x => x.id === id);
  if (i < 0) return;
  const [gone] = L.splice(i, 1);
  touch('settings'); haptic(); closeSheet(); commit(); app.render();
  toast(`Removed · ${gone.t}`, () => { (S.settings.plans[p] ||= []).splice(i, 0, gone); touch('settings'); commit(); app.render(); });
};

SCREENS.playbooks = {
  title: () => 'Life Playbooks',
  render() {
    const d = today(), p = PILLARS.some(x => x[0] === S.ui.pbTab) ? S.ui.pbTab : 'study';
    const tabs = `<div class="chips scroll pb-tabs" data-key="pb-tabs">${PILLARS.map(([k, lbl]) => `<button type="button" class="chip${p === k ? ' on' : ''}" data-act="pb-tab" data-v="${k}">${lbl}</button>`).join('')}</div>`;
    return `${tabs}${liveCard(p, d)}${rulesCard(p)}`;
  },
};
