// Calendar and Reminders, through DoctorMe on the iPhone (EventKit; works on a free Apple ID).
// - Calendar → DayPulse: your events (duty rosters, exams, classes) show in Flow and on Today.
// - DayPulse → Calendar: today's and tomorrow's timed to-dos and PG27 study blocks go on a
//   "DayPulse" calendar, so the Calendar app, the Watch and widgets show your plan.
// - Reminders, both ways: today's to-dos sit in a "DayPulse" list in Reminders. Tick either one and
//   the other ticks; add a reminder (Siri, the Watch, a Mac) and it lands on today.
// The private habit and anything named like it never leave the app.
import { slot, S, today, addDays, dayOf, dayStart, minOfDay, day, peekDay, stampDay } from './core.js';
import { tasksOn, isDone, setDone, addTask, timerOf } from './tasks.js';
import { pgFlow } from './pg27.js';
import { isPriv } from './ai.js';
import { setCalEvents } from './ledger.js';

const KEY = 'dp.cal';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let C = load();
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch { /* full */ } };
const H = () => window.webkit?.messageHandlers?.dm;
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = at => typeof at === 'number' ? at : /^\d{1,2}:\d{2}$/.test(at || '') ? +at.split(':')[0] * 60 + +at.split(':')[1] : null;

export const calSet = () => ({ read: !!S.settings.calRead, write: !!S.settings.calWrite, rem: !!S.settings.remSync });
export const calAny = () => { const o = calSet(); return o.read || o.write || o.rem; };
/** Access as the iPhone says: { cal, rem } each 'ok' | 'ask' | 'denied' | 'write' (write-only). */
export const calState = () => C.st || {};
export const calAt = () => C.at || 0;

/* ---------- Calendar → DayPulse ---------- */
// Events on a day: timed ones that touch it (minutes from its midnight), and all-day ones.
export function calEvents(d) {
  if (!S.settings.calRead) return [];
  const d0 = dayStart(d), d1 = dayStart(addDays(d, 1));
  return (C.ev || []).filter(e => e.a < d1 && e.b > d0 && !isPriv(e.t)).map(e => ({ ...e,
    at: e.all ? null : Math.max(0, Math.round((e.a - d0) / 6e4)), len: e.all ? null : Math.max(5, Math.round((Math.min(e.b, d1) - Math.max(e.a, d0)) / 6e4)) }))
    .sort((x, y) => (x.all ? -1 : x.at) - (y.all ? -1 : y.at));
}
setCalEvents(calEvents);
// Duty and exams named in your calendar, for the day's facts and the coach.
const DUTY = /\b(duty|shift|posting|ward|casualty|emergency|icu|ot|on.?call)\b/i, EXAM = /\b(exam|test|viva|neet|mock|ospe|assessment)\b/i;
export const calKind = e => DUTY.test(e.t) ? 'duty' : EXAM.test(e.t) ? 'exam' : '';

/* ---------- DayPulse → Calendar ---------- */
// Today's and tomorrow's timed to-dos (with a length) and PG27's study blocks.
export function calBlocks() {
  const out = [];
  for (const d of [today(), addDays(today(), 1)]) {
    const d0 = dayStart(d);
    for (const t of tasksOn(d)) {
      if (!['repeat', 'plan', 'pg'].includes(t.kind) || !(+t.est > 0)) continue;
      const m = slot(toMin(t.at)); if (m == null) continue;
      if (timerOf(t.it)?.vault || isPriv(t.name)) continue;
      out.push({ k: `${d}|${t.key}`, n: t.name, a: d0 + m * 6e4, b: d0 + (m + +t.est) * 6e4, ok: isDone(d, t.key) ? 1 : 0 });
    }
    for (const b of pgFlow(d)) { const m = toMin(b.from); out.push({ k: `${d}|pgb:${b.id}`, n: `PG27 · ${b.t || 'Study'}`, a: d0 + m * 6e4, b: d0 + (m + +b.m) * 6e4, ok: 0 }); }
  }
  return out.slice(0, 60);
}

/* ---------- Reminders, both ways ---------- */
const linked = id => { for (let i = 0; i < 7; i++) { const d = addDays(today(), -i), x = (peekDay(d)?.tasks || []).find(t => t.rem === id && !t.moved); if (x) return { d, x }; } return null; };
// What DayPulse changed since the last look: new to-dos to add, ticks to pass on.
export function remOps() {
  const ops = { add: [], done: [], undone: [] }; if (!S.settings.remSync) return ops;
  const t = today(), seen = C.seen || {};
  for (const x of peekDay(t)?.tasks || []) {
    if (x.rem === 'x' || x.moved) continue;
    const dn = isDone(t, `t:${x.id}`);
    // Never a to-do on a private timer, or one with a time that can't be read (it goes without one).
    if (!x.rem) { if (!dn && !isPriv(x.name) && !timerOf(x)?.vault) { const m = toMin(x.at); ops.add.push({ k: x.id, n: x.name, at: m != null ? dayStart(t) + m * 6e4 : 0 }); } continue; }
    const rm = (C.rem || []).find(y => y.id === x.rem); if (!rm) continue;
    // Only when DayPulse moved and Reminders didn't: the reminder still shows what was seen last.
    if (dn !== !!rm.done && seen[x.rem] === !!rm.done) (dn ? ops.done : ops.undone).push(x.rem);
  }
  return ops;
}
function applyRem(made, full) {
  const t = today(), r = day(t), seen = C.seen || (C.seen = {}); let ch = 0;
  for (const x of r.tasks || []) if (!x.rem && made[x.id]) { x.rem = made[x.id]; seen[x.rem] = false; ch++; }
  for (const rm of C.rem || []) {
    if (isPriv(rm.t) || (S.settings.calGone || []).includes(rm.id)) continue; // removed here on purpose
    const L = linked(rm.id);
    if (!L) {
      if (rm.done) { seen[rm.id] = true; continue; }
      if (rm.due && dayOf(rm.due) > t) continue; // for a later day: it comes up that morning
      const at = rm.due && dayOf(rm.due) === t && !rm.all ? hhmm(minOfDay(rm.due)) : null;
      const n = addTask(t, rm.t, null, null, at ? { at } : {}); n.rem = rm.id; seen[rm.id] = false; ch++;
      continue;
    }
    const key = `t:${L.x.id}`, dn = isDone(L.d, key);
    // Ticked (or unticked) in Reminders since the last look: DayPulse follows.
    if (seen[rm.id] !== !!rm.done && dn !== !!rm.done) { setDone(L.d, key, !!rm.done, rm.doneAt || Date.now()); ch++; }
    if (L.x.name !== rm.t && rm.t) { L.x.name = rm.t.slice(0, 80); stampDay(L.d); ch++; }
    seen[rm.id] = !!rm.done;
  }
  // Deleted in Reminders: the to-do stays here but isn't sent back again.
  if (full) for (const x of r.tasks || []) if (x.rem && x.rem !== 'x' && !(C.rem || []).some(y => y.id === x.rem)) { x.rem = 'x'; ch++; }
  if (ch) stampDay(t);
  return ch;
}

/* ---------- the bridge ---------- */
let busy = 0, again = false, tm = null, onChange = null;
export function calSync({ ask = false } = {}) {
  if (!H() || (!calAny() && !ask)) return;
  if (busy && Date.now() - busy < 15e3) { again = true; return; }
  busy = Date.now();
  const o = calSet();
  try { H().postMessage({ t: 'cal', d: { ...o, ask, blocks: o.write ? calBlocks() : null, ops: o.rem ? remOps() : null } }); } catch { busy = 0; }
}
export const calSoon = () => { clearTimeout(tm); tm = setTimeout(() => calSync(), 2500); };
export const calOnChange = fn => { onChange = fn; };
window.__dmCal = res => {
  busy = 0;
  if (!res) return;
  C.st = res.st || C.st;
  if (Array.isArray(res.ev)) C.ev = res.ev;
  let ch = 0;
  if (Array.isArray(res.rem)) { C.rem = res.rem; ch = applyRem(res.made || {}, !!res.full); }
  C.at = Date.now(); keep();
  onChange?.(ch);
  if (again) { again = false; calSoon(); }
};
