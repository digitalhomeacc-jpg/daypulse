// Your brief: what your own data says right now, in a sentence each. Patterns (when you drift,
// when you start, what sleep does to study), forecasts (where this week's study is heading) and what
// to protect today (a streak, a cap, tonight's lights out). Only what's clear from enough days;
// the best three for this moment, each with the one tap that acts on it.
import { S, today, addDays, dayOf, minOfDay, hm, dur, eventsOn, active, showName, tracked, floorOn, floorDone, streakOf, parseD, DOW } from './core.js';
import { studyWeek, studyMovers } from './coach.js';
import { startStats } from './pva.js';
import { paint } from './ledger.js';
import { sleepHours } from './pg27.js';
import { ideal, lightsOutFor } from './ideal.js';
import { tonight } from './coach.js';

const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const past = n => { const out = []; for (let i = 1; i <= n; i++) { const d = addDays(today(), -i); if (d < S.settings.start) break; out.push(d); } return out; };
const hr = h => hm((h % 24) * 60);

// Where this week's study is heading at the pace of the days so far, and what a day it needs now.
function studyForecast(now) {
  const W = studyWeek(), d = today(), gone = W.days.filter(x => x.d < d).length, left = 7 - gone;
  if (gone < 2 || W.done >= W.goal) return null;
  // Done before today, then today (what's done, or the usual day if more), then the usual day for the rest.
  const before = W.days.filter(x => x.d < d).reduce((a, x) => a + (x.m || 0), 0), rate = before / gone, now0 = W.done - before;
  const proj = Math.round(before + Math.max(now0, rate) + rate * (left - 1));
  if (proj >= W.goal * 0.95) return { s: 40, i: '📈', t: `At this week's pace you reach <b>${dur(proj)}</b> of ${dur(W.goal)} study. On track.`, go: 'study' };
  const need = Math.ceil((W.goal - W.done) / Math.max(1, left) / 5) * 5;
  return { s: 80, i: '📚', t: `At this pace the week ends at <b>${dur(proj)}</b> of ${dur(W.goal)}. Closing it takes <b>${dur(need)} a day</b> from today.`, go: 'study' };
}
// What sleep (or a habit) does to your study: the strongest one PG27 and DayPulse can both see.
function mover() {
  const m = studyMovers()[0]; if (!m) return null;
  return { s: 60, i: m.k === 'sleep' ? '😴' : '🔗', t: m.line, go: 'pattern', p: { k: m.k === 'sleep' ? 'sleep' : m.k } };
}
// When drift happens: the two-hour window with most Idle / Drift over two weeks.
function driftWindow(now) {
  const hs = Array(24).fill(0); let n = 0;
  for (const d of past(14)) for (const e of eventsOn(d, 'drift')) { hs[new Date(e.at).getHours()] += +e.v || 1; n++; }
  // Idle from the check-in: its minutes, hour by hour.
  const P = new Set(past(14));
  for (const b of S.blocks) if (b.c === 'idle' && b.b && P.has(dayOf(b.a))) { n++; for (let t = b.a; t < b.b; t += 6e4) hs[new Date(t).getHours()]++; }
  if (n < 6) return null;
  let best = 0, at = 0; for (let h = 0; h < 24; h++) { const v = hs[h] + hs[(h + 1) % 24]; if (v > best) { best = v; at = h; } }
  const tot = hs.reduce((a, b) => a + b, 0); if (best / tot < 0.3) return null;
  const H = now.getHours(), ahead = (at - H + 24) % 24, soon = ahead <= 2; // wraps past midnight (an 11 pm window, seen at 10 pm)
  return { s: soon ? 85 : 45, i: '⏳', t: `${Math.round(best / tot * 100)}% of your Idle / Drift lands <b>${hr(at)}–${hr(at + 2)}</b>.${soon ? ' That window opens soon: put a timer on something before it.' : ''}`, go: 'hours' };
}
// How late planned things start, and the time to plan for instead.
function lateness() {
  const st = startStats(28); if (st.n < 5 || !(st.late > 15)) return null;
  return { s: 50, i: '⏰', t: `Planned things start about <b>${dur(st.late)} late</b> (${Math.round((1 - st.onTime) * 100)}% of ${st.n}). Plan them that much later, or start a timer the moment you begin.`, go: 'plan' };
}
// The habit moving most against last week, by the same point in the week.
function habitTrend(now) {
  const mon = addDays(today(), -((parseD(today()).getDay() + 6) % 7)), dIdx = (parseD(today()).getDay() + 6) % 7;
  let best = null;
  for (const hb of active('habits').filter(x => !x.vault && x.id !== 'drift')) {
    let a = 0, b = 0;
    for (let i = 0; i <= dIdx; i++) { a += eventsOn(addDays(mon, i), hb.id).reduce((s, e) => s + (+e.v || 1), 0); b += eventsOn(addDays(mon, i - 7), hb.id).filter(e => i < dIdx || minOfDay(e.at) <= minOfDay(now.getTime())).reduce((s, e) => s + (+e.v || 1), 0); }
    // Nothing logged by now last week: likely not tracked yet then, so no "+100%".
    if (!b || (b < 4 && a < 4)) continue;
    const ch = b ? (a - b) / b : 1; if (Math.abs(ch) < 0.2) continue;
    if (!best || Math.abs(ch) > Math.abs(best.ch)) best = { hb, a, b, ch };
  }
  if (!best) return null;
  const up = best.ch > 0, name = showName(best.hb);
  return { hab: 1, s: up ? 70 : 35, i: up ? '📈' : '📉', t: `${name}: <b>${Math.round(best.a)}</b> this week vs ${Math.round(best.b)} by now last week (${up ? '+' : '−'}${Math.round(Math.abs(best.ch) * 100)}%).${up ? ' Worth a look at what changed.' : ' Keep it going.'}`, go: 'watch', p: { id: best.hb.id } };
}
// Your best hour for study: when your longest sessions start.
function studyHour() {
  const L = S.blocks.filter(b => b.c === 'study' && b.b && b.a > Date.now() - 28 * 864e5 && b.b - b.a >= 25 * 6e4);
  if (L.length < 5) return null;
  const by = {}; for (const b of L) { const h = new Date(b.a).getHours(); (by[h] || (by[h] = [])).push((b.b - b.a) / 6e4); }
  const top = Object.entries(by).filter(([, v]) => v.length >= 2).map(([h, v]) => [+h, avg(v)]).sort((a, b) => b[1] - a[1])[0]; if (!top) return null;
  return { s: 30, i: '🎯', t: `Your longest study sessions start around <b>${hr(top[0])}</b> (${dur(top[1])} on average). Guard that hour.`, go: 'study' };
}
// Nights: how often you've gone past lights out this week.
function nights() {
  if (!ideal()) return null;
  const L = past(7).map(d => ({ d, s: S.blocks.find(b => b.c === 'sleep' && b.a < parseD(d).getTime() + 864e5 + 12 * 36e5 && b.a > parseD(d).getTime() + 18 * 36e5) })).filter(x => x.s);
  if (L.length < 4) return null;
  const late = L.filter(x => { const o = lightsOutFor(x.d); if (o == null) return false; const m = (x.s.a - parseD(x.d).getTime()) / 6e4; return m > o + 30; });
  if (late.length < 3) return null;
  const o = lightsOutFor(tonight());
  return { s: new Date().getHours() >= 21 ? 75 : 40, i: '🌙', t: `${late.length} of the last ${L.length} nights went 30+ min past lights out. Tonight's is <b>${o != null ? hm(o) : '–'}</b>.`, go: 'sleep' };
}
// A long streak that isn't ticked yet today, late in the day.
function streakRisk(now) {
  if (now.getHours() < 19) return null;
  const d = today(), L = floorOn(d).filter(f => !floorDone(d, f)).map(f => ({ f, n: streakOf(f, addDays(d, -1)) })).filter(x => x.n >= 5).sort((a, b) => b.n - a.n);
  if (!L.length) return null;
  return { s: 70 + Math.min(20, L[0].n), i: '🔥', t: `<b>${L[0].f.name}</b>: a ${L[0].n}-day streak, not ticked today yet.`, act: { a: 'floor', id: L[0].f.id, l: 'Done' } };
}
// Duty days against days off, for study.
function dutyStudy() {
  const on = [], off = [];
  for (const d of past(28)) { if (!tracked(d)) continue; const p = paint(d).totals, st = p.study || 0; ((p.duty || 0) >= 120 ? on : off).push(st); }
  if (on.length < 4 || off.length < 3) return null;
  const a = avg(on), b = avg(off); if (b - a < 30) return null;
  return { s: 25, i: '🩺', t: `Duty days average <b>${dur(a)}</b> of study, days off ${dur(b)}. A fixed block right after duty is where the gap closes.`, go: 'study' };
}

const ALL = [studyForecast, mover, driftWindow, lateness, habitTrend, studyHour, nights, streakRisk, dutyStudy];
export function brief(now = new Date(), n = 3) {
  const out = [];
  for (const f of ALL) { try { const x = f(now); if (x) out.push(x); } catch (e) { console.warn('brief', f.name, e); } }
  return out.sort((a, b) => b.s - a.s).slice(0, n);
}
export const briefAll = (now = new Date()) => brief(now, 99);

/* ---------- widget lines, worked out (when the on-device model can't, or hasn't yet) ---------- */
// Five short lines for the widgets and the Dynamic Island: move (the next step), day (how today is
// going), now (this hour), pg (NEET PG study), di (a few words for the Island). Each 12 words at most.
// Never about a habit you count down: the inputs are already the widget-safe ones.
export const words = (s, n = 12) => { const w = String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().split(' '); return w.length > n ? `${w.slice(0, n).join(' ').replace(/[,.;:·–-]+$/, '')}…` : w.join(' '); };
export function widgetLines({ move = null, run = null, score = null, floor = null, now = new Date() } = {}) {
  const d = today(), W = studyWeek(d), st = paint(d).totals.study || 0, H = now.getHours();
  const fl = floor || (L => ({ done: L.filter(f => floorDone(d, f)).length, n: L.length }))(floorOn(d));
  const day = [score != null ? `Day score ${score}` : null, fl.n ? `Floor ${fl.done}/${fl.n}` : null, st ? `${dur(st)} studied` : null].filter(Boolean).join(' · ') || 'A fresh day. One thing at a time.';
  const b = brief(now, 1)[0];
  const nowL = run ? `${run.n} running. Stay with it until it's done.` : b ? b.t : H >= 22 || H < 4 ? 'Wind down. Lights out on time protects tomorrow.' : 'Clear right now. Pick the next small thing.';
  const behind = Math.round(W.pace - W.done);
  const pg = `${st ? `${dur(st)} today` : 'No study yet today'} · week ${dur(W.done)} of ${dur(W.goal)}${behind > 30 ? `, ${dur(behind)} behind` : ''}`;
  const di = run ? `${run.n} · keep going` : move ? move.t : 'One thing at a time';
  return { move: words(move ? move.t : 'Nothing urgent. Log as things happen.'), day: words(day), now: words(nowL), pg: words(pg), di: words(di, 6) };
}
