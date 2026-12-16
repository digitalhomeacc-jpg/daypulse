// The ideal day: one wake time every day (stepping earlier on set dates, a later one on Sunday),
// lights out the night before each step, and naps kept short and early. The wake alarm, the
// shutdown and the habit pace all read their times from here while it's on.
// Steps are [date it starts, time]; the first step also covers the days before it.
import { S, today, addDays, parseD, dayStart, uid, touch } from './core.js';

export const IDEAL0 = {
  on: 1,
  wake: [['2026-12-17', '07:45'], ['2026-12-23', '07:15']],
  sun: '08:15',
  // Lights out for the night before that date's wake: 1:00 am until the 7:15 wake starts, then 12:15 am.
  out: [['2026-12-17', '01:00'], ['2026-12-23', '00:15']],
  napMax: 20, napBy: '17:30', morning: 30,
};
// Never set = the plan as written; turned off = null.
export const ideal = () => { const I = S.settings.ideal; return I === undefined ? IDEAL0 : I?.on ? I : null; };
export const mm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
export const clockOf = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const stepOn = (list, d) => { const L = [...(list || [])].filter(x => x?.[0] && mm(x[1]) != null).sort((a, b) => a[0] < b[0] ? -1 : 1); let v = L[0]?.[1] ?? null; for (const [from, t] of L) if (d >= from) v = t; return mm(v); };
export const isSunday = d => parseD(d).getDay() === 0;

// Minutes after midnight you get up on day d (null when it's off).
export function wakeFor(d, I = ideal()) {
  if (!I) return null;
  const base = stepOn(I.wake, d), sun = mm(I.sun);
  return isSunday(d) && sun != null ? sun : base;
}
// Lights out for the night that starts on day d, in minutes after that day's midnight
// (00:15 → 1455, 23:30 → 1410): the step of the morning that follows.
export function lightsOutFor(d, I = ideal()) {
  if (!I) return null;
  const m = stepOn(I.out, addDays(d, 1)); if (m == null) return null;
  return m < 12 * 60 ? m + 1440 : m;
}
// Hours in bed that leaves (lights out to the next wake).
export const sleepWindow = (d, I = ideal()) => { const o = lightsOutFor(d, I), w = wakeFor(addDays(d, 1), I); return o != null && w != null ? (w + 1440 - o) / 60 : null; };
// The next wake alarms, for the phone: { ms, d, m }.
export function wakeTimes(n = 3, now = Date.now()) {
  const I = ideal(); if (!I) return [];
  const out = [];
  for (let i = 0; i <= n + 1 && out.length < n; i++) {
    const d = addDays(today(), i), m = wakeFor(d, I); if (m == null) continue;
    const ms = dayStart(d) + m * 6e4; if (ms > now) out.push({ ms, d, m });
  }
  return out;
}
// A nap that breaks the rule: longer than napMax minutes, or ending after napBy.
export function napCheck(a, b, I = ideal()) {
  if (!I || !a || !b) return null;
  const mins = (b - a) / 6e4, end = new Date(b), endM = end.getHours() * 60 + end.getMinutes(), by = mm(I.napBy);
  if (mins >= 120 || endM < 9 * 60) return null; // a night, not a nap
  const long = mins > (+I.napMax || 20) + 5, late = by != null && endM > by;
  return long || late ? { mins: Math.round(mins), long, late } : null;
}

/* ---------- the morning ---------- */
// The routine you do first thing: yours (a "first thing after waking" routine, or one named
// morning), else the one made for the ideal day.
export function morningRoutine() {
  const L = (S.lists.repeats || []).filter(rp => !rp.archived && (rp.steps?.length || rp.items?.length));
  return L.find(rp => rp.wm === 1) || L.find(rp => rp.when === 'wake') || L.find(rp => /morning/i.test(rp.name || '')) || null;
}
// The 30-minute morning from the plan: water, ten minutes outside, brush, shower.
export function makeMorning() {
  const o = { id: uid(), start: today(), name: 'Morning start', icon: '🌅', when: 'wake', est: 30, wm: 1,
    steps: [{ n: 'Glass of water', icon: '💧', min: 2 }, { n: '10 min outside, daylight', icon: '☀️', min: 10 }, { n: 'Brush teeth', icon: '🪥', min: 3 }, { n: 'Shower', icon: '🚿', min: 15 }] };
  S.lists.repeats = [...(S.lists.repeats || []), o]; touch('lists');
  return o;
}
