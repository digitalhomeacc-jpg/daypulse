// Plan vs actual, task by task: what you planned (how long, at what time) against what happened
// (when it really started, how long it took, whether it got done, moved or dropped).
// A task you plan by hand is new each day, so it's followed by its name; repeats, Floor items and
// reps by their own key.
import { slot, S, today, addDays, peekDay, dayOf, minOfDay, minIn, parseD, active, onSave } from './core.js';
import { tasksOn, isDone, tookOf, timerOf, taskIcon, orderOf, orderedAt, autoOf, doneAt } from './tasks.js';

export const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const tid = t => t.kind === 'plan' ? `n:${norm(t.name)}` : t.key;
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
export const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };

// When it really started that day: its first timer block, or the running timer's start.
export function startOf(d, key) {
  let a = null;
  for (const b of S.blocks) if (b.task === key && dayOf(b.a) === d && (a == null || b.a < a)) a = b.a;
  const r = peekDay(d)?.run; if (r?.k === key && dayOf(r.a) === d && (a == null || r.a < a)) a = r.a;
  return a;
}

// One row per task per day over the last n days (today first).
const memo = { k: '', v: null };
export function history(n = 60) {
  const t0 = today(), k = `${t0}|${n}|${S.blocks.length}|${Object.values(S.days).reduce((a, r) => a + (r?.t || 0), 0)}|${S.t?.lists}`;
  if (memo.k === k) return memo.v;
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(t0, -i); if (d < S.settings.start) break;
    const r = peekDay(d); if (!r) continue;
    for (const t of tasksOn(d)) {
      if (t.kind === 'pg') continue;
      const done = isDone(d, t.key), took = tookOf(d, t.key), st = startOf(d, t.key);
      // No timer: a tick says when it ended, so it started about its length before that.
      const at = r.c?.[`l:${t.key}`] || t.at || null, dt = done && !st ? doneAt(d, t.key) : null;
      const am = at ? slot(hhmm(at)) : null;
      const dtM = dt ? minIn(d, dt) : null;
      const late = am != null && st ? Math.round(slot(minIn(d, st)) - am) : am != null && dtM != null && dtM >= 0 && dtM < 1680 ? Math.round(slot(dtM) - (t.est || 30) - am) : null;
      // Floor items and reps are on every day: they only count where something happened.
      if ((t.kind === 'floor' || t.kind === 'rep') && !done && !took) continue;
      out.push({ d, id: tid(t), key: t.key, kind: t.kind, name: t.name, est: t.est || null, took: took || null, done, at, st, late, moved: t.it?.moved || null, moves: +t.it?.moves || 0, wake: !!t.wake, m: timerOf(t.it), it: t.it });
    }
  }
  memo.k = k; memo.v = out; return out;
}

// Everything about one task: how often it's done, honest minutes, how late it starts, and when.
export function taskStats(id, n = 60) {
  const R = history(n).filter(x => x.id === id), t0 = today();
  if (!R.length) return null;
  const past = R.filter(x => x.d < t0), dn = past.filter(x => x.done), both = R.filter(x => x.done && x.est && x.took);
  const ratio = both.length ? both.reduce((a, x) => a + x.took, 0) / both.reduce((a, x) => a + x.est, 0) : null;
  const lates = R.map(x => x.late).filter(x => x != null);
  const wd = [0, 0, 0, 0, 0, 0, 0].map((_, i) => { const L = past.filter(x => parseD(x.d).getDay() === i); return L.length ? { n: L.length, done: L.filter(x => x.done).length } : null; });
  const hrs = Array(24).fill(0); for (const x of R) if (x.st) hrs[new Date(x.st).getHours()]++;
  const real = median(R.filter(x => x.done).map(x => x.took));
  return {
    id, name: R[0].name, kind: R[0].kind, key: R[0].key, m: R[0].m, it: R[0].it, rows: R,
    n: past.length, done: dn.length, rate: past.length ? dn.length / past.length : null,
    est: median(R.map(x => x.est)), real, ratio, both: both.length,
    late: median(lates), lates: lates.length, onTime: lates.length ? lates.filter(x => Math.abs(x) <= 10).length / lates.length : null, lateBy: median(lates.filter(x => x > 10)), nLate: lates.filter(x => x > 10).length,
    moved: R.filter(x => x.moved).length, wd, hrs,
    suggest: real && R[0].est && Math.abs(real - R[0].est) >= 5 ? Math.max(5, Math.round(real / 5) * 5) : null,
  };
}

// Every task seen in the last n days, most planned first.
export function allTasks(n = 28) {
  const by = new Map();
  for (const x of history(n)) { const o = by.get(x.id) || { id: x.id, name: x.name, kind: x.kind, n: 0, done: 0, est: 0, took: 0, both: 0 }; o.n++; if (x.done) o.done++; if (x.done && x.est && x.took) { o.est += x.est; o.took += x.took; o.both++; } by.set(x.id, o); }
  return [...by.values()].sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
}

// Starting on time, across every task with a time set.
export function startStats(n = 28) {
  const L = history(n).filter(x => x.late != null);
  const lt = L.filter(x => x.late > 10);
  return { n: L.length, late: median(L.map(x => x.late)), onTime: L.length ? L.filter(x => Math.abs(x) <= 10).length / L.length : null, lateBy: median(lt.map(x => x.late)), nLate: lt.length, worst: [...L].sort((a, b) => b.late - a.late).slice(0, 5) };
}

// One day: the plan (tasks with a time and length) against the timers that ran.
export function dayPlan(d) {
  // PG27's lectures and revisions count as planned time; the Floor, habit reps and the goals that
  // tick themselves (steps, water...) are not tasks.
  const r = peekDay(d), L = tasksOn(d).filter(t => t.kind !== 'floor' && t.kind !== 'rep' && !autoOf(t.it));
  const items = L.map(t => {
    const at = r?.c?.[`l:${t.key}`] || t.at || null, st = startOf(d, t.key), took = tookOf(d, t.key), done = isDone(d, t.key);
    const dt = done ? doneAt(d, t.key) : null;
    const am = at ? slot(hhmm(at)) : null;
    const stM = st ? slot(minIn(d, st)) : null;
    const dtM0 = dt ? minIn(d, dt) : null;
    const dm = dtM0 != null && dtM0 >= 0 && dtM0 < 1680 ? slot(dtM0) : dtM0; // past 1440 when done after midnight (a night shift, or late)
    return { t, at: am, st: stM, took, done, dt: dm, est: t.est || null, late: am != null && stM != null ? Math.round(stM - am) : null };
  }).filter(x => x.t.kind === 'plan' || x.t.kind === 'repeat' || x.t.kind === 'pg' || x.done || x.took);
  // Kept inside the day's own 24 hours (a timer that ran on past midnight is cut at it, never drawn backwards).
  const cl = m => Math.max(0, Math.min(1440, m));
  const blocks = S.blocks.filter(b => b.task && dayOf(b.a) === d).map(b => { const a = cl(minIn(d, b.a)); return { a, b: Math.max(a, cl(minIn(d, b.b ?? Date.now()))), key: b.task }; });
  const planned = items.filter(x => x.t.kind === 'plan' || x.t.kind === 'repeat' || x.t.kind === 'pg');
  return {
    items, blocks, planned,
    // Planned time is only what was given a time; unscheduled minutes are kept apart (unsched).
    est: planned.filter(x => x.at != null).reduce((a, x) => a + (x.est || 0), 0), unsched: planned.filter(x => x.at == null && !x.done).reduce((a, x) => a + (x.est || 0), 0), took: items.reduce((a, x) => a + (x.took || 0), 0),
    done: planned.filter(x => x.done).length, n: planned.length,
  };
}

// For PG27's Flow: the same day as Flow here, today and tomorrow. Every task at a time and every
// first-thing one (routines, brush, shower, gym, dinner…), with whether it's done, when it really
// started and how long it took, and food to order. Not PG27's own items, not private ones, not the
// habits that track themselves (steps, protein, water, sleep, duty).
const AUTOK = ['steps', 'protein', 'water', 'sleep', 'duty'];
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function flowOut(mirror = true) {
  const out = [], vw = active('habits').filter(x => x.vault).flatMap(x => [x.name, x.alias]).filter(w => w && w.length >= 3).map(w => w.toLowerCase());
  const priv = n => vw.some(w => String(n).toLowerCase().includes(w));
  for (const d of [today(), addDays(today(), 1)]) {
    const r = peekDay(d);
    for (const x of dayPlan(d).planned) {
      const t = x.t; if (t.kind === 'pg' || r?.c?.[`x:${t.key}`] || r?.c?.[`ib:${t.key}`] || timerOf(t.it)?.vault || priv(t.name) || AUTOK.includes(autoOf(t.it)?.k)) continue;
      if (x.at == null && !t.wake) continue;
      out.push({ d, k: t.key, n: String(t.name).slice(0, 60), i: taskIcon(t), c: timerOf(t.it)?.color || null, at: x.at != null ? toHM(x.at) : null, wake: t.wake ? 1 : 0, m: +x.est || 0,
        done: x.done ? 1 : 0, st: x.st, took: Math.round(x.took || 0), star: t.it.star ? 1 : 0, o: orderOf(t.it), od: orderedAt(d, t.key), pt: +r?.c?.[`pt:${t.key}`] || 0, dt: x.dt ?? null });
    }
  }
  if (mirror) mirrorFlowLocal(out);
  return out;
}
export function pgMovesOut() {
  const out = {};
  for (const d of [today(), addDays(today(), 1)]) {
    const r = peekDay(d); if (!r) continue;
    const by = {}, c = r.c || {};
    for (const [k, v] of Object.entries(c)) {
      if (k.startsWith('l:pg:') && v) (by[k.slice(5)] ||= {}).at = v;
      else if (k.startsWith('ib:pg:') && v) (by[k.slice(6)] ||= {}).ib = 1;
    }
    for (const g of (r.groups || [])) {
      if (!g?.keys?.length) continue;
      for (const k of g.keys) if (k.startsWith('pg:')) (by[k.slice(3)] ||= {}).g = g.name || g.id || 1;
    }
    if (Object.keys(by).length) out[d] = by;
  }
  return out;
}
// The day's duty presence and free time (playbooks.js), set from sync.js so this file needn't import it.
let dayOutFn = null;
export const setDayOut = fn => { dayOutFn = fn; };
export function mirrorFlowLocal(fl = null) {
  try {
    localStorage.setItem('pg27.dpflow', JSON.stringify(fl ?? flowOut(false)));
    localStorage.setItem('pg27.dpmoves', JSON.stringify(pgMovesOut()));
    if (dayOutFn) localStorage.setItem('pg27.dpday', JSON.stringify(dayOutFn()));
  } catch { /* ignore */ }
}
onSave(() => mirrorFlowLocal());
