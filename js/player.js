// The player: a routine, or the next few things on today's plan, one step at a time.
// • Start a routine (brush → shower → skincare): its timer runs, each step counts down its minutes,
//   Next ticks that step (and its Floor item) and starts the next one. The last Next ticks the routine.
// • Start the run: today's next open tasks back to back (first-thing ones, then by time). Each one's
//   own timer runs while it's the step; Next ticks it (and its Floor twin) and starts the next.
// • Starting marks the schedule: a step with a time is on time (within 10 min) or late by how much.
// • Closing the player keeps it running: a bar above the tabs shows the step, time left and Next.
// Kept on the day (day.play), so it survives closing the app; synced like the rest of the day.
import { slot, S, h, today, addDays, dur, peekDay, day, stampDay, active, minOfDay, minIn, hm, uid, touch, floorDone, nowMin } from './core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, CHECK, sheetOpen } from './ui.js';
import { ACT, commit, later } from './act.js';
import { tasksOn, taskBy, isDone, setDone, startTask, stopTask, liveTask, taskIcon, autoOf, repeats, stepsOf, guessMin, floorTwin, usualOf, timerOf, sharedStep, floorOwner, runner } from './tasks.js';
import { confetti } from './motion.js';
import { ding } from './audio.js';

const R = 92, C = 2 * Math.PI * R;
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const clock = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), x = s % 60; return `${m}:${String(x).padStart(2, '0')}`; };
const NOAUTO = ['steps', 'protein', 'water', 'sleep', 'duty', 'study', 'gym'];
const atOf = (d, t) => { const v = peekDay(d)?.c?.[`l:${t.key}`] || t.at; return v ? slot(hhmm(v)) : null; };
const minOf = (d, t) => +t.est || usualOf(t.key, d) || guessMin(t.name);

/* ---------- what to play ---------- */
const isRoutine = t => t?.kind === 'repeat' && (t.it.steps?.length || t.it.items?.length);
// A routine's steps, each tied to it (g); done ones stay in the list, already ticked.
function routineSteps(d, t) {
  return stepsOf(t.it, d).map(s => ({ n: s.n, icon: s.icon, min: s.min, f: s.f, g: t.key, gn: t.name }));
}
// Today's open things that can be played: planned tasks and repeats you do (not ones that tick
// themselves from PG27, the Watch or your meals), not skipped.
function openTasks(d) {
  const r = peekDay(d);
  return tasksOn(d).filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !r?.c?.[`x:${t.key}`] && !isDone(d, t.key) && !NOAUTO.includes(autoOf(t.it)?.k) && !timerOf(t.it)?.vault);
}
// The run from now: first-thing ones, then timed ones while each starts within 45 min of the last
// one ending (a long gap ends the run). fromKey puts that task first.
export function chainFrom(d = today(), fromKey = null) {
  const L = openTasks(d), M = nowMin();
  const wake = new Date().getHours() < 14 ? L.filter(t => t.wake && atOf(d, t) == null) : [];
  const timed = L.filter(t => atOf(d, t) != null).sort((a, b) => atOf(d, a) - atOf(d, b));
  let seq = [...wake], end = seq.length ? M + seq.reduce((a, t) => a + minOf(d, t), 0) : null;
  for (const t of timed) {
    const a = atOf(d, t), len = minOf(d, t);
    if (a + len < M - 90) continue; // long gone: not part of now
    if (end == null) { if (a > M + 60) break; seq.push(t); end = Math.max(M, a) + len; continue; }
    if (a > end + 45) break;
    seq.push(t); end = Math.max(end, a) + len;
  }
  if (fromKey) {
    const i = seq.findIndex(t => t.key === fromKey);
    if (i > 0) seq = seq.slice(i);
    else if (i < 0) {
      // Its own mini plan: it, then what follows it closely (each within 45 min of the last ending).
      const t = taskBy(d, fromKey); if (!t) return seq.slice(0, 8);
      seq = [t]; let e = Math.max(M, atOf(d, t) ?? M) + minOf(d, t);
      for (const x of timed) { if (x.key === t.key) continue; const a = atOf(d, x); if (a < (atOf(d, t) ?? M)) continue; if (a > e + 45) break; seq.push(x); e = Math.max(e, a) + minOf(d, x); }
    }
  }
  return seq.slice(0, 8);
}
const stepsFor = (d, tasks) => tasks.flatMap(t => isRoutine(t) ? routineSteps(d, t) : [{ n: t.name, icon: (t.kind === 'plan' && !t.it.icon && floorTwin(t.name)?.icon) || taskIcon(t), min: minOf(d, t), k: t.key }]);

/* ---------- state ---------- */
// day.play: { id, name, icon, src ('r:…' | 'run'), steps, i, a (this step's start), e (seconds
// banked before a pause), p (paused), t0, log: { [i]: { s, st: 'done' | 'skip' } } }
// The day it's kept on: a routine started before midnight carries on after it, on its own day.
export const playDay = () => { for (const d of [today(), addDays(today(), -1)]) if (peekDay(d)?.play?.steps?.length) return d; return today(); };
export const playing = () => { const P = peekDay(playDay())?.play; return P?.steps?.length ? P : null; };
const keyOf = x => x?.g || x?.k || null; // the task whose timer runs during this step
// A plain step ("Drink water") is done when Next was tapped on it (x.ok).
const floorOk = (d, id) => !!active('floor').find(f => f.id === id && floorDone(d, f));
// A routine's step is done when it was ticked in that routine (rs:<routine>:<step>) or the routine is
// done. A Floor item two routines share (Brush in the morning and at night) needs its own tick in
// each, so last night's brush never fills this morning's routine; one only this routine holds also
// counts when it was ticked straight on the Floor.
export const stepKey = x => `rs:${x.g}:${x.f || x.n}`;
const stepDone = (d, x) => {
  if (x.g) { if (peekDay(d)?.c?.[stepKey(x)] || isDone(d, x.g)) return true; return x.f ? floorOk(d, x.f) && floorOwner(d, x.f) === x.g : !!x.ok; }
  return x.f ? floorOk(d, x.f) : x.k ? isDone(d, x.k) : !!x.ok;
};
// For the Floor card's routine chips: the same answer the widgets and the player give.
export const routineStepDone = (d, t, s) => stepDone(d, { g: t.key, f: s.f || null, n: s.n });
ACT['rt-step'] = el => {
  const d = today(), t = taskBy(d, el.dataset.k); if (!t) return;
  const x = { g: t.key, f: el.dataset.f || null, n: el.dataset.n || '' }, r = day(d), k = stepKey(x), was = stepDone(d, x);
  if (was) { delete r.c[k]; if (x.f && floorOk(d, x.f) && floorOwner(d, x.f) === x.g) setDone(d, `f:${x.f}`, false); if (isDone(d, t.key)) setDone(d, t.key, false); }
  else { r.c[k] = Date.now(); if (x.f && !floorOk(d, x.f)) setDone(d, `f:${x.f}`, true); }
  stampDay(d); haptic(); commit();
};
// The step playing now, for the widget: routine, step, n of N, and when the step's minutes run out.
export function playSnap() {
  const P = playing(), x = P?.steps?.[P.i]; if (!x) return null;
  return { d: today(), n: P.name, i: P.icon || '▶', s: x.n || '', si: x.icon || '', k: P.i + 1, of: P.steps.length, p: P.p ? 1 : 0, e: Math.round(P.e || 0), a: Math.round((P.a || Date.now()) - (P.e || 0) * 1000), end: P.p ? null : Math.round(P.a + ((+x.min || 0) * 60 - (P.e || 0)) * 1000) };
}
const secsOf = P => (P.e || 0) + (P.p ? 0 : Math.max(0, (Date.now() - P.a) / 1000));
// Starting a task that has a time marks its block: on time (within 10 min) or late by how much.
export function markStart(d, key) {
  const t = taskBy(d, key); if (!t) return; const at = atOf(d, t); if (at == null) return;
  const r = day(d); if (r.c[`v:${key}`]) return;
  const L = Math.round(slot(minIn(d, Date.now())) - at);
  if (L > 10) { r.c[`v:${key}`] = 'late'; r.c[`vm:${key}`] = L; }
  else if (L >= -10) { r.c[`v:${key}`] = 'ok'; delete r.c[`vm:${key}`]; }
  else { r.c[`v:${key}`] = 'done'; delete r.c[`vm:${key}`]; }
}
// The step's task timer: the routine's (one for all its steps) or the task's own.
function runStep(d, P) {
  const x = P.steps[P.i], k = keyOf(x); if (!k) return;
  const lt = liveTask(); if (lt?.key === k && lt.d === d) return;
  startTask(k); markStart(d, k);
}
function begin(d, P) {
  const lt = liveTask(); if (lt && lt.d === d && !P.steps.some(x => keyOf(x) === lt.key)) stopTask(false);
  P.i = P.steps.findIndex(x => !stepDone(d, x)); if (P.i < 0) { toast('All of it is done already'); return false; }
  P.a = Date.now(); P.e = 0; P.t0 = Date.now(); P.log = {}; delete P.p;
  day(d).play = P; runStep(d, P); stampDay(d); return true;
}
// For the widgets: today's routines (steps, minutes, what's ticked), never a private one.
export function widgetRoutines(d = today()) {
  const r = peekDay(d), M = nowMin();
  return tasksOn(d).filter(t => isRoutine(t) && !timerOf(t.it)?.vault).map(t => {
    const st = routineSteps(d, t), at = atOf(d, t);
    const ms = r?.c?.[`v:${t.key}`] === 'miss' && at != null && M >= at ? 1 : 0;
    return { k: t.key, n: t.name, i: t.it.icon || '🔁', at, ok: isDone(d, t.key) ? 1 : 0, ...(ms ? { ms: 1 } : {}), s: st.map(x => ({ n: x.n, i: x.icon || '•', m: Math.round(+x.min || 0), ok: stepDone(d, x) ? 1 : 0 })) };
  });
}
// The one playing: each step with how it went, the current one, and when it started.
export function widgetPlay() {
  const P = playing(), d = playDay(); if (!P) return null;
  return { src: P.src, n: P.name, i: P.icon || '▶', cur: P.i, a: P.a || Date.now(), e: Math.round(P.e || 0), p: P.p ? 1 : 0,
    s: P.steps.map((x, j) => ({ n: x.n, i: x.icon || '•', m: Math.round(+x.min || 0), ...(x.k ? { k: x.k } : {}), st: P.log?.[j]?.st || (j !== P.i && stepDone(d, x) ? 'done' : '') })) };
}
// A widget tap starts it without opening the player over whatever is on screen.
export function startRoutine(key, quiet = false) {
  const d = today(), t = taskBy(d, key); if (!isRoutine(t)) return;
  const P = { id: uid(), name: t.name, icon: t.it.icon || '🔁', src: key, steps: routineSteps(d, t) };
  if (!begin(d, P)) return; haptic(2); commit(); if (!quiet) open();
}
// Starting any to-do runs it here, in its mini plan: it and what follows it closely, step by step.
// There is no timer of a to-do's own any more. quiet: from a widget or Siri (no player over the
// screen); since: it began earlier (ms); a playing routine that already holds it just carries on.
export function startRun(fromKey = null, o = {}) {
  const cur = playing();
  if (cur && fromKey && (cur.src === fromKey || cur.steps.some(x => keyOf(x) === fromKey))) { if (!o.quiet) open(); return cur; }
  const d = today(), L = chainFrom(d, fromKey); if (!L.length) { if (!o.quiet) toast('Nothing open to start'); return null; }
  if (L.length === 1 && isRoutine(L[0])) { startRoutine(L[0].key, !!o.quiet); return playing(); }
  const H = new Date().getHours(), one = L.length === 1;
  const P = { id: uid(), name: one ? L[0].name : H >= 4 && H < 12 ? 'Your morning' : 'Up next', icon: one ? taskIcon(L[0]) : H >= 4 && H < 12 ? '🌅' : '▶︎', src: 'run', steps: stepsFor(d, L) };
  if (!begin(d, P)) return null;
  if (o.since && o.since < P.a) { P.a = o.since; P.t0 = o.since; }
  haptic(2); commit(); if (!o.quiet) open(); return P;
}
runner.run = startRun;
runner.stop = () => stopRoutine();
// A start by mistake: the player lets go of it without a trace (no plays entry, nothing ticked).
runner.cancel = key => { const d = playDay(), P = playing(); if (!P || !P.steps.some(x => keyOf(x) === key)) return; delete day(d).play; stampDay(d); closeIt(); };

/* ---------- moving through it ---------- */
function finishStep(d, P, st) {
  const x = P.steps[P.i], s = secsOf(P), r = day(d);
  P.log = { ...(P.log || {}), [P.i]: { s: Math.round(s), st } };
  if (st === 'done') {
    if (!x.f && !x.k) x.ok = 1;
    if (x.g) r.c[stepKey(x)] = Date.now(); // this routine's own tick
    if (x.f) { if (!floorOk(d, x.f)) setDone(d, `f:${x.f}`, true); (r.tm ||= {})[`f:${x.f}`] = Math.max(1, Math.round(s / 60)); }
    if (x.k) { const lt = liveTask(); if (lt?.key === x.k) stopTask(true); else if (!isDone(d, x.k)) setDone(d, x.k, true); }
  } else if (x.k) { const lt = liveTask(); if (lt?.key === x.k) stopTask(false); }
}
function goTo(d, P, i) {
  const prev = keyOf(P.steps[P.i]); P.i = i; P.a = Date.now(); P.e = 0; delete P.p; delete P.rang;
  // Leaving a routine's last step: its timer stops (ticking it only when every step of it is done).
  const k = keyOf(P.steps[i]); if (prev && prev !== k) { const lt = liveTask(); if (lt?.key === prev) stopTask(P.steps.filter(x => keyOf(x) === prev).every(x => stepDone(d, x))); }
  runStep(d, P);
}
// Next open step after i (wrapping to skipped ones only at the very end).
const nextOpen = (d, P, i) => { for (let j = i + 1; j < P.steps.length; j++) if (!stepDone(d, P.steps[j])) return j; return -1; };
function next(st = 'done') {
  const d = playDay(), P = playing(); if (!P) return;
  finishStep(d, P, st);
  const j = nextOpen(d, P, P.i);
  if (j < 0) { end(d, P, true); return; }
  goTo(d, P, j); stampDay(d); haptic(st === 'done' ? 2 : 1); commit(); refreshSheet();
}
function back() {
  const d = playDay(), P = playing(); if (!P || P.i < 1) return;
  const i = P.i - 1, x = P.steps[i];
  if (x.g) { const c = day(d).c; delete c[stepKey(x)]; }
  if (x.f && floorOk(d, x.f) && (!x.g || floorOwner(d, x.f) === x.g)) setDone(d, `f:${x.f}`, false);
  delete x.ok;
  if (x.k && isDone(d, x.k)) setDone(d, x.k, false);
  if (P.log) delete P.log[i];
  const cur = keyOf(P.steps[P.i]); if (x.k && cur !== x.k) { const lt = liveTask(); if (lt?.key === cur) stopTask(false); }
  P.i = i; P.a = Date.now(); P.e = 0; delete P.p; delete P.rang; runStep(d, P); stampDay(d); haptic(); commit(); refreshSheet();
}
function pause() {
  const d = playDay(), P = playing(); if (!P) return;
  if (P.p) { P.a = Date.now(); delete P.p; runStep(d, P); toast('Back on it'); }
  else { P.e = secsOf(P); P.p = 1; const lt = liveTask(); if (lt && P.steps.some(x => keyOf(x) === lt.key)) stopTask(false); }
  stampDay(d); haptic(); commit(); refreshSheet();
}
let fin = null; // the summary after the last step
// Other parts can add to the summary when a routine is finished: { msg, night } (night: no "Next").
export const ROUTINE_END = [];
function end(d, P, done) {
  const lt = liveTask(), r = day(d);
  if (lt && P.steps.some(x => keyOf(x) === lt.key)) stopTask(!!done && P.steps.filter(x => keyOf(x) === lt.key).every(x => stepDone(d, x)));
  const n = P.steps.filter(x => stepDone(d, x)).length, mins = Math.max(1, Math.round((Date.now() - P.t0) / 6e4)), plan = P.steps.reduce((a, x) => a + x.min, 0);
  r.plays = [...(r.plays || []), { name: P.name, src: P.src, a: P.t0, b: Date.now(), n, of: P.steps.length }].slice(-12);
  delete r.play;
  // Before saving, so what the hooks log is saved and undone with this tap.
  const more = {}; if (done) for (const f of ROUTINE_END) { const x = f(d, P); if (x) Object.assign(more, x); }
  stampDay(d); commit();
  if (!done) { closeIt(); toast(`Stopped · ${n} of ${P.steps.length} done`); return; }
  fin = { P, n, mins, plan, ...more };
  haptic(2); confetti();
  if (sheetOpen()) refreshSheet(); else open();
}
const closeIt = () => { if (sheetOpen() && document.querySelector('.sheet.play')) closeSheet(); };

/* ---------- the screen ---------- */
export const open = () => { if (!playing() && !fin) return; openSheet(view, { cls: 'focus play', onClose: () => { fin = null; setTimeout(() => paintBar(), 0); } }); paintBar(); };
function state() {
  const P = playing(); if (!P) return null; const d = playDay(), x = P.steps[P.i]; if (!x) return null;
  const s = secsOf(P), goal = x.min * 60, k = keyOf(x), lt = liveTask(), on = !P.p && lt?.key === k;
  const left = P.steps.slice(P.i + 1).filter(y => !stepDone(d, y)).reduce((a, y) => a + y.min * 60, 0) + Math.max(0, goal - s);
  return { P, x, s, goal, on, left, over: s > goal, frac: Math.min(1, s / goal) };
}
function view() {
  if (fin) return finView();
  const st = state(); if (!st) { setTimeout(closeSheet, 0); return ''; }
  const { P, x, s, goal, left } = st, d = playDay(), nx = nextOpen(d, P, P.i), N = P.steps.length;
  const rows = P.steps.map((y, i) => { const dn = stepDone(d, y), sk = P.log?.[i]?.st === 'skip' && !dn, cur = i === P.i;
    return `<button class="row pl-r${dn ? ' on done' : ''}${cur ? ' cur' : ''}${sk ? ' sk' : ''}" data-act="pl-go" data-i="${i}"><span class="chk">${CHECK}</span><span class="em">${h(y.icon)}</span><span class="grow"><div class="t">${h(y.n)}</div>${y.g && P.src === 'run' && (i === 0 || P.steps[i - 1].g !== y.g) ? `<div class="s">${h(y.gn)}</div>` : ''}</span><span class="faint num small">${dn && P.log?.[i] ? clock(P.log[i].s) : sk ? 'skipped' : `${y.min}m`}</span></button>`; }).join('');
  const done = new Date(Date.now() + left * 1000), H = done.getHours() * 60 + done.getMinutes();
  return `<div class="fo pl" data-key="pl">
    <button class="fo-x" data-act="pl-close" aria-label="Close the player (it keeps running)">×</button>
    <p class="fo-k">${h(P.name.toUpperCase())} · STEP ${P.i + 1} OF ${N}</p>
    <div class="fo-ring${st.over ? ' over' : ''}" data-pl-ring><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="trk" cx="100" cy="100" r="${R}"/><circle class="bar" data-pl-r cx="100" cy="100" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - st.frac)).toFixed(1)}"/></svg>
      <div class="fo-c"><span class="fo-ic">${h(x.icon)}</span><b class="num" data-pl-t>${st.over ? `+${clock(s - goal)}` : clock(goal - s)}</b><small data-pl-s>${P.p ? 'Paused' : st.over ? `${x.min} min is up · Next when done` : `of ${x.min} min`}</small></div></div>
    <h2 class="fo-n">${h(x.n)}</h2>
    <p class="pl-nx muted" data-pl-l>${nx >= 0 ? `Next: ${h(P.steps[nx].icon)} ${h(P.steps[nx].n)} · ` : 'Last step · '}about ${dur(Math.max(1, Math.round(left / 60)))} left, done by ${hm(H)}</p>
    <div class="pl-b"><button class="btn" data-act="pl-back"${P.i ? '' : ' disabled'} aria-label="Back a step">‹</button><button class="btn" data-act="pl-skip">Skip</button><button class="btn primary" data-act="pl-next">${nx >= 0 ? '✓ Next' : '✓ Finish'}</button></div>
    <div class="card flush pl-list" data-key="pl-list">${rows}</div>
    <div class="pl-f"><button class="link small" data-act="pl-pause">${P.p ? '▶︎ Resume' : '⏸ Pause'}</button><button class="link small faint" data-act="pl-end">End here</button></div>
  </div>`;
}
function finView() {
  const { P, n, mins, plan } = fin, d = today(), nxt = chainFrom(d)[0], canSave = P.src === 'run' && P.steps.length >= 2 && !P.steps.some(x => x.g);
  return `<div class="fo pl fin" data-key="pl-fin">
    <button class="fo-x" data-act="pl-close" aria-label="Close">×</button>
    <div class="pl-done">${CHECK}</div>
    <h2 class="fo-n">${h(P.name)} done</h2>
    <p class="muted">${n} of ${P.steps.length} steps · ${dur(mins)}${plan ? ` (planned ${dur(plan)})` : ''}</p>
    ${fin.msg ? `<p class="lead" data-key="pl-msg">${h(fin.msg)}</p>` : ''}
    ${canSave ? `<button class="btn block" data-act="pl-save">⭐ Make this a routine</button><p class="hint">Every day${P.steps.some(x => x.k && taskBy(d, x.k)?.wake) ? ', first thing after waking' : ''}, these steps in this order, one Start. No more planning them one by one.</p>` : ''}
    ${nxt && !fin.night ? `<button class="btn primary block" data-act="pl-nextup" data-k="${h(nxt.key)}">▶︎ Next: ${h(nxt.name)}${atOf(d, nxt) != null ? ` · ${hm(atOf(d, nxt))}` : ''}</button>` : ''}
    <button class="btn block" data-act="pl-close">Close</button>
  </div>`;
}
// Every second: the countdown and the ring (no re-render), and the bar.
let iv = 0;
function tick() {
  const st = state();
  if (!st) { if (!fin && sheetOpen() && document.querySelector('.sheet.play .pl:not(.fin)')) closeSheet(); paintBar(); return; }
  const el = document.querySelector('.sheet.play');
  if (el) {
    const t = el.querySelector('[data-pl-t]'), r = el.querySelector('[data-pl-r]'), s = el.querySelector('[data-pl-s]'), ring = el.querySelector('[data-pl-ring]');
    if (t) t.textContent = st.over ? `+${clock(st.s - st.goal)}` : clock(st.goal - st.s);
    if (r) r.style.strokeDashoffset = (C * (1 - st.frac)).toFixed(1);
    if (s) s.textContent = st.P.p ? 'Paused' : st.over ? `${st.x.min} min is up · Next when done` : `of ${st.x.min} min`;
    if (ring) ring.classList.toggle('over', st.over);
    if (st.over && !st.P.rang && !st.P.p) { st.P.rang = 1; haptic(2); ding(); }
  }
  paintBar(st);
}
// The bar above the tabs: what's on, time left, Next. Hidden while the player is open.
let bar = null;
export function paintBar(st = state()) {
  if (!bar) { bar = document.createElement('div'); bar.className = 'pl-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Routine playing'); document.body.append(bar); }
  const show = !!st && !sheetOpen();
  document.documentElement.classList.toggle('has-play', !!st);
  bar.classList.toggle('on', show); if (!st) return;
  const { P, x, s, goal } = st, html = `<button class="pl-bo" data-act="pl-open"><span class="em">${h(x.icon)}</span><span class="grow"><b>${h(x.n)}</b><small>${h(P.name)} · ${P.i + 1}/${P.steps.length} · <span data-pl-bt></span></small></span></button><button class="btn sm primary" data-act="pl-next">${nextOpen(playDay(), P, P.i) >= 0 ? 'Next' : 'Finish'}</button>`;
  // Built once per step; each second only the time changes (a tap on the bar is never lost to a redraw).
  if (bar._h !== html) { bar.innerHTML = html; bar._h = html; }
  const bt = bar.querySelector('[data-pl-bt]'), tx = P.p ? 'paused' : s > goal ? `+${clock(s - goal)}` : `${clock(goal - s)} left`; if (bt && bt.textContent !== tx) bt.textContent = tx;
  const fr = Math.min(1, s / goal); bar.style.setProperty('--f', fr.toFixed(3));
}
setInterval(() => { if (document.visibilityState === 'visible' && (playing() || bar?.classList.contains('on'))) tick(); }, 1000);

ACT['pl-start'] = el => startRoutine(el.dataset.k);
ACT['pl-run'] = el => startRun(el.dataset.k || null);
ACT['pl-open'] = () => open();
ACT['pl-close'] = () => { fin = null; closeSheet(); };
ACT['pl-next'] = () => next('done');
ACT['pl-skip'] = () => next('skip');
ACT['pl-back'] = () => back();
ACT['pl-pause'] = () => pause();
ACT['pl-end'] = () => { const P = playing(); if (P) end(playDay(), P, false); };
// Stop from the Lock Screen or a widget while a routine plays: the routine ends (its timer with it).
export function stopRoutine() { const P = playing(); if (!P) return false; end(playDay(), P, false); return true; }
// Whether the timer running now is the routine's (a routine step's to-do).
export const routineOwns = key => { const P = playing(); return !!P && P.steps.some(x => keyOf(x) === key); };
ACT['pl-go'] = el => {
  const d = playDay(), P = playing(); if (!P) return; const i = +el.dataset.i, x = P.steps[i]; if (!x || i === P.i) return;
  if (stepDone(d, x)) { toast(`${x.n} is done. ‹ goes back a step to redo it.`); return; }
  finishStep(d, P, 'skip'); goTo(d, P, i); stampDay(d); haptic(); commit(); refreshSheet();
};
ACT['pl-nextup'] = el => { fin = null; closeSheet(); later('Next up', () => startRun(el.dataset.k), 320); };
// A run you did becomes a routine: these steps in this order, every day, at the first one's time.
ACT['pl-save'] = () => {
  if (!fin) return; const d = today(), { P } = fin, H = new Date(P.t0).getHours();
  const tk = P.steps.map(x => x.k && taskBy(d, x.k)).filter(Boolean), first = tk[0], at = first ? atOf(d, first) : null;
  const steps = P.steps.map(x => { const f = x.k ? floorTwin(x.n) : null; return f ? { f: f.id, min: x.min } : { n: x.n, min: x.min }; });
  const rp = { id: uid(), start: today(), name: H < 12 ? 'Morning routine' : H >= 20 || H < 4 ? 'Night routine' : 'Routine', icon: H < 12 ? '🌅' : H >= 20 || H < 4 ? '🌙' : '🔁', est: steps.reduce((a, x) => a + x.min, 0), autoEst: 1, steps, items: steps.filter(x => x.f).map(x => x.f) };
  if (first?.wake && at == null) rp.when = 'wake'; else if (at != null) rp.at = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
  if (!rp.items.length) delete rp.items;
  (S.lists.repeats ||= []).push(rp); touch('lists');
  // Today's one-off steps are done; the routine itself counts as done today too.
  const r = day(d); r.c[`r:${rp.id}`] = 1; stampDay(d);
  haptic(2); commit(); fin = null; closeSheet();
  toast(`${rp.icon} ${rp.name} saved · every day${rp.at ? ` at ${hm(at)}` : rp.when ? ', first thing' : ''}. Edit it in Routines & repeats.`, () => import('./tasks.js').then(m => m.openRepeat(rp.id)), 'Edit');
};
