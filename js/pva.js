// Plan vs actual, task by task: what you planned (how long, at what time) against what happened
// (when it really started, how long it took, whether it got done, moved or dropped).
// A task you plan by hand is new each day, so it's followed by its name; repeats, Floor items and
// reps by their own key.
import { S, today, addDays, peekDay, dayOf, minOfDay, parseD } from './core.js';
import { tasksOn, isDone, tookOf, timerOf } from './tasks.js';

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
      const at = r.c?.[`l:${t.key}`] || t.at || null, late = at && st ? Math.round(minOfDay(st) - hhmm(at)) : null;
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
    late: median(lates), lates: lates.length, onTime: lates.length ? lates.filter(x => x <= 10).length / lates.length : null, lateBy: median(lates.filter(x => x > 10)), nLate: lates.filter(x => x > 10).length,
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
  return { n: L.length, late: median(L.map(x => x.late)), onTime: L.length ? L.filter(x => x.late <= 10).length / L.length : null, lateBy: median(lt.map(x => x.late)), nLate: lt.length, worst: [...L].sort((a, b) => b.late - a.late).slice(0, 5) };
}

// One day: the plan (tasks with a time and length) against the timers that ran.
export function dayPlan(d) {
  const r = peekDay(d), L = tasksOn(d).filter(t => t.kind !== 'pg');
  const items = L.map(t => {
    const at = r?.c?.[`l:${t.key}`] || t.at || null, st = startOf(d, t.key), took = tookOf(d, t.key), done = isDone(d, t.key);
    return { t, at: at ? hhmm(at) : null, st: st ? minOfDay(st) : null, took, done, est: t.est || null, late: at && st ? Math.round(minOfDay(st) - hhmm(at)) : null };
  }).filter(x => x.t.kind === 'plan' || x.t.kind === 'repeat' || x.done || x.took);
  const blocks = S.blocks.filter(b => b.task && dayOf(b.a) === d).map(b => ({ a: minOfDay(b.a), b: b.b ? Math.min(1440, minOfDay(b.a) + (b.b - b.a) / 6e4) : minOfDay(Date.now()), key: b.task }));
  const planned = items.filter(x => x.t.kind === 'plan' || x.t.kind === 'repeat');
  return {
    items, blocks, planned,
    est: planned.reduce((a, x) => a + (x.est || 0), 0), took: items.reduce((a, x) => a + (x.took || 0), 0),
    done: planned.filter(x => x.done).length, n: planned.length,
  };
}
