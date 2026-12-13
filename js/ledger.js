// The 24-hour map: 1,440 minutes painted in order. PG27 first (sleep, study, duty — exactly PG27's
// order), then the moments you mapped in DayPulse fill what's left. Unmapped = still yours to name.
import { S, today, dayStart, addDays, moment, active, screenSessions } from './core.js';
import { sleepSegs, pgDay, pgLive } from './pg27.js';

export function paint(d, now = Date.now()) {
  const t = today(), upTo = d === t ? Math.floor((now - dayStart(d)) / 6e4) : d > t ? 0 : 1440;
  const cats = active('moments'), idx = Object.fromEntries(cats.map((c, i) => [c.id, i]));
  const slot = new Int16Array(1440).fill(-1), src = new Uint8Array(1440); // src: 1 PG27, 2 DayPulse, 3 Screen Time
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
  for (const b of S.blocks) {
    const end = b.b ?? now; if (end <= d0 || b.a >= d1) continue;
    put([[(Math.max(b.a, d0) - d0) / 6e4, (Math.min(end, d1) - d0) / 6e4]], b.c, 2, upTo);
  }
  // Screen Time sessions (from the App automations) fill what's still unmapped.
  put(screenSessions(d).map(x => [(x.a - d0) / 6e4, (x.b - d0) / 6e4]), 'screen', 3, upTo);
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
