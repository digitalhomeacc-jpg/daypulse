// The rest of today, worked out from what's real: timed to-dos stay at their times, duty and calendar
// events are fixed, and what slipped (its time has passed) goes into the free gaps from now; what has no
// time stays unscheduled and is never placed
// to lights out, each at its usual length. Meals keep to their hours (no dinner in the morning).
// Nothing is invented and nothing lands in the past. Private things never appear.
import { today, peekDay, minOfDay, hm, dur, day, stampDay } from './core.js';
import { tasksOn, isDone, timerOf, usualOf, guessMin, taskIcon, autoOf } from './tasks.js';
import { pgDay, dutyPlanned, pgLinked, pgFlow } from './pg27.js';
import { ideal, dutyOf, lightsOutFor } from './ideal.js';
import { calEvents, calKind } from './cal.js';
import { isPriv } from './ai.js';

const toMin = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const up5 = m => Math.ceil(m / 5) * 5;
// The hours a meal or a night thing belongs to: [earliest, latest start] in minutes after midnight.
const WINDOW = [
  [/\bmorning\b|wake ?up|get ?up/i, [4 * 60, 13 * 60]],
  [/breakfast|nashta/i, [5 * 60, 11 * 60]],
  [/lunch/i, [12 * 60, 15 * 60 + 30]],
  [/snack/i, [16 * 60, 19 * 60]],
  [/dinner|supper/i, [19 * 60, 23 * 60]],
  [/night routine|shutdown|bed ?time|wind ?down|skin ?care night|night/i, [20 * 60 + 30, 26 * 60]],
];
const windowOf = n => WINDOW.find(([re]) => re.test(n || ''))?.[1] || null;

// { rows: [{ at, len, name, icon, key, fixed, was }], left: [names that don't fit], free, used, bed, M }
export function restOfDay(d = today(), now = Date.now()) {
  if (d !== today()) return null;
  const r = peekDay(d), M = up5(minOfDay(now) + 2);
  const lo = lightsOutFor(d) ?? (23 * 60 + 30), bed = lo < 6 * 60 ? lo + 1440 : lo;
  if (bed - M < 15) return { rows: [], left: [], free: 0, used: 0, bed, M };
  const busy = [], rows = [];
  const take = (a, b, x) => { if (b <= M || b <= a) return; busy.push([Math.max(a, M), b]); rows.push({ ...x, at: Math.max(a, M), len: b - Math.max(a, M), fixed: 1 }); };
  // Duty: PG27's shift for today (skip if missed or on leave), else the written week.
  const att = pgDay(d)?.att, offDuty = att === 'missed' || att === 'leave';
  const pd = offDuty ? [] : (pgDay(d)?.duty?.segs?.filter(([a, b]) => b > a) || []);
  const segs = offDuty ? [] : pd.length ? pd : (D => D ? [D] : [])(ideal() ? dutyOf(d, dutyPlanned(d), pgLinked()) : null);
  for (const [a, b] of segs) take(a, b, { name: 'Duty', icon: '🏥', key: 'duty' });
  // PG27 study blocks for today that still have time left.
  for (const b of pgFlow(d)) {
    if ((+b.got || 0) >= (+b.m || 0) * 0.8) continue;
    let a = toMin(b.from); if (a == null) continue; if (a < 240) a += 1440;
    take(a, a + Math.round(+b.m), { name: b.t || 'PG27 study', icon: '📚', key: `pgb:${b.id || a}` });
  }
  // Calendar events (not all-day); a duty event is the duty above when there is one.
  for (const e of calEvents(d)) if (!e.all && !(segs.length && calKind(e) === 'duty')) take(e.at, e.at + e.len, { name: e.t, icon: '📅', key: `cal:${e.id}` });
  // Open to-dos (not Floor/reps/auto-tracking/missed), never a private one.
  const T = tasksOn(d).filter(t => t.kind !== 'floor' && t.kind !== 'rep' && !autoOf(t.it) && !timerOf(t.it)?.vault && !isPriv(t.name) && !isDone(d, t.key) && !r?.c?.[`x:${t.key}`] && r?.c?.[`v:${t.key}`] !== 'miss');
  const flex = [];
  for (const t of T) {
    // A time after midnight (12:30a night routine) is tonight's, not this morning's.
    const at0 = toMin(r?.c?.[`l:${t.key}`] || t.at), at = at0 != null && at0 < 240 ? at0 + 1440 : at0, len = Math.max(5, Math.min(240, Math.round(+t.est || usualOf(t.key, d) || guessMin(t.name) || 30)));
    const icon = taskIcon(t);
    // Still ahead (or just started): it stays at its own time.
    if (at != null && at + 15 >= M - 0) { take(at, at + len, { name: t.name, icon, key: t.key }); continue; }
    // No time given: it stays unscheduled, never fitted in for you. Only one whose time has passed is re-fitted.
    if (at == null) continue;
    flex.push({ t, len, icon, was: at });
  }
  busy.sort((a, b) => a[0] - b[0]);
  // Free stretches between now and lights out.
  const gaps = []; let c = M;
  for (const [a, b] of busy) { if (a > c) gaps.push([c, Math.min(a, bed)]); c = Math.max(c, b); }
  if (c < bed) gaps.push([c, bed]);
  const free = gaps.reduce((s, [a, b]) => s + Math.max(0, b - a), 0);
  // Night things last, meals in their hours, the rest in list order.
  const w0 = x => (windowOf(x.t.name) || (x.t.wake ? [4 * 60, 13 * 60] : null))?.[0] ?? -1;
  flex.sort((a, b) => w0(a) - w0(b));
  const left = [];
  for (const x of flex) {
    const W = windowOf(x.t.name) || (x.t.wake ? [4 * 60, 13 * 60] : null), from = Math.max(M, W ? W[0] : 0), to = W ? Math.min(bed, W[1] + x.len) : bed;
    const g = gaps.find(([a, b]) => Math.min(b, to) - Math.max(a, from) >= x.len);
    if (!g) { left.push(x.t.name); continue; }
    const a = up5(Math.max(g[0], from)), b = a + x.len;
    if (b > Math.min(g[1], to)) { left.push(x.t.name); continue; }
    rows.push({ name: x.t.name, icon: x.icon, key: x.t.key, at: a, len: x.len, was: x.was, move: 1 });
    // The gap shrinks (5 minutes between things).
    const i = gaps.indexOf(g), parts = [[g[0], a], [b + 5, g[1]]].filter(([p, q]) => q - p >= 5);
    gaps.splice(i, 1, ...parts);
  }
  rows.sort((a, b) => a.at - b.at);
  const used = rows.filter(x => x.move).reduce((s, x) => s + x.len, 0);
  return { rows, left, free, used, bed, M };
}
export const planLine = (x, fmt = hm) => `${fmt(x.at % 1440)} – ${x.name} (${dur(x.len)})`;

// "Use these times": the moved to-dos get today's time (only today; their usual time stays).
export function applyPlan(P) {
  const d = today(), r = day(d); r.c ||= {}; let n = 0;
  for (const x of P?.rows || []) if (x.move && x.key && !x.key.startsWith('cal:')) { r.c[`l:${x.key}`] = toHM(x.at % 1440); n++; }
  if (n) stampDay(d); return n;
}
