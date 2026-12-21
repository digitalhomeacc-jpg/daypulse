// The coach: patterns worked out from your own logs, and nothing else. Every function here either
// returns a number with how many logs/days it rests on, or says how much more data it needs.
import { lightsOutFor } from './ideal.js';
import { tasksOn, isDone, doctorWeek, widgetTasks, liveTask, taskBy, taskIcon, watchMenu } from './tasks.js';
import { S, today, addDays, active, habit, moment, showName, countOn, spentOn, tracked, peekDay, chk, floorDone, floorPct, floorOn, hm, pad, dur, dayOf, minOfDay, eventsOn, parseD, running, tier, dayStart, uid as newId , screenModel, lastLog, iso } from './core.js';
import { pgDay, pgLinked, pgCache, sleepHours, pgWeek, pgToday } from './pg27.js';
import { paint } from './ledger.js';
import { floorShort } from './shortcuts.js';
import { playSnap } from './player.js';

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
// Which habit an urge is for when the tap didn't say: the one whose risky hours are now, else your
// last slip in the past day, else your first counted habit. Never the private one.
export function urgeGuess(now = new Date()) {
  const hs = slipHabits().filter(hb => !hb.vault && !hb.quiet); if (!hs.length) return null;
  const w = windows().find(x => hs.includes(x.hb) && minsToWindow(x, now) === 0); if (w) return w.hb;
  const last = slipEvents(1).filter(e => hs.some(hb => hb.id === e.k)).sort((a, b) => b.at - a.at)[0];
  return (last && habit(last.k)) || hs[0];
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
export function chainRate(k) {
  const ev = slipEvents(30).filter(e => !k || e.k === k).sort((a, b) => a.at - b.at);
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
export function reclaimed(n = 30, keep = null) {
  const c = calib();
  if (!c.done) return { calibrating: true, left: c.left, have: c.days.length };
  let money = 0, mins = 0, days = 0;
  const base = Object.fromEntries(active('habits').map(hb => [hb.id, baselineOf(hb, c)]));
  // Money baseline: what you actually spent per day in week 1, at the prices you paid then.
  const baseSpend = Object.fromEntries(active('habits').map(hb => [hb.id, c.days.reduce((a, d) => a + spentOn(d, hb.id), 0) / c.days.length]));
  // A habit you only started logging after the calibration week has no baseline of its own: left out,
  // or every log of it would read as money lost against a made-up zero.
  const t0 = dayStart(c.end), noBase = new Set(active('habits').filter(hb => !base[hb.id] && !S.events.some(e => e.k === hb.id && e.at < t0)).map(hb => hb.id));
  for (let i = 1; i <= n; i++) {
    const d = addDays(today(), -i);
    if (d < c.end || !tracked(d)) continue;
    days++;
    for (const hb of active('habits')) {
      if (noBase.has(hb.id) || (keep && !keep(hb))) continue;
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
  // The same days the totals count (finished days only, never today).
  const inRange = (e, a, b) => { const s = dayOf(e.at); return s >= a && s < b && s < today(); };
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

/* ---------- habits vs NEET PG study ---------- */
// Does a habit cost you study? Study time (PG27 + Study moments) after days with it vs without:
// the NEXT day for counted habits (a J tonight, study tomorrow), the SAME day for minutes of drift.
// Needs a study source and 3+ complete tracked days on each side. Nothing is estimated.
export const studySource = () => pgLinked() || S.blocks.some(b => b.c === 'study');
let slCache = { key: '', v: null };
export function studyLink() {
  const key = `${today()}|${S.events.length}|${S.blocks.length}|${pgCache()?.at || 0}|${S.settings.start}`;
  if (slCache.key === key) return slCache.v;
  const t = today(), D = [], st = {};
  for (let i = 1; i <= 45; i++) { const d = addDays(t, -i); if (d >= S.settings.start && tracked(d)) D.push(d); }
  const src = studySource();
  if (src) for (const d of D) st[d] = paint(d).totals.study || 0;
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const rows = [];
  for (const hb of active('habits')) {
    const same = hb.unit === 'min', cap = +hb.cap || 0, pairs = [];
    for (const d of D) { const n = same ? d : addDays(d, 1); if (st[n] != null) pairs.push([countOn(d, hb.id), st[n]]); }
    const split = (f, mode) => { const A = pairs.filter(([c]) => f(c)).map(p => p[1]), B = pairs.filter(([c]) => !f(c)).map(p => p[1]); return { A, B, mode }; };
    let sp = same ? split(c => c > cap, 'over') : split(c => c > 0, 'any');
    if (!same && cap > 0 && (sp.A.length < 3 || sp.B.length < 3)) { const o = split(c => c > cap, 'over'); if (o.A.length >= 3 && o.B.length >= 3) sp = o; }
    const ok = sp.A.length >= 3 && sp.B.length >= 3;
    rows.push({ hb, mode: sp.mode, next: !same, na: sp.A.length, nb: sp.B.length, ok, a: ok ? avg(sp.A) : null, b: ok ? avg(sp.B) : null, diff: ok ? avg(sp.A) - avg(sp.B) : null });
  }
  slCache = { key, v: { src, rows, days: D.length } };
  return slCache.v;
}
// Only a clear cost (20+ minutes less study) is worth saying in the moment.
export function studyCost(hid) {
  const r = studyLink().rows.find(x => x.hb.id === hid);
  return r?.ok && r.diff <= -20 ? r : null;
}
// NEET PG this week (Monday to today): PG27 study + DayPulse Study, against the week's target:
// PG27's full plan for this week (wk.need) when it has sent one (src 'pg'), else your own setting (src 'set').
export const studyGoalSet = () => Math.max(1, +S.settings.studyWeek || 14) * 60;
// "14h week goal" (your setting) or "32h 18m week plan" (PG27's full plan for this week).
export const weekTargetLabel = W => `${dur(W.goal)} week ${W.src === 'pg' ? 'plan' : 'goal'}`;
// Today against today's target, apart from the week's: "0m of 5h 23m today". The target is PG27's
// own (its Today's goal ring) when it has sent today's; else the week's target ÷ 7.
export const todayLabel = W => `${dur(W.dayDone)} of ${dur(W.dayGoal)} today`;
export function studyWeek(d = today()) {
  const mon = mondayOf(d), pw = pgWeek(mon), goal = pw ? (pw.need || pw.min) : studyGoalSet(), days = [];
  for (let i = 0; i < 7; i++) { const x = addDays(mon, i); days.push({ d: x, m: x > d ? null : paint(x).totals.study || 0 }); }
  const done = days.reduce((a, x) => a + (x.m || 0), 0), H = new Date().getHours();
  // Today counts as far through as the clock is (8 am to 11 pm); a past week is all done.
  const elapsed = days.filter(x => x.d < d).length + (d === today() ? Math.min(1, Math.max(0, (H - 8) / 15)) : 1);
  const pace = goal * elapsed / 7, todayM = d === today() ? days.find(x => x.d === d)?.m || 0 : 0;
  // Today's share of the pace: what today should have by now, if earlier days had done their share.
  const todayPace = Math.max(0, Math.round(pace - (done - todayM)));
  // Today's target: PG27's TODAY'S GOAL (and what it counts as done) when its digest is for today.
  const pt = d === today() ? pgToday(d) : null, pgGoal = +pt?.goal > 0 ? Math.round(+pt.goal) : 0;
  const dayGoal = pgGoal || Math.round(goal / 7), dayDone = pgGoal ? Math.max(0, Math.round(+pt.done || 0)) : todayM;
  return { mon, goal, src: pw ? 'pg' : 'set', need: pw?.need || 0, done, days, pace, todayM, todayPace, dayGoal, dayDone, daySrc: pgGoal ? 'pg' : 'avg' };
}
// What moves your study, from your own days: short nights, and each habit (only clear gaps).
let smMemo = { key: '', v: [] };
export function studyMovers() {
  const key = `${today()}|${S.events.length}|${S.blocks.length}|${pgCache()?.at || 0}|${S.settings.sleepGoal}`;
  if (smMemo.key === key) return smMemo.v;
  smMemo = { key, v: studyMovers0() }; return smMemo.v;
}
function studyMovers0() {
  const out = [], L = studyLink(), goal = +S.settings.sleepGoal || 7.5, shortN = [], fullN = [];
  for (let i = 1; i <= 45; i++) {
    const d = addDays(today(), -i); if (d < S.settings.start || !tracked(d)) continue;
    const sl = sleepHours(d); if (!sl) continue;
    const st = paint(d).totals.study || 0;
    if (sl.h < goal - 1) shortN.push(st); else if (sl.h >= goal - 0.5) fullN.push(st);
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  if (shortN.length >= 3 && fullN.length >= 3 && avg(fullN) - avg(shortN) >= 20) out.push({ k: 'sleep', diff: avg(shortN) - avg(fullN), line: `After short nights: ${dur(avg(shortN))} of study, vs ${dur(avg(fullN))} after full ones.` });
  for (const r of L.rows) if (r.ok && r.diff <= -20) out.push({ k: r.hb.id, diff: r.diff, line: studyLine(r) });
  return out.sort((a, b) => a.diff - b.diff).slice(0, 2);
}
export function studyLine(r) {
  const name = showName(r.hb);
  const when = r.mode === 'any' ? `after days with ${name}` : r.next ? `after over-cap ${name} days` : `on days ${name} went over cap`;
  const other = r.mode === 'any' ? 'without' : 'within cap';
  return `${r.next ? 'Next-day study' : 'Study'} ${when}: ${dur(r.a)} (${r.na} days), vs ${dur(r.b)} ${other} (${r.nb} days).`;
}

/* ---------- Shutdown: one fixed time the phone goes on the charger ---------- */
const hhmm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? (+m[1] % 24) * 60 + +m[2] : null; };
// Minutes after midnight; null = off. With the ideal day on: 15 minutes before tonight's lights out
// (phone on the charger at 12:00 for lights out at 12:15).
export const shutdownMin = () => { const o = lightsOutFor(tonight()); return o != null ? (o - 15) % 1440 : hhmm(S.settings.shutdown); };
// A night runs noon to noon, so 11:30 pm comes before 12:30 am.
export const sinceNoon = m => (m - 720 + 1440) % 1440;
export const nightOf = ms => { const x = new Date(ms); return x.getHours() < 12 ? addDays(iso(x), -1) : iso(x); }; // by the clock
export const tonight = () => nightOf(Date.now());
export function shutdownEv(night) {
  const ev = [...eventsOn(night, 'shutdown'), ...eventsOn(addDays(night, 1), 'shutdown')].filter(e => nightOf(e.at) === night);
  return ev.sort((a, b) => a.at - b.at)[0] || null;
}
export const onTime = e => { const T = shutdownMin(); return T != null && !!e && sinceNoon(minOfDay(e.at)) <= sinceNoon(T) + 15; };
// The last n finished nights you were tracking: how many had a shutdown, how many on time.
export function shutdownStats(n = 7) {
  const last = addDays(today(), new Date().getHours() < 6 ? -2 : -1);
  let nights = 0, done = 0, ok = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const N = addDays(last, -i);
    if (!tracked(N) && !tracked(addDays(N, 1))) continue;
    nights++;
    const e = shutdownEv(N); if (!e) continue;
    done++; if (onTime(e)) ok++; sum += sinceNoon(minOfDay(e.at));
  }
  return { nights, done, ok, avg: done ? (Math.round(sum / done) + 720) % 1440 : null };
}

/* ---------- the Sunday review: weeks run Monday to Sunday ---------- */
export const mondayOf = d => addDays(d, -((parseD(d).getDay() + 6) % 7));
// The change you chose in last week's review, for the week that starts on this Monday.
export const focusFor = (mon = mondayOf(today())) => S.weeks?.[addDays(mon, -7)]?.focus || null;
// Which week is waiting for its review: Sunday from 5 pm and all of Monday.
export function reviewDue(now = new Date()) {
  const t = today(), wd = now.getDay();
  const wk = wd === 0 && now.getHours() >= 17 ? mondayOf(t) : wd === 1 ? addDays(mondayOf(t), -7) : null;
  if (!wk || S.weeks?.[wk]?.done) return null;
  const days = [...Array(7)].map((_, i) => addDays(wk, i)).filter(d => d <= t && tracked(d));
  return days.length >= 3 ? wk : null;
}

// Progress on the week's change, counted from your logs where it can be (finished days only).
export function measureFocus(f, mon) {
  if (!f) return null;
  const t = today(), D = [...Array(7)].map((_, i) => addDays(mon, i)).filter(d => d < t && tracked(d)), need = f.target || 5;
  let got;
  if (f.kind === 'shutdown') got = D.filter(d => onTime(shutdownEv(d))).length;
  else if (f.kind === 'cap' && habit(f.hb)) got = D.filter(d => countOn(d, f.hb) <= (+habit(f.hb).cap || 0)).length;
  else if (f.kind === 'none' && habit(f.hb)) got = D.filter(d => countOn(d, f.hb) === 0).length;
  else if (f.kind === 'floor') got = D.filter(d => floorPct(d) >= 0.999).length;
  else return null;
  return { got, of: D.length, need, ok: got >= need };
}

/* ---------- what the Shortcuts and widgets show (synced; read by the server) ---------- */
// Hour → nudge for your danger windows, plus the wake-up brief. Built from real logs only.
// top: the NOW moves, best first ({ t: title, tag, why }). Called with Stealth forced on (main.js).
export function serverExtras(top = []) {
  if (!Array.isArray(top)) top = top ? [{ t: String(top) }] : []; // older callers pass one title
  const hours = {};
  for (const w of windows().slice(0, 3)) {
    const name = showName(w.hb), wt = windowTrigger(w, [w.hb.id]);
    const plan = wt?.t?.plan ? ` Plan (${wt.t.name.toLowerCase()}): ${wt.t.plan}` : '';
    // Quiet (told people you've quit): the lock screen never names it.
    const msg = w.hb.quiet ? `Your plan: a hard hour, ${winLabel(w)}.${plan}` : `${name}: your danger window ${winLabel(w)} (${w.n} of your ${w.total} logs in 3 weeks).${plan}`;
    // Two windows in the same hour: both messages, the first one's count after them.
    for (const hr of [(w.from + 23) % 24, w.from, (w.from + 1) % 24]) {
      const t = hr === (w.from + 23) % 24 ? `Starts in under an hour. ${msg}` : msg;
      hours[hr] = hours[hr] ? { ...hours[hr], t: `${hours[hr].t}\n${t}` } : { t, k: w.hb.quiet ? '' : w.hb.id };
    }
  }
  // Shutdown: 10 minutes before your time, unless tonight's is already done.
  const T = shutdownMin();
  if (T != null && !shutdownEv(tonight())) {
    const hr = Math.floor(((T - 10 + 1440) % 1440) / 60), ss = shutdownStats(7);
    const msg = `Shutdown at ${hm(T)}: phone on the charger across the room, Sleep Focus on. Tap DP Shutdown.${ss.nights ? ` ${ss.ok} of the last ${ss.nights} nights on time.` : ''}`;
    hours[hr] = hours[hr] ? { ...hours[hr], t: `${msg}\n${hours[hr].t}` } : { t: msg, k: '' };
  }
  // Wake-up brief for the coming morning: the move you pinned last night and the duty ahead.
  const now = new Date(), d = now.getHours() >= 14 ? addDays(today(), 1) : today();
  const pin = peekDay(addDays(d, -1))?.debrief?.first;
  const duty = pgDay(d)?.duty?.segs?.[0];
  const yFloor = floorOn(addDays(d, -1)).filter(f => floorDone(addDays(d, -1), f)).length;
  const sd = T != null ? shutdownEv(addDays(d, -1)) : null, wf = focusFor(mondayOf(d));
  // Planned the night before for first thing: named in the wake brief, then waiting on Today.
  let first = [], timed = [];
  try { first = tasksOn(d).filter(t => t.wake && !isDone(d, t.key)).map(t => t.name); } catch { /* never block the brief */ }
  const wake = [first.length ? `First thing: ${first.join(', ')}. Open DayPulse and its timer starts.` : '', pin ? `First move: ${pin}.` : first.length ? '' : 'First move: feet on the floor, cold water, then the Get-Up Reset.',
    duty ? `Duty ${hm(duty[0])}–${hm(duty[1])}.` : '',
    sd ? `Shutdown last night ${hm(minOfDay(sd.at))}${onTime(sd) ? ', on time' : ` (target ${hm(T)})`}.` : '',
    peekDay(addDays(d, -1)) ? `Floor yesterday ${yFloor}/${floorOn(addDays(d, -1)).length}.` : '',
    wf ? `This week: ${wf.text.replace(/[.\s]+$/, "")}.` : '',
    parseD(d).getDay() === 0 ? 'Tonight: your 5-minute week review.' : ''].filter(Boolean).join(' ');
  // Timed tasks: a nudge in the hour before each (today's from now on, then tomorrow morning's).
  try {
    const H = now.getHours();
    for (const [dd, keep] of [[today(), hr => hr >= H], [addDays(today(), 1), hr => hr < H]]) for (const t of tasksOn(dd)) {
      if (!t.at || t.kind === 'floor' || t.kind === 'rep' || isDone(dd, t.key)) continue;
      const m = +t.at.slice(0, 2) * 60 + +t.at.slice(3), hr = Math.floor(((m - 15 + 1440) % 1440) / 60); if (!keep(hr)) continue;
      const msg = `${t.name} at ${hm(m)}${t.est ? ` (${t.est} min)` : ''}. Open DayPulse at ${hm(m)}: its timer starts by itself.`;
      timed.push(msg); hours[hr] = hours[hr] ? { ...hours[hr], t: `${msg}\n${hours[hr].t}` } : { t: msg, k: '' };
    }
  } catch { /* never block the nudges */ }
  const t = today();
  return {
    nudges: { hours, wake, at: Date.now() },
    widget: widgetSnap(t, top),
  };
}
export const _c = { chk };

// Today for the full-page Scriptable widget. It changes only when something real does: the 24h bar is
// painted to the last 10-minute mark, and the widget itself draws up to the minute.
function widgetSnap(t, top) {
  const q = Math.floor(Date.now() / 6e5) * 6e5, P = paint(t, q), d0 = dayStart(t), run = running(), rm = run && moment(run.c);
  const T = shutdownMin(), tr = tier(), sl = sleepHours(t);
  return {
    v: 3, d: t, at: Date.now(),
    scrL: screenModel().L, scrU: screenModel().U,
    floorDone: floorOn(t).filter(f => floorDone(t, f)).map(f => f.id),
    floor: floorOn(t).map(f => ({ id: f.id, i: f.icon || '', n: floorShort(f) })),
    next: top[0]?.t || null, tag: top[0]?.tag || '', why: clip(top[0]?.why, 150), then: top.slice(1, 4).map(m => m.t),
    runs: P.runs.filter(r => r.cat && !r.cat.vault).map(r => [r.a, r.b, r.cat.color || '#64748b', r.future ? 1 : 0]),
    tot: Object.entries(P.totals).map(([id, m]) => [moment(id), m]).filter(([mo, m]) => mo && !mo.vault && m >= 5)
      .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([mo, m]) => [mo.icon || '', showName(mo), Math.round(m), mo.color || '#64748b']),
    run: rm && !rm.vault ? { i: rm.icon || '', n: showName(rm), c: rm.color || '#4cc9c0', since: Math.max(run.a, d0 - 864e5) } : null,
    study: Math.round(P.totals.study || 0), sleep: sl ? Math.round(sl.h * 10) / 10 : null,
    shut: T, shutDone: T != null && !!shutdownEv(tonight()),
    spent: Math.round(active('habits').filter(hb => !hb.vault && !hb.quiet).reduce((a, hb) => a + spentOn(t, hb.id), 0)),
    lvl: `Lv ${tr.level} ${tr.name}`, mood: peekDay(t)?.mood ?? null,
    // v3: the widget's buttons and the doctor week. Task names are yours; vault timers are left out.
    todo: widgetTasks(t), task: liveTaskSnap(), wk: wkSnap(t), play: playSnap(),
    // DP Watch: the menu, what each item sends (kind|key|minutes), and its header line.
    ...watchMenu(t),
    last: Object.fromEntries(active('habits').filter(hb => !hb.vault && !hb.quiet).map(hb => [hb.id, lastLog(hb.id)?.at || 0]).filter(x => x[1])),
    // Habits that are sometimes shared: the widget asks who with.
    sh: active('habits').filter(hb => hb.share && !hb.vault && !hb.quiet && hb.unit !== 'min').map(hb => hb.id),
    // Insight: you against your own usual by this time of day, pace, the last 7 days, the month.
    ins: insSnap(t), mon: monthSpent(t),
  };
}
// For each counted habit (never the private one): your usual running total at every half hour
// (the last 28 days you tracked), the last 7 days, the cap, and pace's inputs.
// quit.js fills this in (importing it here would change the order modules load in).
export const insHooks = { pace: () => null };
function insSnap(t) {
  const days = [];
  for (let i = 1; days.length < 28 && i <= 60; i++) { const d = addDays(t, -i); if (d < S.settings.start) break; if (tracked(d)) days.push(d); }
  return active('habits').filter(hb => !hb.vault && !hb.quiet && hb.unit !== 'min').map(hb => {
    const u = new Array(48).fill(0);
    for (const d of days) { const d0 = dayStart(d); for (const e of eventsOn(d, hb.id)) { const s = Math.max(0, Math.min(47, Math.floor((e.at - d0) / 18e5))); for (let k = s; k < 48; k++) u[k] += +e.v || 0; } }
    const pp = insHooks.pace(hb);
    return { id: hb.id, days: days.length, u: u.map(x => days.length ? Math.round(x / days.length * 10) / 10 : 0),
      d7: [...Array(7)].map((_, i) => { const d = addDays(t, i - 7); return tracked(d) ? countOn(d, hb.id) : null; }), cap: +hb.cap || 0,
      ...(pp ? { pe: pp.end, pu: pp.up, pm: pp.med } : {}) };
  });
}
const monthSpent = t => { let a = 0; for (let d = `${t.slice(0, 8)}01`; d <= t; d = addDays(d, 1)) for (const hb of active('habits')) if (!hb.vault && !hb.quiet) a += spentOn(d, hb.id); return Math.round(a); };
const liveTaskSnap = () => { const lt = liveTask(), t = lt && taskBy(lt.d, lt.key); return t && !lt.m?.vault ? { k: lt.key, i: taskIcon(t), n: t.name, a: lt.a, e: t.est || null, auto: lt.auto ? 1 : 0 } : null; };
const wkSnap = t => { const W = doctorWeek(t); return { mon: W.mon, s: W.score, ls: W.last, p: W.p.map(x => [x.i, x.n, x.v, x.got, x.goal]) }; };
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/[\s,.;:]+\S*$/, '')}…` : s; };
