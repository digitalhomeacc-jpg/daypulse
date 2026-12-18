// The Ritual deck: three cards on black, swiped sideways. Morning: how charged you are, your first
// move, your North Star, then "Start the Day". Evening: the day's grade on the live bat emblem, what
// you won, tomorrow's first thing, then "Lock & Rest". Counts and names come from the same places as
// the rest of the app and are filtered the same way: nothing private (the vault, private habit names)
// ever lands on a card.
import { S, h, today, addDays, day, peekDay, stampDay, dur, hm, nowMin, active, chk, plural, DEFAULT_NORTH_STAR } from './core.js';
import { haptic, toast, ICON } from './ui.js';
import { ACT, app, commit } from './act.js';
import { tasksOn, isDone, dayParts, timerOf } from './tasks.js';
import { energyBudget, dutySegs, pool } from './replan.js';
import { sleepHours, pgFlow } from './pg27.js';
import { ideal, wakeFor } from './ideal.js';
import { isPriv } from './ai.js';
import { goodBadMins } from './analysis.js';
import { playSfx } from './sfx.js';
import { VW, VH } from './batcanvas.js';
import { PG27_PATH } from './config.js';

let el = null, mode = 'morning', D = '', idx = 0;
const N = 3;
const safe = t => t && !isPriv(t.name) && !timerOf(t.it)?.vault;

/* ---------- morning ---------- */
function gauge(pct) {
  // A 240° arc: teal to gold as the battery fills.
  const r = 62, c = 2 * Math.PI * r, arc = c * 240 / 360, on = arc * Math.max(0, Math.min(1, pct / 100));
  return `<svg class="rt-g" viewBox="0 0 160 140" aria-hidden="true"><defs><linearGradient id="rtg" x1="0" x2="1"><stop offset="0" stop-color="#4cc9c0"/><stop offset="1" stop-color="#e5b84b"/></linearGradient></defs>
    <circle cx="80" cy="80" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${arc} ${c}" transform="rotate(150 80 80)"/>
    <circle cx="80" cy="80" r="${r}" fill="none" stroke="url(#rtg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${on} ${c}" transform="rotate(150 80 80)"/></svg>`;
}
function readiness() {
  const E = energyBudget(D), sl = sleepHours(D)?.h, segs = dutySegs(D), duty = segs.reduce((a, [x, y]) => a + (y - x), 0);
  const pgM = pgFlow(D).reduce((a, b) => a + Math.max(0, Math.round((+b.m || 0) - (+b.got || 0))), 0);
  return `<div class="rt-kick">Readiness & Energy</div>
    <div class="rt-gw">${gauge(E.pct)}<div class="rt-gv"><b class="num">${E.pct}<small>%</small></b><span>${h(E.label)}</span></div></div>
    <div class="rt-stats">
      <div><span>${ICON.moon || ''}Sleep</span><b class="num">${sl != null ? dur(Math.round(sl * 60)) : '–'}</b></div>
      <div><span>${ICON.clock}Duty</span><b class="num">${duty ? dur(duty) : 'Off'}</b>${segs.length ? `<small class="num">${segs.map(([a, b]) => `${hm(a % 1440)}–${hm(b % 1440)}`).join(', ')}</small>` : ''}</div>
      <div><span>${ICON.target}PG27</span><b class="num">${pgM ? dur(pgM) : '–'}</b><small>${pgM ? 'planned study' : 'no blocks yet'}</small></div>
    </div>
    <p class="rt-note">${E.why.length ? `${h(E.why.join(' · '))}. ` : ''}${h(dur(E.capMins))} of real work fits today${E.loadMins ? `; ${h(dur(E.loadMins))} is planned` : ''}.</p>`;
}
// Today's open things that a plan may touch (already free of the vault and private names), most
// important first, then by time.
const moves = () => pool(D).filter(x => !x.fixed && !x.run && !isPriv(x.name)).sort((a, b) => a.tier - b.tier || (a.at ?? 1e4) - (b.at ?? 1e4));
function firstMove() {
  const M = moves(), locked = peekDay(D)?.first, top = M.find(x => x.key === locked) || M[0];
  if (!top) return `<div class="rt-kick">First Move</div><h2 class="rt-h">Nothing waiting.</h2><p class="rt-note">No open to-do or PG27 block today. Add one from Today, or let the day breathe.</p>`;
  const on = locked === top.key;
  return `<div class="rt-kick">First Move</div>
    <div class="rt-fm${on ? ' on' : ''}"><span class="rt-fi">${h(top.icon || '•')}</span><b>${h(top.name)}</b><small class="num">${[top.at != null ? hm(top.at % 1440) : 'Any time', dur(top.len), top.pg ? 'PG27' : '', top.star ? '★ important' : ''].filter(Boolean).join(' · ')}</small>
      <button class="rt-lock${on ? ' on' : ''}" data-act="rt-lock" data-k="${h(top.key)}">${on ? `${ICON.check}Locked as first move` : `${ICON.lock}Lock First Move`}</button></div>
    ${M.length > 1 ? `<div class="rt-alt"><span>Or start with</span>${M.filter(x => x !== top).slice(0, 3).map(x => `<button class="rt-ch" data-act="rt-lock" data-k="${h(x.key)}">${h(x.name)}</button>`).join('')}</div>` : ''}`;
}
function north() {
  const ns = String(S.settings.northStar ?? DEFAULT_NORTH_STAR).trim() || DEFAULT_NORTH_STAR;
  return `<div class="rt-kick">North Star</div><blockquote class="rt-ns">${h(ns)}</blockquote><p class="rt-note">Read it once. Then go do the first thing.</p>`;
}

/* ---------- evening ---------- */
function grade() {
  const P = dayParts(D), dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1))), W = 260, H = Math.round(W * VH / VW);
  const [, fDn, fN] = P.parts.find(p => p[0] === 'The Floor') || [], [, pDn, pN] = P.parts.find(p => p[0] === 'PG27') || [];
  const g = P.pct >= 100 ? 'A+' : P.pct >= 85 ? 'A' : P.pct >= 70 ? 'B' : P.pct >= 50 ? 'C' : 'D';
  return `<div class="rt-kick">Day Grade</div>
    <canvas class="bat-cv rt-cv" data-w="${W}" data-h="${H}" data-pct="${P.pct}" width="${W * dpr}" height="${H * dpr}" aria-hidden="true"></canvas>
    <div class="rt-grade"><b class="num">${P.pct}<small>%</small></b><span class="rt-gl">${g}</span></div>
    <div class="rt-stats">
      <div><span>${ICON.check}Floor</span><b class="num">${fN ? `${fDn}/${fN}` : '–'}</b><small>${fN && fDn >= fN ? 'Won' : fN ? `${fN - fDn} open` : ''}</small></div>
      <div><span>${ICON.target}PG27</span><b class="num">${pN ? `${pDn}/${pN}` : '–'}</b><small>${pN ? 'done' : 'none today'}</small></div>
      <div><span>${ICON.grid || ICON.check}All</span><b class="num">${P.dn}/${P.all}</b><small>things</small></div>
    </div>`;
}
function wins() {
  const T = tasksOn(D).filter(t => ['plan', 'repeat', 'pg'].includes(t.kind) && isDone(D, t.key) && safe(t));
  const reps = active('reps'), rd = reps.filter(r => chk(D, `reps:${r.id}`)).length, gb = goodBadMins(D);
  const tot = gb.good + gb.bad, gp = tot ? Math.round(gb.good / tot * 100) : 0;
  return `<div class="rt-kick">Balance & Wins</div>
    <h2 class="rt-h">${T.length ? `${plural(T.length, 'thing')} done` : 'A quiet day'}</h2>
    ${T.length ? `<ul class="rt-wins">${T.slice(0, 5).map(t => `<li>${ICON.check}<span>${h(t.name)}</span></li>`).join('')}${T.length > 5 ? `<li class="faint">+${T.length - 5} more</li>` : ''}</ul>` : ''}
    <div class="rt-bal"><div class="rt-bt"><span>Good time <b class="num">${dur(gb.good)}</b></span><span>Time sinks <b class="num">${dur(gb.bad)}</b></span></div>
      <i class="rt-bb"><i style="width:${tot ? gp : 50}%"></i></i></div>
    ${reps.length ? `<p class="rt-note">${rd} of ${reps.length} personality reps today.</p>` : ''}`;
}
function lights() {
  const t = addDays(D, 1), w = ideal() ? wakeFor(t) : null;
  // Morning things only: a time before you wake (a 00:30 night routine) belongs to tomorrow night.
  const at = x => x.wake ? -1 : (([H, M]) => +H * 60 + +M)(String(x.at).split(':'));
  const T = tasksOn(t).filter(x => (x.kind === 'plan' || x.kind === 'repeat') && (x.wake || /^\d{1,2}:\d{2}$/.test(x.at || '')) && safe(x) && (x.wake || w == null || at(x) >= w - 30))
    .sort((a, b) => at(a) - at(b));
  const pg = pgFlow(t)[0];
  return `<div class="rt-kick">Lights Out</div>
    <div class="rt-wake"><span>Tomorrow you wake</span><b class="num">${w != null ? hm(w % 1440) : '–'}</b></div>
    <div class="rt-first">${T.length || pg ? `<span>First thing</span>${T.slice(0, 2).map(x => `<b>${h(x.name)}${x.at ? ` <small class="num">${h(x.at)}</small>` : ''}</b>`).join('')}${pg ? `<b>PG27 · ${h(pg.t || 'study block')} <small class="num">${h(pg.from)}</small></b>` : ''}`
      : '<span>Nothing planned for the morning yet.</span><button class="rt-ch" data-act="rt-tmr">Plan tomorrow</button>'}</div>
    <p class="rt-note">Phone down, lights low. The day is saved.</p>`;
}

/* ---------- the deck ---------- */
const CARDS = { morning: [readiness, firstMove, north], evening: [grade, wins, lights] };
const FINAL = { morning: 'Start the Day', evening: 'Lock & Rest' };
const cta = () => idx >= N - 1 ? FINAL[mode] : 'Next';
function html() {
  return `<div class="rt-top"><span class="rt-t">${mode === 'morning' ? 'Morning Ritual' : 'Evening Debrief'}</span>
      <div class="rt-dots" aria-hidden="true">${Array.from({ length: N }, (_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div>
      <button class="rt-x" data-act="rt-close" aria-label="Close">${ICON.x}</button></div>
    <div class="rt-deck">${CARDS[mode].map((f, i) => `<section class="rt-c" aria-label="Card ${i + 1} of ${N}">${f()}</section>`).join('')}</div>
    <div class="rt-cta"><button class="rt-next${idx >= N - 1 ? ' fin' : ''}" data-act="rt-next">${cta()}</button></div>`;
}
function sync() {
  if (!el) return;
  el.querySelectorAll('.rt-dots i').forEach((d, i) => d.classList.toggle('on', i === idx));
  const b = el.querySelector('.rt-next'); if (b) { b.textContent = cta(); b.classList.toggle('fin', idx >= N - 1); }
}
function paint() {
  if (!el) return;
  const dk = el.querySelector('.rt-deck'), x = dk ? dk.scrollLeft : 0;
  el.innerHTML = html();
  const nd = el.querySelector('.rt-deck'); nd.scrollLeft = x;
  nd.addEventListener('scroll', () => { const i = Math.round(nd.scrollLeft / Math.max(1, nd.clientWidth)); if (i !== idx) { idx = i; sync(); haptic('swipeDetent'); } }, { passive: true });
}
const onKey = e => { if (e.key === 'Escape') closeRitual(); };
export function openRitual(m = 'morning') {
  mode = m === 'evening' ? 'evening' : 'morning'; D = today(); idx = 0;
  if (!el) { el = document.createElement('div'); el.className = 'ritual'; el.setAttribute('role', 'dialog'); document.body.append(el); }
  el.setAttribute('aria-label', mode === 'morning' ? 'Morning Ritual' : 'Evening Debrief');
  el.innerHTML = ''; paint();
  document.documentElement.classList.add('rt-on');
  requestAnimationFrame(() => el?.classList.add('on'));
  addEventListener('keydown', onKey); haptic();
}
export function closeRitual() {
  if (!el) return; const x = el; el = null;
  removeEventListener('keydown', onKey);
  document.documentElement.classList.remove('rt-on');
  x.classList.remove('on'); setTimeout(() => x.remove(), 260);
  app.render();
}
ACT['rt-open'] = b => openRitual(b.dataset.m);
ACT['rt-close'] = () => closeRitual();
ACT['rt-next'] = () => {
  if (!el) return;
  if (idx < N - 1) { const dk = el.querySelector('.rt-deck'); idx++; sync(); dk.scrollTo({ left: idx * dk.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); haptic(); return; }
  const r = day(D);
  if (mode === 'morning') { r.amRitual = 1; playSfx('done'); haptic('done'); }
  else { r.pmRitual = 1; playSfx('bat100'); haptic('batFill'); }
  stampDay(D); commit();
  const m = mode; closeRitual();
  toast(m === 'morning' ? (peekDay(D)?.first ? 'Day started. First move is locked.' : 'Day started. Go.') : 'Locked. Rest well.');
};
ACT['rt-lock'] = b => {
  const r = day(D), k = b.dataset.k;
  if (r.first === k) delete r.first; else r.first = k;
  stampDay(D); commit(); haptic(); playSfx('tick'); paint();
};
ACT['rt-tmr'] = () => { closeRitual(); ACT['tk-new']?.({ dataset: { d: addDays(today(), 1) } }); };

// The one-line launcher under Today's hero: the morning ritual before noon, the evening debrief from
// 7:30 pm (to the end of the waking day), and after the morning one, your locked first move.
export function ritualPill(d) {
  if (d !== today()) return '';
  const r = peekDay(d), m = nowMin();
  if (m >= 4 * 60 && m < 12 * 60 && !r?.amRitual) return `<button class="rt-pill" data-key="rt-pill" data-act="rt-open" data-m="morning"><span class="rt-pi">${ICON.spark || ICON.sparkle}</span><b>Morning Ritual</b><span class="faint">· 30s</span><span class="rt-pc">${ICON.chev}</span></button>`;
  if (m >= 19 * 60 + 30 && !r?.pmRitual) return `<button class="rt-pill pm" data-key="rt-pill" data-act="rt-open" data-m="evening"><span class="rt-pi">${ICON.moon || ICON.clock}</span><b>Evening Debrief</b><span class="faint">· grade your day</span><span class="rt-pc">${ICON.chev}</span></button>`;
  if (m < 12 * 60 && r?.amRitual && r.first && !isDone(d, r.first)) {
    D = d; const x = moves().find(y => y.key === r.first);
    const inner = `<span class="rt-pi">${ICON.play}</span><b>First move</b><span class="rt-pn">${h(x.name)}</span><span class="rt-pc">${ICON.chev}</span>`;
    // A PG27 block starts in PG27; a to-do starts its own timer here.
    if (x) return x.key.startsWith('pg:') ? `<a class="rt-pill fm" data-key="rt-pill" href="${PG27_PATH}">${inner}</a>` : `<button class="rt-pill fm" data-key="rt-pill" data-act="tk-play" data-k="${h(x.key)}">${inner}</button>`;
  }
  return '';
}
