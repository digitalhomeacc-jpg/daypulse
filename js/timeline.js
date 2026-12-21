// Unified time-awareness layer: read-only helpers combining every known time source on day d
// (Watch/PG27 sleep, DayPulse timers, PG27 study/live, PG27 duty, Watch/iPhone sensed activity,
// and Calendar events) so Check-in, Flow, 24h Map, Guesses, and Replan agree on every minute.
// Zero circular imports: only depends on core, pg27, ideal, cal, and sensed.
import { S, today, addDays, dayStart, minOfDay, minIn, eventsOn, moment, peekDay, parseD, slot } from './core.js';
import { sleepSegs, sleepHours, nightSpan, pgDay, pgLive, dutyPlanned, pgToday, pgFlow } from './pg27.js';
import { ideal, wakeFor, lightsOutFor } from './ideal.js';
import { calEvents } from './cal.js';
import { sensedOn } from './sensed.js';

const toMinStr = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
const normBed = m => (m < 240 ? m + 1440 : m);

/** Normalize a timestamp (epoch ms or minute-of-day) to epoch ms on day d. */
export const msOf = (v, d) => {
  if (v == null) return null;
  const n = +v;
  if (!Number.isFinite(n)) return null;
  return n > 1e9 ? n : dayStart(d) + n * 6e4;
};

/** Actual wake minute-of-day for day d in strict priority order:
 *  (1) logged wake event, (2) Watch/PG27/Sleep timer nightSpan or sleepHours.wake,
 *  (3) Sleep block ending before 16:00 on d, (4) ideal wakeFor(d), fallback 420 (7:00a). */
export function wakeOfDay(d = today()) {
  const ev = eventsOn(d, 'wake')[0];
  if (ev?.at) return minIn(d, ev.at);

  // The end of the night's sleep (segments ending before noon, or begun before 6 am): never the
  // end of an afternoon nap.
  const night = (sleepSegs(d) || []).filter(([a, b]) => b <= 720 || a < 360);
  if (night.length) { const m = Math.max(...night.map(x => x[1])); if (m > 0 && m < 16 * 60) return m; }

  const ns = nightSpan(d);
  const wMs = ns?.[1] ?? msOf(sleepHours(d)?.wake, d);
  if (wMs != null) {
    const m = minIn(d, wMs);
    if (m >= 0 && m < 16 * 60) return m;
  }

  const d0 = dayStart(d);
  const sl = (S.blocks || [])
    .filter(b => b.c === 'sleep' && b.b && b.b >= d0 && b.b < d0 + 16 * 36e5 && (b.b - b.a >= 2 * 36e5 || b.a < d0 + 6 * 36e5)) // a nap is not the night
    .sort((a, b) => a.b - b.b)
    .pop();
  if (sl) return minIn(d, sl.b);

  const w = ideal() ? wakeFor(d) : wakeFor(d);
  return w != null ? w : 420;
}

/** Default lights-out minute for day d (ignoring per-day override and auto-extend). */
export function defaultBedOfDay(d = today()) {
  const lo = lightsOutFor(d);
  if (lo != null) return normBed(lo);
  const m0 = /^(\d{1,2}):(\d{2})$/.exec(String(S.settings.shutdown || ''));
  const sm = m0 ? +m0[1] * 60 + +m0[2] : null;
  if (sm != null) return normBed(sm + 30);
  return 1410;
}

/** Latest end minute (in slot() coordinates) of all open/timed planned items on day d. */
export function lastPlannedEnd(d = today()) {
  const r = peekDay(d), c = r?.c || {}, dow = parseD(d).getDay();
  let maxEnd = null;
  const bump = (a, len) => {
    if (a == null || !Number.isFinite(a)) return;
    const e = a + Math.max(5, Math.round(+len || 30));
    if (e <= 1860 && (maxEnd == null || e > maxEnd)) maxEnd = e;
  };
  // 1. One-off planned tasks on day d
  for (const t of r?.tasks || []) {
    const k = `t:${t.id}`;
    if (c[k] || c[`x:${k}`] || c[`ib:${k}`]) continue;
    const raw = c[`l:${k}`] || t.at, m = toMinStr(raw);
    if (m != null) bump(slot(m), +t.est || 30);
  }
  // 2. Repeats scheduled on day d
  for (const rp of S.lists?.repeats || []) {
    if (rp.archived) continue;
    const k = `r:${rp.id}`;
    if (c[k] || c[`x:${k}`] || c[`ib:${k}`]) continue;
    const raw = c[`l:${k}`] || rp.at, m = toMinStr(raw);
    if (m == null) continue;
    const hasCustom = !!c[`l:${k}`];
    const dowOk = !rp.days?.length || rp.days.includes(dow);
    if (!hasCustom && (!dowOk || rp.n)) continue;
    const len = rp.steps?.length
      ? rp.steps.reduce((s, st) => s + (+st.min || 5), 0)
      : (+rp.est || 30);
    bump(slot(m), len);
  }
  // 3. Groups on day d
  for (const g of r?.groups || []) {
    if (!g?.keys?.length) continue;
    const m = toMinStr(g.at);
    if (m != null) bump(slot(m), Math.max(30, g.keys.length * 25));
  }
  // 4. PG27 individual timed items
  const pgItems = pgToday(d)?.items || [];
  const hasIndivLecs = pgItems.some(it => it?.k && (it.kind || 'new') === 'new');
  for (const it of pgItems) {
    if (!it?.k || it.done || it.kind === 'blk') continue;
    const k = `pg:${it.k}`;
    if (c[k] || c[`x:${k}`] || c[`ib:${k}`]) continue;
    const raw = c[`l:${k}`] || it.at, m = toMinStr(raw);
    if (m != null) bump(slot(m), +it.m || 30);
  }
  // 5. PG27 flow study blocks
  for (const b of pgFlow(d) || []) {
    if (hasIndivLecs && b.kind === 'lectures') continue;
    if ((+b.got || 0) >= (+b.m || 0) * 0.8) continue;
    const m = toMinStr(b.from);
    if (m != null) bump(slot(m), +b.m || 30);
  }
  // 6. Duty shift segments
  const pg = pgDay(d);
  if (pg?.att !== 'missed' && pg?.att !== 'leave') {
    for (const [a, b] of pg?.planned?.segs || pg?.duty?.segs || []) {
      if (b > a) bump(a, b - a);
    }
  }
  // 7. Non-all-day Calendar events
  for (const e of calEvents(d)) {
    if (!e.all && e.at != null && e.len) bump(slot(e.at), e.len);
  }
  return maxEnd;
}

/** Full bedtime metadata for day d: respects explicit day(d).bed override, else auto-extends to lastPlannedEnd(d). */
export function bedInfo(d = today()) {
  const ov = peekDay(d)?.bed;
  const def = defaultBedOfDay(d);
  const lastEnd = lastPlannedEnd(d);
  if (ov != null && Number.isFinite(+ov)) {
    const bed = normBed(+ov);
    return { bed, base: def, lastEnd, override: true, autoExtended: false };
  }
  if (lastEnd != null && lastEnd > def) {
    return { bed: lastEnd, base: def, lastEnd, override: false, autoExtended: true };
  }
  return { bed: def, base: def, lastEnd, override: false, autoExtended: false };
}

/** When you said you're sleeping (day(d).bed), else the default lights out. Never auto-extended to the last block. */
export function sleepOfDay(d = today()) {
  const ov = peekDay(d)?.bed;
  return ov != null && Number.isFinite(+ov) ? normBed(+ov) : defaultBedOfDay(d);
}

/** Lights-out minute for day d (after 240 boundary so post-midnight bedtimes sit >= 1440). */
export function bedOfDay(d = today()) {
  return bedInfo(d).bed;
}

/** Compute exact remaining free windows and total free minutes from the merged union of busy intervals clipped to [from, to]. */
export function mergedFree(busy, from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return { busy: [], windows: [], freeMins: 0 };
  const clipped = (busy || [])
    .map(x => Array.isArray(x) ? [Math.max(from, x[0]), Math.min(to, x[1])] : [Math.max(from, x.a), Math.min(to, x.b)])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a);
  const B = mergedSpans(clipped);
  const windows = [];
  let cur = from, busySum = 0;
  for (const [a, b] of B) {
    if (a > cur) windows.push([cur, a]);
    busySum += (b - a);
    cur = Math.max(cur, b);
  }
  if (cur < to) windows.push([cur, to]);
  return { busy: B, windows, freeMins: Math.max(0, Math.round((to - from) - busySum)) };
}

/** All known time spans on day d in minIn(d, ...) coordinates:
 *  { a, b, kind, cat }. */
export function actualSpans(d = today(), now = Date.now()) {
  const out = [], d0 = dayStart(d), d1 = dayStart(addDays(d, 1));
  const push = (a, b, kind, cat) => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
    out.push({ a, b, kind, cat });
  };

  // 1. Sleep: segments if present, else nightSpan / sleepHours bed–wake window.
  const segs = sleepSegs(d);
  if (segs?.length) {
    for (const [a, b] of segs) push(a, b, 'sleep', 'sleep');
  } else {
    const ns = nightSpan(d);
    const sh = ns ? null : sleepHours(d);
    const bMs = ns?.[0] ?? msOf(sh?.bed, d);
    const wMs = ns?.[1] ?? msOf(sh?.wake, d);
    if (bMs != null && wMs != null && wMs > bMs) {
      push(minIn(d, bMs), minIn(d, wMs), 'sleep', 'sleep');
    }
  }

  // 2. DayPulse timer blocks overlapping day d (running ones up to now).
  for (const b of S.blocks || []) {
    const end = b.b ?? now;
    if (end <= d0 || b.a >= d1) continue;
    push(minIn(d, b.a), minIn(d, end), 'block', b.c || 'other');
  }

  // 3. PG27 study blocks & live PG27 focus/watch session.
  const pg = pgDay(d);
  for (const [a, b] of pg?.study?.blocks || []) push(a, b, 'pg_study', 'study');
  const lv = d === today() ? pgLive(now) : null;
  if (lv?.from) push(minIn(d, lv.from), minIn(d, now), 'pg_live', 'study');

  // 4. PG27 duty (confirmed duty.segs, or planned duty only when att === 'in').
  const dSegs = pg?.duty?.segs?.length
    ? pg.duty.segs
    : pg?.att === 'in'
      ? (dutyPlanned(d)?.segs || [])
      : [];
  for (const [a, b] of dSegs) push(a, b, 'duty', 'duty');

  // 5. Watch workouts + iPhone motion.
  for (const [a, b, c, src] of sensedOn(d)) {
    if (b <= d0 || a >= d1) continue;
    if (!moment(c)) continue;
    push(minIn(d, Math.max(a, d0)), minIn(d, Math.min(b, d1)), src || 'sensed', c);
  }

  // 6. Non-all-day Calendar events.
  for (const e of calEvents(d)) {
    if (e.all) continue;
    const s = e.a != null ? minIn(d, e.a) : e.at;
    const end = e.b != null ? minIn(d, e.b) : (e.at != null && e.len != null ? e.at + e.len : null);
    if (s != null && end != null) push(s, end, 'cal', 'cal');
  }

  return out;
}

/** Sort and merge overlapping [a, b] intervals from span objects or [a, b] pairs. */
export function mergedSpans(spans) {
  const iv = (spans || [])
    .map(x => Array.isArray(x) ? [x[0], x[1]] : [x.a, x.b])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const [a, b] of iv) {
    const l = out[out.length - 1];
    if (l && a <= l[1]) l[1] = Math.max(l[1], b);
    else out.push([a, b]);
  }
  return out;
}
