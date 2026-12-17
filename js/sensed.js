// What the Watch and the iPhone sensed, filling the day where no timer ran (never twice):
//  • Watch workouts, live: a Shortcuts automation ("When an Apple Watch workout starts / ends")
//    runs DoctorMe's Workout action, which starts and stops that sport's timer to the minute.
//  • Watch workouts, after the fact: the nightly Health push sends each workout with its times.
//  • The iPhone's motion (Core Motion, no Apple Health): walking, running, cycling, in a vehicle.
// Each sport gets its own timer the first time it shows up (good time unless you change it).
import { S, today, dayOf, dayStart, addDays, moment, running, startMoment, stopMoment, touch, minOfDay, hm, dur } from './core.js';

// Workout name → its timer. Strength-type workouts go to Strength (the Gym timer).
const SPORTS = [
  [/table ?tennis|ping ?pong/i, 'w-tt', 'Table tennis', '🏓', '#f97316'],
  [/badminton/i, 'w-badminton', 'Badminton', '🏸', '#a3e635'],
  [/tennis|squash|racquet|pickle|padel/i, 'w-racket', 'Racket sport', '🎾', '#84cc16'],
  [/football|soccer/i, 'w-football', 'Football', '⚽', '#22c55e'],
  [/cricket/i, 'w-cricket', 'Cricket', '🏏', '#65a30d'],
  [/basketball/i, 'w-basketball', 'Basketball', '🏀', '#ea580c'],
  [/volleyball/i, 'w-volleyball', 'Volleyball', '🏐', '#facc15'],
  [/swim/i, 'w-swim', 'Swimming', '🏊', '#0ea5e9'],
  [/run|jog/i, 'w-run', 'Running', '🏃', '#ef4444'],
  [/cycl|bike|biking/i, 'w-cycle', 'Cycling', '🚴', '#06b6d4'],
  [/walk|hik/i, 'walk', 'Walk', '🚶', '#94a3b8'],
  [/yoga|pilates|mind|breath|stretch|cooldown|flexib/i, 'w-yoga', 'Yoga & stretch', '🧘', '#a78bfa'],
  [/strength|weight|functional|hiit|core|cross|lift|gym|barbell/i, 'gym', 'Strength', '🏋️', '#10b981'],
  [/dance/i, 'w-dance', 'Dance', '💃', '#ec4899'],
  [/martial|boxing|kick/i, 'w-fight', 'Combat sport', '🥊', '#dc2626'],
];
const OTHER = ['w-other', 'Workout', '🏃‍♂️', '#14b8a6'];
// Motion kinds from the iPhone → their timer. In a vehicle is Travel (neutral, never a tile).
const MOTION = { walking: ['walk', 'Walk', '🚶', '#94a3b8', 8], running: ['w-run', 'Running', '🏃', '#ef4444', 5], cycling: ['w-cycle', 'Cycling', '🚴', '#06b6d4', 5], automotive: ['travel', 'Travel', '🚗', '#64748b', 8] };

export function sportOf(name) {
  const n = String(name || '').trim();
  for (const [re, id, nm, icon, color] of SPORTS) if (re.test(n)) return { id, name: nm, icon, color };
  return { id: OTHER[0], name: n ? n.slice(0, 30) : OTHER[1], icon: OTHER[2], color: OTHER[3] };
}
// The timer for a sport, made (or brought back) the first time it's needed.
export function ensureMoment({ id, name, icon, color }, extra = {}) {
  const L = S.lists.moments || (S.lists.moments = []), m = L.find(x => x.id === id);
  if (m && !m.archived) return id;
  if (m) { m.archived = 0; delete m.archived; touch('lists'); return id; }
  L.push({ id, name, alias: name, icon, color, kind: S.settings.sportKind || 'good', sensed: 1, ...extra }); touch('lists');
  return id;
}

/* ---------- live: the Workout action from a Watch workout automation ---------- */
// Started: that sport's timer starts at that minute; whatever was running stops (a task's timer is
// paused, not ticked done). Ended: it stops.
export function workoutStart(name, at = Date.now()) {
  const sp = sportOf(name), id = ensureMoment(sp), r = running();
  // Already on (you started Gym by hand): it becomes the Watch's, so the Watch's end stops it.
  if (r?.c === id) { r.src = 'watch'; r.u = Date.now(); return `${sp.icon} ${sp.name} · now following your Watch`; }
  if (r?.task) r.pause = 1;
  const b = startMoment(id, at); b.src = 'watch'; b.u = Date.now();
  return `${sp.icon} ${sp.name} started on your Watch · ${hm(minOfDay(at))}`;
}
export function workoutEnd(name, at = Date.now()) {
  const sp = sportOf(name), r = running();
  // "Any workout" automations send no name: end whichever Watch workout is running.
  const id = name ? sp.id : r?.src === 'watch' ? r.c : sp.id;
  if (r?.c !== id) return null;
  const x = stopMoment(at); x.u = Date.now();
  return `${moment(id)?.icon || sp.icon} ${moment(id)?.alias || sp.name} · ${dur(Math.round((x.b - x.a) / 6e4))} (Watch)`;
}

/* ---------- after the fact: workouts from the Health push, motion from the iPhone ---------- */
// Health push "wk": an array of { t, s, e } (type, ISO start, ISO end) or lines "type|start|end".
export function workoutsFrom(p) {
  let L = p; if (typeof L === 'string') L = L.split(/\n+/).map(x => { const [t, s, e] = x.split('|'); return { t, s, e }; });
  if (!Array.isArray(L)) return [];
  return L.map(x => ({ t: String(x.t || x.type || 'Workout').slice(0, 40), a: Date.parse(x.s || x.start), b: Date.parse(x.e || x.end) }))
    .filter(x => x.a > 0 && x.b > x.a && x.b - x.a < 8 * 36e5).map(x => ({ ...x, c: ensureMoment(sportOf(x.t)) }));
}
// The iPhone's motion: [[startMs, endMs, kind], ...] (oldest first), by day.
export function motionIn(list) {
  const byDay = {};
  for (const [a, b, k] of Array.isArray(list) ? list : []) {
    const M = MOTION[k]; if (!M || !(b > a) || (b - a) / 6e4 < M[4]) continue;
    const id = ensureMoment({ id: M[0], name: M[1], icon: M[2], color: M[3] }, k === 'automotive' ? { kind: 'neutral', noTimer: 1 } : {});
    (byDay[dayOf(a)] ||= []).push([Math.round(a), Math.round(b), id]);
  }
  let n = 0;
  for (const [d, segs] of Object.entries(byDay)) {
    const o = S.health[d] || {}, was = JSON.stringify(o.mo || []);
    if (was === JSON.stringify(segs)) continue;
    S.health[d] = { ...o, mo: segs, mat: Date.now(), at: Date.now() }; n++; // 'at' dates it for the sync merge
  }
  return n;
}
// Everything sensed on day d, as [startMs, endMs, timer id, source], Watch workouts first.
export function sensedOn(d) {
  const o = S.health[d] || {}, prev = S.health[addDays(d, -1)] || {}, d0 = dayStart(d), d1 = dayStart(addDays(d, 1));
  const L = [...(o.wk || []), ...(prev.wk || [])].map(x => [x.a, x.b, x.c, 'watch'])
    // iPhone motion is filed by the day it started: a drive from 11:40 pm also belongs to the next morning.
    .concat([...(o.mo || []), ...(prev.mo || [])].map(([a, b, c]) => [a, b, c, 'iphone']));
  return L.filter(([a, b, c]) => b > d0 && a < d1 && moment(c));
}
