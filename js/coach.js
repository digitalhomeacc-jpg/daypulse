// The coach: patterns worked out from your own logs, and nothing else. Every function here either
// returns a number with how many logs/days it rests on, or says how much more data it needs.
import { S, today, addDays, active, habit, showName, countOn, spentOn, tracked, peekDay, chk, floorDone, hm, pad, uid as newId } from './core.js';
import { pgDay } from './pg27.js';

/* ---------- which logs are "slips" ---------- */
// Counted habits (cigarettes, J's, Rest · Z). Minutes of drift are a different kind of thing.
export const slipHabits = () => active('habits').filter(hb => hb.unit !== 'min');
const isSlip = e => { const hb = habit(e.k); return !!hb && !hb.archived && hb.unit !== 'min'; };
export function slipEvents(days = 30, ids = null) {
  const from = Date.now() - days * 864e5;
  return S.events.filter(e => e.at >= from && isSlip(e) && (!ids || ids.includes(e.k)));
}
export const trig = id => (S.lists.triggers || []).find(t => t.id === id) || null;

/* ---------- danger hours: the 2-hour window your slips cluster in ---------- */
// Needs at least 5 logs in the last 3 weeks, and 30%+ of them inside one 2-hour window.
export function riskWindow(ids = null, days = 21) {
  const hours = new Array(24).fill(0);
  for (const e of slipEvents(days, ids)) hours[new Date(e.at).getHours()] += +e.v || 1;
  const total = hours.reduce((a, b) => a + b, 0);
  if (total < 5) return { need: 5 - total, total, hours };
  let best = -1, at = 0;
  for (let i = 0; i < 24; i++) { const s = hours[i] + hours[(i + 1) % 24]; if (s > best) { best = s; at = i; } }
  if (best < 3 || best / total < 0.3) return { flat: true, total, hours };
  return { from: at, to: (at + 2) % 24, n: best, total, hours, share: best / total };
}
export const winLabel = w => `${hm(w.from * 60)}–${hm(w.to * 60)}`;
// Minutes from now until the window opens (0 while inside it).
export function minsToWindow(w, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes(), a = w.from * 60;
  if ((m - a + 1440) % 1440 < 120) return 0;
  return (a - m + 1440) % 1440;
}
// Per habit, the most predictable window first.
export function windows() {
  const out = [];
  for (const hb of slipHabits()) { const w = riskWindow([hb.id]); if (w.from != null) out.push({ ...w, hb }); }
  return out.sort((a, b) => b.share - a.share);
}

/* ---------- triggers ---------- */
// Counts of what set each slip off (tagged logs only), most common first.
export function triggerCounts(ids = null, days = 30) {
  const ev = slipEvents(days, ids), by = {};
  let tagged = 0;
  for (const e of ev) if (e.tr && trig(e.tr)) { by[e.tr] = (by[e.tr] || 0) + (+e.v || 1); tagged++; }
  return { list: Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ t: trig(id), n })), tagged, total: ev.length };
}
// The trigger behind most slips inside a window (for "your plan for this hour").
export function windowTrigger(w, ids) {
  const by = {};
  for (const e of slipEvents(21, ids)) {
    const hr = new Date(e.at).getHours();
    if (e.tr && (hr === w.from || hr === (w.from + 1) % 24)) by[e.tr] = (by[e.tr] || 0) + 1;
  }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return top ? { t: trig(top[0]), n: top[1] } : null;
}
export const untagged = (days = 7) => slipEvents(days).filter(e => !e.tr).sort((a, b) => b.at - a.at);

/* ---------- one slip → another? ---------- */
// Of your slips in the last 30 days, how many were followed by another of the same habit within
// 2 hours. Needs 6 slips.
export function chainRate() {
  const ev = slipEvents(30).sort((a, b) => a.at - b.at);
  if (ev.length < 6) return null;
  let chained = 0;
  for (let i = 0; i < ev.length; i++) {
    for (let j = i + 1; j < ev.length && ev[j].at - ev[i].at <= 2 * 36e5; j++) if (ev[j].k === ev[i].k) { chained++; break; }
  }
  return { chained, of: ev.length };
}

/* ---------- your measured baseline ---------- */
// The first 7 tracked days after you started are the calibration week: their average is the
// baseline. Nothing is estimated or typed in.
export function calib() {
  const days = [], t = today();
  for (let d = S.settings.start; d < t && days.length < 7; d = addDays(d, 1)) if (tracked(d)) days.push(d);
  return { days, done: days.length >= 7, left: Math.max(0, 7 - days.length), end: days.length >= 7 ? addDays(days[6], 1) : null };
}
export function baselineOf(hb, c = calib()) {
  if (!c.done) return null;
  return c.days.reduce((a, d) => a + countOn(d, hb.id), 0) / c.days.length;
}
// Money and time vs. that baseline, complete tracked days only (today is still happening).
// Can be negative: a week above your own average is shown as one.
export function reclaimed(n = 30) {
  const c = calib();
  if (!c.done) return { calibrating: true, left: c.left, have: c.days.length };
  let money = 0, mins = 0, days = 0;
  const base = Object.fromEntries(active('habits').map(hb => [hb.id, baselineOf(hb, c)]));
  // Money baseline: what you actually spent per day in week 1, at the prices you paid then.
  const baseSpend = Object.fromEntries(active('habits').map(hb => [hb.id, c.days.reduce((a, d) => a + spentOn(d, hb.id), 0) / c.days.length]));
  for (let i = 1; i <= n; i++) {
    const d = addDays(today(), -i);
    if (d < c.end || !tracked(d)) continue;
    days++;
    for (const hb of active('habits')) {
      const b = base[hb.id] || 0, got = countOn(d, hb.id);
      if (hb.unit === 'min') mins += b - got;
      else { money += baseSpend[hb.id] - spentOn(d, hb.id); mins += (b - got) * (+hb.mins || 0); }
    }
  }
  return { money, mins, days, base, baseSpend };
}
// What was actually spent: a fact, no baseline needed.
export function spent(n = 30) {
  const out = [];
  for (const hb of active('habits')) {
    if (hb.unit === 'min') continue;
    let r = 0, cnt = 0;
    for (let i = 0; i < n; i++) { const d = addDays(today(), -i); r += spentOn(d, hb.id); cnt += countOn(d, hb.id); }
    if (r || cnt) out.push({ hb, money: r, n: cnt, mins: cnt * (+hb.mins || 0) });
  }
  return out;
}

/* ---------- experiments: one change, measured ---------- */
// Pick the (habit, trigger) pair behind the most tagged slips in the last 14 days (4+).
export function suggestExp() {
  const by = {};
  for (const e of slipEvents(14)) if (e.tr && trig(e.tr)) { const k = `${e.k}|${e.tr}`; by[k] = (by[k] || 0) + (+e.v || 1); }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (!top || top[1] < 4) return null;
  const [hid, tid] = top[0].split('|');
  return { hb: habit(hid), t: trig(tid), n: top[1] };
}
export function startExp(hid, tid) {
  const t = trig(tid);
  S.exp = { id: newId(), hb: hid, tr: tid, plan: t?.plan || '', start: today() };
}
// Compare the 7 days before with the days since (habit total per tracked day, and the trigger's
// count). Tag rates are shown alongside so a drop in tagging can't pass for a drop in slips.
export function expStatus(x = S.exp) {
  if (!x) return null;
  const hb = habit(x.hb); if (!hb) return null;
  const span = (from, n) => { const r = { days: 0, total: 0, trig: 0, logs: 0, tagged: 0 }; for (let i = 0; i < n; i++) { const d = addDays(from, i); if (d >= today() || !tracked(d)) continue; r.days++; r.total += countOn(d, hb.id); } return r; };
  const before = span(addDays(x.start, -7), 7), during = span(x.start, 7);
  const inRange = (e, a, b) => { const d = new Date(e.at); const s = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; return s >= a && s < b; };
  for (const e of S.events) {
    if (e.k !== hb.id) continue;
    for (const [r, a, b] of [[before, addDays(x.start, -7), x.start], [during, x.start, addDays(x.start, 7)]]) {
      if (!inRange(e, a, b)) continue;
      r.logs++; if (e.tr) r.tagged++; if (e.tr === x.tr) r.trig += +e.v || 1;
    }
  }
  const dayN = Math.min(7, Math.max(0, Math.round((Date.parse(today()) - Date.parse(x.start)) / 864e5)));
  return { hb, t: trig(x.tr), before, during, day: dayN + 1, done: dayN >= 7 };
}
export function endExp(keep) {
  const st = expStatus(); if (!st) { S.exp = null; return; }
  S.exps = [...(S.exps || []), { ...S.exp, end: today(), keep, before: st.before, during: st.during }].slice(-20);
  S.exp = null;
}

/* ---------- what the Shortcuts and widgets show (synced; read by the server) ---------- */
// Hour → nudge for your danger windows, plus the wake-up brief. Built from real logs only.
export function serverExtras(topMove) {
  const hours = {};
  for (const w of windows().slice(0, 3)) {
    const name = showName(w.hb), wt = windowTrigger(w, [w.hb.id]);
    const plan = wt?.t?.plan ? ` Plan (${wt.t.name.toLowerCase()}): ${wt.t.plan}` : '';
    const msg = `${name}: your danger window ${winLabel(w)} (${w.n} of your ${w.total} logs in 3 weeks).${plan}`;
    for (const hr of [(w.from + 23) % 24, w.from, (w.from + 1) % 24]) if (!hours[hr]) hours[hr] = { t: hr === (w.from + 23) % 24 ? `Starts in under an hour. ${msg}` : msg, k: w.hb.id };
  }
  // Wake-up brief for the coming morning: the move you pinned last night and the duty ahead.
  const now = new Date(), d = now.getHours() >= 14 ? addDays(today(), 1) : today();
  const pin = peekDay(addDays(d, -1))?.debrief?.first;
  const duty = pgDay(d)?.duty?.segs?.[0];
  const yFloor = active('floor').filter(f => floorDone(addDays(d, -1), f)).length;
  const wake = [pin ? `First move: ${pin}.` : 'First move: feet on the floor, cold water, then the Get-Up Reset.',
    duty ? `Duty ${hm(duty[0])}–${hm(duty[1])}.` : '',
    peekDay(addDays(d, -1)) ? `Floor yesterday ${yFloor}/${active('floor').length}.` : ''].filter(Boolean).join(' ');
  const t = today();
  return {
    nudges: { hours, wake, at: Date.now() },
    widget: { d: t, floorDone: active('floor').filter(f => floorDone(t, f)).map(f => f.id), next: topMove || null, at: Date.now() },
  };
}
export const _c = { chk };
