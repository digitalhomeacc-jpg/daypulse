// Unified Persistent Live Pill (across all 4 tabs) + Right-Thumb Quick '+' FAB & Sheet.
import { S, h, today, dur, hm, minOfDay, active, moment, showName, running, startMoment, vault, countOn, water, meals, protein, kcal, pricesOf, qty, lastLog } from './core.js';
import { openSheet, closeSheet, refreshSheet, sheetOpen, haptic, toast, ICON } from './ui.js';
import { ACT, app, commit } from './act.js';
import { current, canonTab, push } from './nav.js';
import { barHook, playBarState } from './player.js';
import { liveTask, taskBy, taskIcon, openAdd } from './tasks.js';
import { pgLive } from './pg27.js';
import { PG27_PATH } from './config.js';
import { kcalGoal } from './body.js';
import { openShield, shieldSnap, reopenShield, stopShield } from './views/flows.js';
import './cockpit.js'; // the pill's title/clock opens the Focus Cockpit (lp-cockpit)

const fmtMS = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtHMS = ms => { const s = Math.max(0, Math.floor(ms / 1000)), H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, X = s % 60; return `${H ? `${H}:` : ''}${String(M).padStart(H ? 2 : 1, '0')}:${String(X).padStart(2, '0')}`; };
const safeName = m => !m ? 'Timer' : m.vault && (!vault.open || S.settings.stealth) ? (m.alias || 'Private') : showName(m);

/* ---------- Persistent Floating Live Pill ---------- */
let pill = null, fab = null;

function liveState() {
  // 1. Active Urge Wave (minimized or completed in background)
  const sh = shieldSnap();
  if (sh && (sh.stage === 'breathe' || sh.stage === 'close')) {
    const left = sh.stage === 'close' ? 0 : Math.max(0, Math.ceil(90 - (Date.now() - sh.start) / 1000));
    return {
      key: `urge:${sh.stage}:${sh.on || ''}`,
      cls: 'is-urge',
      ic: '🌊',
      name: sh.n ? `Urge Wave · ${sh.n}` : 'Urge Wave',
      sub: sh.stage === 'close' || left <= 0 ? 'It passed' : null,
      clock: () => { const l = sh.stage === 'close' ? 0 : Math.max(0, Math.ceil(90 - (Date.now() - sh.start) / 1000)); return sh.stage === 'close' || l <= 0 ? 'Done' : `${fmtMS(l)} left`; },
      frac: () => sh.stage === 'close' ? 1 : Math.max(0, Math.min(1, (Date.now() - sh.start) / 90000)),
      openAct: 'lp-urge-open',
      btns: '<button class="btn sm primary" data-act="lp-urge-open">Open</button><button class="iconbtn sm lp-x" data-act="lp-urge-stop" aria-label="End Urge Wave">×</button>',
    };
  }
  // 2. Playing routine or mini-plan
  const pl = playBarState();
  if (pl) {
    const { P, x, s, goal, hasNext } = pl;
    return {
      key: `play:${P.id}:${P.i}:${P.p ? 1 : 0}:${hasNext ? 1 : 0}`,
      cls: 'is-play',
      ic: x.icon || '▶',
      name: x.n,
      sub: `${P.name} · ${P.i + 1}/${P.steps.length}`,
      clock: () => { const cur = playBarState(); if (!cur) return ''; return cur.P.p ? 'paused' : cur.s > cur.goal ? `+${fmtMS(cur.s - cur.goal)}` : `${fmtMS(cur.goal - cur.s)} left`; },
      frac: () => { const cur = playBarState(); return cur ? Math.min(1, cur.s / cur.goal) : 0; },
      openAct: 'lp-cockpit',
      openAttr: 'data-fallback="pl-open"',
      btns: `<button class="btn sm primary" data-act="pl-next">${hasNext ? 'Next' : 'Done'}</button>`,
    };
  }
  // 3. Running task (standalone timer)
  const lt = liveTask();
  if (lt) {
    const t = taskBy(lt.d, lt.key);
    const est = t?.est || 0;
    return {
      key: `task:${lt.key}:${est}`,
      cls: 'is-task',
      ic: t ? taskIcon(t) : '⏱',
      name: t ? t.name : 'Task running',
      sub: est ? `of ${dur(est)}` : 'Running',
      clock: () => `${fmtHMS(Date.now() - lt.a)}`,
      frac: () => est ? Math.min(1, (Date.now() - lt.a) / (est * 60000)) : 0,
      openAct: 'lp-cockpit',
      openAttr: `data-k="${h(lt.key)}" data-fallback="tk-focus"`,
      btns: '<button class="btn sm" data-act="tk-pause">Stop</button><button class="btn sm primary" data-act="tk-done">Done</button>',
    };
  }
  // 4. Running group / moment timer
  const r = running();
  if (r) {
    const m = moment(r.c);
    return {
      key: `mom:${r.id}:${r.c}`,
      cls: 'is-mom',
      ic: m?.icon || '⏱',
      name: safeName(m),
      sub: `since ${hm(minOfDay(r.a))}`,
      clock: () => fmtHMS(Date.now() - r.a),
      frac: () => 0,
      openAct: 'lp-open-tmr',
      btns: '<button class="btn sm" data-act="lp-stop">Stop</button>',
    };
  }
  // 5. Live PG27 study block
  const lv = pgLive();
  if (lv) {
    return {
      key: `pg:${lv.from}:${lv.label}`,
      cls: 'is-pg',
      ic: '📚',
      name: `PG27 · ${lv.label}`,
      sub: 'Studying live',
      clock: () => fmtHMS(Date.now() - lv.from),
      frac: () => 0,
      openAct: 'lp-cockpit',
      btns: `<a class="btn sm primary" href="${h(PG27_PATH)}">Open</a>`,
    };
  }
  return null;
}

export function paintChrome() {
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'live-pill pl-bar';
    pill.setAttribute('role', 'region');
    pill.setAttribute('aria-label', 'Active timer');
    document.body.append(pill);
  }
  if (!fab) {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'qa-fab';
    fab.dataset.act = 'qa-open';
    fab.setAttribute('aria-label', 'Quick add');
    fab.innerHTML = ICON.plus;
    document.body.append(fab);
  }
  const open = sheetOpen();
  const st = liveState();
  const pillOn = !!st && !open;
  document.documentElement.classList.toggle('has-play', !!st);
  pill.classList.toggle('on', pillOn);
  if (st) {
    if (pill._k !== st.key) {
      pill._k = st.key;
      const body = st.openLink
        ? `<a class="pl-bo" href="${h(st.openLink)}"><span class="lp-dot" aria-hidden="true"></span><span class="em">${h(st.ic)}</span><span class="grow"><b>${h(st.name)}</b><small>${st.sub ? `${h(st.sub)} · ` : ''}<span class="num" data-lp-t></span></small></span></a>`
        : `<button type="button" class="pl-bo" data-act="${st.openAct}"${st.openAttr ? ` ${st.openAttr}` : ''}><span class="lp-dot" aria-hidden="true"></span><span class="em">${h(st.ic)}</span><span class="grow"><b>${h(st.name)}</b><small>${st.sub ? `${h(st.sub)} · ` : ''}<span class="num" data-lp-t></span></small></span></button>`;
      pill.className = `live-pill pl-bar ${st.cls}${pillOn ? ' on' : ''}`;
      pill.innerHTML = `${body}<span class="lp-acts">${st.btns}</span>`;
    }
    const clk = pill.querySelector('[data-lp-t]'), tx = st.clock();
    if (clk && clk.textContent !== tx) clk.textContent = tx;
    pill.style.setProperty('--f', String(st.frac()));
  } else {
    pill._k = '';
  }

  const tab = canonTab(S.ui.tab);
  const fabOn = !open && !current() && (tab === 'today' || tab === 'flow');
  document.documentElement.classList.toggle('has-fab', fabOn);
  fab.classList.toggle('on', fabOn);
}

barHook.paint = paintChrome;
document.addEventListener('dp:live', paintChrome);
document.addEventListener('dp:sheet', paintChrome);
setInterval(() => { if (document.visibilityState === 'visible') paintChrome(); }, 1000);

/* ---------- Quick '+' Bottom Sheet ---------- */
function quickView() {
  const g = +S.settings.glass || 250;
  const tiles = [
    ['qa-water', '💧', `+${g} ml Water`, `${water(today())} ml today`],
    ['qa-meal', '🍛', 'Log Meal', `${Math.round(protein(today()))} of ${+S.settings.proteinGoal || 140} g`],
    ['qa-timer', '⏱', 'Start Timer', running() ? safeName(moment(running().c)) : 'Duty, Study, Gym…'],
    ['qa-todo', '🗒️', 'Add To-do', 'With time & group'],
    ['qa-habit', '🛡️', 'Log Habit', 'Counts & caps'],
    ['qa-urge', '🌊', '90s Urge Wave', 'Breathe & ride it out'],
  ];
  return `<div class="shead"><h3>Quick log</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
    <div class="qa-grid" data-key="qa-grid">${tiles.map(([a, ic, t, s]) => `<button type="button" class="qa-tile" data-act="${a}"><span class="em">${ic}</span><b>${h(t)}</b><small>${h(s)}</small></button>`).join('')}</div>`;
}
export function openQuickSheet() { haptic(); openSheet(quickView); }

function qaMealView() {
  const d = today(), kg = kcalGoal(), K = n => Math.round(n).toLocaleString('en-IN');
  const foods = active('foods'), combos = S.lists.combos || [];
  return `<h3>Log Meal</h3><p class="lead num">Today ${K(kcal(d))}${kg ? ` / ${K(kg)}` : ''} kcal · ${Math.round(protein(d))} of ${+S.settings.proteinGoal || 140} g protein</p>
    <div class="foods" data-key="qa-foods">${foods.map(f => `<button class="food" data-act="qa-food" data-id="${h(f.id)}"><span class="em">${h(f.icon || '🍽️')}</span><span><b>${h(f.name)}</b><small class="num">${Math.round(+f.p || 0)} g · ${K(+f.kcal || 0)} kcal</small></span></button>`).join('')}</div>
    ${combos.length ? `<div class="lbl">Combos</div><div class="foods" data-key="qa-cbs">${combos.map(c => `<button class="food cb" data-act="qa-combo" data-id="${h(c.id)}"><span class="em">${h(c.icon || '🍱')}</span><span><b>${h(c.name)}</b><small class="num">${c.items.length} items</small></span></button>`).join('')}</div>` : ''}
    <button class="btn block" style="margin-top:12px" data-act="bd-lib">🍛 Open food library</button>`;
}

function qaTimerView() {
  const r = running(), list = active('moments').filter(m => !m.vault && m.id !== 'screen' && !m.noTimer);
  return `<h3>Start Timer</h3><p class="lead">${r ? `${h(safeName(moment(r.c)))} is running now.` : 'Tap a group to start timing right away.'}</p>
    <div class="card flush" data-key="qa-tmrs">${list.map(m => {
      const on = r?.c === m.id;
      return `<button class="row${on ? ' on' : ''}" data-act="qa-tmr-go" data-id="${h(m.id)}"><span class="em">${h(m.icon || '⏱')}</span><span class="grow"><div class="t">${h(showName(m))}</div>${on ? `<div class="s num good-t">Running · <span data-since="${r.a}"></span></div>` : ''}</span><span class="btn sm${on ? '' : ' primary'}">${on ? 'Stop' : 'Start'}</span></button>`;
    }).join('')}</div>
    <button class="btn block" style="margin-top:12px" data-act="m-unplanned">📝 Log past time / unplanned</button>`;
}

function qaHabitView() {
  const d = today();
  return `<h3>Log Habit</h3><p class="lead">${S.settings.stealth ? 'Stealth on · neutral names' : 'Tap + to log'}</p>
    <div class="card flush" data-key="qa-hb">${active('habits').map(hb => {
      const n = countOn(d, hb.id), cap = +hb.cap || 0, isMin = hb.unit === 'min';
      const plus = pricesOf(hb).length > 1
        ? pricesOf(hb).map(pr => `<button class="plus sm" data-act="qa-hb-plus" data-id="${hb.id}" data-p="${pr}">₹${pr}</button>`).join('')
        : `<button class="plus sm" data-act="qa-hb-plus" data-id="${hb.id}" aria-label="${h(showName(hb))} +1">${ICON.plus}</button>`;
      return `<div class="wrow" data-key="qhb-${hb.id}" style="--c:${hb.color}"><div class="grow wmain"><span class="em">${h(hb.icon)}</span><span class="grow"><b>${h(showName(hb))}</b><small class="num ${n > cap ? 'bad-t' : ''}">${isMin ? dur(n) : qty(n)} / ${isMin ? dur(cap) : cap}</small></span></div>
        <span class="wbtns"><button class="minus sm" data-act="qa-hb-minus" data-id="${hb.id}" aria-label="${h(showName(hb))} −1">${ICON.minus}</button>${plus}</span></div>`;
    }).join('')}</div>`;
}

ACT['qa-open'] = () => openQuickSheet();
ACT['qa-water'] = () => { ACT.water?.(); closeSheet(); };
ACT['qa-meal'] = () => { haptic(); openSheet(qaMealView, { back: 'Quick add' }); };
ACT['qa-food'] = el => { ACT['h-food']?.(el); if (document.querySelector('[data-key="qa-foods"]')) refreshSheet(); };
ACT['qa-combo'] = el => { ACT['cb-log']?.(el); if (document.querySelector('[data-key="qa-cbs"]')) refreshSheet(); };
ACT['qa-timer'] = () => { haptic(); openSheet(qaTimerView, { back: 'Quick add' }); };
ACT['qa-tmr-go'] = el => {
  const id = el.dataset.id, r = running();
  if (r?.c === id) { ACT['m-stop']?.(); closeSheet(); return; }
  const m = moment(id); if (!m) return;
  const nr = startMoment(id); if (nr) nr.u = Date.now();
  haptic(1, 'start'); commit(); closeSheet(); toast(`${showName(m)} started`);
};
ACT['qa-todo'] = () => { haptic(); openAdd(today()); };
ACT['qa-habit'] = () => { haptic(); openSheet(qaHabitView, { back: 'Quick add' }); };
ACT['qa-hb-plus'] = el => { ACT['hb-plus']?.(el); if (document.querySelector('[data-key="qa-hb"]')) refreshSheet(); };
ACT['qa-hb-minus'] = el => { ACT['hb-minus']?.(el); if (document.querySelector('[data-key="qa-hb"]')) refreshSheet(); };
ACT['qa-urge'] = () => { haptic(); openShield(); };

ACT['lp-urge-open'] = () => { haptic(); reopenShield(); };
ACT['lp-urge-stop'] = () => { haptic(); stopShield(); };
ACT['lp-open-tmr'] = () => {
  const r = running(); if (!r) return;
  haptic();
  if (canonTab(S.ui.tab) === 'flow' && !current()) ACT['m-note']?.();
  else app.go('flow');
};
ACT['lp-stop'] = () => { ACT['m-stop']?.(); };
