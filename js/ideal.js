// The ideal day: one wake time every day (stepping earlier on set dates, a later one on Sunday),
// lights out the night before each step, and naps kept short and early. The wake alarm, the
// shutdown and the habit pace all read their times from here while it's on.
// Steps are [date it starts, time]; the first step also covers the days before it.
import { S, today, addDays, parseD, dayStart, uid, touch } from './core.js';
import { pgDay, dutyPlanned, pgLinked } from './pg27.js';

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

// Unadjusted ideal wake minutes for day d (before early-duty adjustment).
export function baseWakeFor(d, I = ideal()) {
  if (!I) return null;
  const base = stepOn(I.wake, d), sun = mm(I.sun);
  return isSunday(d) && sun != null ? sun : base;
}
function morningDutyStart(d) {
  const pd = pgDay(d);
  if (pd?.att === 'leave' || pd?.att === 'missed') return null;
  const segs = pd?.duty?.segs?.length ? pd.duty.segs : dutyPlanned(d)?.segs?.length ? dutyPlanned(d).segs : (pgLinked() ? [] : (g => g ? [g] : [])(dutyOf(d, null, false)));
  const starts = segs.filter(([a, b]) => b > a && a >= 5 * 60 && a <= 11 * 60).map(([a]) => a);
  return starts.length ? Math.min(...starts) : null;
}
// Minutes after midnight you get up on day d (null when it's off), fitting early duty shifts.
export function wakeFor(d, I = ideal()) {
  const base = baseWakeFor(d, I); if (base == null) return null;
  const dA = morningDutyStart(d); if (dA == null) return base;
  const prep = Math.max((+I.morning || 30) + 45, +S.settings.dutyPrep || 75);
  return Math.min(base, Math.max(4 * 60, dA - prep));
}
// Lights out for the night that starts on day d, in minutes after that day's midnight
// (00:15 → 1455, 23:30 → 1410): the step of the morning that follows, shifted if duty moves wake earlier.
export function lightsOutFor(d, I = ideal()) {
  if (!I) return null;
  const tm = addDays(d, 1), m = stepOn(I.out, tm); if (m == null) return null;
  const raw = m < 12 * 60 ? m + 1440 : m;
  const bW = baseWakeFor(tm, I), aW = wakeFor(tm, I);
  if (bW != null && aW != null && aW < bW) return Math.max(21 * 60, raw - (bW - aW));
  return raw;
}
// Hours in bed that leaves (lights out to the next wake).
export const sleepWindow = (d, I = ideal()) => { const o = lightsOutFor(d, I), w = wakeFor(addDays(d, 1), I); return o != null && w != null ? (w + 1440 - o) / 60 : null; };
// The next wake alarms, for the phone: { ms, d, m, label }.
// A day's alarms are skipped when you said so (S.settings.wakeSkip[d]) or after a night shift (wakeHooks.skip).
// Several can ring each morning: I.multiWake = minute offsets from the main wake time ([-15, -5, 0] or [0, 5, 10]),
// S.settings.wakeExtra[d] = extra 'HH:MM' times for one day, S.settings.wakeOverride[d] = 'HH:MM' for that day's main wake.
// Nothing is ever delayed on its own: the old "never rings under 6 hours after you fell asleep" shift is opt-in
// (I.guard6h) and never applies on a duty morning.
export const wakeHooks = { skip: null, sleepAt: null };
export const wakeSkipped = d => !!S.settings.wakeSkip?.[d] || !!wakeHooks.skip?.(d);
export const dutyMorning = d => morningDutyStart(d) != null;
export const MULTI_WAKE = [
  ['Just 1', [0]],
  ['2 alarms (-10m, on time)', [-10, 0]],
  ['3 alarms (-15m, -5m, on time)', [-15, -5, 0]],
  ['3 alarms (on time, +5m, +10m)', [0, 5, 10]],
];
export const wakeOffsets = (I = ideal()) => {
  const L = Array.isArray(I?.multiWake) ? [...new Set(I.multiWake.map(Math.round).filter(x => Number.isFinite(x) && x >= -120 && x <= 120))].sort((a, b) => a - b) : [];
  return L.length ? L : [0];
};
const WAKE_GAP = 2 * 6e4, WAKE_CAP = 12;
export function wakeTimes(days = 4, now = Date.now()) {
  const I = ideal(); if (!I) return [];
  const offs = wakeOffsets(I), out = [];
  let used = 0;
  for (let i = 0; i <= days + 2 && used < days && out.length < WAKE_CAP; i++) {
    const d = addDays(today(), i); if (wakeSkipped(d)) continue;
    const ov = mm(S.settings.wakeOverride?.[d]), base = wakeFor(d, I);
    let main = ov ?? base; if (main == null) continue;
    let shift = 0;
    // Opt-in only: after a very late night the alarm waits until 6 hours of sleep. Never on a duty morning.
    if (I.guard6h && ov == null && !dutyMorning(d)) {
      const sa = wakeHooks.sleepAt?.(), ms0 = dayStart(d) + main * 6e4;
      if (sa && sa < ms0 && ms0 - sa < 6 * 36e5 && ms0 - sa > 0) shift = Math.round((sa + 6 * 36e5 - ms0) / 6e4);
    }
    main += shift;
    const cand = offs.map(o => ({ m: main + o, extra: false }));
    for (const x of S.settings.wakeExtra?.[d] || []) { const m = mm(x); if (m != null) cand.push({ m, extra: true }); }
    cand.sort((a, b) => a.m - b.m);
    const day = [];
    for (const c of cand) {
      const ms = dayStart(d) + c.m * 6e4;
      if (day.length && ms - day[day.length - 1].ms < WAKE_GAP) continue; // two alarms under 2 min apart would merge
      day.push({ ms, d, m: c.m, extra: c.extra });
    }
    // Numbered over the regular alarms only; the last of them is the Final one; extra times are Backups.
    const reg = day.filter(x => !x.extra).length; let k = 0;
    for (const x of day) { x.label = x.extra ? 'Wake up · Backup' : reg === 1 ? 'Wake up' : ++k === reg ? 'Wake up · Final' : `Wake up (${k}/${reg})`; delete x.extra; }
    const ahead = day.filter(x => x.ms > now);
    if (!ahead.length) continue;
    used++; out.push(...ahead);
  }
  // Alarms from different days can't collide (hours apart), but keep the 2-minute rule across the whole list.
  out.sort((a, b) => a.ms - b.ms);
  return out.filter((x, k) => k === 0 || x.ms - out[k - 1].ms >= WAKE_GAP).slice(0, WAKE_CAP);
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

/* ---------- the day, phase by phase (the Now widget) ---------- */
// What you should be doing at each point of day d: a duty day, an off day or Sunday. Duty comes from
// PG27's plan; with PG27 not linked, the written week (Mon–Fri 9–5, Sat 9–1). Minutes after d's
// midnight (the night runs past 1440). Each: { k, t, i, a, b, s (what to do), c (colour), opt }.
const GYM_DAYS = [1, 3, 5];
export function dutyOf(d, planned, linked) {
  if (linked) { const s = (planned?.segs || []).filter(([a, b]) => b > a); return s.length ? [Math.min(...s.map(x => x[0])), Math.max(...s.map(x => x[1]))] : null; }
  const wd = parseD(d).getDay(); return wd === 0 ? null : wd === 6 ? [540, 780] : [540, 1020];
}
export function dayPhases(d, { duty = null, low = false } = {}) {
  const I = ideal(); if (!I) return null;
  const baseW = wakeFor(d, I), O = lightsOutFor(d, I), sun = isSunday(d), wd = parseD(d).getDay(), P = [];
  if (baseW == null || O == null) return null;
  const prep = Math.max((+I.morning || 30) + 45, +S.settings.dutyPrep || 75);
  const W = duty && duty[0] >= 5 * 60 && duty[0] <= 11 * 60 ? Math.min(baseW, Math.max(4 * 60, duty[0] - prep)) : baseW;
  const add = (k, t, i, a, b, s = '', c = '#4cc9c0', x = {}) => { if (b - a >= 5) P.push({ k, t, i, a, b, s, c, ...x }); };
  add('morning', 'Morning', '🌅', W, W + 30, 'Water, 10 min outside, brush, shower', '#f59e0b');
  add('breakfast', 'Breakfast', '🍳', W + 30, W + 50, 'Protein first', '#30d158');
  let at = W + 50, snackFrom = 1035;
  if (duty) {
    const [dA, dB] = duty;
    add('rev', 'Revisions or 20 Q-bank', '🔁', at, dA - 25, 'Before duty, while it\'s quiet', '#818cf8');
    add('go', 'Head to duty', '🚶', Math.max(at, dA - 25), dA, 'Bag, ID, water bottle', '#64d2ff'); at = dA;
    const lunch = dA < 780 && dB > 810;
    if (lunch) { add('duty', 'Duty', '🏥', dA, 780, 'Q-bank in sets of 10 in quiet stretches', '#64d2ff'); add('lunch', 'Lunch', '🍛', 780, 810, '', '#30d158'); add('duty2', 'Duty', '🏥', 810, dB, 'Q-bank in sets of 10 in quiet stretches', '#64d2ff'); }
    else add('duty', 'Duty', '🏥', dA, dB, 'Q-bank in sets of 10 in quiet stretches', '#64d2ff');
    at = dB;
    if (!lunch && dB <= 840) { add('lunch', 'Lunch', '🍛', Math.max(dB, 780), Math.max(dB, 780) + 40, '', '#30d158'); at = Math.max(dB, 780) + 40; }
    if (1035 - at >= 30) add('free', 'Your afternoon', '🌤️', at, 1035, 'Rest first, then a study block if you can', '#94a3b8');
    else if (at < 1035) snackFrom = at;
  } else {
    add('studyA', 'Study', '📚', Math.max(at, 540), 660, sun ? 'Or the monthly grand test, 9 to 12:30' : 'One subject, sprints of 50/10', '#818cf8');
    add('break', 'Break', '🚶', 660, 720, 'Move, eat something, no reels', '#94a3b8');
    add('studyB', 'Study', '📚', 720, 810, 'Q-bank on what you read', '#818cf8');
    add('lunch', 'Lunch', '🍛', 810, 855, '', '#30d158');
    add('free', 'Your afternoon', '🌤️', 855, 1035, 'Life admin, a walk, rest', '#94a3b8');
  }
  add('snack', 'Snack', '🍌', snackFrom, 1080, `A 20-min rest if you need it, done by ${hmm(mm(I.napBy) ?? 1050)}`, '#30d158');
  add('block1', 'Block 1', '🎬', 1080, 1190, 'One lecture, two 50/10 sprints', '#818cf8');
  if (sun) { add('walk', 'Walk', '🚶', 1190, 1215, '', '#94a3b8'); add('review', 'Review the week', '🗓️', 1215, 1245, 'What worked, what to change, next week\'s plan', '#f59e0b'); }
  else if (GYM_DAYS.includes(wd)) add('gym', 'Gym', '🏋️', 1190, 1245, 'Order dinner at 8:00', '#ff9f0a', { opt: low ? 1 : 0 });
  else add('walk', 'Walk', '🚶', 1190, 1245, 'Order dinner at 8:00', '#94a3b8', { opt: low ? 1 : 0 });
  add('dinner', 'Dinner', '🍛', 1245, 1290, '', '#30d158');
  add('block2', 'Block 2', '🧠', 1290, 1365, 'Q-bank on the same subject, then revisions due', '#818cf8', { opt: low ? 1 : 0 });
  add('free2', 'Free hour', '🎧', 1365, Math.min(1425, O - 30), 'Yours. Off the phone if you can', '#94a3b8');
  add('close', 'Close the day', '🌙', Math.min(1425, O - 30), O - 15, 'PG27 close, Night Debrief, tomorrow\'s rule', '#a78bfa');
  add('shutdown', 'Shutdown', '🔌', O - 15, O, 'Phone on the charger, across the room', '#a78bfa');
  add('sleep', 'Lights out', '😴', O, 1440 + (wakeFor(addDays(d, 1), I) ?? W), `Up at ${hmm(wakeFor(addDays(d, 1), I) ?? W)}`, '#64748b');
  return P;
}
const hmm = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`; };
