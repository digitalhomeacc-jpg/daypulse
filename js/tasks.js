// Today's tasks and the Map's timers, linked.
// • A task is a Floor item, a personality rep, or one you planned for the day (with how long you
//   think it'll take). Each belongs to a timer on the Map: the one its name points to ("Shower" →
//   Hygiene / Room / Meals, "guitar" → Guitar / Building), or the one you pick.
// • Tick it and say how long it took (optional): the time lands on your 24h map as that timer.
//   Or say you're only starting: its timer starts, and the task ticks itself when you stop it.
// • Stop a Map timer that exactly one open task belongs to, long enough, and that task ticks itself.
// • Planned minutes vs the minutes it took is what Plan vs actual learns from.
import { slot, minIn, S, h, eventsOn, removeEvent, active, moment, day, peekDay, stampDay, today, addDays, dayOf, parseD, fmtDay, save, dayStart, minOfDay, hm, startMoment, stopMoment, running, hooks, uid, chk, touch, showName, dur, floorDone, floorOn, protein, kcal, water, removeBlock, modeOf, tracked, nowMin, iso, evVersion } from './core.js';
import { dutyAttend, dutyPlanned, sleepHours, nightSpan, pgToday, pgLive, pgUrl, pgDay, pgCache, isPgMuted, mutePg, unmutePg, mutedPg, pgWeek } from './pg27.js';
import { paint } from './ledger.js';
import { playSfx } from './sfx.js';
import { openSheet, closeSheet, refreshSheet, sheetBack, toast, haptic, CHECK } from './ui.js';
import { ACT, INPUT, CHANGE, commit, app } from './act.js';
import { push } from './nav.js';
import { ALARMS, ALARM_MAX, alarmsCode } from './shortcuts.js';
import { isAdded, addBtn } from './install.js';
import { kcalGoal, setsOn, gymOn, nextPlan, planOf, planList, startPlan } from './body.js';
import { confetti } from './motion.js';
import { dd, entSections, dangerZone } from './dd.js';
let _daySlotsHtml = () => '';
export function setDaySlotsHtml(fn) { _daySlotsHtml = fn; }

/* ---------- which timer a task belongs to ---------- */
const RULES = [
  ['duty', /\b(duty|ward|rounds|posting|hospital|opd|casualty|discharge)\b/i],
  ['study', /\b(study|studying|anki|q-?bank|revis\w*|lecture|neet|pyqs?|mcqs?|notes|chapter|marrow|prepladder)\b/i],
  ['gym', /\b(gym|lift\w*|barbell|workout|push-?ups?|pull-?ups?|squats?|deadlifts?|bench|cardio|run|running|exercise|training)\b/i],
  ['craft', /\b(guitar|music|piano|build\w*|code|coding|craft|draw\w*|sketch\w*)\b/i],
  ['gang', /\b(gang|friends?|social|hang ?out|party)\b/i],
  ['poker', /\bpoker\b/i],
  ['sleep', /\b(sleep|nap)\b/i],
  ['routine', /\b(brush\w*|teeth|shower|bath|skincare|skin|clean\w*|room|desk|laundry|clothes|shave|groom\w*|hygiene|cook\w*|meals?|breakfast|lunch|dinner|dishes|tidy)\b/i],
];
const STOP = new Set(['real', 'hours', 'with', 'time', 'playing', 'scrolling', 'screen', 'focus', 'break', 'night', 'game', 'neet', 'and']);
export const timerable = () => active('moments').filter(m => m.id !== 'screen');
export function autoTimer(name) {
  const ms = timerable(), has = id => ms.find(m => m.id === id), low = String(name || '').toLowerCase();
  for (const [id, re] of RULES) if (re.test(low) && has(id)) return has(id);
  for (const m of ms) for (const w of `${m.name} ${m.alias || ''}`.toLowerCase().split(/[^a-z]+/)) if (w.length >= 4 && !STOP.has(w) && new RegExp(`\\b${w}`).test(low)) return m;
  return null;
}
// it.m: the timer you picked ('none' = no timer); else the one its name points to.
export function timerOf(it) {
  if (!it) return null;
  if (it.m) return it.m === 'none' ? null : (moment(it.m) || null);
  if (it.auto === 'fuel' || it.auto === 'up' || it.id === 'up') return null;
  return autoTimer(it.name) || (it.items?.length ? moment('routine') || null : null);
}
// Minutes written in the name: "15+ min guitar", "5-Min Room Reset", "2h reading".
export const nameMins = n => { const m = /(\d+)\s*\+?\s*-?\s*min/i.exec(n || ''), hh = /(\d+(?:\.\d)?)\s*h(?:ours?|rs?)?\b/i.exec(n || ''); return m ? +m[1] : hh ? Math.round(+hh[1] * 60) : null; };

/* ---------- tasks on a day ---------- */
// Pure routine-step state helpers (shared with player.js, blocks.js, replan.js without cycles).
export const stepIdOf = s => s.f || s.ref || s.n;
export const stepDoneKey = (taskKey, s) => `rs:${taskKey}:${stepIdOf(s)}`;
export const stepSkipKey = (taskKey, s) => `rx:${taskKey}:${stepIdOf(s)}`;
export function isRoutineStepDone(d, taskKey, s) {
  const c = peekDay(d)?.c || {};
  if (c[stepDoneKey(taskKey, s)] || c[taskKey]) return true;
  if (s.tid && isDone(d, s.tid)) return true;
  if (!s.f) return false;
  const f = active('floor').find(x => x.id === s.f);
  return !!(f && f.onFloor !== false && floorDone(d, f) && floorOwner(d, s.f) === taskKey);
}
export const isRoutineStepSkipped = (d, taskKey, s) => !isRoutineStepDone(d, taskKey, s) && !!peekDay(d)?.c?.[stepSkipKey(taskKey, s)];
export function routineStepCounts(d, t) {
  if (!t?.it || !isRoutine(t.it)) return null;
  const L = stepsOf(t.it, d); if (!L.length) return null;
  let done = 0, skipped = 0;
  for (const s of L) {
    if (isRoutineStepDone(d, t.key, s)) done++;
    else if (isRoutineStepSkipped(d, t.key, s)) skipped++;
  }
  const total = L.length, left = Math.max(0, total - done - skipped);
  return {
    done, skipped, left, total,
    partial: done > 0 && done < total,
    partialSettled: left === 0 && done >= 1 && done < total,
    allSkipped: left === 0 && done === 0 && skipped === total,
    settled: left === 0,
  };
}
export const recalcTaskMins = (d, key) => S.blocks.filter(b => b.task === key && b.b != null && dayOf(b.a) === d).reduce((a, b) => a + Math.max(1, Math.round((b.b - b.a) / 6e4)), 0);

// Priority weights for the bat emblem fill (PG27/Study = 3, Gym/health = 2, Other/Floor = 1, High = 3, Low = 0.5).
const GYM_MOMENTS = new Set(['gym', 'w-run', 'w-cycle', 'w-swim', 'w-yoga', 'w-tt', 'w-badminton', 'w-racket', 'w-football', 'w-cricket', 'w-basketball', 'w-volleyball', 'w-dance', 'w-fight', 'w-other', 'walk']);
const GYM_RE = /\b(gym|workout|exercise|cardio|lift\w*|barbell|push-?ups?|pull-?ups?|squats?|deadlifts?|bench|run|running|walk|yoga)\b/i;
export function baseWeightOf(t) {
  if (!t) return 1;
  if (t.kind === 'pg') return 3;
  if (t.kind === 'floor') return 1;
  if (t.it?.pg) return 3;
  const mid = timerOf(t.it)?.id;
  if (mid === 'study') return 3;
  if (mid && GYM_MOMENTS.has(mid)) return 2;
  if (t.it?.gp) return 2;
  if (!t.it?.m && GYM_RE.test(t.name || '')) return 2;
  return 1;
}
export function priOf(t, d) {
  const p = t?.kind === 'pg' ? peekDay(d)?.c?.[`pri:${t.key}`] : t?.it?.pri;
  return p === 'high' || p === 'low' ? p : 'normal';
}
export function weightOf(t, d) {
  const p = priOf(t, d);
  if (p === 'high') return 3;
  if (p === 'low') return 0.5;
  return baseWeightOf(t);
}

// What you planned for the day, then the Floor, then the reps.
// The day in one number: to-dos (one-offs and repeats due), the Floor and PG27's list for today.
// Counts only: no names, so nothing private shows here or in its breakdown.
export function dayParts(d = today()) {
  const r = peekDay(d), allTasks = tasksOn(d);
  const rts = allTasks.filter(t => t.kind === 'repeat' && isRoutine(t.it) && !r?.c?.[`x:${t.key}`]);
  const skippedFloor = new Set();
  for (const f of floorOn(d)) {
    if (floorDone(d, f)) continue;
    const owners = rts.filter(t => stepsOf(t.it, d).some(s => s.f === f.id));
    if (owners.length && owners.every(t => isRoutineStepSkipped(d, t.key, { f: f.id }))) skippedFloor.add(f.id);
  }
  const T = allTasks.filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !r?.c?.[`x:${t.key}`] && !routineStepCounts(d, t)?.allSkipped);
  const F = floorOn(d).filter(f => floorDone(d, f) || !skippedFloor.has(f.id));
  const G = (pgToday(d)?.items || []).filter(x => x?.k && !r?.c?.[`x:pg:${x.k}`] && !r?.c?.[`ib:pg:${x.k}`] && !isPgMuted(x.k));
  let doneT = 0, wdnT = 0, wallT = 0;
  for (const t of T) {
    const w = weightOf(t, d);
    wallT += w;
    if (isDone(d, t.key) || !!routineStepCounts(d, t)?.partialSettled) { doneT++; wdnT += w; }
  }
  const doneF = F.filter(f => floorDone(d, f)).length, wdnF = doneF, wallF = F.length;
  let doneG = 0, wdnG = 0, wallG = 0;
  for (const x of G) {
    const w = weightOf({ key: `pg:${x.k}`, kind: 'pg', it: x, name: x.t }, d);
    wallG += w;
    if (isDone(d, `pg:${x.k}`)) { doneG++; wdnG += w; }
  }
  const parts = [['To-dos', doneT, T.length, wdnT, wallT], ['The Floor', doneF, F.length, wdnF, wallF], ['PG27', doneG, G.length, wdnG, wallG]];
  const dn = doneT + doneF + doneG, all = T.length + F.length + G.length;
  const wdn = wdnT + wdnF + wdnG, wall = wallT + wallF + wallG;
  const pct = !wall ? 0 : dn >= all ? 100 : Math.min(99, Math.round(wdn / wall * 100));
  return { parts, dn, all, wdn, wall, pct };
}
// Projected Bat emblem & PG27 gain when completing an open item on today or a future day.
export function impactOf(d, t) {
  if (!t || d < today() || isDone(d, t.key)) return null;
  const P = dayParts(d), w = weightOf(t, d);
  const nextPct = P.wall ? Math.min(100, Math.round((P.wdn + w) / P.wall * 100)) : P.pct;
  const gainBat = Math.max(0, nextPct - P.pct);
  const isPg = t.kind === 'pg' || !!t.it?.pg || timerOf(t.it)?.id === 'study';
  const pgPart = P.parts.find(p => p[0] === 'PG27');
  const doneG = pgPart ? pgPart[1] : 0, allG = pgPart ? pgPart[2] : 0;
  const est = Math.round(+(t.est || t.it?.m || t.pg?.m || 0));
  return { w, pct: P.pct, nextPct, gainBat, isPg, doneG, allG, est };
}
export function impactBarHtml(d, t) {
  const x = impactOf(d, t); if (!x) return '';
  const sub = x.isPg
    ? (x.allG > 0
      ? `📚 PG27 today ${x.doneG}/${x.allG} → ${Math.min(x.allG, x.doneG + 1)}/${x.allG}${x.est ? ` · +${dur(x.est)} study` : ''}`
      : (x.est ? `📚 +${dur(x.est)} study toward weekly goal` : ''))
    : '';
  return `<div class="imp-card" data-key="imp">
    <div class="imp-top">
      <span>If you do this · 🦇 Bat <b class="num">${x.pct}% → ${x.nextPct}%</b></span>
      <span class="imp-pill num">+${x.gainBat}%</span>
    </div>
    <div class="imp-bar" role="progressbar" aria-valuenow="${x.nextPct}" aria-valuemin="0" aria-valuemax="100">
      <i class="imp-cur" style="width:${x.pct}%"></i><i class="imp-gain" style="left:${x.pct}%;width:${x.gainBat}%"></i>
    </div>
    ${sub ? `<div class="imp-sub num">${sub}</div>` : ''}
  </div>`;
}
export function tasksOn(d) {
  const r = peekDay(d), out = [];
  const rs = repeats().map(rp => ({ rp, due: dueOn(rp, d) })).filter(x => x.due).sort((a, b) => (a.rp.at || '99') < (b.rp.at || '99') ? -1 : 1);
  for (const { rp, due } of rs) out.push({ key: `r:${rp.id}`, kind: 'repeat', it: rp, name: rp.name, est: isRoutine(rp) ? routineMin(rp, d) : +rp.est || null, since: due.since, at: rp.at || null, wake: rp.when === 'wake' });
  for (const t of r?.tasks || []) out.push({ key: `t:${t.id}`, kind: 'plan', it: t, name: t.name, est: +t.est || null, at: t.at || null, wake: t.when === 'wake' });
  out.push(...pgItems(d));
  for (const f of floorOn(d)) out.push({ key: `f:${f.id}`, kind: 'floor', it: f, name: f.name, est: +f.est || nameMins(f.name) });
  for (const x of active('reps')) out.push({ key: `reps:${x.id}`, kind: 'rep', it: x, name: x.name, est: +x.est || nameMins(x.name) });
  return out;
}
export const taskBy = (d, key) => tasksOn(d).find(t => t.key === key) || (key.startsWith('f:') ? (f => f && { key, kind: 'floor', it: f, name: f.name, est: nameMins(f.name) })(active('floor').find(f => `f:${f.id}` === key)) : null);
// A planned task that's also on the Floor: every word of one is in the other ("Brush" / "Brush teeth").
const TW_STOP = new Set(['the', 'a', 'an', 'my', 'in', 'on', 'of', 'to', 'and', 'before', 'after', 'do', 'done', 'take', 'get']);
const words = n => String(n || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w && !TW_STOP.has(w));
export function floorTwin(name) {
  const A = words(name); if (!A.length || !A.some(w => w.length >= 4)) return null;
  return active('floor').find(f => { const B = words(f.name); return B.length && (A.every(w => B.includes(w)) || B.every(w => A.includes(w))); }) || null;
}
// "Not done" set here on something PG27 says is done: the local un:pg:<pk> flag wins until it's ticked again.
const pgUn = (d, pk) => !!peekDay(d)?.c?.[`un:pg:${pk}`];
const pgOfKey = (d, key) => key.startsWith('pg:') ? key.slice(3) : (key.startsWith('r:') || key.startsWith('t:')) ? taskBy(d, key)?.it?.pg || null : null;
export const isDone = (d, key) => {
  if (key.startsWith('f:')) { const f = active('floor').find(x => `f:${x.id}` === key); return f ? floorDone(d, f) : false; }
  if (chk(d, key)) return true;
  if (key.startsWith('pg:')) return !pgUn(d, key.slice(3)) && pgDone(d, key.slice(3));
  if (key.startsWith('r:') || key.startsWith('t:')) {
    const t = taskBy(d, key); if (!t) return false;
    if (t.it.pg && !pgUn(d, t.it.pg) && pgDone(d, t.it.pg)) return true;
    // A routine is done when each Floor item in it is, unless another routine has one of them too:
    // brushing in the morning doesn't do the night routine's brushing. Those need their own tick.
    // Each step counts on its own: its own tick in this routine (rs:), or its Floor item when no
    // other routine has that item. A step with no Floor item needs its own tick.
    if (isRoutine(t.it)) {
      const st = stepsOf(t.it, d), c = peekDay(d)?.c || {};
      const fd = id => { const f = active('floor').find(x => x.id === id); return f ? floorDone(d, f) : false; };
      if (st.length && st.every(s => c[stepDoneKey(key, s)] || (s.f && fd(s.f) && floorOwner(d, s.f) === key))) return true;
    }
    // "Brush" planned for the morning and "Brush teeth" on the Floor are the same thing.
    const tw = key.startsWith('t:') && !t.it.items ? floorTwin(t.name) : null; if (tw && floorDone(d, tw)) return true;
    return !!autoProg(t.it, d)?.done;
  }
  return false;
};
// Minutes it took: what you said, or what its timer ran (a running one counts up to now).
export function tookOf(d, key) {
  let m = +peekDay(d)?.tm?.[key] || 0;
  const r = running(); if (r?.task === key && dayOf(r.a) === d) m += (Date.now() - r.a) / 6e4;
  const x = runOf(); if (x?.k === key && x.d === d) m += (Date.now() - x.a) / 6e4;
  return Math.round(m);
}
// How long it usually takes you (median of the last 30 days, two or more times).
export function usualOf(key, d = today()) {
  const v = []; for (let i = 1; i <= 30; i++) { const x = +peekDay(addDays(d, -i))?.tm?.[key]; if (x > 0) v.push(x); }
  if (v.length < 2) return null; v.sort((a, b) => a - b); return v[Math.floor(v.length / 2)];
}
// A planned task's own timer, when no Map timer fits it (kept on the day it started).
export const runOf = () => { for (const d of [today(), addDays(today(), -1)]) { const x = peekDay(d)?.run; if (x?.k) return { ...x, d }; } return null; };
export const liveTask = () => { const r = running(); if (r?.task) return { key: r.task, a: r.a, d: dayOf(r.a), m: moment(r.c), auto: !!r.auto }; const x = runOf(); return x ? { key: x.k, a: x.a, d: x.d, m: null, auto: !!x.auto } : null; };

function tick(d, key, on = true, at = Date.now()) {
  const r = day(d);
  if (on) { const pk = pgOfKey(d, key); if (pk) delete r.c[`un:pg:${pk}`]; }
  if (on) { if (!r.c[key]) r.c[`dt:${key}`] = Math.round(at); r.c[key] = 1; delete r.c[`nt:${key}`]; } else { delete r.c[key]; delete r.c[`dt:${key}`]; }
  if (key.startsWith('f:')) { const f = active('floor').find(x => `f:${x.id}` === key); if (f?.sub) for (const s of active(f.sub)) { if (on) r.c[`${f.sub}:${s.id}`] = 1; else delete r.c[`${f.sub}:${s.id}`]; } }
  // A routine (brush + shower + skincare) done = each of its steps & Floor items done (marked rtw: so untick restores cleanly).
  if (on && key.startsWith('r:')) {
    const rp = repeats().find(x => `r:${x.id}` === key);
    for (const s of stepsOf(rp, d)) {
      const sk = stepDoneKey(key, s);
      if (!r.c[sk]) r.c[sk] = Math.round(at);
      delete r.c[stepSkipKey(key, s)];
      if (s.f) {
        const f = active('floor').find(x => x.id === s.f);
        if (f && !floorDone(d, f)) { tick(d, `f:${s.f}`, true, at); r.c[`rtw:${key}:${s.f}`] = 1; }
      }
    }
  }
  // Its Floor twin goes with it (and only a tick made this way is undone with it).
  if (key.startsWith('t:')) { const t = (r.tasks || []).find(x => `t:${x.id}` === key), tw = t && !t.items ? floorTwin(t.name) : null;
    if (tw) { if (on && !r.c[`f:${tw.id}`]) { tick(d, `f:${tw.id}`); r.c[`tw:${key}`] = 1; } else if (!on && r.c[`tw:${key}`]) { delete r.c[`tw:${key}`]; tick(d, `f:${tw.id}`, false); } } }
  stampDay(d);
}
const addTook = (d, key, m) => { const r = day(d); r.tm = r.tm || {}; r.tm[key] = (+r.tm[key] || 0) + Math.max(1, Math.round(m)); stampDay(d); };
// Blocks a "took 15m" answer drew on the map, for that task and day.
const tickBlocks = (d, key) => S.blocks.filter(b => b.task === key && b.src === 'tick' && dayOf(b.a) === d);
function setTook(d, key, mins) {
  const r = day(d), t = taskBy(d, key), m = timerOf(t?.it), now = Date.now();
  for (const b of tickBlocks(d, key)) { const i = S.blocks.indexOf(b); S.blocks.splice(i, 1); S.gone[b.id] = now; }
  r.tm = r.tm || {}; r.tm[key] = mins; stampDay(d);
  // Today: drawn on the map as its timer, in the latest free stretch that fits before now (so it
  // never sits on top of a timer that really ran), else ending now.
  if (m && d === today()) {
    const d0 = new Date(`${d}T00:00`).getTime(), len = mins * 6e4, busy = S.blocks.filter(b => (b.b ?? now) > d0 && b.a < now).map(b => [b.a, b.b ?? now]);
    let end = now;
    for (let i = 0; i < 50; i++) { const hit = busy.find(([a, b]) => a < end && b > end - len); if (!hit) break; end = hit[0]; }
    if (end - len < d0) end = now;
    S.blocks.push({ id: uid(), c: m.id, a: Math.max(end - len, d0), b: end, task: key, src: 'tick', u: now });
  }
}
// Unticking takes back the time you gave it (not timer minutes, which really happened).
// Set a task done or not done without the follow-up questions (the time-blocks sheet asks its own).
export function setDone(d, key, on = true, at = Date.now()) { if (on) tick(d, key, true, at); else untick(d, key); stampDay(d); }
// When it was ticked (ms), so a thing done late shows where it really happened.
export function doneAt(d, key) { const v = +peekDay(d)?.c?.[`dt:${key}`] || 0; return v > 0 ? v : null; }
export function untick(d, key) {
  const r = day(d); tick(d, key, false);
  r.c[`nt:${key}`] = 1; // you took the tick off: a finished timer doesn't put it back by itself
  { const pk = pgOfKey(d, key); if (pk) r.c[`un:pg:${pk}`] = 1; }
  if (r.c) {
    delete r.c[`v:${key}`]; delete r.c[`vm:${key}`]; delete r.c[`va:${key}`]; delete r.c[`vt:${key}`]; delete r.c[`vo:${key}`]; delete r.c[`dt:${key}`];
    for (const k of Object.keys(r.c)) if (k.startsWith(`rs:${key}:`) || k.startsWith(`rx:${key}:`)) delete r.c[k];
    if (key.startsWith('r:')) {
      for (const k of Object.keys(r.c)) if (k.startsWith(`rtw:${key}:`)) {
        const id = k.slice(`rtw:${key}:`.length); delete r.c[k];
        if (r.c[`f:${id}`]) tick(d, `f:${id}`, false);
      }
      const rp = repeats().find(x => `r:${x.id}` === key);
      for (const s of stepsOf(rp, d)) {
        const f = s.f && active('floor').find(x => x.id === s.f);
        if (f && floorOwner(d, s.f) === key && floorDone(d, f)) tick(d, `f:${s.f}`, false);
      }
    }
  }
  const tbs = tickBlocks(d, key);
  if (tbs.length || r.tm?.[key] != null) {
    for (const b of tbs) { S.blocks.splice(S.blocks.indexOf(b), 1); S.gone[b.id] = Date.now(); }
    const realMins = recalcTaskMins(d, key);
    if (realMins > 0) (r.tm ||= {})[key] = realMins; else if (r.tm) delete r.tm[key];
  }
  stampDay(d);
}

/* ---------- timers ---------- */
const later = msg => setTimeout(() => toast(msg), 1300);
// The task's timer: its Map timer when it has one, else its own.
// The player (set by player.js): every Start of a to-do runs it there, step by step.
export const runner = { run: null, stop: null, drop: null, info: null, skipStep: null };
const play = (key, o = {}) => runner.run ? runner.run(key, o) : startTask(key, o.since);
export function startTask(key, at = Date.now()) {
  const d = today(), t = taskBy(d, key); if (!t) return null;
  // Another to-do's own timer stops as a pause (its minutes kept), never as done; a routine playing
  // something else pauses too, so the screen shows the to-do that's really running.
  endRun(false);
  if (runner.info?.() && !runner.owns?.(key)) runner.pausePlay?.();
  const m = timerOf(t.it), r = running();
  if (r?.task && r.task !== key) { r.pause = 1; stopMoment(); r.u = Date.now(); } // switching away isn't finishing it
  // Back-dated ("on it since 8:00"): never before a timer that was running.
  if (r && !r.task) at = Math.max(at, r.a + 6e4);
  if (m) { if (running()?.c === m.id) { const x = stopMoment(at); x.u = Date.now(); } const b = startMoment(m.id, at); b.task = key; b.u = Date.now(); }
  // A planned gym session: its workout loads (exercises, sets, reps, rest between sets) and the
  // Gym timer runs the whole session. Unplanned, the Gym tile is just the timer.
  // No Map timer fits it: its own timer runs (only then, so the minutes are never counted twice).
  if (m?.id === 'gym') gymPlanFor(t, d, true);
  else if (!m) { day(d).run = { k: key, a: at }; stampDay(d); }
  return t;
}
function endRun(done, at = Date.now()) {
  const x = runOf(); if (!x) return;
  const r = day(x.d); delete r.run; addTook(x.d, x.k, (Math.max(at, x.a + 6e4) - x.a) / 6e4);
  (r.c ||= {})[`re:${x.k}`] = Math.round(Math.max(at, x.a + 6e4)); // when its own timer last stopped
  if (done) tick(x.d, x.k, true, at);
  stampDay(x.d);
}
// A task's own timer paused (kept open, minutes kept) at the time of the tap.
export const pauseOwn = (at = Date.now()) => endRun(false, at);
// From the Home Screen widget (through the Shortcut inbox): finish a task at the time you tapped.
export function finishTask(key, at = Date.now()) {
  // Its timer is running: stopped, whichever day it started on (a task begun before midnight).
  const r = running();
  if (r?.task === key) { const t = taskBy(dayOf(r.a), key) || taskBy(today(), key); const x = stopMoment(Math.max(at, r.a + 6e4)); if (x) x.u = Date.now(); return t; }
  const x = runOf(); if (x?.k === key) { const t = taskBy(x.d, key); endRun(true, at); return t; }
  const d = dayOf(at); if (d !== today()) return null;
  const t = taskBy(d, key); if (!t) return null;
  if (!isDone(d, key)) tick(d, key, true, at);
  return t;
}
// Stop the running task: done (ticks it) or pause (keeps the minutes, stays open).
export function stopTask(done = true) {
  const r = running();
  if (r?.task) { if (!done) r.pause = 1; stopMoment(); r.u = Date.now(); return r.task; }
  const x = runOf(); if (x) { endRun(done); return x.k; }
  return null;
}
// Started by mistake: as if it never started. Its block goes (nothing on Flow or the Map), no
// minutes, no on-time or late mark, no start tap; the to-do stays as it was. "*" = whatever runs.
export function cancelTask(key) {
  const lt = liveTask(); if (!lt || (key !== '*' && lt.key !== key)) return null;
  key = lt.key; const d = lt.d, t = taskBy(d, key);
  const r = running(); if (r?.task === key) removeBlock(r.id);
  const x = runOf(); if (x?.k === key) delete day(x.d).run;
  runner.cancel?.(key); // the player holding it lets go without logging anything
  const c = day(d).c; if (!(+peekDay(d)?.tm?.[key]) && !c[key]) { delete c[`v:${key}`]; delete c[`vm:${key}`]; }
  for (const e of eventsOn(d, 'task').filter(e => e.key === key && e.at >= lt.a - 6e4)) removeEvent(e.id);
  stampDay(d); return t || { name: 'To-do' };
}
// "Not now" for anything live: a Map timer, a plain task run, a Routine or Focus set (even paused).
// Nothing is logged or ticked, no ghost block stays, and it is quiet for 30 minutes (autoStart, dueNow).
// Returns { key, name, routine, d } or null. notNowLive adds the save and the sync.
function notNowCore(key = '*') {
  const d = today(), lt = liveTask(), r = running();
  const P = runner.drop ? runner.drop() : null; // deletes day.play, closes the player sheet
  const hasExplicit = key && key !== '*';
  if (!P && !lt && !(r && (r.task || r.auto)) && !hasExplicit) return null;
  const stepK = x => x?.g || x?.k || null;
  const keys = new Set([P && !/^(run|grp:)/.test(P.src || '') ? P.src : null, lt?.key, hasExplicit ? key : null, P ? stepK(P.steps?.[P.i]) : null].filter(Boolean));
  const owner = hasExplicit ? key : (P && !/^(run|grp:)/.test(P.src || '') ? P.src : lt?.key || stepK(P?.steps?.[P?.i]) || null);
  if (lt) cancelTask('*');
  else { const r2 = running(); if (r2 && (r2.task || r2.auto)) removeBlock(r2.id); const x = runOf(); if (x) delete day(x.d).run; }
  const c = day(d).c, now = Date.now();
  for (const k of keys) {
    const t = taskBy(d, k); c[`a:${k}:${laterOf(d, k) || t?.at || 'wake'}`] = 1;
    S.ui.snooze = { ...(S.ui.snooze || {}), [`nn:${k}`]: now + 30 * 6e4 };
  }
  stampDay(d);
  const t = owner && taskBy(d, owner);
  return { key: owner, name: t?.name || P?.name || 'To-do', routine: !!P, d };
}
export function notNowLive(key = '*') { const x = notNowCore(key); if (x) { haptic(); commit(); } return x; }

// One clean, self-explanatory "Not now" sheet for Cockpit and the Routine Player.
let NN = null; // { after, key, name, fromPlayer }
function nnTarget() {
  const d = today(), pi = runner.info?.(), lt = liveTask(), r = running();
  const owner = (pi && !/^(run|grp:)/.test(pi.src || '') ? pi.src : null) || lt?.key || pi?.stepKey || NN?.key || null;
  const t = owner && taskBy(d, owner);
  const name = t?.name || pi?.name || NN?.name || (r?.c && moment(r.c)?.name) || 'Timer';
  const movable = !!(t && !['floor', 'rep'].includes(t.kind));
  return { d, pi, owner, t, name, movable, more: !!pi?.more };
}
export function notNowFlow(after, opts = {}) {
  NN = { after: after || null, key: opts.key || null, name: opts.name || null, fromPlayer: !!opts.fromPlayer };
  openSheet(nnView, { cls: 'tm nn-sh', onClose: () => { NN = null; } });
}
function nnView() {
  if (!NN) return '';
  const { d, pi, t, name, movable, more } = nnTarget();
  const M = nowMin(), hh = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const curAt = t ? (peekDay(d)?.c?.[`l:${t.key}`] || t.at) : null;
  const baseM = curAt && /^\d{1,2}:\d{2}/.test(curAt) ? Math.max(M, slot(hhmm(curAt))) : M;
  const quickTimes = [[30, '+30m'], [60, '+1h']].map(([n, l]) => [baseM + n, l]).filter(([m]) => m < 1620).map(([m, l]) => [hh(m), `${l} · ${hm(m % 1440)}`]);
  const pickVal = curAt && /^\d{1,2}:\d{2}/.test(curAt) ? hh(hhmm(curAt)) : hh(baseM);
  return `<h3>${h(name)} · Not now</h3>
    <p class="lead">Stopping here discards the timer—zero minutes logged, nothing ticked.</p>
    <div class="nn-stack">
      <button type="button" class="btn primary block" data-act="nn-stop">✕ Stop timer · don't count</button>
      ${more ? `<button type="button" class="btn block" data-act="nn-skip">⏭ Skip just this step${pi?.step ? ` (${h(pi.step)})` : ''}</button>` : ''}
      ${movable ? `<div class="nn-later">
        <div class="lbl" style="margin:2px 0 6px">Move to later…</div>
        <div class="chips flat">
          ${quickTimes.map(([x, l]) => `<button type="button" class="chip" data-act="nn-later" data-v="${x}">${l}</button>`).join('')}
          <label class="chip tpick">🕐 Pick time<input type="time" data-ch="nn-at" value="${pickVal}" aria-label="Pick time"></label>
          <button type="button" class="chip" data-act="nn-more">More…</button>
        </div>
      </div>
      <button type="button" class="btn block" data-act="nn-inbox">📥 Not today → Inbox</button>` : ''}
      <button type="button" class="btn block" data-act="nn-keep">Keep running</button>
    </div>`;
}
function nnStopCore() {
  const ctx = NN, tgt = nnTarget();
  NN = null;
  const x = notNowLive(tgt.owner || '*');
  ctx?.after?.();
  closeSheet();
  return { x, tgt };
}
ACT['nn-stop'] = () => {
  nnStopCore();
  toast('Stopped · nothing counted');
};
ACT['nn-skip'] = () => {
  const ctx = NN; NN = null;
  closeSheet();
  runner.skipStep?.();
  toast('Skipped step · nothing counted');
  if (ctx?.fromPlayer) setTimeout(() => runner.open?.(), 180);
};
ACT['nn-later'] = el => {
  const v = el.dataset.v;
  const { tgt } = nnStopCore();
  if (tgt.owner && v) laterTo(tgt.owner, v);
};
CHANGE['nn-at'] = el => {
  const v = el.value; if (!v) return;
  const { tgt } = nnStopCore();
  if (tgt.owner) laterTo(tgt.owner, v);
};
ACT['nn-more'] = () => {
  const { tgt } = nnStopCore();
  if (tgt.owner && taskBy(today(), tgt.owner)) setTimeout(() => openLater(tgt.owner), 240);
};
ACT['nn-inbox'] = () => {
  const { tgt } = nnStopCore();
  if (tgt.owner) laterTo(tgt.owner, 'inbox');
};
ACT['nn-keep'] = () => {
  const fromPlayer = !!NN?.fromPlayer;
  NN = null; closeSheet();
  if (fromPlayer) setTimeout(() => runner.open?.(), 180);
};
// Done by mistake: open again, within a few minutes of the tick (the minutes it ran stay logged).
export function undoDone(key, at = Date.now()) {
  const d = today(), t = taskBy(d, key); if (!t || !isDone(d, key)) return null;
  const dt = doneAt(d, key); if (dt && at - dt > 5 * 6e4) return null;
  untick(d, key);
  const e = eventsOn(d, 'task_done').filter(x => x.key === key).pop(); if (e && at - e.at < 5 * 6e4) removeEvent(e.id);
  stampDay(d); return t;
}
// Any Map timer that stops: a task's timer ticks it with the real minutes; a plain one ticks the
// single open task linked to it, once it ran as long as the task asks ("15+ min guitar").
hooks.end.push(b => {
  if (!b.b || b.src === 'tick') return;
  const d = dayOf(b.a), mins = Math.max(1, Math.round((b.b - b.a) / 6e4));
  if (b.task) {
    const t = taskBy(d, b.task); addTook(d, b.task, mins);
    if (!b.pause) tick(d, b.task);
    if (t) later(b.pause ? `Paused · ${t.name} · ${dur(tookOf(d, b.task))} so far` : `✓ ${t.name} · ${dur(tookOf(d, b.task))}${t.est ? ` (planned ${dur(t.est)})` : ''}`);
    return;
  }
  if (d !== today() || mins < 3) return;
  const linked = tasksOn(d).filter(t => timerOf(t.it)?.id === b.c), open = linked.filter(t => !isDone(d, t.key));
  if (linked.length !== 1 || open.length !== 1) return;
  const t = open[0], need = nameMins(t.name) ?? (t.kind === 'plan' && t.est ? Math.round(t.est / 2) : 5);
  if (mins < need) return;
  addTook(d, t.key, mins); tick(d, t.key); b.task = t.key;
  later(`✓ Ticked "${t.name}" from your ${showName(moment(b.c))} timer · ${dur(mins)}`);
});

/* ---------- planned tasks ---------- */
export function addTask(d, name, est, m, x = {}) {
  const r = day(d), t = { id: uid(), name: String(name).trim().slice(0, 80), est: est ? Math.round(+est) : null };
  if (m) t.m = m; if (!t.est) delete t.est;
  if (x.at) t.at = x.at; if (x.when === 'wake') t.when = 'wake'; if (x.pg) t.pg = x.pg; if (x.icon) t.icon = x.icon;
  if (x.rem) t.rem = x.rem; if (x.note) t.note = String(x.note).slice(0, 600); if (x.star) t.star = 1; if (x.sub?.length) t.sub = x.sub.map(y => ({ ...y }));
  // Its alarm (0 = at the time, -1 = none), order-ahead, priority and goal link come along too (a carried to-do keeps them).
  if (x.alarm != null && x.alarm !== '') t.alarm = +x.alarm; if (x.carry) t.carry = 1; if (+x.order) t.order = +x.order; if (x.pri != null) t.pri = x.pri; if (x.gp) t.gp = x.gp;
  if (d > today()) t.made = today(); // planned the day before: the morning brings it up
  r.tasks = [...(r.tasks || []), t]; stampDay(d); return t;
}
export function dropTask(d, id) { const r = day(d), t0 = (r.tasks || []).find(t => t.id === id);
  // Linked to a reminder: remember it, so the next Reminders sync doesn't bring the to-do back.
  if (t0?.rem && t0.rem !== 'x') { const g = S.settings.calGone || (S.settings.calGone = []); if (!g.includes(t0.rem)) g.push(t0.rem); if (g.length > 200) g.splice(0, g.length - 200); }
  r.tasks = (r.tasks || []).filter(t => t.id !== id); for (const k of ['c', 'tm']) if (r[k]) delete r[k][`t:${id}`]; if (r.run?.k === `t:${id}`) delete r.run;
  // Its Map timer keeps running, as a plain timer (no longer the deleted task's).
  const rb = running(); if (rb?.task === `t:${id}`) { delete rb.task; rb.u = Date.now(); }
  stampDay(d); }
// Not done yesterday (or the day before): carried to today, keeping where it started.
export const leftFrom = (d = today()) => [addDays(d, -1), addDays(d, -2)].flatMap(x => (peekDay(x)?.tasks || []).filter(t => !t.moved && !isDone(x, `t:${t.id}`)).map(t => ({ ...t, d: x })));
export function carry(d = today(), only = null) {
  const L = leftFrom(d).filter(t => !only || only(t)); if (!L.length) return 0;
  for (const t of L) { const n = addTask(d, t.name, t.est, t.m, t); n.from = t.from || t.d; n.moves = (t.moves || 0) + 1; const o = day(t.d).tasks.find(x => x.id === t.id); o.moved = d; stampDay(t.d); }
  return L.length;
}
// What you plan often, with how long it really takes you: one tap adds it with that time.
export function usualTasks(d = today(), n = 8) {
  const seen = {};
  for (let i = 1; i <= 21; i++) { const x = addDays(d, -i), r = peekDay(x); for (const t of r?.tasks || []) { if (t.from && t.from !== x) continue; const k = t.name.toLowerCase(); const s = seen[k] ||= { name: t.name, n: 0, est: t.est, m: t.m, took: [] }; s.n++; const tk = +r.tm?.[`t:${t.id}`]; if (tk) s.took.push(tk); } }
  const today_ = new Set((peekDay(d)?.tasks || []).map(t => t.name.toLowerCase()));
  return Object.values(seen).filter(s => !today_.has(s.name.toLowerCase())).sort((a, b) => b.n - a.n).slice(0, n)
    .map(s => ({ ...s, real: s.took.length ? s.took.sort((a, b) => a - b)[Math.floor(s.took.length / 2)] : null }));
}
export const taskIcon = t => t.kind === 'pg' ? PGI[t.pg?.kind] || '📚' : t.it.icon || (t.kind === 'plan' && (i => i && i !== '✅' ? i : null)(floorTwin(t.name)?.icon)) || timerOf(t.it)?.icon || (t.wake ? '☀️' : t.kind === 'plan' ? '📝' : '•');

/* ---------- the sheets ---------- */
let ask = null; // { key, d, pick }
export const asking = () => ask;
// Ticked: how long did it take (optional), or are you only starting?
export function askTime(d, key) {
  if (S.settings.askTime === false) return false;
  ask = { key, d, pick: false }; openSheet(askView, { onClose: () => { ask = null; } }); return true;
}
const CHIPS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
function askView() {
  if (!ask) return '';
  const { d, key } = ask, t = taskBy(d, key); if (!t) return '';
  const m = timerOf(t.it), tm = +peekDay(d)?.tm?.[key] || null, u = usualOf(key, d), live = d === today();
  const chips = [...new Set([...CHIPS, ...(t.est ? [t.est] : []), ...(u ? [u] : [])])].sort((a, b) => a - b);
  return `<div class="tk-h"><span class="tk-ok">${CHECK}</span><span class="grow"><b>${h(t.name)}</b><small>${live ? 'Done.' : `Done on ${d}.`} How long did it take?</small></span></div>
    <div class="chips tk-c">${chips.map(n => `<button class="chip${tm === n ? ' on' : ''}${n === t.est ? ' est' : ''}" data-act="tk-min" data-v="${n}">${dur(n)}</button>`).join('')}</div>
    <p class="hint tk-u">${[t.est ? `You planned ${dur(t.est)}` : '', u ? `usually ${dur(u)}` : '', 'optional'].filter(Boolean).join(' · ')}${m && live ? `. Counted under ${h(showName(m))}.` : '.'}</p>
    ${m && live ? `<div class="tk-or"><span>or</span></div><button class="btn block tk-go" data-act="tk-start" style="--c:${m.color || 'var(--accent)'}"><span>${h(m.icon || '▶')}</span> Just starting · play it</button>
      <p class="hint" style="text-align:center">It plays step by step with what's next, and ticks itself with the real time when you tap Next.</p>` : ''}
    <button class="btn primary block" data-act="tk-skip" style="margin-top:10px">Done</button>
    ${ask.pick ? pickRow(t, m) : `<div class="tk-f"><button class="link small" data-act="tk-pick">⏱ ${m ? h(showName(m)) : 'No Category'} · change</button><button class="link small faint" data-act="tk-noask">Don't ask</button></div>`}`;
}
const pickRow = (t, m) => `<div class="lbl" style="margin:14px 0 8px">Which Category is "${h(t.name)}"?</div><div class="chips">${timerable().map(x => `<button class="chip${m?.id === x.id ? ' on' : ''}" data-act="tk-set" data-v="${x.id}">${h(x.icon || '')} ${h(showName(x))}</button>`).join('')}<button class="chip${!m ? ' on' : ''}" data-act="tk-set" data-v="none">No group</button></div>`;
// Link a task to a timer: Floor items and reps keep it for good, a planned task for that day.
export function setLink(d, key, v) {
  const t = taskBy(d, key); if (!t) return;
  if (t.kind === 'plan') { t.it.m = v; stampDay(d); } else { t.it.m = v; touch('lists'); }
}
ACT['tk-min'] = el => { if (!ask) return; const { d, key } = ask, t = taskBy(d, key), m = timerOf(t?.it); setTook(d, key, +el.dataset.v); haptic(); commit(); closeSheet(); toast(`✓ ${t?.name || 'Done'} · ${dur(+el.dataset.v)}${m && d === today() ? ` on your map as ${showName(m)}` : ''}`); };
ACT['tk-start'] = () => { if (!ask) return; const { d, key } = ask; untick(d, key); closeSheet(); play(key); };
ACT['tk-skip'] = () => closeSheet();
ACT['tk-pick'] = () => { if (ask) { ask.pick = true; haptic(); refreshSheet(); } };
ACT['tk-set'] = el => { if (!ask) return; setLink(ask.d, ask.key, el.dataset.v); ask.pick = false; haptic(); commit(); refreshSheet(); };
ACT['tk-noask'] = () => { S.settings.askTime = false; touch('settings'); commit(); closeSheet(); toast('Won\'t ask. Turn it back on in Plan vs actual.'); };

// A row was tapped: a running task stops (done); a fresh tick asks how long it took.
// Returns true when it handled the tap itself.
export function beforeTick(d, key) {
  const lt = liveTask(); if (lt?.key === key && lt.d === d) { stopTask(true); haptic(2); commit(); return true; }
  return false;
}
export function afterTick(d, key, was) {
  const now = isDone(d, key);
  // Fixing an older day's missed tick asks nothing: only today's (and last night's) ticks ask how long.
  // A soft tick, and Today's emblem hears it (a ripple; the full-day chord at 100%).
  if (!was && now) { playSfx('tick'); document.dispatchEvent(new CustomEvent('dp:tick', { detail: { d, key } })); }
  if (!was && now) { if (d >= addDays(today(), -1) && !(+peekDay(d)?.tm?.[key])) askTime(d, key); }
  else if (was && !now) untick(d, key);
}
ACT['tk-tick'] = el => {
  const d = el.dataset.d && el.dataset.d <= today() ? el.dataset.d : today(), key = el.dataset.k;
  if (beforeTick(d, key)) return;
  const was = isDone(d, key); if (was) untick(d, key); else tick(d, key, true); haptic(); commit(); afterTick(d, key, was);
  if (!was && d === today() && key.startsWith('t:')) { const L = tasksOn(d).filter(t => t.kind === 'plan'); if (L.length >= 2 && L.every(t => isDone(d, t.key))) setTimeout(() => { haptic(2); confetti(); toast(`Everything you planned today: done. ${L.length} of ${L.length}.`); }, 450); }
};
ACT['tk-play'] = el => {
  const key = el.dataset.k, lt = liveTask();
  if (lt?.key === key) { stopTask(true); haptic(2); commit(); return; }
  if (isDone(today(), key)) untick(today(), key);
  const t = taskBy(today(), key);
  // A gym session runs on the Gym screen, set by set (its own steps), not in the player.
  if (t && timerOf(t.it)?.id === 'gym') { startTask(key); haptic(2); commit(); if (!gymOn(today()).length) { toast(`🏋️ ${t.name}. Go.`); return; } const P = gymPlanFor(t); toast(`🏋️ ${P ? P[1] : t.name}: first exercise up. Log a set, the rest timer starts.`); setTimeout(() => push('gym'), 60); return; }
  play(key);
};
ACT['tk-pause'] = () => { const k = stopTask(false); haptic(); commit(); if (k && !running()?.task) { /* toast comes from the timer hook or here */ const x = taskBy(today(), k); if (x && !x.it.m && !timerOf(x.it)) toast(`Paused · ${x.name} · ${dur(tookOf(today(), k))} so far`); } };
ACT['tk-done'] = () => { stopTask(true); haptic(2); commit(); };

// Typed in one line: "Gym 6:30pm 75m tomorrow", "Anki 1h30 first thing !", "Laundry sat 45 min".
// What it understood is shown under the box; "keep as typed" turns it off for that task.
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function parseQuick(str, base = today()) {
  let t = ` ${String(str || '')} `; const o = {}; let m;
  const cut = re => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };
  if ((m = cut(/\s(?:tomorrow|tmrw|tmr)(?=\s)/i))) o.d = addDays(base, 1);
  else if ((m = cut(/\s(?:today|tonight)(?=\s)/i))) o.d = base;
  else if ((m = cut(/\s(?:on\s)?(mon|tue|wed|thu|fri|sat|sun)(?:day|s|sday|nesday|urday|rsday)?(?=\s)/i))) { const k = WD.indexOf(m[1].toLowerCase()); o.d = addDays(base, ((k - parseD(base).getDay() + 7) % 7) || 7); }
  if (cut(/\s(?:first thing|on waking|after waking|when i wake(?: up)?)(?=\s)/i)) o.wake = 1;
  const hhmm2 = (H, M) => `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`;
  if ((m = cut(/\s(?:at\s|@\s?)?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm|a|p)(?=\s)/i))) { let H = +m[1] % 12; if (/p/i.test(m[3])) H += 12; if (+m[1] <= 12 && (m[2] == null || +m[2] < 60)) o.at = hhmm2(H, +m[2] || 0); }
  else if ((m = cut(/\s(?:at\s|@\s?)?([01]?\d|2[0-3])[:.]([0-5]\d)(?=\s)/i))) o.at = hhmm2(+m[1], +m[2]);
  else if ((m = cut(/\s(?:at|@)\s?(\d{1,2})(?=\s)/i)) && +m[1] <= 23) { let H = +m[1]; if (H < 7) H += 12; o.at = hhmm2(H, 0); }
  if ((m = cut(/\s(?:for\s)?(\d+(?:\.\d+)?)\s?(?:h|hr|hrs|hour|hours)(?:\s?(\d{1,2})\s?(?:m|min|mins)?)?(?=\s)/i))) o.est = Math.round(+m[1] * 60 + (+m[2] || 0));
  else if ((m = cut(/\s(?:for\s)?(\d{1,3})\s?(?:m|min|mins|minute|minutes)(?=\s)/i))) o.est = +m[1];
  if (o.est != null && !(o.est >= 1 && o.est <= 600)) delete o.est;
  if (cut(/\s!{1,3}(?=\s)/) || /\S!\s*$/.test(t) && (t = t.replace(/!+\s*$/, ' '))) o.star = 1;
  if (o.wake) delete o.at;
  o.name = t.replace(/\s{2,}/g, ' ').trim();
  o.found = !!(o.d || o.at || o.est || o.wake || o.star) && !!o.name;
  return o;
}
const nlText = p => [p.d ? (p.d === today() ? 'Today' : p.d === addDays(today(), 1) ? 'Tomorrow' : fmtDay(p.d)) : '', p.wake ? '☀️ first thing' : '', p.at ? `🕐 ${hm(hhmm(p.at))}` : '', p.est ? dur(p.est) : '', p.star ? '⭐' : ''].filter(Boolean).join(' · ');
const nlHint = name => { const p = draft?.nlOff ? null : parseQuick(name); return p?.found ? `✨ ${nlText(p)} · as “${h(p.name)}” <button class="link small" data-act="tk-nloff">keep as typed</button>` : ''; };
const subOf = txt => String(txt || '').split('\n').map(x => x.trim().replace(/^[-•*]\s*/, '')).filter(Boolean).slice(0, 20);

// Add a task: today or tomorrow, any time / first thing after waking / at a time (with an alarm
// before it), how long you think it'll take, which timer. PG27's list is one tap away.
let draft = null;
export function openAdd(d = today(), x = {}) {
  const H = new Date().getHours(), t = x.id && (peekDay(d)?.tasks || []).find(y => y.id === x.id);
  if (x.id && !t) return;
  draft = t ? { d, d0: d, id: t.id, name: t.name, est: t.est || null, m: t.m || null, when: t.when === 'wake' ? 'wake' : '', at: t.at || '', alarm: t.alarm ?? 10, order: t.order || 0, pg: t.pg, icon: t.icon, note: t.note || '', star: !!t.star, subTxt: (t.sub || []).map(y => y.n).join('\n'), xo: !!(t.note || t.sub?.length), nlOff: true }
    : { d: x.d || (d === today() && H >= 20 && !x.keep ? addDays(d, 1) : d), name: '', est: null, m: null, when: '', at: '', alarm: 10, ...x };
  openSheet(addView, { onClose: () => { draft = null; } });
  setTimeout(() => document.querySelector('#sheet [data-in="tk-name"], .sheet [data-in="tk-name"]')?.focus(), 350);
}
function addView() {
  if (!draft) return '';
  const auto = draft.m ? (draft.m === 'none' ? null : moment(draft.m)) : autoTimer(draft.name), us = usualTasks(draft.d), t0 = today(), tm = addDays(t0, 1);
  const pg = draft.d === t0 ? pgItems(t0).filter(x => !isDone(t0, x.key)).slice(0, 8) : [];
  const dayChip = (d, l) => `<button class="chip${draft.d === d ? ' on' : ''}" data-act="tk-day" data-v="${d}">${l}</button>`;
  const ed = !!draft.id;
  return `<h3>${ed ? 'Edit task' : draft.d === tm ? 'Plan tomorrow' : draft.d === t0 ? 'Add to today' : `Add to ${fmtDay(draft.d)}`}</h3>
    ${draft.d >= t0 || (ed && draft.d0 >= t0) ? `<div class="chips flat" style="margin:-4px 0 12px">${dayChip(t0, 'Today')}${dayChip(tm, 'Tomorrow')}<label class="chip tpick${draft.d > tm ? ' on' : ''}">📅 ${draft.d > tm ? fmtDay(draft.d) : 'Other day'}<input type="date" data-ch="tk-date" min="${t0}" value="${draft.d > tm ? draft.d : ''}" aria-label="Pick a day"></label></div>` : ''}
    <label class="field"><span>What</span><input class="in" data-in="tk-name" value="${h(draft.name)}" maxlength="80" placeholder="Gym 6:30pm 75m · Anki first thing · Laundry sat" autocomplete="off" enterkeyhint="done"></label>
    <p class="hint tk-nl" data-tk-nl>${nlHint(draft.name)}</p>
    <div class="chips flat tk-x" style="margin:0 0 10px"><button class="chip${draft.star ? ' on' : ''}" data-act="tk-star">⭐ Important</button><button class="chip${draft.xo ? ' on' : ''}" data-act="tk-xo">📝 Note & checklist</button>${!ed ? `<button class="chip" data-act="tpl-open" data-d="${draft.d}">📋 Templates</button>` : ''}</div>
    ${draft.xo ? `<label class="field"><span>Note</span><textarea class="in" data-in="tk-note" rows="2" maxlength="600" placeholder="Which ward, what to bring, the link…">${h(draft.note || '')}</textarea></label>
    <label class="field"><span>Checklist · one step per line</span><textarea class="in" data-in="tk-sub" rows="3" placeholder="Chest\nBack\nLegs">${h(draft.subTxt || '')}</textarea></label>` : ''}
    ${pg.length && !draft.pg && !ed ? `<div class="lbl">From PG27 today</div><div class="chips draft tk-pg" style="padding:6px 0 12px">${pg.map((x, i) => `<button class="chip" data-act="tk-pgp" data-i="${i}">${PGI[x.pg.kind] || '📚'} ${h(x.name.length > 34 ? `${x.name.slice(0, 33)}…` : x.name)}${x.est ? ` · ${dur(x.est)}` : ''}</button>`).join('')}</div>` : ''}
    ${draft.pg ? `<p class="hint">🔗 Linked to PG27: ticking it here marks it there, and the other way round.</p>` : ''}
    ${us.length && !draft.pg && !ed ? `<div class="chips draft tk-us" style="padding:0 0 12px">${us.map((s, i) => `<button class="chip" data-act="tk-us" data-i="${i}">${h(s.name)}${s.real || s.est ? ` · ${dur(s.real || s.est)}` : ''}</button>`).join('')}</div>` : ''}
    <div class="lbl">When</div>
    <div class="chips flat" style="margin:8px 0 8px"><button class="chip${!draft.when && !draft.at ? ' on' : ''}" data-act="tk-when" data-v="">Any time</button><button class="chip${draft.when === 'wake' ? ' on' : ''}" data-act="tk-when" data-v="wake">☀️ First thing after waking</button><button class="chip${draft.at ? ' on' : ''}" data-act="tk-when" data-v="at">🕐 At a time</button></div>
    ${draft.at !== '' || draft.when === 'at' ? `<input class="in" type="time" data-ch="tk-at" value="${h(draft.at || '')}" style="margin-bottom:8px">
      ${draft.d >= t0 ? _daySlotsHtml(draft.d, +draft.est || 30, 'tk-slot', draft.id ? `t:${draft.id}` : null) : ''}
      <div class="chips flat" style="margin:0 0 10px">${[[10, '⏰ 10 min before'], [0, '⏰ At the time'], [30, '⏰ 30 min before'], [-1, 'No alarm']].map(([v, l]) => `<button class="chip${+draft.alarm === v ? ' on' : ''}" data-act="tk-alarm" data-v="${v}">${l}</button>`).join('')}</div>
      ${MEALISH.test(draft.name || '') || +draft.order ? orderBox(draft.order, 'tk-order') : ''}` : ''}
    ${draft.when === 'wake' ? `<p class="hint">It's the first thing on your screen when you're up (your Sleep timer ends, the Watch sees you wake, or you open the app), and its timer starts by itself. Slept in? It offers a short version instead of letting it slide.</p>` : ''}
    <div class="lbl">How long will it take?</div>
    <div class="chips tk-c" style="margin:8px 0 6px">${[10, 15, 20, 30, 45, 60, 90, 120, 180].map(n => `<button class="chip${draft.est === n ? ' on' : ''}" data-act="tk-est" data-v="${n}">${dur(n)}</button>`).join('')}<label class="chip mins${draft.est && ![10, 15, 20, 30, 45, 60, 90, 120, 180].includes(draft.est) ? ' on' : ''}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="tk-mins" value="${draft.est && ![10, 15, 20, 30, 45, 60, 90, 120, 180].includes(draft.est) ? draft.est : ''}" placeholder="Other"> min</label></div>
    <p class="hint tk-tmr">⏱ Group: <b data-tk-auto>${auto ? `${h(auto.icon || '')} ${h(showName(auto))}` : 'none'}</b> · <button class="link small" data-act="tk-apick">change</button> · <button class="link small" data-act="tk-rep">🔁 Repeat it</button></p>
    ${draft.pick ? `<div class="chips" style="margin:4px 0 10px">${timerable().map(x => `<button class="chip${auto?.id === x.id ? ' on' : ''}" data-act="tk-aset" data-v="${x.id}">${h(x.icon || '')} ${h(showName(x))}</button>`).join('')}<button class="chip${draft.m === 'none' ? ' on' : ''}" data-act="tk-aset" data-v="none">No group</button><button class="chip" data-act="tk-mnew">＋ New group</button></div>` : ''}
    ${draft.mnew ? `<div class="card tk-mnew" data-key="tk-mnew" style="padding:10px 12px;margin:0 0 10px"><div class="lbl" style="margin-top:0">A new Category</div>
      <div class="hstack" style="gap:8px"><input class="in sm em" style="width:48px;padding:0;text-align:center" data-in="tk-mi" value="${h(draft.mnew.icon)}" aria-label="Icon"><input class="in" data-in="tk-mn" value="${h(draft.mnew.name)}" placeholder="Name, e.g. Chores" aria-label="Group name"></div>
      <div class="chips flat" style="margin:8px 0">${[['good', 'Counts as productive'], ['bad', 'Leisure']].map(([k, l]) => `<button class="chip${draft.mnew.kind === k ? ' on' : ''}" data-act="tk-mk" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="hstack" style="gap:8px"><button class="btn sm primary" data-act="tk-madd">Add group</button><button class="btn sm" data-act="tk-mnew">Cancel</button></div></div>` : ''}
    <div class="tk-2"><button class="btn primary" data-act="tk-add">${ed ? 'Save' : draft.d > t0 ? 'Plan it' : 'Add'}</button>${ed ? '<button class="btn danger" data-act="tk-del">Remove</button>' : draft.d === t0 && !draft.at && draft.when !== 'wake' ? '<button class="btn" data-act="tk-add" data-go="1">Add & start now</button>' : ''}</div>`;
}
INPUT['tk-note'] = el => { if (draft) draft.note = el.value; };
INPUT['tk-sub'] = el => { if (draft) draft.subTxt = el.value; };
ACT['tk-star'] = () => { if (!draft) return; keepName(); draft.star = !draft.star; haptic(); refreshSheet(); };
ACT['tk-xo'] = () => { if (!draft) return; keepName(); draft.xo = !draft.xo; haptic(); refreshSheet(); if (draft.xo) setTimeout(() => document.querySelector('[data-in="tk-note"]')?.focus(), 120); };
ACT['tk-nloff'] = () => { if (!draft) return; keepName(); draft.nlOff = true; refreshSheet(); };
CHANGE['tk-date'] = el => { if (!draft || !el.value) return; keepName(); draft.d = el.value < today() ? today() : el.value; haptic(); refreshSheet(); };
// Return in the name box saves, like a native form.
addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target?.matches?.('[data-in="tk-name"]') && draft) { e.preventDefault(); ACT['tk-add']({ dataset: {} }); } });
INPUT['tk-name'] = el => { if (!draft) return; draft.name = el.value; const nl = document.querySelector('[data-tk-nl]'); if (nl) nl.innerHTML = nlHint(el.value); const a = draft.m ? null : autoTimer(el.value), b = document.querySelector('[data-tk-auto]'); if (b && !draft.m) b.textContent = a ? `${a.icon || ''} ${showName(a)}` : 'none'; };
const keepName = () => { if (!draft) return; const q = k => document.querySelector(`[data-in="${k}"]`)?.value; const v = q('tk-name'), n = q('tk-note'), b = q('tk-sub'); if (v != null) draft.name = v; if (n != null) draft.note = n; if (b != null) draft.subTxt = b; };
ACT['tk-day'] = el => { if (!draft) return; keepName(); draft.d = el.dataset.v; haptic(); refreshSheet(); };
ACT['tk-when'] = el => { if (!draft) return; keepName(); const v = el.dataset.v; draft.when = v; if (v !== 'at') draft.at = ''; else if (!draft.at) draft.at = ''; haptic(); refreshSheet(); if (v === 'at') setTimeout(() => document.querySelector('[data-ch="tk-at"]')?.focus(), 200); };
CHANGE['tk-at'] = el => { if (!draft) return; draft.at = el.value || ''; draft.when = draft.at ? '' : 'at'; };
ACT['tk-slot'] = el => { if (!draft || !el.dataset.v) return; keepName(); draft.at = el.dataset.v; draft.when = 'at'; haptic(); refreshSheet(); };
ACT['tk-alarm'] = el => { if (!draft) return; keepName(); draft.alarm = +el.dataset.v; haptic(); refreshSheet(); };
ACT['tk-order'] = el => { if (!draft) return; keepName(); draft.order = +el.dataset.v || 0; haptic(); refreshSheet(); };
ACT['tk-pgp'] = el => { if (!draft) return; const x = pgItems(today()).filter(y => !isDone(today(), y.key))[+el.dataset.i]; if (!x) return; draft.name = x.name; draft.est = x.est; draft.m = 'study'; draft.pg = x.pg.k; if (x.at) draft.at = x.at; haptic(); refreshSheet(); };
ACT['tk-rep'] = () => { if (!draft) return; keepName(); const x = { name: draft.name, est: draft.est, m: draft.m || undefined, at: draft.at || '', when: draft.when === 'wake' ? 'wake' : undefined, alarm: draft.at ? draft.alarm : undefined, order: draft.at && +draft.order ? +draft.order : undefined }; openRepeat(null, x); }; // replaces the task sheet in place (backdrop stays; the task sheet's onClose runs)
ACT['tk-est'] = el => { if (!draft) return; keepName(); draft.est = draft.est === +el.dataset.v ? null : +el.dataset.v; haptic(); refreshSheet(); };
CHANGE['tk-mins'] = el => { if (!draft) return; keepName(); const v = Math.round(+el.value); draft.est = v >= 1 ? Math.min(600, v) : null; haptic(); refreshSheet(); };
ACT['tk-del'] = () => { if (!draft?.id) return; const d = draft.d0, id = draft.id; closeSheet(); ACT['tk-drop']({ dataset: { d, id } }); };
ACT['tk-apick'] = () => { if (draft) { keepName(); draft.pick = !draft.pick; refreshSheet(); } };
// A group that doesn't exist yet, made right here; the task then uses it.
const MCOL = ['#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#f43f5e', '#a78bfa', '#2dd4bf', '#eab308', '#fb7185', '#22c55e'];
ACT['tk-mnew'] = () => { if (!draft) return; keepName(); draft.mnew = draft.mnew ? null : { name: '', icon: '⏱', kind: 'good' }; haptic(); refreshSheet();
  if (draft.mnew) setTimeout(() => document.querySelector('[data-in="tk-mn"]')?.focus(), 80); };
INPUT['tk-mn'] = el => { if (draft?.mnew) draft.mnew.name = el.value; };
INPUT['tk-mi'] = el => { if (draft?.mnew) draft.mnew.icon = el.value; };
ACT['tk-mk'] = el => { if (!draft?.mnew) return; keepName(); draft.mnew.kind = el.dataset.v; haptic(); refreshSheet(); };
ACT['tk-madd'] = () => {
  if (!draft?.mnew) return; keepName();
  const n = String(draft.mnew.name || '').trim(); if (!n) { toast('Give the group a name'); return; }
  const same = active('moments').find(m => [m.name, m.alias].some(x => String(x || '').trim().toLowerCase() === n.toLowerCase()));
  if (same) { draft.m = same.id; draft.mnew = null; draft.pick = false; toast(`${showName(same)} already exists: using it`); refreshSheet(); return; }
  const m = { id: `m${uid()}`, name: n, alias: n, icon: String(draft.mnew.icon || '').trim() || '⏱', color: MCOL[(S.lists.moments || []).length % MCOL.length], kind: draft.mnew.kind === 'bad' ? 'bad' : 'good' };
  (S.lists.moments ||= []).push(m); draft.m = m.id; draft.mnew = null; draft.pick = false;
  haptic(); save(); toast(`New group: ${m.icon} ${n}`); refreshSheet();
};
ACT['tk-aset'] = el => { if (!draft) return; draft.m = el.dataset.v; draft.pick = false; haptic(); refreshSheet(); };
ACT['tk-us'] = el => { if (!draft) return; const s = usualTasks(draft.d)[+el.dataset.i]; if (!s) return; draft.name = s.name; draft.est = s.real || s.est || null; draft.m = s.m || null; haptic(); refreshSheet(); };
ACT['tk-add'] = el => {
  if (!draft) return; keepName(); let name = (draft.name || '').trim();
  if (!name) { toast('Name it first'); return; }
  let at = document.querySelector('[data-ch="tk-at"]')?.value || draft.at || '';
  const q = draft.nlOff ? null : parseQuick(name);
  if (q?.found) { name = q.name; if (q.d) draft.d = q.d; if (q.at) { at = q.at; draft.when = ''; } if (q.wake) { draft.when = 'wake'; at = ''; } if (q.est) draft.est = q.est; if (q.star) draft.star = true; }
  if (draft.when === 'at' && !at) { toast('Pick the time first'); return; }
  if (draft.id) { saveEdit(name, at); return; }
  const t = addTask(draft.d, name, draft.est, draft.m, { at, when: draft.when, pg: draft.pg, star: draft.star, note: (draft.note || '').trim(), sub: subOf(draft.subTxt).map(n => ({ id: uid(), n })) });
  if (at && +draft.alarm !== 10) t.alarm = +draft.alarm;
  if (at && +draft.order > 0) t.order = +draft.order;
  const key = `t:${t.id}`, go = !!el.dataset.go && draft.d === today();
  const d = draft.d; haptic(2); commit(); closeSheet();
  if (go) { play(key); return; }
  const when = t.when === 'wake' ? ' · first thing after waking' : at ? ` · ${hm(hhmm(at))}${alarmOf(t) >= 0 ? `, alarm ${alarmOf(t) ? `${alarmOf(t)} min before` : 'at the time'}` : ''}${orderOf(t) ? `, order ${orderOf(t)} min before` : ''}` : '';
  toast(`${d === addDays(today(), 1) ? 'Tomorrow' : d > today() ? fmtDay(d) : 'Added'} · ${t.name}${when}`);
};
// Saving an edited one-off task: same id, so its tick, time taken and timer history stay with it.
function saveEdit(name, at) {
  const r0 = day(draft.d0), t = (r0.tasks || []).find(x => x.id === draft.id); if (!t) { closeSheet(); return; }
  t.name = name.slice(0, 80); if (draft.est) t.est = draft.est; else delete t.est;
  if (draft.m) t.m = draft.m; else delete t.m;
  if (draft.when === 'wake') { t.when = 'wake'; delete t.at; } else { delete t.when; if (at) t.at = at; else delete t.at; }
  if (t.at && +draft.alarm !== 10) t.alarm = +draft.alarm; else delete t.alarm;
  if (t.at && +draft.order > 0) t.order = +draft.order; else delete t.order;
  if (draft.star) t.star = 1; else delete t.star;
  const nt = (draft.note || '').trim(); if (nt) t.note = nt.slice(0, 600); else delete t.note;
  const L = subOf(draft.subTxt); if (L.length) t.sub = L.map(n => (t.sub || []).find(y => y.n === n) || { id: uid(), n }); else delete t.sub;
  if (draft.d !== draft.d0) moveTask(draft.d0, t.id, draft.d);
  const { d, d0 } = draft; stampDay(d0); haptic(2); commit(); closeSheet();
  toast(`Saved · ${t.name}${d !== d0 ? ` · moved to ${d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : fmtDay(d)}` : ''}`);
}
export const openEdit = (d, id) => openAdd(d, { id });
// Move a one-off task to another day: same id, so its tick, time and timer history go with it.
export function moveTask(d0, id, d1) {
  if (d0 === d1) return null; const r0 = day(d0), t = (r0.tasks || []).find(x => x.id === id); if (!t) return null;
  const r1 = day(d1), k = `t:${t.id}`; r0.tasks = r0.tasks.filter(x => x !== t); r1.tasks = [...(r1.tasks || []), t];
  for (const f of ['c', 'tm']) if (r0[f]?.[k] != null) { (r1[f] ||= {})[k] = r0[f][k]; delete r0[f][k]; }
  for (const f of ['x:', 'l:', 's:']) delete r0.c?.[f + k];
  if (r0.run?.k === k) delete r0.run;
  stampDay(d0); stampDay(d1); return t;
}
ACT['tk-new'] = el => openAdd(el?.dataset?.d || today());
ACT['tk-carry'] = () => { const n = carry(); haptic(); commit(); toast(n ? `${n} moved to today` : 'Nothing left over'); };
ACT['tk-drop'] = el => { const d = el.dataset.d || today(), id = el.dataset.id, t = (peekDay(d)?.tasks || []).find(x => x.id === id); if (!t) return; dropTask(d, id); haptic(); commit(); toast(`Removed · ${t.name}`, () => { const r = day(d); r.tasks = [...(r.tasks || []), t]; if (t.rem) S.settings.calGone = (S.settings.calGone || []).filter(x => x !== t.rem); stampDay(d); commit(); }); };
ACT['tk-ask'] = () => { S.settings.askTime = S.settings.askTime === false; touch('settings'); haptic(); commit(); };

// Pick the timer a task belongs to (from its page).
let linkFor = null;
export function openLink(d, key) { linkFor = { d, key }; openSheet(linkView, { onClose: () => { linkFor = null; } }); }
function linkView() {
  if (!linkFor) return ''; const t = taskBy(linkFor.d, linkFor.key); if (!t) return '';
  const m = timerOf(t.it), auto = autoTimer(t.name);
  return `<h3>Which Category?</h3><p class="lead">"${h(t.name)}" belongs to this Category: time spent on it counts toward its totals.</p>
    <div class="chips">${timerable().map(x => `<button class="chip${m?.id === x.id ? ' on' : ''}" data-act="tk-lset" data-v="${x.id}">${h(x.icon || '')} ${h(showName(x))}${auto?.id === x.id ? ' · from its name' : ''}</button>`).join('')}<button class="chip${!m ? ' on' : ''}" data-act="tk-lset" data-v="none">No group</button></div>`;
}
ACT['tk-lset'] = el => { if (!linkFor) return; setLink(linkFor.d, linkFor.key, el.dataset.v); haptic(); commit(); closeSheet(); };

/* ---------- repeats: habits, routines and weekly chores ---------- */
// S.lists.repeats: { id, name, icon, est (min), m (timer), at ('HH:MM'), days ([0–6], 0 = Sunday;
// none = every day) or n (every n days), items (Floor ids a routine covers), auto ('steps:8000'),
// pause (off until that day; '9999-12-31' = until you resume) }.
export const repeats = () => active('repeats');
const dow = d => parseD(d).getDay();
// Done, or skipped ("skip this one"): either way the next one counts from that day.
const dealt = (rp, x) => chk(x, `r:${rp.id}`) || !!peekDay(x)?.c?.[`x:r:${rp.id}`];
const lastBefore = (rp, d) => { for (let i = 1; i <= 120; i++) { const x = addDays(d, -i); if (dealt(rp, x)) return x; } return null; };
// On the list for day d (and since when): every day, on its weekdays, or n days after it was last
// done. A chore on one or two days a week stays on the list until done, up to its next day.
export function dueOn(rp, d, raw) {
  if (rp.start && d < rp.start) return null;
  if (rp.pause && d < rp.pause) return null; // paused until that day
  if (rp.until && d > rp.until) return null; // ended
  if (!raw && peekDay(d)?.c?.[`x:r:${rp.id}`]) return null; // skipped today
  // Every n days: from the last time it was done (or skipped), never before its "next due" day.
  if (rp.n) {
    if (chk(d, `r:${rp.id}`)) return { since: d };
    const L = lastBefore(rp, d), byL = L ? addDays(L, +rp.n) : null;
    const nx = rp.next ? (L && L >= rp.next ? byL : rp.next) : byL || d;
    return nx <= d ? { since: nx } : null;
  }
  if (!rp.days?.length) return { since: d };
  let o = null; for (let i = 0; i < 7; i++) { const x = addDays(d, -i); if (rp.days.includes(dow(x))) { o = x; break; } }
  if (!o) return null; if (o === d) return { since: d };
  if (rp.days.length > 2 || (rp.start && o < rp.start)) return null; // not overdue from before it existed
  for (let x = o; x < d; x = addDays(x, 1)) if (dealt(rp, x)) return null;
  if (rp.pause && o < rp.pause) return null;
  return { since: o };
}
export const scheduleText = rp => {
  const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], at = rp.at ? ` · ${hm(hhmm(rp.at))}` : '';
  const u = rp.until ? ` · until ${fmtDay(rp.until)}` : '';
  if (rp.n) return `Every ${rp.n} days${at}${u}`;
  if (!rp.days?.length || rp.days.length === 7) return `Every day${at}${u}`;
  const s = [...rp.days].sort(); if (s.join() === '1,2,3,4,5') return `Weekdays${at}${u}`; if (s.join() === '0,6') return `Weekends${at}${u}`;
  return `${s.map(i => W[i]).join(', ')}${at}${u}`;
};
export const FOREVER = '9999-12-31';
export const pauseText = rp => rp?.pause && rp.pause > today() ? (rp.pause === FOREVER ? 'Paused' : `Paused until ${fmtDay(rp.pause)}`) : '';
// The next time it comes up (today if it's open today), ignoring a skip on that day itself.
export function nextOf(rp, from = today()) {
  for (let i = 0; i <= 120; i++) { const x = addDays(from, i); if (i === 0 && chk(x, `r:${rp.id}`)) continue; const u = dueOn(rp, x, true); if (u && (u.since === x || i === 0)) return x; }
  return null;
}

/* ---------- a routine's steps ---------- */
// rp.steps: [{ n (name, for a plain step), f (a Floor id), min }] in order. A routine made before
// steps existed plays its Floor items in order. Minutes: what you set, else how long it usually
// takes you, else a guess from the name.
const GUESS = [[/brush|teeth/i, 3], [/shower|bath/i, 10], [/skin/i, 4], [/out of bed|feet on|wake|get up|up for/i, 2], [/jhaadu|sweep|pocha|mop|room|clean/i, 10], [/hair|oil/i, 5], [/bed/i, 3], [/table|desk/i, 5], [/shave|groom/i, 5], [/dress|clothes|ready|iron/i, 10], [/breakfast|eat|meal/i, 15], [/water|glass/i, 1], [/stretch|pray|meditat|breath/i, 5]];
export const guessMin = n => { const m = nameMins(n); if (m) return m; for (const [re, v] of GUESS) if (re.test(n || '')) return v; return 5; };
export const floorMin = (f, d = today()) => usualOf(`f:${f.id}`, d) || +f.est || guessMin(f.name);
// A step never vanishes: its Floor item may be archived, off the Floor or deleted, and it stays a step
// (name and icon come from the item, else the snapshot on the step, else a default). f is kept only
// while the item is really on the Floor; otherwise ref keeps its identity and ticking counts here only.
const STEP_DEF = { brush: ['Brush', '🪥'], shower: ['Freshen up', '🚿'] };
export function stepsOf(rp, d = today()) {
  const L = rp?.steps?.length ? rp.steps : (rp?.items || []).map(id => ({ f: id }));
  return L.map(s => {
    const id = s.f || s.ref || null, fl = id ? (S.lists.floor || []).find(x => x.id === id) : null, def = id ? STEP_DEF[id] : null;
    const live = !!fl && !fl.archived && fl.onFloor !== false && (!fl.grad || d < fl.grad);
    const n = String(fl?.name || s.n || def?.[0] || 'Step');
    const o = { n, f: live ? fl.id : null, icon: fl?.icon || s.icon || def?.[1] || '•', min: +s.min || (fl ? floorMin(fl, d) : guessMin(n)) };
    if (id && !live) o.ref = id;
    if (s.tid) o.tid = s.tid;
    return o;
  });
}
// One-time, safe to repeat: every step gets its name and icon written on it.
export function backfillRoutineSteps() {
  let n = 0;
  for (const rp of S.lists.repeats || []) for (const s of rp.steps || []) {
    const id = s.f || s.ref; if (!id) continue;
    const fl = (S.lists.floor || []).find(x => x.id === id), def = STEP_DEF[id];
    const nm = fl?.name || def?.[0], ic = fl?.icon || def?.[1];
    if (!s.n && nm) { s.n = nm; n++; }
    if (!s.icon && ic) { s.icon = ic; n++; }
  }
  // Plain steps (a name, no item behind it) join the one shared library: match an item by name or make an off-Floor one.
  const lib = (S.lists.floor ||= []);
  for (const rp of S.lists.repeats || []) for (const s of rp.steps || []) {
    if (s.f || s.ref || s.tid || !String(s.n || '').trim()) continue;
    const nm = String(s.n).trim().toLowerCase();
    let it = lib.find(x => !x.archived && String(x.name).toLowerCase() === nm) || lib.find(x => String(x.name).toLowerCase() === nm);
    if (!it) { it = { id: uid(), name: String(s.n).trim(), icon: s.icon && s.icon !== '•' ? s.icon : '•', est: +s.min || guessMin(s.n), onFloor: false }; lib.push(it); }
    s.f = it.id; if (!s.icon) s.icon = it.icon; n++;
  }
  if (n) touch('lists');
  return n;
}
// Make the steps editable: the list written out, minutes included.
export const ownSteps = R => { if (!R.steps?.length) R.steps = stepsOf(R).map(s => ({ ...(s.f || s.ref ? { f: s.f || s.ref } : {}), ...(s.tid ? { tid: s.tid } : {}), n: s.n, icon: s.icon, min: s.min })); return R.steps; };
// A routine (a repeat with steps) is as long as its steps: its length is never set by hand.
// Another routine has this Floor item as a step too (brushing in the morning and at night).
export const sharedStep = (d, key, id) => repeats().some(rp => `r:${rp.id}` !== key && isRoutine(rp) && stepsOf(rp, d).some(s => s.f === id));
// Which routine a ticked Floor item belongs to when two routines share it: the one whose time is
// nearest to when it was ticked (brushing at 10:41a is the Morning routine's, not tonight's 12:30a).
// With no tick time, the earliest. A Floor item only one routine has is simply that routine's.
export function floorOwner(d, id) {
  const wd = parseD(d).getDay(), L = repeats().filter(rp => isRoutine(rp) && (!rp.days || rp.days.includes(wd)) && stepsOf(rp, d).some(s => s.f === id));
  if (L.length <= 1) return L[0] ? `r:${L[0].id}` : null;
  const at = rp => { const l = peekDay(d)?.c?.[`l:r:${rp.id}`] || rp.at; return /^\d{1,2}:\d{2}$/.test(l || '') ? slot(+l.split(':')[0] * 60 + +l.split(':')[1]) : 0; };
  const dt = +peekDay(d)?.c?.[`dt:f:${id}`] || 0, m = dt ? minIn(d, dt) : null;
  const best = [...L].sort((x, y) => (m == null ? at(x) - at(y) : Math.abs(at(x) - m) - Math.abs(at(y) - m)))[0];
  return `r:${best.id}`;
}
export const isRoutine = rp => !!(rp?.items?.length || rp?.steps?.length);
export const routineMin = (rp, d = today()) => stepsOf(rp, d).reduce((a, x) => a + x.min, 0) || null;
// Each step's clock time, from the routine's start (its time, or when you got up), one after another.
export function stepTimes(rp, d = today()) {
  const L = stepsOf(rp, d), w = rp.when === 'wake' ? wakeAt(d) : null;
  let m = rp.at ? slot(hhmm(rp.at)) : w ? minIn(d, w) : null;
  return L.map(x => { const o = { ...x, at: m }; if (m != null) m += x.min; return o; });
}
// A step a minute longer or shorter (from the task menu or Edit repeat); the routine's length follows.
export function bumpStep(rp, i, dv) {
  const L = ownSteps(rp), x = L[i]; if (!x) return false;
  x.min = Math.max(1, Math.min(600, (+x.min || stepsOf(rp)[i]?.min || 5) + dv));
  // Off-the-Floor steps never go into the Floor items the routine ticks (same rule as stepsChanged).
  rp.est = routineMin(rp); rp.autoEst = 1; rp.items = L.filter(y => y.f && (S.lists.floor || []).find(z => z.id === y.f)?.onFloor !== false).map(y => y.f);
  return true;
}

/* ---------- habits that track themselves ---------- */
// From the name ("Study 3h", "8k steps", "140g protein", "3L water", "Gym", "Duty", "Sleep 7h"),
// or it.auto. Done by itself when PG27, the Watch, your meals or your timers say so.
// Duty and gym only when the name is the thing itself ("Duty", "Hospital duty", "Gym"), so
// "Write duty notes" or "Buy gym shoes" stay plain to-dos you tick yourself.
const AUTO = [['duty', /^\W*((go to|on|hospital|ward|opd|casualty|night|morning|evening)\s+)?duty\b/i], ['study', /\b(study|studying|anki|q-?bank|revis\w*)\b/i], ['steps', /\bsteps?\b/i], ['protein', /\bprotein\b/i], ['water', /\bwater\b/i], ['sleep', /\bsleep\b/i], ['gym', /^\W*((go to( the)?|hit the|morning|evening|push|pull|leg|upper|lower|chest|back|arms?)\s+)?(gym|workout|lift\w*|training)\b/i]];
const goalFrom = (k, n) => {
  const num = re => { const m = re.exec(n); return m ? +m[1] : null; };
  if (k === 'study' || k === 'sleep') return nameMins(n);
  if (k === 'steps') { const kk = num(/(\d+(?:\.\d+)?)\s*k\b/i); return kk ? Math.round(kk * 1000) : num(/(\d{3,6})\s*steps/i); }
  if (k === 'protein') return num(/(\d{2,3})\s*g\b/i);
  if (k === 'water') { const l = num(/(\d+(?:\.\d+)?)\s*l\b/i); return l ? Math.round(l * 1000) : num(/(\d{3,4})\s*ml\b/i); }
  return null;
};
// A day's study goal: your "Study 3h" to-do when you have one, else the week's goal spread over 7 days.
export const studyGoalDay = () => { const rp = repeats().find(x => autoOf(x)?.k === 'study'); if (rp && autoOf(rp).v) return autoOf(rp).v; const t = today(), mon = addDays(t, -((parseD(t).getDay() + 6) % 7)), pw = pgWeek(mon); return (pw ? (pw.need || pw.min) : Math.max(1, +S.settings.studyWeek || 14) * 60) / 7; };
export function autoOf(it) {
  if (!it || it.auto === 'none') return null;
  if (it.auto) { const [k, v] = String(it.auto).split(':'); return { k, v: +v || null }; }
  for (const [k, re] of AUTO) if (re.test(it.name || '')) { const v = goalFrom(k, it.name); if (k === 'gym' || k === 'duty' || v) return { k, v }; }
  return null;
}
const loc = n => Math.round(n).toLocaleString('en-IN');
// Steps: the most any source counted (the Watch via the Health Shortcut, PG27's Health, or the
// iPhone's own step counter, which needs no Apple Health).
export function stepsSrc(d) {
  const o = S.health[d] || {}, L = [[+o.steps || 0, 'Apple Watch'], [+pgDay(d)?.steps || 0, 'PG27 Health'], [+o.psteps || 0, 'iPhone']].sort((a, b) => b[0] - a[0]);
  return { v: L[0][0], src: L[0][0] ? L[0][1] : 'iPhone' };
}
// The goals that tick themselves (steps, water, protein, study, gym, duty, sleep): the moment one
// is reached it gets its tick time, once, so Flow and History show when. Returns the new ones.
export function autoTicks(d = today()) {
  const out = []; let r = null;
  for (const t of tasksOn(d)) {
    if (!['plan', 'repeat'].includes(t.kind) || timerOf(t.it)?.vault || !autoOf(t.it)) continue;
    if (peekDay(d)?.c?.[`dt:${t.key}`] || peekDay(d)?.c?.[`x:${t.key}`] || !autoProg(t.it, d)?.done) continue;
    r = r || day(d); r.c[`dt:${t.key}`] = Date.now(); out.push(t);
  }
  // A to-do's own timer (day.run) cut off by a Map timer started after it (a tile, Duty, a routine
  // step on a Map timer) was left "live" forever, so nothing below could tick it. It ends there, as a pause.
  { const x = runOf(), rb = running(); if (x && rb && !rb.task && rb.a > x.a) { endRun(false, rb.a); r = r || day(x.d); } }
  // A plain to-do (Breakfast - Shake) is done, ticked here once at its timer's end, so isDone (the
  // check, the strikethrough, ✓ done, X/Y) says so, when its timer started and either
  //  (a) ran its full planned length, or
  //  (b) isn't running any more, has a stopped block, and its planned end (at + est) has passed:
  //      you moved on to the next thing (a routine's next step, another to-do) without the tick.
  // Routines finish by their steps, never by the clock; a tick you took off (nt:) stays off.
  const lt = liveTask(), nowS = d === today() ? slot(nowMin()) : d < today() ? 1e5 : -1;
  for (const t of tasksOn(d)) {
    if (!['plan', 'repeat'].includes(t.kind) || isRoutine(t.it) || timerOf(t.it)?.vault || autoOf(t.it)) continue;
    const c = peekDay(d)?.c || {}, est = +t.est || 0;
    if (!(est > 0) || c[t.key] || c[`x:${t.key}`] || c[`nt:${t.key}`] || (lt?.key === t.key && lt.d === d) || runOf()?.k === t.key) continue;
    if (isDone(d, t.key)) continue;
    const took = tookOf(d, t.key), stopped = S.blocks.filter(b => b.task === t.key && b.b != null && dayOf(b.a) === d);
    const m0 = /^(\d{1,2}):(\d{2})/.exec(String(c[`l:${t.key}`] || t.at || '')), at = m0 ? slot(+m0[1] * 60 + +m0[2]) : null;
    const full = took >= est, movedOn = took > 0 && (stopped.length > 0 || c[`re:${t.key}`]) && at != null && nowS >= at + est;
    if (!full && !movedOn) continue;
    const end = Math.max(0, +c[`re:${t.key}`] || 0, ...stopped.map(b => b.b));
    tick(d, t.key, true, end || Date.now()); r = r || day(d); out.push(t);
  }
  if (r) stampDay(d);
  return out;
}
export function autoProg(it, d) {
  const a = autoOf(it); if (!a) return null;
  const P = (have, need, text, src) => ({ have, need, done: need ? have >= need : have > 0, text, src, frac: need ? Math.min(1, have / need) : have > 0 ? 1 : 0 });
  switch (a.k) {
    case 'study': { const m = paint(d).totals.study || 0; return P(m, a.v, `${dur(m)} of ${dur(a.v)}`, 'PG27 + timers'); }
    case 'steps': { const s = stepsSrc(d); return P(s.v, a.v, `${loc(s.v)} of ${loc(a.v)} steps`, s.src); }
    case 'protein': { const v = protein(d); return P(v, a.v, `${v} of ${a.v} g`, 'your meals'); }
    case 'water': { const v = water(d); return P(v, a.v, `${(v / 1000).toFixed(1)} of ${(a.v / 1000).toFixed(1)} L`, 'your water'); }
    case 'sleep': { const s = sleepHours(d), v = s ? Math.round(s.h * 60) : 0; return P(v, a.v, s ? `${dur(v)} of ${dur(a.v)}` : 'No night yet', s?.src || 'Apple Watch'); }
    case 'gym': { const m = paint(d).totals.gym || 0, w = +S.health[d]?.wcount || 0, g = setsOn(d);
      // A workout in progress isn't done until its last exercise is (or the timer stops).
      const G = gymOn(d), plan = peekDay(d)?.gymT && G.length, all = plan && G.every(e => (e.s || []).length >= (e.t?.sets || 3)), live = running()?.c === 'gym' && d === today();
      if (plan && live && !all) { const n = G.filter(e => (e.s || []).length >= (e.t?.sets || 3)).length; return P(n, G.length, `${n} of ${G.length} exercises`, 'Gym log'); }
      return { ...P(all || (!live && (m >= 20 || w > 0 || g > 0)) ? 1 : 0, 0, g ? `${g} sets logged` : m ? `${dur(m)} on the Gym timer` : w ? 'Workout on the Watch' : 'Not yet', g ? 'Gym log' : w ? 'Apple Watch' : 'Gym timer') }; }
    case 'duty': { const x = dutyAttend(d); return { ...P(x?.s === 'in' ? 1 : 0, 0, x ? (x.s === 'in' ? (x.part ? `On duty ${dur(x.part.mins)}` : 'On duty') : x.s === 'leave' ? 'On leave' : 'Missed') : 'No answer in PG27 yet', x?.src === 'timer' ? 'Duty timer' : 'PG27') }; }
  }
  return null;
}

/* ---------- the doctor you're building: six things, this week ---------- */
// Each day of the week: 1 done · 2 halfway · 0 missed · 3 still ahead today · 4 on leave ·
// 5 duty with no answer in PG27 · null nothing to count (a rest day, no data, a day to come).
export const PILLARS = [['duty', '🩺', 'Duty'], ['gym', '🏋️', 'Gym'], ['fuel', '🍗', 'Fuel'], ['sleep', '😴', 'Sleep'], ['study', '📚', 'Study'], ['clean', '🧼', 'Clean']];
const wkMemo = { key: '', v: null };
export function doctorWeek(d = today()) {
  const key = `${d}|${evVersion()}|${pgCache()?.at || 0}|${S.events.length}|${S.blocks.length}|${Object.keys(S.days).length}|${S.days[d]?.t || 0}|${S.settings.kcalGoal}|${S.settings.proteinGoal}|${Math.floor(Date.now() / 6e5)}`;
  if (wkMemo.key === key) return wkMemo.v;
  const mon = addDays(d, -((parseD(d).getDay() + 6) % 7)), cur = week(mon, d), prev = week(addDays(mon, -7), addDays(mon, -1));
  wkMemo.key = key; wkMemo.v = { ...cur, last: prev.score };
  return wkMemo.v;
}
function week(mon, d) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), t = today();
  const pg = +S.settings.proteinGoal || 140, sg = +S.settings.sleepGoal || 7.5, sd = studyGoalDay();
  const gymRp = repeats().find(rp => autoOf(rp)?.k === 'gym');
  const gymDay = x => !!gymRp && (!gymRp.days?.length || gymRp.days.includes(parseD(x).getDay())) && (!gymRp.start || x >= gymRp.start);
  const on = x => x >= (S.settings.start || '0000');
  const ahead = (x, v) => x === t && x <= d ? 3 : v;
  const F = {
    duty: x => { const a = dutyAttend(x), pl = dutyPlanned(x); if (a?.s === 'in') return 1; if (a?.s === 'leave') return 4; if (a) return 0; if (!pl) return null; return x < t ? 5 : 3; },
    gym: x => autoProg({ auto: 'gym' }, x)?.done ? 1 : gymDay(x) ? (x < t ? 0 : 3) : null,
    // Protein, and the calories too once there's a target (the bulk needs both).
    fuel: x => { if (x > t) return null; const v = protein(x), kg = kcalGoal(), k = kcal(x), okK = !kg || k >= kg * 0.9; return v >= pg * 0.9 && okK ? 1 : ahead(x, v >= pg / 2 || (kg && k >= kg / 2) ? 2 : 0); },
    sleep: x => { if (x > t) return null; const s = sleepHours(x); return !s ? null : s.h >= sg - 0.25 ? 1 : s.h >= sg - 1.5 ? 2 : 0; },
    study: x => { if (x > t) return null; const m = paint(x).totals.study || 0; return m >= sd ? 1 : ahead(x, m >= sd / 2 ? 2 : 0); },
    clean: x => { if (x > t) return null; const fl = floorOn(x); if (!fl.length) return null; const n = fl.filter(f => floorDone(x, f)).length; return n >= fl.length ? 1 : ahead(x, n * 2 >= fl.length ? 2 : 0); },
  };
  let have = 0, need = 0;
  const p = PILLARS.map(([k, i, n]) => {
    const v = days.map(x => (x > d || !on(x) || (x < t && !tracked(x) && k !== 'duty' && k !== 'sleep')) ? (k === 'duty' || k === 'gym') && x > t && x <= addDays(t, 6) ? F[k](x) : null : F[k](x));
    const got = v.reduce((a, x) => a + (x === 1 ? 1 : x === 2 ? 0.5 : 0), 0);
    // The goal for the week: every day for fuel, sleep, study and clean; the days you have duty or gym.
    const goal = k === 'duty' ? v.filter(x => x != null && x !== 4).length : k === 'gym' ? (gymRp ? days.filter(gymDay).length : 4) : 7;
    const due = v.filter(x => x === 0 || x === 1 || x === 2 || x === 5).length;
    have += got; need += due;
    return { k, i, n, v, got, goal, now: d === t ? nowOf(k, t, { pg, sg, sd, gymAt: gymDay(t) && gymRp.at }) : '' };
  });
  return { mon, p, score: need ? Math.round(have / need * 100) : null };
}
// Where each one stands today, in a few words.
function nowOf(k, t, { pg, sd, gymAt }) {
  if (k === 'duty') { const a = dutyAttend(t), pl = dutyPlanned(t); return a ? (a.s === 'in' ? (a.src === 'timer' ? `on duty ${dur(a.part.mins)} (timer) ✓` : 'on duty ✓') : a.s === 'leave' ? 'on leave' : 'missed') : pl ? 'answer in PG27 after duty' : 'no duty today'; }
  if (k === 'gym') { const a = autoProg({ auto: 'gym' }, t); return a?.done ? a.text.toLowerCase() : gymAt ? `at ${hm(hhmm(gymAt))}` : 'not yet'; }
  if (k === 'fuel') { const kg = kcalGoal(); return kg ? `${Math.round(kcal(t)).toLocaleString('en-IN')} of ${kg.toLocaleString('en-IN')} kcal · ${protein(t)} g protein` : `${protein(t)} of ${pg} g protein`; }
  if (k === 'sleep') { const s = sleepHours(t); return s ? `${dur(Math.round(s.h * 60))} last night` : 'no night yet'; }
  if (k === 'study') return `${dur(paint(t).totals.study || 0)} of ${dur(Math.round(sd))}`;
  const fl = floorOn(t); return `${fl.filter(f => floorDone(t, f)).length} of ${fl.length} on the Floor`;
}
export { isPgMuted, mutePg, unmutePg, mutedPg };
// Today's to-dos for the widget: what's planned, repeats and PG27, timed ones by time (no Floor, no reps).
export function widgetTasks(d = today()) {
  // What you planned and PG27's list: not the goals that tick themselves (steps, water, study
  // hours...), and not routines' own steps.
  const tl = tasksOn(d).filter(t => t.kind === 'repeat' || t.kind === 'plan' || t.kind === 'pg').filter(t => !timerOf(t.it)?.vault && !autoOf(t.it));
  const at = t => { const a = laterOf(d, t.key) || t.at; return a ? hhmm(a) : null; };
  // In the day's order: after-midnight times (a 12:30a night routine) go at the end of the day, not
  // the top; ones whose time is well past (missed) come after what's still ahead.
  const M = d === today() ? nowMin() : -1, ord = x => x.at == null ? 9999 : slot(x.at);
  const missed = x => !x.ok && x.at != null && M >= 240 && ord(x) + Math.max(30, x.e || 0) + 30 < M;
  return tl.filter(t => !chk(d, `x:${t.key}`) && !chk(d, `ib:${t.key}`) && !(t.kind === 'pg' && (isPgMuted(t.it?.pg) || t.pg?.muted))).map(t => ({ k: t.key, i: taskIcon(t), n: t.name, at: at(t), w: t.wake ? 1 : 0, e: t.est || null, ok: isDone(d, t.key) ? 1 : 0 }))
    .map(x => missed(x) ? { ...x, ms: 1 } : x)
    .sort((a, b) => a.ok - b.ok || (a.ms || 0) - (b.ms || 0) || ord(a) - ord(b) || b.w - a.w).slice(0, 14);
}

// The Apple Watch menu (DP Watch Shortcut): what to tap, and what each tap sends. Synced with the widget
// snapshot. "*" = whatever is running when the iPhone gets it (a timer started from the Watch isn't in
// the snapshot until the iPhone syncs). Vault timers are never named.
export function watchMenu(d = today()) {
  const lt = liveTask(), lts = lt && lt.d === d ? taskBy(d, lt.key) : null, priv = lt?.m?.vault || (lts && timerOf(lts.it)?.vault);
  const L = [], M = {}, add = (label, v) => { let l = label, i = 2; while (M[l]) l = `${label} (${i++})`; L.push(l); M[l] = v; };
  const name = lts && !priv ? lts.name : 'the running timer';
  if (lt) { add(`✓ Done · ${name}`, 'task_done|*|0'); add(`⏸ Stop · ${name}`, 'task_stop|*|0'); }
  for (const t of widgetTasks(d)) if (!t.ok && t.k !== lt?.key) add(`${t.i} ${t.n}${t.e ? ` · ${dur(t.e)}` : ''}${t.at != null ? ` · ${hm(t.at)}` : ''}`, `task|${t.k}|${t.e || 25}`);
  if (!lt) add('✓ Done · the running timer', 'task_done|*|0');
  const clockOf = ms => hm(minOfDay(ms));
  return { wl: L, wm: M, wh: lt ? `⏱ ${name} since ${clockOf(lt.a)}` : L.length > 1 ? 'Start a timer' : 'Nothing left on today' };
}

/* ---------- making repeats ---------- */
export const PRESETS = [
  { name: 'Morning routine', icon: '🌅', at: '08:00', est: 25, items: ['brush', 'shower', 'am'] },
  { name: 'Night routine', icon: '🌙', at: '23:30', est: 10, items: ['brush', 'pm'] },
  { name: 'Laundry', icon: '🧺', days: [0], est: 60 },
  { name: 'Room deep clean', icon: '🧹', days: [6], est: 45 },
  { name: 'Change bedsheets', icon: '🛏️', n: 14, est: 15 },
  { name: 'Groceries & protein stock', icon: '🛒', days: [6], est: 40 },
  { name: 'Nails & grooming', icon: '✂️', days: [0], est: 15 },
  { name: 'Haircut', icon: '💈', n: 28, est: 45 },
  { name: 'Gym', icon: '🏋️', days: [1, 2, 4, 5], at: '18:30', est: 75 },
  { name: 'Dinner', icon: '🍱', at: '21:00', est: 30, order: 45 },
  { name: 'Walk 8k steps', icon: '👣' },
  { name: '140g protein', icon: '🍗' },
  { name: '3L water', icon: '💧' },
];
let rdraft = null;
const ICONS = ['🔁', '🌅', '🌙', '🪥', '🚿', '🧴', '🧺', '🧹', '🛏️', '🛒', '✂️', '💈', '🏋️', '🏃', '🧘', '🚶', '📚', '🧠', '🩺', '🍗', '🍱', '💧', '💊', '🎸', '📞', '📖', '✍️', '🙏', '🪴', '🍳', '💤'];
const EST = [5, 10, 15, 25, 30, 45, 60, 75, 90, 120, 180], EVERY = [2, 3, 7, 14, 28];
export function openRepeat(id, pre = {}) {
  const rp = id ? (S.lists.repeats || []).find(x => x.id === id) : null;
  rdraft = rp ? JSON.parse(JSON.stringify(rp)) : JSON.parse(JSON.stringify({ name: '', days: [], est: null, at: '', items: [], ...pre }));
  openSheet(repeatView, { onClose: () => { clearTimeout(minT); minT = 0; if (rdraft && isLive()) persist(true); rdraft = null; } });
}
// An existing repeat saves as you change it; a new one waits for Save.
const isLive = () => !!rdraft?.id && (S.lists.repeats || []).some(x => x.id === rdraft.id);
function cleanRepeat(R, name = R.name) {
  const x = { ...R, name: String(name).trim().slice(0, 60) };
  if (!x.id) { x.id = uid(); x.start = today(); }
  delete x.iconPick; delete x.pausePick;
  if (!x.at) { delete x.at; delete x.alarm; delete x.order; } if (!(+x.order > 0)) delete x.order; if (x.when !== 'wake') delete x.when; if (x.noauto !== 1) delete x.noauto; if (x.alarm == null || +x.alarm === 10) delete x.alarm;
  if (!x.m) delete x.m; if (!x.est) delete x.est; if (!x.gp || x.gp === 'next' || timerOf(x)?.id !== 'gym') delete x.gp; if (!x.items?.length) delete x.items; if (!x.steps?.length) delete x.steps; if (!x.n) { delete x.n; delete x.next; } if (!x.next) delete x.next; if (!x.days?.length) delete x.days; if (!x.pause || x.pause <= today()) delete x.pause;
  if (isRoutine(x)) { x.est = routineMin(x); x.autoEst = 1; }
  if (!x.icon) x.icon = timerOf(x)?.icon || '🔁';
  return x;
}
function persist(quiet) {
  if (!rdraft || !isLive() || !String(rdraft.name).trim()) return;
  const L = S.lists.repeats, i = L.findIndex(y => y.id === rdraft.id), x = cleanRepeat(rdraft);
  if (JSON.stringify(L[i]) === JSON.stringify(x)) return;
  L[i] = x; touch('lists'); if (quiet) { save(); app.render(); } else commit();
}
function repeatView() {
  if (!rdraft) return '';
  const R = rdraft, W = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], m = timerOf(R), auto = autoTimer(R.name), a = autoOf(R), fl = active('floor').filter(f => f.id !== 'up' && f.auto !== 'fuel');
  const live = isLive(), d = today(), icon = R.icon || m?.icon || '🔁';
  const chip = (on, act, v, label, cls = '') => `<button class="chip${cls}${on ? ' on' : ''}" data-act="${act}"${v != null ? ` data-v="${h(String(v))}"` : ''}>${label}</button>`;
  const nN = R.n && !EVERY.includes(+R.n), nE = R.est && !EST.includes(+R.est);
  const nx = live ? nextOf(R) : null, skipped = nx && !!peekDay(nx)?.c?.[`x:r:${R.id}`], paused = pauseText(R);
  const manage = live ? `<div class="lbl">This routine</div>
    <div class="card flush rp-manage" data-key="rp-manage">
      ${paused ? '' : `<button class="row" data-act="rp-skipnext"${nx ? '' : ' disabled'}><span class="em">⏭</span><span class="grow"><div class="t">${skipped ? 'Bring the next one back' : 'Skip the next one'}</div><div class="s">${nx ? `${skipped ? 'Skipped: ' : 'Next: '}${nx === d ? 'today' : nx === addDays(d, 1) ? 'tomorrow' : fmtDay(nx)}${R.n && !skipped ? ` · the one after counts from then` : ''}` : 'Nothing coming up'}</div></span></button>`}
      <button class="row" data-act="${paused ? 'rp-resume' : 'rp-pausepick'}"><span class="em">${paused ? '▶️' : '⏸'}</span><span class="grow"><div class="t">${paused ? 'Resume it' : 'Pause it'}</div><div class="s">${paused ? `${paused}. Off Today, the widget and alarms till then` : 'A week of nights, an exam, a trip: it stays, just off your list'}</div></span></button>
      ${R.pausePick && !paused ? `<div class="chips flat rp-pp" data-key="rp-pp">${[[3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, 'A month'], [0, 'Until I resume']].map(([n, l]) => chip(false, 'rp-pause', n, l)).join('')}</div>` : ''}
      <button class="row" data-act="rp-hist"><span class="em">📊</span><span class="grow"><div class="t">History & analysis</div><div class="s">How often it's done, how long it really takes, when you start it</div></span><span class="faint">${'›'}</span></button>
      <button class="row" data-act="rp-dup"><span class="em">⧉</span><span class="grow"><div class="t">Duplicate</div><div class="s">A copy to change: another day, another time</div></span></button>
      <button class="row" data-act="rp-del"><span class="em">🗑</span><span class="grow"><div class="t bad-t">Delete</div><div class="s">Its past ticks stay in your history</div></span></button>
    </div>` : '';
  return `<div class="rp-top" data-key="rp-top"><h3>${live ? 'Edit routine' : 'New routine'}</h3>${live ? '<span class="rp-saved">✓ Saves as you go</span>' : ''}</div>
    ${live ? '' : `<div class="chips draft" style="padding:0 0 12px">${PRESETS.map((p, i) => `<button class="chip" data-act="rp-pre" data-i="${i}">${p.icon} ${h(p.name)}</button>`).join('')}</div>`}
    <div class="rp-name" data-key="rp-name"><button class="rp-ic${R.iconPick ? ' on' : ''}" data-act="rp-icons" aria-label="Change its icon">${h(icon)}</button><input class="in" data-in="rp-name" value="${h(R.name)}" maxlength="60" placeholder="Laundry · Morning routine · Gym" autocomplete="off"></div>
    ${R.iconPick ? `<div class="rp-icons" data-key="rp-icons">${ICONS.map(i => chip(icon === i, 'rp-icon', i, i, ' ic')).join('')}<label class="chip ic any"><input data-in="rp-ic" maxlength="8" placeholder="Any" aria-label="Any emoji"></label></div>` : ''}
    <div class="lbl">Repeats on</div>
    <div class="rp-week" data-key="rp-week" role="group" aria-label="Days of the week">${W.map((w, i) => chip(!R.n && R.days?.includes(i), 'rp-day', i, w, ' rp-d')).join('')}</div>
    <div class="chips flat" style="margin:0 0 12px">${chip(!R.n && !R.days?.length, 'rp-every', 'day', 'Every day')}${chip(!R.n && R.days?.join() === '1,2,3,4,5', 'rp-wk', '1,2,3,4,5', 'Weekdays')}${chip(!R.n && R.days?.join() === '0,6', 'rp-wk', '0,6', 'Weekends')}${EVERY.map(n => chip(+R.n === n, 'rp-n', n, `Every ${n} days`)).join('')}<label class="chip mins${nN ? ' on' : ''}">Every <input type="number" inputmode="numeric" min="2" max="120" data-ch="rp-nn" value="${nN ? R.n : ''}" placeholder="N"> days</label></div>
    ${R.n ? nextBox(R) : ''}
    <div class="chips flat rp-until" data-key="rp-until" style="margin:-4px 0 12px">${chip(!R.until, 'rp-until0', null, 'No end date')}<label class="chip tpick${R.until ? ' on' : ''}">🏁 ${R.until ? `Until ${fmtDay(R.until)}` : 'Until a date…'}<input type="date" data-ch="rp-until" min="${today()}" value="${R.until || ''}" aria-label="Last day"></label></div>
    <div class="lbl">Time</div>
    <div class="chips flat" style="margin:8px 0 8px">${chip(!R.at && R.when !== 'wake', 'rp-anytime', null, 'Any time')}${chip(R.when === 'wake', 'rp-wake', null, '☀️ First thing after waking')}<label class="chip tpick${R.at ? ' on' : ''}">🕐 ${R.at ? hm(hhmm(R.at)) : 'At a time'}<input type="time" data-ch="rp-at" value="${h(R.at || '')}" aria-label="At a time"></label></div>
    ${R.at ? `<div class="chips flat" style="margin:0 0 8px">${[[10, '⏰ 10 min before'], [0, '⏰ At the time'], [30, '⏰ 30 min before'], [-1, 'No alarm']].map(([v, l]) => chip(alarmOf(R) === v, 'rp-alarm', v, l)).join('')}</div>` : ''}
    ${R.at && (MEALISH.test(R.name || '') || +R.order) ? orderBox(R.order, 'rp-order') : ''}
    ${R.at || R.when === 'wake' ? `<label class="tgl-row"><span>Start its timer by itself${R.at ? ` at ${hm(hhmm(R.at))}` : ' when you\'re up'}, and ask if you\'re on it</span><button class="chip${R.noauto ? '' : ' on'}" data-act="rp-auto">${R.noauto ? 'Off' : 'On'}</button></label>` : ''}
    ${R.items?.length || R.steps?.length ? stepsBox(R) : ''}
    ${R.items?.length || R.steps?.length ? '' : `<div class="lbl">How long</div>
    <div class="chips flat" style="margin:8px 0 12px">${EST.map(n => chip(+R.est === n, 'rp-est', n, dur(n))).join('')}<label class="chip mins${nE ? ' on' : ''}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="rp-mins" value="${nE ? R.est : ''}" placeholder="Other"> min</label></div>`}
    <div class="lbl">Category</div>
    <div class="chips flat" style="margin:8px 0 12px">${chip(!R.m, 'rp-m', '', `✨ From its name${auto ? ` · ${h(auto.icon || '')} ${h(showName(auto))}` : ' · none yet'}`)}${timerable().map(x => chip(R.m === x.id, 'rp-m', x.id, `${h(x.icon || '')} ${h(showName(x))}`)).join('')}${chip(R.m === 'none', 'rp-m', 'none', 'No group')}</div>
    ${timerOf(R)?.id === 'gym' ? gymBox(R.gp, 'rp-gp') : ''}
    ${pickerBox(R)}
    ${a ? `<p class="hint">✓ Ticks itself from ${({ study: 'PG27 + your study timers', steps: 'your steps (iPhone, Watch or PG27)', protein: 'the protein in your meals', water: 'your water', sleep: 'your night', gym: 'the Gym timer, your sets, or a Watch workout (or tap ✓ Done)', duty: 'your duty answer in PG27' })[a.k]}.</p>` : ''}
    ${manage}
    <div class="tk-2" style="margin-top:14px">${live ? '<button class="btn primary" data-act="rp-done">Done</button>' : '<button class="btn primary" data-act="rp-save">Save</button>'}</div>`;
}
// Every n days: when the next one is due. Until then it stays off Today and Flow.
function nextBox(R) {
  const d = today(), nx = R.next || null, c = (on, v, l) => `<button class="chip${on ? ' on' : ''}" data-act="rp-next" data-v="${v}">${l}</button>`;
  return `<div class="rp-next" data-key="rp-next"><span class="rp-nl">Next due</span><div class="chips scroll">${c(nx === d, d, 'Today')}${c(nx === addDays(d, 1), addDays(d, 1), 'Tomorrow')}${c(nx === addDays(d, +R.n), addDays(d, +R.n), `In ${R.n} days`)}<label class="chip tpick${nx && ![d, addDays(d, 1), addDays(d, +R.n)].includes(nx) ? ' on' : ''}">📅 ${nx ? fmtDay(nx) : 'Pick a date'}<input type="date" data-ch="rp-next" min="${d}" value="${nx || ''}" aria-label="Next due"></label></div></div>`;
}
ACT['rp-next'] = el => { if (!rdraft) return; keepRName(); rdraft.next = el.dataset.v; haptic(); rr(); };
CHANGE['rp-next'] = el => { if (!rdraft) return; keepRName(); if (el.value) rdraft.next = el.value; else delete rdraft.next; haptic(); rr(); };
// A gym to-do: which workout it runs. Starting it loads the exercises, then it's set → rest → set,
// exercise by exercise, on the Gym screen; the Strength timer runs the whole session.
export function gymBox(gp, act) {
  const v = gp || 'next', np = nextPlan(), chip = (on, a, k, label) => `<button class="chip${on ? ' on' : ''}" data-act="${a}" data-v="${h(k)}">${label}</button>`;
  return `<div class="lbl">Workout</div>
    <div class="chips flat" data-key="gp-box" style="margin:8px 0 6px">${chip(v === 'next', act, 'next', `🔁 Next in rotation · ${h(np[1])}`)}${planList().filter(p => p[0] !== np[0] || v === p[0]).map(p => chip(v === p[0], act, p[0], `${p[3] ? '⭐ ' : ''}${h(p[1])}`)).join('')}${chip(v === 'none', act, 'none', '⏱ Just the timer')}</div>
    <p class="hint" style="margin:0 0 12px">${v === 'none' ? 'Tap ▶ and the Strength timer runs. Log sets on the Gym screen if you want.' : 'Tap ▶: the exercises load, the Gym screen opens on the first one, and each set starts the rest timer. Done with its sets, it moves to the next exercise.'}</p>`;
}
// The steps, in the order the player runs them: minutes each, move, remove, add a plain one.
function stepsBox(R) {
  const L = stepTimes(R), sum = L.reduce((a, x) => a + x.min, 0), first = L[0]?.at;
  return `<div class="lbl">Steps, each with its length · ${dur(sum)}${first != null ? ` · ${hm(first)}–${hm(first + sum)}` : ''}</div>
    <div class="card flush rp-steps" data-key="rp-steps">${L.map((x, i) => `<div class="row rp-st" data-key="rps-${i}-${h(x.f || x.ref || x.n)}"><button type="button" class="rp-sed" data-act="rp-sedit" data-i="${i}" aria-label="Edit ${h(x.n)}"><span class="em">${h(x.icon)}</span><span class="grow"><div class="t">${h(x.n)}</div>${x.at != null ? `<div class="s num">${hm(x.at)}</div>` : ''}</span><span class="faint rp-chev">›</span></button>
      <span class="rp-mn"><button class="iconbtn sm" data-act="rp-smin" data-i="${i}" data-v="-1" aria-label="A minute less">−</button><b class="num">${x.min}m</b><button class="iconbtn sm" data-act="rp-smin" data-i="${i}" data-v="1" aria-label="A minute more">+</button></span>
      <span class="rp-mv"><button class="iconbtn sm" data-act="rp-sup" data-i="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="iconbtn sm" data-act="rp-srm" data-i="${i}" aria-label="Remove ${h(x.n)}">✕</button></span></div>`).join('')}
      <div class="row rp-sadd"><span class="em faint">＋</span><input class="in" data-in="rp-sn" maxlength="40" placeholder="Add a step: Make bed, Drink water…" autocomplete="off" enterkeyhint="done"><button class="btn sm" data-act="rp-sadd">Add</button></div></div>
    <p class="hint">${R.id && isLive() ? '▶ Start it from Today: one step at a time, Next ticks each one.' : 'The player runs these one at a time: Next ticks each step (and its Floor item).'} Its length is the sum: ${dur(sum)}.</p>`;
}
export const stepsChanged = R => { R.est = routineMin(R); R.autoEst = 1; R.items = R.steps.filter(x => x.f && (S.lists.floor || []).find(y => y.id === x.f)?.onFloor !== false).map(x => x.f); };
// + / −: the step, the total and the row update at once; saving waits for a pause in the tapping (and runs on Done / close).
let minT = 0;
const flushMin = () => { if (!minT) return; clearTimeout(minT); minT = 0; if (rdraft && isLive()) persist(true); };
ACT['rp-smin'] = el => { if (!rdraft) return; keepRName(); if (!bumpStep(rdraft, +el.dataset.i, +el.dataset.v)) return; haptic(); clearTimeout(minT); minT = isLive() ? setTimeout(() => { minT = 0; if (rdraft && isLive()) persist(true); }, 250) : 0; refreshSheet(); };
// Tapping + / − with the keyboard up must not blur the input first (the layout would jump before the click lands).
document.addEventListener('mousedown', e => { if (e.target.closest?.('[data-act="rp-smin"],[data-act="tm-smin"]') && document.activeElement?.matches?.('input,textarea')) e.preventDefault(); });
ACT['rp-sup'] = el => { if (!rdraft) return; keepRName(); const L = ownSteps(rdraft), i = +el.dataset.i; if (i < 1) return; [L[i - 1], L[i]] = [L[i], L[i - 1]]; stepsChanged(rdraft); haptic(); rr(); };
ACT['rp-srm'] = el => {
  if (!rdraft) return; keepRName(); const L = ownSteps(rdraft), i = +el.dataset.i; if (!L[i]) return;
  if (L.length < 2) { toast('A routine needs at least one step'); return; }
  const R = rdraft, [x] = L.splice(i, 1); stepsChanged(R); haptic(); rr();
  toast(`Removed ${x.n || 'the step'}`, () => { const M = ownSteps(R); M.splice(Math.min(i, M.length), 0, x); stepsChanged(R); if (rdraft === R) rr(); });
};
ACT['rp-sadd'] = () => {
  if (!rdraft) return; keepRName(); const inp = document.querySelector('[data-in="rp-sn"]'), n = (inp?.value || '').trim(); if (!n) { inp?.focus(); return; }
  const f = active('floor').find(x => x.name.toLowerCase() === n.toLowerCase()) || floorTwin(n);
  const own = ownSteps(rdraft), it = f || libAdd(n);
  if (!own.some(x => (x.f || x.ref) === it.id)) own.push({ f: it.id, n: it.name, icon: it.icon, min: floorMin(it, today()) }); stepsChanged(rdraft); haptic(); rr();
  setTimeout(() => document.querySelector('[data-in="rp-sn"]')?.focus(), 60);
};
addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target?.matches?.('[data-in="rp-sn"]') && rdraft) { e.preventDefault(); ACT['rp-sadd'](); } });
const rr = () => { keepRName(); if (isLive()) persist(); refreshSheet(); };
let nameT = 0;
INPUT['rp-name'] = el => { if (!rdraft) return; rdraft.name = el.value; clearTimeout(nameT); if (isLive()) nameT = setTimeout(() => persist(true), 500); };
INPUT['rp-ic'] = el => {
  if (!rdraft) return; const v = el.value.trim(); if (!v) return;
  const g = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(v)].pop()?.segment : [...v].pop();
  if (!g || /^[\w\s.,]$/.test(g)) return; rdraft.icon = g; rdraft.iconPick = false; haptic(); rr();
};
ACT['rp-icons'] = () => { if (!rdraft) return; keepRName(); rdraft.iconPick = !rdraft.iconPick; haptic(); refreshSheet(); };
ACT['rp-icon'] = el => { if (!rdraft) return; rdraft.icon = el.dataset.v; rdraft.iconPick = false; haptic(); rr(); };
ACT['rp-pre'] = el => { const p = PRESETS[+el.dataset.i]; if (!p || !rdraft) return; Object.assign(rdraft, JSON.parse(JSON.stringify({ days: [], at: '', items: [], est: null, n: null, order: 0, ...p }))); if (!p.n) { delete rdraft.n; delete rdraft.next; } else rdraft.next = addDays(today(), +p.n); haptic(); rr(); };
ACT['rp-every'] = () => { if (!rdraft) return; rdraft.days = []; delete rdraft.n; delete rdraft.next; haptic(); rr(); };
ACT['rp-day'] = el => { if (!rdraft) return; const v = +el.dataset.v; delete rdraft.n; delete rdraft.next; rdraft.days = rdraft.days?.includes(v) ? rdraft.days.filter(x => x !== v) : [...(rdraft.days || []), v].sort(); haptic(); rr(); };
ACT['rp-wk'] = el => { if (!rdraft) return; delete rdraft.n; delete rdraft.next; rdraft.days = el.dataset.v.split(',').map(Number); haptic(); rr(); };
ACT['rp-until0'] = () => { if (!rdraft) return; delete rdraft.until; haptic(); rr(); };
CHANGE['rp-until'] = el => { if (!rdraft) return; if (el.value) rdraft.until = el.value; else delete rdraft.until; haptic(); rr(); };
const setEveryN = n => {
  const prev = +rdraft.n || 0, d = today();
  rdraft.n = n; rdraft.days = [];
  if (!rdraft.next || (prev && rdraft.next === addDays(d, prev))) {
    if (!isLive() || !lastBefore(rdraft, d)) rdraft.next = addDays(d, n);
  }
};
ACT['rp-n'] = el => { if (!rdraft) return; setEveryN(+el.dataset.v); haptic(); rr(); };
CHANGE['rp-nn'] = el => { if (!rdraft) return; const v = Math.round(+el.value); if (v >= 2) setEveryN(Math.min(120, v)); else if (!el.value) { delete rdraft.n; delete rdraft.next; } haptic(); rr(); };
ACT['rp-anytime'] = () => { if (!rdraft) return; keepRName(); delete rdraft.when; rdraft.at = ''; haptic(); rr(); };
ACT['rp-wake'] = () => { if (!rdraft) return; keepRName(); if (rdraft.when === 'wake') delete rdraft.when; else { rdraft.when = 'wake'; rdraft.at = ''; } haptic(); rr(); };
ACT['rp-alarm'] = el => { if (!rdraft) return; keepRName(); rdraft.alarm = +el.dataset.v; haptic(); rr(); };
ACT['rp-order'] = el => { if (!rdraft) return; keepRName(); rdraft.order = +el.dataset.v || 0; haptic(); rr(); };
ACT['rp-auto'] = () => { if (!rdraft) return; keepRName(); if (rdraft.noauto) delete rdraft.noauto; else rdraft.noauto = 1; haptic(); rr(); };
const keepRName = () => { const v = document.querySelector('[data-in="rp-name"]')?.value; if (rdraft && v != null) rdraft.name = v; };
ACT['rp-est'] = el => { if (!rdraft) return; delete rdraft.autoEst; rdraft.est = +rdraft.est === +el.dataset.v ? null : +el.dataset.v; haptic(); rr(); };
CHANGE['rp-mins'] = el => { if (!rdraft) return; const v = Math.round(+el.value); rdraft.est = v >= 1 ? Math.min(600, v) : null; haptic(); rr(); };
ACT['rp-gp'] = el => { if (!rdraft) return; keepRName(); if (el.dataset.v === 'next') delete rdraft.gp; else rdraft.gp = el.dataset.v; haptic(); rr(); };
ACT['rp-m'] = el => { if (!rdraft) return; keepRName(); if (el.dataset.v) rdraft.m = el.dataset.v; else delete rdraft.m; haptic(); rr(); };
CHANGE['rp-at'] = el => { if (!rdraft) return; keepRName(); rdraft.at = el.value || ''; if (rdraft.at) delete rdraft.when; haptic(); rr(); };
ACT['rp-save'] = () => {
  if (!rdraft) return; const name = (document.querySelector('[data-in="rp-name"]')?.value || rdraft.name).trim(); if (!name) { toast('Name it first'); return; }
  const at = document.querySelector('[data-ch="rp-at"]')?.value; if (at) { rdraft.at = at; delete rdraft.when; }
  const nx = document.querySelector('[data-ch="rp-next"]')?.value; if (nx && rdraft.n) rdraft.next = nx;
  const x = cleanRepeat(rdraft, name);
  const L = S.lists.repeats = S.lists.repeats || [], i = L.findIndex(y => y.id === x.id); if (i >= 0) L[i] = x; else L.push(x);
  rdraft = null; touch('lists'); haptic(2); commit(); closeSheet(); toast(`${x.icon} ${x.name} · ${scheduleText(x)}`);
};
ACT['rp-done'] = () => { flushMin(); if (!rdraft) return; keepRName(); const nx = document.querySelector('[data-ch="rp-next"]')?.value; if (nx && rdraft.n) rdraft.next = nx; if (!String(rdraft.name).trim()) { toast('Name it first'); return; } persist(); haptic(); closeSheet(); };
ACT['rp-del'] = () => { if (!rdraft) return; const id = rdraft.id, L = S.lists.repeats || [], i = L.findIndex(y => y.id === id); if (i < 0) return; const [gone] = L.splice(i, 1); rdraft = null; touch('lists'); haptic(); commit(); closeSheet(); toast(`Deleted · ${gone.name}`, () => { L.splice(i, 0, gone); touch('lists'); commit(); }); };
ACT['rp-dup'] = () => {
  if (!rdraft || !isLive()) return; keepRName(); persist(true);
  const x = cleanRepeat({ ...JSON.parse(JSON.stringify(rdraft)), id: undefined, name: `${rdraft.name} (copy)`, pause: undefined });
  S.lists.repeats.push(x); touch('lists'); haptic(2); commit();
  rdraft = JSON.parse(JSON.stringify(x)); refreshSheet(); toast(`Copied · now editing ${x.name}`);
  setTimeout(() => { const n = document.querySelector('[data-in="rp-name"]'); if (n) { n.focus(); n.select(); } }, 60);
};
ACT['rp-pausepick'] = () => { if (!rdraft) return; keepRName(); rdraft.pausePick = !rdraft.pausePick; haptic(); refreshSheet(); };
ACT['rp-pause'] = el => { if (!rdraft) return; const n = +el.dataset.v; rdraft.pause = n ? addDays(today(), n) : FOREVER; delete rdraft.pausePick; haptic(2); rr(); toast(`${rdraft.icon || '🔁'} ${rdraft.name} · ${pauseText(rdraft).replace(/^P/, 'p')}`); };
ACT['rp-resume'] = () => { if (!rdraft) return; delete rdraft.pause; haptic(2); rr(); toast(`${rdraft.icon || '🔁'} ${rdraft.name} is back`); };
ACT['rp-skipnext'] = () => {
  if (!rdraft || !isLive()) return; const x = nextOf(rdraft); if (!x) return;
  const r = day(x), k = `x:r:${rdraft.id}`, was = !!r.c[k]; if (was) delete r.c[k]; else r.c[k] = 1; stampDay(x); haptic(); commit();
  toast(was ? `Back on for ${x === today() ? 'today' : fmtDay(x)}` : `Skipped ${x === today() ? 'today' : fmtDay(x)}`);
};
ACT['rp-hist'] = () => { if (!rdraft || !isLive()) return; const id = rdraft.id; persist(true); closeSheet(); setTimeout(() => push('task', { id: `r:${id}` }), 60); };
ACT['rp-new'] = () => openRepeat(null);
ACT['rp-edit'] = el => openRepeat(el.dataset.id);

// The to-do a Map timer runs now: due now first, then the next by its time, then one with no time.
// A night routine at 00:30 is tonight's (the end of the day). Duty and Sleep stay timers.
const vaultIn = () => active('habits').filter(x => x.vault).flatMap(x => [x.name, x.alias]).filter(w => w && w.length >= 3).map(w => w.toLowerCase());
export function chunkTask(mid, d = today(), now = Date.now()) {
  if (mid === 'duty' || mid === 'sleep') return null;
  const M = minIn(d, now), vw = vaultIn(), rc = peekDay(d)?.c || {};
  const L = tasksOn(d).filter(t => ['repeat', 'plan', 'pg'].includes(t.kind) && timerOf(t.it)?.id === mid && !timerOf(t.it)?.vault
    && !isDone(d, t.key) && !rc[`x:${t.key}`] && !vw.some(w => String(t.name).toLowerCase().includes(w)));
  let best = null;
  for (const t of L) {
    const a = t.at ? slot(hhmm(rc[`l:${t.key}`] || t.at)) : null;
    const len = Math.max(+t.est || 30, 30);
    const s = a == null ? (t.wake && M < 720 ? 0.5 : 2) : M >= a - 30 && M < a + len + 60 ? 0 : a > M ? 1 + (a - M) / 1440 : 3;
    if (!best || s < best.s) best = { t, s };
  }
  return best;
}

/* ---------- a planned gym session ---------- */
// it.gp: a workout plan key ('u:<id>' your routine, 'ua'… built in), 'next' (the next in your
// rotation, the default) or 'none' (just the timer).
export function gymPlanFor(t, d = today(), load = false) {
  const gp = t?.it?.gp || 'next'; if (gp === 'none') return null;
  const P = gp === 'next' ? (peekDay(d)?.gymT ? planOf(peekDay(d).gymT) : nextPlan(d)) : planOf(gp); if (!P) return null;
  if (load && !gymOn(d).length) startPlan(P[0], d);
  return P;
}
// Where the session is: exercises done (all target sets), the one on now and its sets.
export function gymProgress(d = today()) {
  const G = gymOn(d); if (!G.length) return null;
  const doneOf = e => e.t ? (e.s || []).length >= e.t.sets : (e.s || []).length >= 3;
  const cur = G.find(e => !doneOf(e));
  return { n: G.length, done: G.filter(doneOf).length, cur };
}

/* ---------- PG27: today's revisions, lectures and study blocks, both ways ---------- */
// PG27 hands over its list for the day (revisions due, lectures planned, study blocks, mistakes).
// Each shows here as a task: done in PG27 = done here; ticked here = marked in PG27 on its next sync.
const PGI = { rev: '🧠', new: '🎬', blk: '📚', mis: '🎯' };
export const PG_KIND = { rev: 'Revision', new: 'New lecture', blk: 'Study block', mis: 'Mistakes' };
function pgItems(d) {
  const g = pgToday(d); if (!g) return [];
  const pinned = new Set((peekDay(d)?.tasks || []).map(t => t.pg).filter(Boolean));
  return (g.items || []).filter(x => x?.k && !pinned.has(x.k)).map(x => ({ key: `pg:${x.k}`, kind: 'pg', it: { name: x.t, m: 'study', pg: x.k }, name: x.t, est: +x.m || null, at: x.at || null, pg: x }));
}
export const pgItem = (d, k) => (pgToday(d)?.items || []).find(x => x.k === k) || null;
export function pgDone(d, k) {
  const x = pgItem(d, k); if (!x) return false;
  if (x.done) return true;
  return x.kind === 'blk' && x.m ? (+x.got || 0) >= x.m : false;
}
// What this app ticked, for PG27 to mark on its side (last 14 days; unticking takes it back).
export function pgDoneOut(t = today()) {
  const o = {};
  for (let i = 0; i < 14; i++) {
    const d = addDays(t, -i), r = peekDay(d); if (!r) continue;
    for (const k of Object.keys(r.c || {})) if (k.startsWith('pg:')) o[k.slice(3)] = { d, m: +r.tm?.[k] || null };
    for (const x of r.tasks || []) if (x.pg && r.c?.[`t:${x.id}`]) o[x.pg] = { d, m: +r.tm?.[`t:${x.id}`] || null };
  }
  return o;
}
export const pgLink = k => pgUrl(k);

/* ---------- waking up, and what's due now ---------- */
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
// When you got up today: the Sleep timer's end or the Watch's wake time; else the first time you
// opened DayPulse this morning. Null while Sleep is still running.
export function wakeAt(d = today()) {
  if (running()?.c === 'sleep') return null;
  const d0 = dayStart(d), real = [];
  for (const b of S.blocks) if (b.c === 'sleep' && b.b && b.b > d0 + 3 * 36e5 && b.b < d0 + 15 * 36e5) real.push(b.b);
  // "I'm up" on the wake alarm.
  for (const e of eventsOn(d, 'wake')) if (e.at > d0 + 3 * 36e5 && e.at < d0 + 15 * 36e5) real.push(e.at);
  const ns = nightSpan(d); if (ns?.[1] > d0 + 3 * 36e5 && ns[1] < d0 + 15 * 36e5) real.push(ns[1]);
  if (real.length) return Math.max(...real);
  const seen = +peekDay(d)?.seen; return seen > d0 + 4 * 36e5 ? seen : null;
}
// Your usual wake time (median of the last 14 mornings), in minutes of the day.
export function usualWake(d = today()) {
  const v = []; for (let i = 1; i <= 14; i++) { const x = addDays(d, -i), w = wakeAt(x); if (w) v.push(minOfDay(w)); }
  if (v.length < 4) return null; v.sort((a, b) => a - b); return v[Math.floor(v.length / 2)];
}
// How late you got up compared with usual (minutes; 0 when not late or unknown).
export const lateBy = (d = today()) => { const w = wakeAt(d), u = usualWake(d); return w && u != null ? Math.max(0, minOfDay(w) - u) : 0; };
// A shorter version that still counts: a third of it, at least 5 minutes.
export const shortOf = t => t.est ? Math.max(5, Math.round(t.est / 3 / 5) * 5) : 10;
const laterOf = (d, key) => { const v = peekDay(d)?.c?.[`l:${key}`]; return /^\d{1,2}:\d{2}$/.test(v || '') ? v : null; };
// The tasks that are due now by the clock (their time, or the later time you moved them to) or by
// waking (first thing), and the ones that didn't happen: { t, how: 'at' | 'wake' | 'missed', a }.
export function dueNow(now = Date.now()) {
  const d = today(), M = minIn(d, now), lt = liveTask(), w = wakeAt(d), out = [];
  for (const t of tasksOn(d)) {
    if (t.kind === 'floor' || t.kind === 'rep' || isDone(d, t.key) || lt?.key === t.key || peekDay(d)?.c?.[`x:${t.key}`] || peekDay(d)?.c?.[`ib:${t.key}`] || (t.kind === 'pg' && isPgMuted(t.pg?.k || t.it?.k || t.it?.pg)) || peekDay(d)?.c?.[`v:${t.key}`] === 'miss') continue;
    if (S.ui?.snooze?.[`nn:${t.key}`] > now) continue; // "Not now": quiet for 30 min
    const at = laterOf(d, t.key) || t.at;
    if (at) {
      const a = slot(hhmm(at)), win = Math.max(+t.est || 30, 30) + 30;
      if (M >= a - 5 && M < a + win) out.push({ t, how: 'at', a });
      else if (M >= a + win && M < a + win + 300) out.push({ t, how: 'missed', a });
    } else if (t.wake) {
      if (w && now - w < 4 * 36e5) out.push({ t, how: 'wake', a: minIn(d, w) });
      else if (w && M < 22 * 60) out.push({ t, how: 'missed', a: minIn(d, w) });
    }
  }
  return out;
}
// Opt-in only (Settings → Timers start by themselves): at its time (or when you're up, for first-thing tasks)
// a task's timer starts by itself, once, and asks whether you're on it. Never while another timer or a PG27 session is running.
export function autoStart(now = Date.now()) {
  if (S.settings.autoStart !== true || running() || liveTask() || pgLive() || peekDay(today())?.play) return null; // never into a routine that's playing (or paused)
  const d = today();
  for (const { t, how, a } of dueNow(now)) {
    if (how === 'missed' || t.it.noauto) continue;
    // Midnight guard: no first-thing task between 00:00 and 04:00 unless a wake was really logged today.
    if (t.wake && new Date(now).getHours() < 4 && !(eventsOn(d, 'wake').length || nightSpan(d)?.[1])) continue;
    const f = `a:${t.key}:${laterOf(d, t.key) || t.at || 'wake'}`;
    if (peekDay(d)?.c?.[f]) continue;
    day(d).c[f] = 1; stampDay(d);
    play(t.key, { quiet: true });
    const pp = peekDay(d)?.play; if (pp && (pp.src === t.key || pp.steps?.some(x => (x.g || x.k) === t.key))) pp.auto = 1;
    const b = running(); if (b?.task === t.key) b.auto = 1; else if (day(d).run?.k === t.key) day(d).run.auto = 1;
    return { t, how, a };
  }
  return null;
}
// "Yes, I'm on it" keeps the timer; "Not now" takes it back (no time counted) and asks when.
export function confirmAuto(yes) {
  const r = running(), d = today();
  const pl = peekDay(d)?.play; if (pl?.auto) { if (yes) { delete pl.auto; stampDay(d); return pl.src; } return notNowCore('*')?.key || null; }
  // Not on it: the run it started stops too, with nothing counted.
  if (r?.task && r.auto) { delete r.auto; r.u = Date.now(); if (!yes) { const k = r.task; removeBlock(r.id); runner.stop?.(); return k; } return r.task; }
  const x = peekDay(d)?.run; if (x?.auto) { const k = x.k; if (yes) delete x.auto; else { delete day(d).run; runner.stop?.(); } stampDay(d); return k; }
  return null;
}
// Started earlier than the app knew ("since 8:00"): the running task moves its start back.
export function startedAt(ms) {
  const r = running(), d = today();
  if (r?.task) { const prev = S.blocks.filter(b => b.b && b.b <= r.a).reduce((m, b) => Math.max(m, b.b), 0); r.a = Math.max(ms, prev, dayStart(d)); delete r.auto; r.u = Date.now(); return true; }
  const x = peekDay(d)?.run; if (x) { x.a = Math.max(ms, dayStart(d)); delete x.auto; stampDay(d); return true; }
  return false;
}

/* ---------- not now: when, then? ---------- */
let laterFor = null;
export function openLater(key) { laterFor = key; openSheet(laterView, { onClose: () => { laterFor = null; } }); }
function laterView() {
  const d = today(), t = laterFor && taskBy(d, laterFor); if (!t) return '';
  // Stored as HH:MM (what laterOf, the alarms and the timeline read), never as display text like "2:30p".
  const M = nowMin(), hh = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const curAt = peekDay(d)?.c?.[`l:${t.key}`] || t.at;
  const baseM = curAt && /^\d{1,2}:\d{2}/.test(curAt) ? Math.max(M, slot(hhmm(curAt))) : M;
  const opts = [[30, '+30m'], [60, '+1h'], [120, '+2h']].map(([n, l]) => [baseM + n, l]).filter(([m]) => m < 1620).map(([m, l]) => [hh(m), `${l} · ${hm(m % 1440)}`]);
  const pickVal = curAt && /^\d{1,2}:\d{2}/.test(curAt) ? hh(hhmm(curAt)) : hh(baseM);
  return `<h3>${h(t.name)}: when, then?</h3><p class="lead">Pick a time and it comes back then, with its timer. No guilt, just a new slot.</p>
    <div class="chips flat">${opts.map(([x, l]) => `<button class="chip" data-act="tk-later" data-v="${x}">${l}</button>`).join('')}<label class="chip tpick">🕐 Exact time<input type="time" data-ch="tk-later-at" value="${pickVal}" aria-label="Exact time"></label></div>
    ${_daySlotsHtml(d, Math.max(10, +t.est || 30), 'tk-later', t.key)}
    <div class="chips flat" style="margin-top:10px"><button class="chip" data-act="tk-later-no">Just dismiss</button><button class="chip" data-act="tk-later" data-v="inbox">📥 Inbox</button><button class="chip" data-act="tk-later" data-v="tmr">☀️ Tomorrow, first thing</button><button class="chip" data-act="tk-later" data-v="skip">Skip today</button></div>`;
}
ACT['tk-later-no'] = () => closeSheet();
ACT['tk-later'] = el => { if (laterTo(laterFor, el.dataset.v)) closeSheet(); };
CHANGE['tk-later-at'] = el => { if (el.value && laterTo(laterFor, el.value)) closeSheet(); };
// Later today at a time, inbox, tomorrow first thing, or skip today.
export function laterTo(key, v) {
  const d = today(), t = key && taskBy(d, key); if (!t) return false;
  const r = day(d);
  if (v === 'inbox') {
    r.c[`ib:${key}`] = 1; delete r.c[`l:${key}`]; delete r.c[`x:${key}`];
    if (t.kind === 'plan') { const it = (r.tasks || []).find(x => x.id === t.it.id); if (it) { delete it.at; delete it.when; } }
    if (Array.isArray(r.groups)) r.groups = r.groups.map(g => ({ ...g, keys: (g.keys || []).filter(k => k !== key) })).filter(g => g.keys.length);
    toastAfter(`Moved to Inbox · ${t.name}`);
  } else if (v === 'skip') { r.c[`x:${key}`] = 1; toastAfter(`Skipped today · ${t.name}`); }
  else if (v === 'tmr') {
    r.c[`x:${key}`] = 1;
    if (t.kind === 'plan') { const n = addTask(addDays(d, 1), t.name, t.est, t.it.m, { ...t.it, when: 'wake', at: null }); n.from = t.it.from || d; n.moves = (t.it.moves || 0) + 1; t.it.moved = addDays(d, 1); }
    else if (t.kind === 'pg') addTask(addDays(d, 1), t.name, t.est, 'study', { when: 'wake' });
    toastAfter(`Tomorrow, first thing · ${t.name}`);
  } else { if (!/^\d{1,2}:\d{2}$/.test(v || '')) return false; r.c[`l:${key}`] = v; delete r.c[`ib:${key}`]; toastAfter(`${t.name} · back at ${hm(hhmm(v))}, timer and all`); }
  stampDay(d); haptic(); commit(); return true;
}
// Said at once, so the tap's Undo stays on this toast (main.js adds it). Said late, it replaced the Undo toast.
const toastAfter = m => toast(m);
ACT['tk-yes'] = () => { confirmAuto(true); haptic(2); commit(); };
ACT['tk-no'] = () => { const k = confirmAuto(false); if (k) S.ui.snooze = { ...(S.ui.snooze || {}), [`nn:${k}`]: Date.now() + 30 * 6e4 }; haptic(); commit(); if (k) openLater(k); };
ACT['tk-since'] = el => { if (startedAt(+el.dataset.v)) { haptic(2); commit(); toast(`Counting from ${hm(minOfDay(+el.dataset.v))}`); } };
// Start it now (the short version on a slept-in or low-battery morning).
ACT['tk-go'] = el => {
  const key = el.dataset.k, d = today(), t = taskBy(d, key); if (!t) return;
  if (el.dataset.short) { day(d).c[`s:${key}`] = +el.dataset.short; stampDay(d); }
  stampDay(d); play(key, el.dataset.since ? { since: +el.dataset.since } : {});
  if (el.dataset.since) startedAt(+el.dataset.since);
  if (el.dataset.short) toast(`${taskIcon(t)} ${t.name} · short version, ${dur(+el.dataset.short)}`);
};

/* ---------- alarms before timed tasks ---------- */
// it.alarm: minutes before its time (10 unless you chose; 0 = at the time, -1 = none). Up to 6 at a
// time go to the Clock app through DP Alarms, one tap; PG27's alarm Shortcut picks up the rest.
export const alarmOf = it => it?.alarm == null ? 10 : +it.alarm;
/* ---------- food you order: a reminder to order it ahead ---------- */
// it.order: minutes before its time to order (delivery takes that long). At that time an alarm
// rings (through DP Alarms or PG27's alarm Shortcut) and NOW says "Order dinner now".
// day.c['o:<key>'] = when you said it's ordered.
export const orderOf = it => +it?.order > 0 ? Math.min(180, Math.round(+it.order)) : 0;
export const MEALISH = /\b(dinner|lunch|breakfast|brunch|meals?|food|tiffin|swiggy|zomato|order)\b/i;
export const orderedAt = (d, key) => +peekDay(d)?.c?.[`o:${key}`] || 0;
// Today's food to order: from its order time (5 min early) until its own time + 30 min.
export function orderDue(now = Date.now()) {
  const d = today(), M = minOfDay(now), out = [];
  for (const t of tasksOn(d)) {
    if (t.kind !== 'plan' && t.kind !== 'repeat') continue;
    const o = orderOf(t.it), at = laterOf(d, t.key) || t.at; if (!o || !at) continue;
    if (isDone(d, t.key) || peekDay(d)?.c?.[`x:${t.key}`] || peekDay(d)?.c?.[`ib:${t.key}`] || orderedAt(d, t.key)) continue;
    const a = hhmm(at), from = a - o;
    if (M >= from - 5 && M < a + 30) out.push({ t, a, o, from, late: Math.max(0, M - from) });
  }
  return out;
}
ACT['tk-ordered'] = el => {
  const d = el.dataset.d || today(), key = el.dataset.k, t = taskBy(d, key); if (!t) return;
  const r = day(d); r.c[`o:${key}`] = Date.now(); stampDay(d); haptic(2); commit();
  const at = laterOf(d, key) || t.at, eta = at ? Math.max(slot(hhmm(at)), nowMin() + orderOf(t.it)) : null;
  toast(`🛵 Ordered · ${t.name}${eta ? `, here around ${hm(eta % 1440)}` : ''}`);
};
const ORD = [20, 30, 45, 60];
// The "I order it" chips, for a meal (or anything you set it on) at a time.
export const orderBox = (v, act) => `<div class="lbl">🛵 I order it in</div>
  <div class="chips flat" style="margin:8px 0 6px">${[0, ...ORD].map(n => `<button class="chip${(+v || 0) === n ? ' on' : ''}" data-act="${act}" data-v="${n}">${n ? `Remind me ${n} min before` : 'No'}</button>`).join('')}<label class="chip mins${v && !ORD.includes(+v) ? ' on' : ''}"><input type="number" inputmode="numeric" min="5" max="180" data-ch="${act}-n" value="${v && !ORD.includes(+v) ? v : ''}" placeholder="Other"> min</label></div>
  <p class="hint" style="margin-top:0">${+v ? `An alarm and a card say "Order it now" ${v} min before, so it arrives on time. Tap Ordered and it stops asking.` : 'How long delivery usually takes: a reminder to order comes that much earlier.'}</p>`;
const pad2 = n => String(n).padStart(2, '0');
const sentFar = () => { try { return new Set(JSON.parse(localStorage.getItem('daypulse.alsent')) || []); } catch { return new Set(); } };
export function alarmsAhead(now = Date.now()) {
  const out = [], far = sentFar();
  // Things inside a Focus set that has a start time ring once, at the set's start, not one by one.
  const inSet = d => new Set((peekDay(d)?.groups || []).filter(g => g && Array.isArray(g.keys) && /^\d{1,2}:\d{2}$/.test(g.at || '')).flatMap(g => g.keys));
  for (const d of [today(), addDays(today(), 1)]) for (const t of tasksOn(d)) {
    if (t.kind === 'floor' || t.kind === 'rep' || t.kind === 'pg') continue;
    const at = laterOf(d, t.key) || t.at, b = alarmOf(t.it); if (!at || b < 0) continue;
    if (isDone(d, t.key) || peekDay(d)?.c?.[`x:${t.key}`] || peekDay(d)?.c?.[`ib:${t.key}`] || inSet(d).has(t.key)) continue;
    const ms = dayStart(d) + (slot(hhmm(at)) - b) * 6e4; if (ms <= now + 6e4 || ms > now + 36 * 36e5) continue;
    const id = `${d}|dp|${t.key}|${at}|${b}`, x = new Date(ms);
    out.push({ id, d, key: t.key, name: t.name, ms, at: x.toISOString(), local: `${iso(x)} ${pad2(x.getHours())}:${pad2(x.getMinutes())}`, label: `${String(t.name).replace(/\|/g, '/')}${b ? ` in ${b} min` : ' now'}`, sent: !!peekDay(d)?.al?.[id] || far.has(id) });
  }
  // Focus sets with a start time ring at that time (you tap Play set; nothing starts by itself), and so do
  // timed PG27 items that aren't inside a set. Same rules as a to-do: open, not skipped, not inboxed, not hidden.
  for (const d of [today(), addDays(today(), 1)]) {
    const r = peekDay(d), gs = (r?.groups || []).filter(g => g && Array.isArray(g.keys) && g.keys.length), covered = new Set();
    const nameOf = key => { const t = taskBy(d, key); if (t) return t.name; const it = (pgToday(d)?.items || []).find(x => `pg:${x.k}` === key); return it?.t || ''; };
    for (const g of gs) {
      for (const k of g.keys) covered.add(k);
      if (!g.at || !/^\d{1,2}:\d{2}$/.test(g.at)) continue;
      const open = g.keys.filter(k => !isDone(d, k) && !r?.c?.[`x:${k}`] && !r?.c?.[`ib:${k}`] && !(k.startsWith('pg:') && isPgMuted(k.slice(3))));
      if (!open.length) continue;
      const ms = dayStart(d) + slot(hhmm(g.at)) * 6e4; if (ms <= now + 6e4 || ms > now + 36 * 36e5) continue;
      const id = `${d}|dp|grp:${g.id}|${g.at}|0`, x = new Date(ms), nm = String(g.name || 'Focus Set').replace(/\|/g, '/'), first = String(nameOf(open[0]) || '').replace(/\|/g, '/');
      out.push({ id, d, key: `grp:${g.id}`, name: g.name || 'Focus Set', ms, at: x.toISOString(), local: `${iso(x)} ${pad2(x.getHours())}:${pad2(x.getMinutes())}`, label: `${nm}${first ? ` · ${first}` : ''}`, sent: !!r?.al?.[id] || far.has(id) });
    }
    for (const t of tasksOn(d)) {
      if (t.kind !== 'pg' || covered.has(t.key)) continue;
      const pk = t.pg?.k || t.it?.k || t.it?.pg, at = laterOf(d, t.key) || t.at; if (!at || !/^\d{1,2}:\d{2}$/.test(at)) continue;
      if (isDone(d, t.key) || r?.c?.[`x:${t.key}`] || r?.c?.[`ib:${t.key}`] || isPgMuted(pk)) continue;
      const ms = dayStart(d) + slot(hhmm(at)) * 6e4; if (ms <= now + 6e4 || ms > now + 36 * 36e5) continue;
      const id = `${d}|dp|${t.key}|${at}|0`, x = new Date(ms);
      out.push({ id, d, key: t.key, name: t.name, ms, at: x.toISOString(), local: `${iso(x)} ${pad2(x.getHours())}:${pad2(x.getMinutes())}`, label: `${String(t.name).replace(/\|/g, '/')} now`, sent: !!r?.al?.[id] || far.has(id) });
    }
  }
  // Food you order: one more alarm, when it's time to order.
  for (const d of [today(), addDays(today(), 1)]) for (const t of tasksOn(d)) {
    if (t.kind !== 'plan' && t.kind !== 'repeat') continue;
    const o = orderOf(t.it), at = laterOf(d, t.key) || t.at; if (!o || !at) continue;
    if (isDone(d, t.key) || peekDay(d)?.c?.[`x:${t.key}`] || peekDay(d)?.c?.[`ib:${t.key}`] || inSet(d).has(t.key) || orderedAt(d, t.key)) continue;
    const ms = dayStart(d) + (slot(hhmm(at)) - o) * 6e4; if (ms <= now + 6e4 || ms > now + 36 * 36e5) continue;
    const id = `${d}|dp|o:${t.key}|${at}|${o}`, x = new Date(ms), nm = String(t.name).replace(/\|/g, '/');
    out.push({ id, d, key: t.key, name: `🛵 Order ${t.name}`, ms, at: x.toISOString(), local: `${iso(x)} ${pad2(x.getHours())}:${pad2(x.getMinutes())}`, label: `Order ${nm} now (${hm(hhmm(at))})`, sent: !!peekDay(d)?.al?.[id] || far.has(id) });
  }
  return out.sort((a, b) => a.ms - b.ms);
}
// For PG27's alarm Shortcut (the ones not set from here yet).
export const alarmsOutDp = () => alarmsAhead().filter(a => !a.sent).map(({ id, at, local, label }) => ({ id, at, local, label: `DayPulse: ${label}` }));
export function alarmRow() {
  // In the DoctorMe app the phone sets these itself: nothing to do here.
  if (document.documentElement.classList.contains('in-app')) return '';
  const L = alarmsAhead(), todo = L.filter(a => !a.sent); if (!L.length) return '';
  const when = a => `${a.d !== today() ? 'tmrw ' : ''}${hm(minOfDay(a.ms))}`;
  const code = alarmsCode(), names = todo.slice(0, 3).map(a => `${a.name.length > 22 ? `${a.name.slice(0, 21)}…` : a.name} ${when(a)}`).join(' · ');
  if (!todo.length) return `<div class="row al-row" data-key="al"><span class="em">⏰</span><span class="grow"><div class="t">${L.length === 1 ? 'Alarm set' : `${L.length} alarms set`}</div><div class="s">${h(L.slice(0, 3).map(a => `${a.name} ${when(a)}`).join(' · '))}</div></span><button class="link small" data-act="al-again">Set again</button></div>`;
  return `<div class="row al-row" data-key="al"><span class="em">⏰</span><span class="grow"><div class="t">${todo.length === 1 ? 'An alarm to set' : `${todo.length} alarms to set`}</div><div class="s">${h(names)}${todo.length > 3 ? ` +${todo.length - 3}` : ''}</div></span>
    ${isAdded(code) ? `<button class="btn sm primary" data-act="al-set">Set</button>` : addBtn(code, 'Add DP Alarms', 'btn sm')}</div>`;
}
ACT['al-set'] = () => {
  const L = alarmsAhead().filter(a => !a.sent).slice(0, ALARM_MAX); if (!L.length) return toast('No alarms to set');
  for (const a of L) { const r = day(a.d); r.al = { ...(r.al || {}), [a.id]: 1 }; stampDay(a.d); }
  commit(); haptic(2);
  location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(ALARMS)}&input=text&text=${encodeURIComponent(L.map(a => `${a.local}|${a.label}`).join('|'))}`;
};
ACT['al-again'] = () => { for (const d of [today(), addDays(today(), 1)]) { const r = peekDay(d); if (r?.al) { delete day(d).al; stampDay(d); } } commit(); toast('Tap Set to send them to the Clock app again'); };

/* ---------- from PG27's Flow ---------- */
// Ticked or marked ordered in PG27 (its digest's dpTicks: [{ d, k, f: 'done' | 'undo' | 'ord', at }]):
// applied here once each.
const PGT = 'daypulse.pgticks';
export function applyPgTicks(L) {
  if (!Array.isArray(L) || !L.length) return 0;
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(PGT)) || []); } catch { seen = new Set(); }
  const names = [], min = addDays(today(), -2);
  for (const x of L) {
    const id = `${x?.d}|${x?.k}|${x?.f}|${x?.at}`; if (!x?.d || !x.k || seen.has(id)) continue; seen.add(id);
    if (x.d < min || x.d > addDays(today(), 1) || !/^[rt]:/.test(x.k)) continue;
    const t = taskBy(x.d, x.k); if (!t) continue;
    if (x.f !== 'ord') { const r = day(x.d); if ((+r.c[`pt:${x.k}`] || 0) < +x.at) { r.c[`pt:${x.k}`] = +x.at; stampDay(x.d); } }
    if (x.f === 'done' && !isDone(x.d, x.k)) { setDone(x.d, x.k, true); names.push(`✓ ${t.name}`); }
    else if (x.f === 'undo' && chk(x.d, x.k)) { setDone(x.d, x.k, false); names.push(`${t.name} not done`); }
    else if (x.f === 'ord' && !orderedAt(x.d, x.k)) { day(x.d).c[`o:${x.k}`] = +x.at || Date.now(); stampDay(x.d); names.push(`🛵 ${t.name} ordered`); }
  }
  try { localStorage.setItem(PGT, JSON.stringify([...seen].slice(-300))); } catch { /* full */ }
  if (names.length) { commit(); toast(`From PG27: ${names.length === 1 ? names[0] : `${names.length} updates`}`); }
  return names.length;
}

/* ---------- for PG27: a line about your day ---------- */
// The Floor, the next thing planned and what's running, so PG27's Today can show it and link here.
export function briefOut(d = today()) {
  const fl = floorOn(d), nd = fl.filter(f => floorDone(d, f)).length;
  const todo = tasksOn(d).filter(t => t.kind === 'plan' || t.kind === 'repeat'), open = todo.filter(t => !isDone(d, t.key));
  const timed = open.filter(t => t.wake || laterOf(d, t.key) || t.at).sort((a, b) => (b.wake ? 1 : 0) - (a.wake ? 1 : 0) || hhmm(laterOf(d, a.key) || a.at || '0') - hhmm(laterOf(d, b.key) || b.at || '0'));
  const nx = timed[0] || open[0], lt = liveTask(), lk = lt && taskBy(lt.d, lt.key);
  return { d, at: Date.now(), floor: [nd, fl.length], done: todo.length - open.length, n: todo.length,
    next: nx ? { t: nx.name, at: laterOf(d, nx.key) || nx.at || null, wake: !!nx.wake } : null, live: lk ? { t: lk.name, a: lt.a } : null };
}


/* ---------- where a to-do belongs: the Floor, routines, focus sets (never deleted by leaving one) ---------- */
// The Floor item standing for this to-do (the item itself, or the one made from / matching a to-do).
export const floorItemOf = t => t.kind === 'floor' ? (S.lists.floor || []).find(x => x.id === t.it.id) || null
  : (S.lists.floor || []).find(x => x.src === t.key) || (t.kind === 'plan' || t.kind === 'repeat' ? floorTwin(t.name) : null);
export const isOnFloor = t => { const f = floorItemOf(t); return !!f && !f.archived && f.onFloor !== false; };
export function setOnFloor(t, on) {
  let f = floorItemOf(t);
  if (!f) { if (!on) return false; f = { id: `f${uid()}`, name: t.name, icon: taskIcon(t), xp: 10, src: t.key }; (S.lists.floor ||= []).push(f); }
  if (on) { delete f.onFloor; f.archived = false; delete f.archived; } else f.onFloor = false;
  touch('lists'); return true;
}
const stepIs = (s, t) => (t.kind === 'floor' ? (s.f || s.ref) === t.it.id : s.tid === t.key || (() => { const f = floorItemOf(t); return !!f && (s.f || s.ref) === f.id; })());
export const routinesOf = () => repeats().filter(rp => isRoutine(rp) && (rp.steps?.length || rp.items?.length));
export const inRoutine = (rp, t) => stepsOf(rp).some(s => stepIs(s, t));
export function toggleRoutineMember(rp, t) {
  const L = ownSteps(rp), i = L.findIndex(s => stepIs(s, t));
  if (i >= 0) { if (L.length < 2) return 'last'; L.splice(i, 1); }
  else L.push(t.kind === 'floor' ? { f: t.it.id, n: t.name, icon: t.it.icon, min: floorMin(t.it, today()) } : { tid: t.key, n: t.name, icon: taskIcon(t), min: Math.max(1, Math.round(+t.est || guessMin(t.name))) });
  stepsChanged(rp); touch('lists'); return i >= 0 ? 'out' : 'in';
}


/* ---------- the shared step / to-do library: pick, add, and edit one item everywhere it is used ---------- */
export const libAdd = n => { const it = { id: uid(), name: String(n).trim().slice(0, 40), icon: '•', est: guessMin(n), onFloor: false }; (S.lists.floor ||= []).push(it); touch('lists'); return it; };
export const libOf = id => (S.lists.floor || []).find(x => x.id === id) || null;
const inDraft = id => (rdraft?.steps || stepsOf(rdraft || {})).some(x => (x.f || x.ref) === id);
function pickerBox(R) {
  const L = active('floor').filter(f => f.id !== 'up' && f.auto !== 'fuel'), n = L.filter(f => inDraft(f.id)).length;
  const row = f => `<button type="button" class="row rp-pk${inDraft(f.id) ? ' on' : ''}" data-act="rp-pick" data-id="${h(f.id)}" role="switch" aria-checked="${inDraft(f.id)}"><span class="em">${h(f.icon || '•')}</span><span class="grow t">${h(f.name)}</span><span class="faint small">${f.onFloor === false ? 'Library' : 'Floor'}</span><span class="rp-ck">${inDraft(f.id) ? '✓' : '＋'}</span></button>`;
  return `<details class="rp-pick card flush" data-key="rp-pick"${R.pickOpen ? ' open' : ''}><summary class="link">Pick from your to-dos / steps${n ? ` · ${n} in it` : ''}</summary>${L.length ? L.map(row).join('') : '<p class="hint">Nothing yet: type a step above and it lands here for every routine.</p>'}</details>`;
}
ACT['rp-pick'] = el => {
  if (!rdraft) return; keepRName(); rdraft.pickOpen = true; const f = libOf(el.dataset.id); if (!f) return;
  const L = ownSteps(rdraft), i = L.findIndex(x => (x.f || x.ref) === f.id);
  if (i >= 0) { if (L.length < 2) { toast('A routine needs at least one step'); return; } L.splice(i, 1); }
  else L.push({ f: f.id, n: f.name, icon: f.icon, min: floorMin(f, today()) });
  stepsChanged(rdraft); haptic(); rr();
};
let SD = null; // the step sheet: { id: library item, i: step index in the open routine (or null) }
export function openStepSheet(id, i = null, back, rid = null) { if (!libOf(id)) return; SD = { id, i, rid: rdraft ? null : rid, pick: false, sure: false }; openSheet(stepView, { cls: 'tm', back: rdraft ? (rdraft.name || 'Routine') : back, onClose: () => { SD = null; } }); }
ACT['rp-sedit'] = el => {
  if (!rdraft) return; keepRName(); const L = ownSteps(rdraft), i = +el.dataset.i, s = L[i]; if (!s) return;
  let id = s.f || s.ref; if (!id || !libOf(id)) { const f = libOf(id) || libAdd(s.n || 'Step'); if (s.icon && s.icon !== '•') f.icon = s.icon; id = f.id; s.f = id; delete s.ref; touch('lists'); }
  openStepSheet(id, i);
};
const stepRoutines = () => (S.lists.repeats || []).filter(rp => !rp.archived && isRoutine(rp));
const rpSteps = rp => rdraft && rp.id === rdraft.id ? ownSteps(rdraft) : ownSteps(rp);
// The routine this step sheet is about: the one open in the editor, or the routine its ⋯ came from on Today.
const ctxRp = () => rdraft || (SD?.rid ? (S.lists.repeats || []).find(x => x.id === SD.rid) || null : null);
const ctxSave = () => { if (rdraft) { if (isLive()) persist(true); } else touch('lists'); };
// A Step / Floor item's settings, in the same sections as every other item's ⋯ sheet (entity.js).
function stepView() {
  const f = SD && libOf(SD.id); if (!f) return '';
  const R = ctxRp(), own = SD.i != null && R ? ownSteps(R)[SD.i] : null, est = +f.est || guessMin(f.name), onF = f.onFloor !== false;
  const chip = (on, a, v, l, c = '') => `<button type="button" class="chip${c}${on ? ' on' : ''}" data-act="${a}" data-v="${h(String(v))}" aria-pressed="${!!on}">${l}</button>`;
  const gs = hooks.stepGroups?.list?.(today()) || [], key = `f:${f.id}`, T = today(), hidden = chk(T, `x:${key}`);
  const LENS_ = [2, 5, 10, 15, 20, 30, 45], rts = stepRoutines(), inRts = rts.filter(rp => rpSteps(rp).some(x => (x.f || x.ref) === f.id));
  const cat = f.m ? moment(f.m) : null;
  const identity = `<div class="lbl">Title</div><input class="in" data-in="st-name" data-key="st-name" maxlength="40" value="${h(f.name)}" aria-label="Title" style="margin:8px 0 12px">
    ${dd('ent:icon', `<span class="em">${h(f.icon || '•')}</span><span>Icon</span>`, `<div class="chips flat" data-key="st-ic">${ICONS.slice(0, 18).map(i => chip(f.icon === i, 'st-icon', i, i, ' ic')).join('')}<label class="chip ic any"><input data-in="st-ic" maxlength="8" placeholder="✏️" aria-label="Your own emoji"></label></div>`)}
    ${dd('ent:cat', '<span>Category</span>', `<div class="chips flat" data-key="st-m">${chip(!f.m, 'st-m', '', 'None (a routine step)')}${timerable().map(x => chip(f.m === x.id, 'st-m', x.id, `${h(x.icon || '')} ${h(showName(x))}`)).join('')}</div>`, { sub: cat ? h(showName(cat)) : 'None' })}
    <div class="lbl">Duration · default</div><div class="chips flat" data-key="st-est" style="margin:8px 0 12px">${LENS_.map(n => chip(est === n, 'st-est', n, `${n}m`)).join('')}<label class="chip mins${LENS_.includes(est) ? '' : ' on'}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="st-estn" value="${LENS_.includes(est) ? '' : est}" placeholder="1–600" aria-label="Default minutes"> min</label></div>
    ${own ? `<div class="lbl">Duration · in ${h(R.name || 'this routine')}</div><div class="chips flat" data-key="st-len" style="margin:8px 0 12px">${LENS_.map(n => chip(+own.min === n, 'st-len', n, `${n}m`)).join('')}<label class="chip mins${LENS_.includes(+own.min) ? '' : ' on'}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="st-lenn" value="${LENS_.includes(+own.min) ? '' : +own.min}" placeholder="1–600" aria-label="Minutes in this routine"> min</label></div>` : ''}
    <p class="hint">Scheduled with its routine${R?.at ? ` (${hm(hhmm(R.at))})` : R?.when === 'wake' ? ' (first thing)' : ''}: set the time and alarm in the routine's ⋯.</p>`;
  const membership = `<div class="card flush tm-where" data-key="st-where">
      <button type="button" class="row tm-r" data-act="st-floor" role="switch" aria-checked="${onF}"><span class="em">🧼</span><span class="grow t">On the Floor</span><span class="tgl${onF ? ' on' : ''}" aria-hidden="true"></span></button>
      ${onF ? `<button type="button" class="row tm-r" data-act="st-today" role="switch" aria-checked="${!hidden}"><span class="em">📅</span><span class="grow t">Show Today</span><span class="tgl${hidden ? '' : ' on'}" aria-hidden="true"></span></button>` : ''}</div>
    ${dd('ent:rts', '<span>In Routine</span>', `<div class="chips flat" data-key="st-wr">${rts.map(rp => chip(inRts.includes(rp), 'st-rtog', rp.id, `${inRts.includes(rp) ? '✓ ' : ''}${h(rp.name || 'Routine')}`)).join('') || '<span class="faint small">No routines yet</span>'}</div>`, { sub: inRts.length ? h(inRts.map(x => x.name).join(', ')) : 'None' })}
    ${hooks.stepGroups ? dd('ent:sets', '<span>In Focus Set</span>', `<div class="chips flat" data-key="st-wg">${gs.map(g => chip(g.keys.includes(key), 'st-gtog', g.id, `${g.keys.includes(key) ? '✓ ' : ''}${h(g.name)}`)).join('')}<button type="button" class="chip" data-act="grp-add-for" data-d="${T}" data-k="${h(key)}">＋ New Focus Set</button></div>`, { sub: gs.filter(g => g.keys.includes(key)).map(g => h(g.name)).join(', ') || 'None' }) : ''}
    ${own ? `<button type="button" class="btn block" data-act="st-unlink" style="margin-top:10px">Remove from ${h(R.name || 'this routine')} · keeps the item</button>` : ''}
    <p class="hint">Leaving the Floor, a Routine or a Focus Set only takes it out of that one. The item stays.</p>`;
  const L = own ? ownSteps(R) : null;
  const rules = `${own ? `<div class="tm-lenrow" data-key="st-mv"><span class="tm-ll">Order in ${h(R.name || 'routine')}</span><div class="chips flat"><button type="button" class="chip" data-act="st-mv" data-v="-1"${SD.i ? '' : ' disabled'}>↑ Earlier</button><button type="button" class="chip" data-act="st-mv" data-v="1"${SD.i < L.length - 1 ? '' : ' disabled'}>↓ Later</button><span class="faint small num">step ${SD.i + 1} of ${L.length}</span></div></div>` : ''}
    <div class="lbl">Notes · Low-Battery version</div><textarea class="in" data-key="st-note" data-ch="st-note" rows="2" maxlength="200" placeholder="The smallest version that still counts on a hard day" style="margin:8px 0 12px">${h(f.minVer || '')}</textarea>
    <div class="card flush tm-list"><button type="button" class="row tm-r" data-act="st-dup"><span class="em">⧉</span><span class="grow t">Duplicate</span><span class="faint">›</span></button>
      <button type="button" class="row tm-r" data-act="st-hist"><span class="em">🔥</span><span class="grow t">Streak &amp; history</span><span class="faint">›</span></button></div>`;
  const sole = (S.lists.repeats || []).filter(rp => isRoutine(rp) && ownSteps(rp).length === 1 && (ownSteps(rp)[0].f || ownSteps(rp)[0].ref) === f.id);
  const danger = dangerZone('lib', { id: f.id }, f.name, sole.length ? `It's the only step of ${h(sole.map(x => x.name).join(', '))}: add another step there first.` : `Removes it from the Floor${inRts.length ? `, ${h(inRts.map(x => x.name).join(', '))}` : ''} and any Focus Set. Past ticks stay in your history. Undo brings it all back.`);
  return `<div class="tm-h" data-key="st-h"><span class="tm-ic">${h(f.icon || '•')}</span><div class="grow"><h3>${h(f.name)}</h3><p>${own ? `Step ${SD.i + 1} of ${h(R.name || 'a routine')}` : onF ? 'Floor item' : 'Step'} · ${dur(own ? +own.min : est)} · changes apply everywhere it's used</p></div></div>
    ${entSections({ identity, membership, rules, danger })}`;
}
const stSave = () => { touch('lists'); if (rdraft && isLive()) persist(true); };
const stSync = f => { for (const rp of S.lists.repeats || []) for (const s of rp.steps || []) if ((s.f || s.ref) === f.id) { s.n = f.name; s.icon = f.icon; } if (rdraft) for (const s of rdraft.steps || []) if ((s.f || s.ref) === f.id) { s.n = f.name; s.icon = f.icon; } };
let stT = 0;
INPUT['st-name'] = el => { const f = SD && libOf(SD.id); if (!f || !el.value.trim()) return; f.name = el.value.trim().slice(0, 40); stSync(f); clearTimeout(stT); stT = setTimeout(stSave, 400); };
INPUT['st-ic'] = el => { const f = SD && libOf(SD.id); if (!f || !el.value.trim()) return; f.icon = [...el.value.trim()].slice(0, 2).join(''); stSync(f); stSave(); };
ACT['st-icon'] = el => { const f = SD && libOf(SD.id); if (!f) return; f.icon = el.dataset.v; stSync(f); stSave(); haptic(); refreshSheet(); };
ACT['st-est'] = el => { const f = SD && libOf(SD.id); if (!f) return; f.est = +el.dataset.v; stSave(); haptic(); refreshSheet(); };
CHANGE['st-estn'] = el => { const f = SD && libOf(SD.id); if (!f || !(+el.value > 0)) return; f.est = Math.min(600, Math.round(+el.value)); stSave(); refreshSheet(); };
const setLen = n => { const R = ctxRp(), s = SD?.i != null && R ? ownSteps(R)[SD.i] : null; if (!s) return; s.min = Math.max(1, Math.min(600, n)); stepsChanged(R); ctxSave(); refreshSheet(); };
ACT['st-len'] = el => { setLen(+el.dataset.v); haptic(); };
CHANGE['st-lenn'] = el => { if (+el.value > 0) setLen(Math.min(600, Math.round(+el.value))); };
ACT['st-m'] = el => { const f = SD && libOf(SD.id); if (!f) return; if (el.dataset.v) f.m = el.dataset.v; else delete f.m; stSave(); haptic(); refreshSheet(); };
CHANGE['st-note'] = el => { const f = SD && libOf(SD.id); if (!f) return; const v = el.value.trim(); if (v) f.minVer = v; else delete f.minVer; stSave(); };
ACT['st-floor'] = () => { const f = SD && libOf(SD.id); if (!f) return; if (f.onFloor === false) delete f.onFloor; else f.onFloor = false; f.archived && delete f.archived; for (const rp of S.lists.repeats || []) if (rp.steps?.some(x => (x.f || x.ref) === f.id)) stepsChanged(rp); if (rdraft) stepsChanged(rdraft); stSave(); haptic(); refreshSheet(); toast(f.onFloor === false ? 'Off the Floor · still in its routines' : 'On the Floor'); };
// Show Today: hidden from today's Floor list only (the item, its streak and its routines stay).
ACT['st-today'] = () => { const f = SD && libOf(SD.id); if (!f) return; const T = today(), r = day(T), k = `x:f:${f.id}`; if (r.c[k]) delete r.c[k]; else r.c[k] = 1; stampDay(T); haptic(); commit(); refreshSheet(); toast(r.c[k] ? `Hidden from today · ${f.name}` : `Back on today · ${f.name}`); };
ACT['st-mv'] = el => { const R = ctxRp(); if (!R || SD?.i == null) return; const L = ownSteps(R), i = SD.i, j = i + +el.dataset.v; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; SD.i = j; stepsChanged(R); ctxSave(); haptic(); refreshSheet(); };
ACT['st-dup'] = () => { const f = SD && libOf(SD.id); if (!f) return; const n = { ...JSON.parse(JSON.stringify(f)), id: uid(), name: `${f.name} copy`.slice(0, 40) }; delete n.grad; S.lists.floor.push(n); const R = ctxRp(); if (R && SD.i != null) { const L = ownSteps(R); L.splice(SD.i + 1, 0, { f: n.id, n: n.name, icon: n.icon, min: +L[SD.i].min || floorMin(n) }); stepsChanged(R); ctxSave(); } touch('lists'); haptic(2); commit(); toast(`Duplicated · ${n.name}`); openStepSheet(n.id, R && SD.i != null ? SD.i + 1 : null, undefined, R && !rdraft ? R.id : null); };
ACT['st-hist'] = () => { const f = SD && libOf(SD.id); if (!f) return; closeSheet(); push('fitem', { id: f.id }); };
ACT['st-rtog'] = el => {
  const f = SD && libOf(SD.id), rp = (S.lists.repeats || []).find(x => x.id === el.dataset.v); if (!f || !rp) return;
  const L = rpSteps(rp), i = L.findIndex(x => (x.f || x.ref) === f.id);
  if (i >= 0) { if (L.length < 2) { toast('A routine needs at least one step'); return; } L.splice(i, 1); } else L.push({ f: f.id, n: f.name, icon: f.icon, min: floorMin(f, today()) });
  const R = ctxRp();
  if (R && rp.id === R.id) { stepsChanged(R); SD.i = R.steps.findIndex(x => (x.f || x.ref) === f.id); if (SD.i < 0) SD.i = null; } else stepsChanged(rp);
  toast(i >= 0 ? `Out of ${rp.name || 'the routine'} · the item is kept` : `Added to ${rp.name || 'the routine'}`);
  stSave(); haptic(); refreshSheet();
};
ACT['st-gtog'] = el => { const f = SD && libOf(SD.id); if (!f) return; hooks.stepGroups?.toggle(today(), el.dataset.v, `f:${f.id}`); stSave(); haptic(); refreshSheet(); };
ACT['st-unlink'] = () => { const R = ctxRp(); if (!R || SD?.i == null) return; const L = ownSteps(R); if (L.length < 2) { toast('A routine needs at least one step'); return; } L.splice(SD.i, 1); stepsChanged(R); ctxSave(); haptic(); const ed = !!rdraft; if (ed) sheetBack(); else { commit(); closeSheet(); } toast(`Removed from ${R.name || 'this routine'} · the item is kept`); };
