// Unified time-awareness layer: read-only helpers combining every known time source on day d
// (Watch/PG27 sleep, DayPulse timers, PG27 study/live, PG27 duty, Watch/iPhone sensed activity,
// and Calendar events) so Check-in, Flow, 24h Map, Guesses, and Replan agree on every minute.
// Zero circular imports: only depends on core, pg27, ideal, cal, and sensed.
import { S, today, addDays, dayStart, minOfDay, minIn, eventsOn, moment } from './core.js';
import { sleepSegs, sleepHours, nightSpan, pgDay, pgLive, dutyPlanned } from './pg27.js';
import { ideal, wakeFor, lightsOutFor } from './ideal.js';
import { calEvents } from './cal.js';
import { sensedOn } from './sensed.js';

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

  const ns = nightSpan(d);
  const wMs = ns?.[1] ?? msOf(sleepHours(d)?.wake, d);
  if (wMs != null) {
    const m = minIn(d, wMs);
    if (m >= 0 && m < 16 * 60) return m;
  }

  const d0 = dayStart(d);
  const sl = (S.blocks || [])
    .filter(b => b.c === 'sleep' && b.b && b.b >= d0 && b.b < d0 + 16 * 36e5)
    .sort((a, b) => a.b - b.b)
    .pop();
  if (sl) return minIn(d, sl.b);

  const w = ideal() ? wakeFor(d) : wakeFor(d);
  return w != null ? w : 420;
}

/** Lights-out minute for day d (after 240 boundary so post-midnight bedtimes sit >= 1440). */
export function bedOfDay(d = today()) {
  const lo = lightsOutFor(d);
  if (lo != null) return lo < 240 ? lo + 1440 : lo;
  const m0 = /^(\d{1,2}):(\d{2})$/.exec(String(S.settings.shutdown || ''));
  const sm = m0 ? +m0[1] * 60 + +m0[2] : null;
  if (sm != null) {
    const m = sm + 30;
    return m < 240 ? m + 1440 : m;
  }
  return 1410;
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
