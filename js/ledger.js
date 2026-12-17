// The 24-hour map: 1,440 minutes painted in order. PG27 first (sleep, study, duty — exactly PG27's
// order), then the moments you mapped in DayPulse fill what's left. Unmapped = still yours to name.
import { S, today, dayStart, addDays, dayOf, moment, active, screenSessions, iso } from './core.js';
import { sleepSegs, pgDay, pgLive, nightSpan } from './pg27.js';
import { sensedOn } from './sensed.js';

// Your Sleep moment (Shutdown → the wake brief) is time in bed. On a night the Watch recorded, the
// Watch says when you were asleep; the rest of the moment is this, so the map never pads sleep.
export const INBED = { id: 'inbed', name: 'In bed, awake', alias: 'In bed, awake', icon: '🛏️', color: '#3b4a63' };
const onWatchNight = (a, b) => [iso(new Date(a)), addDays(iso(new Date(a)), 1)].some(w => { const n = nightSpan(w); return n && a < n[1] && b > n[0]; });

export function paint(d, now = Date.now()) {
  // A night shift keeps yesterday as today past midnight: its map is then full (capped at 24 h).
  const t = today(), upTo = d === t ? Math.min(1440, Math.floor((now - dayStart(d)) / 6e4)) : d > t ? 0 : 1440;
  const cats = [...active('moments'), INBED], idx = Object.fromEntries(cats.map((c, i) => [c.id, i]));
  const slot = new Int16Array(1440).fill(-1), src = new Uint8Array(1440); // src: 1 PG27, 2 DayPulse, 3 Screen Time, 4 Watch / iPhone
  const put = (segs, cat, s, limit = 1440) => {
    const i = idx[cat]; if (i == null) return;
    for (const [a, b] of segs) for (let m = Math.max(0, Math.round(a)); m < Math.min(limit, Math.round(b)); m++) if (slot[m] < 0) { slot[m] = i; src[m] = s; }
  };
  const p = pgDay(d);
  put(sleepSegs(d) || [], 'sleep', 1, upTo);
  put(p?.study?.blocks || [], 'study', 1, upTo);
  // A session running in PG27 right now counts as study as it happens: nothing to log here.
  const lv = d === t ? pgLive(now) : null;
  if (lv) put([[Math.max(0, (lv.from - dayStart(d)) / 6e4), upTo]], 'study', 1, upTo);
  put(p?.duty?.segs || [], 'duty', 1); // planned duty shows ahead, faded
  const d0 = dayStart(d), d1 = dayStart(addDays(d, 1));
  const bed = [];
  for (const b of S.blocks) {
    const end = b.b ?? now; if (end <= d0 || b.a >= d1) continue;
    const seg = [(Math.max(b.a, d0) - d0) / 6e4, (Math.min(end, d1) - d0) / 6e4];
    if (b.c === 'sleep' && onWatchNight(b.a, end)) bed.push(seg); else put([seg], b.c, 2, upTo);
  }
  // What the Watch and the iPhone sensed (workouts, walks, rides) fills what no timer covered.
  for (const [a, b, c] of sensedOn(d)) put([[(Math.max(a, d0) - d0) / 6e4, (Math.min(b, d1) - d0) / 6e4]], c, 4, upTo);
  // Screen Time sessions (from the App automations) fill what's still unmapped: the phone in bed
  // shows as Screen, the rest of the time in bed as In bed, awake.
  put(screenSessions(d).map(x => [(x.a - d0) / 6e4, (x.b - d0) / 6e4]), 'screen', 3, upTo);
  put(bed, 'inbed', 2, upTo);
  // Runs of the same thing → rows for the vertical day view.
  const runs = [], totals = {}; let unmapped = 0, pgMin = 0;
  for (let m = 0; m < 1440;) {
    let j = m; while (j < 1440 && slot[j] === slot[m] && src[j] === src[m] && (j < upTo) === (m < upTo)) j++;
    runs.push({ a: m, b: j, cat: slot[m] >= 0 ? cats[slot[m]] : null, src: src[m], future: m >= upTo });
    m = j;
  }
  for (let m = 0; m < upTo; m++) { if (slot[m] < 0) unmapped++; else { const id = cats[slot[m]].id; totals[id] = (totals[id] || 0) + 1; if (src[m] === 1) pgMin++; } }
  return { d, upTo, runs, totals, unmapped, pgMin, cats };
}
export const momentColor = id => moment(id)?.color || '#64748b';
