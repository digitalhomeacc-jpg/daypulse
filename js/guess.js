// Depth: what DayPulse can work out on its own, so a day of logging becomes a few confirms.
// Everything here comes from your own history (the last 4 weeks) and the context of the moment,
// never from made-up defaults, and every guess is marked so it can be checked and fixed.
//  • usual day   → the unmapped hours of a day, filled from what you usually do at that time
//  • overrun     → a moment left running far past its usual length (forgot to stop)
//  • usualNow    → the moment you're usually in right now, one tap to start it
//  • triggers    → what set a log off, from what was happening around it
//  • Floor       → "Out of bed" ticks itself once the day shows you're up
//  • debrief     → the win / hard / first move, drafted from the day's numbers
import { S, today, addDays, dayOf, dayStart, minOfDay, parseD, active, moment, habit, showName, eventsOn, running, uid, dur, hm, clock, plural, floorDone, floorPct, floorOn, builtOn, countOn, qty, water, peekDay, screenMins, evidence, touch } from './core.js';
import { paint } from './ledger.js';
import { pgDay, pgCache, sleepHours } from './pg27.js';
import { slipEvents, trig } from './coach.js';
import { stepsSrc } from './tasks.js';

const DAYS = 28;
// Measured from Screen Time, never guessed.
const NO_GUESS = new Set(['screen', 'inbed']);

/* ---------- your usual day ---------- */
// For each minute: the moment you were in on most of the last 4 weeks' mapped days, same
// weekday counted double. A minute is "usual" when that moment holds half the weight or more,
// across at least 4 days with 4+ mapped hours.
const memo = new Map();
const blocksKey = () => { let u = 0; for (const b of S.blocks) u = Math.max(u, b.u || 0, b.a); return `${S.blocks.length}|${u}`; };
export function usual(d = today()) {
  const key = `${d}|${blocksKey()}|${pgCache()?.at || ''}|${S.settings.start}`;
  if (memo.has(key)) return memo.get(key);
  if (memo.size > 12) memo.clear();
  const dow = parseD(d).getDay(), cats = [], W = [];
  let total = 0, days = 0;
  for (let i = 1; i <= DAYS; i++) {
    const x = addDays(d, -i); if (x < S.settings.start) break;
    const L = paint(x); if (1440 - L.unmapped < 240) continue;
    const w = parseD(x).getDay() === dow ? 2 : 1; total += w; days++;
    for (const r of L.runs) {
      if (!r.cat || NO_GUESS.has(r.cat.id)) continue;
      let j = cats.indexOf(r.cat.id); if (j < 0) { j = cats.push(r.cat.id) - 1; W[j] = new Float32Array(1440); }
      for (let m = r.a; m < r.b; m++) W[j][m] += w;
    }
  }
  let prof = null;
  if (days >= 4) {
    prof = new Array(1440).fill(null);
    for (let m = 0; m < 1440; m++) {
      let bj = -1, best = 0; for (let j = 0; j < cats.length; j++) if (W[j][m] > best) { best = W[j][m]; bj = j; }
      if (bj >= 0 && best / total >= 0.5) prof[m] = { c: cats[bj], conf: best / total };
    }
  }
  const v = prof ? { prof, days } : null;
  memo.set(key, v); return v;
}

// Guesses for the unmapped hours of a day (past minutes only). Pieces under 15 minutes are
// dropped; a piece that stops within 10 minutes of the gap's edge or the next piece is stretched
// to meet it, so a filled day has no slivers.
export function dayGuesses(d = today()) {
  const U = usual(d); if (!U) return [];
  const L = paint(d), out = [], skip = new Set(S.ui.noGuess?.[d] || []);
  for (const r of L.runs) {
    if (r.cat || r.future || r.b - r.a < 15) continue;
    const pieces = []; let cur = null;
    for (let m = r.a; m < r.b; m++) {
      const g = U.prof[m], c = g?.c && moment(g.c) && !moment(g.c).archived ? g.c : null;
      if (cur && cur.c === c) cur.b = m + 1;
      else { if (cur?.c) pieces.push(cur); cur = { c, a: m, b: m + 1 }; }
    }
    if (cur?.c) pieces.push(cur);
    const keep = pieces.filter(p => p.b - p.a >= 15);
    keep.forEach((p, i) => {
      if (i === 0 && p.a - r.a <= 10) p.a = r.a;
      const nx = keep[i + 1];
      if (nx && nx.a - p.b <= 10) p.b = nx.a;
      if (!nx && r.b - p.b <= 10) p.b = r.b;
    });
    // Two pieces of the same moment that now touch become one.
    for (const p of keep) { const last = out[out.length - 1]; if (last && last.c === p.c && last.b === p.a) last.b = p.b; else out.push({ ...p }); }
  }
  return out.map(g => ({ ...g, k: `${g.c}@${g.a}`, m: moment(g.c) })).filter(g => !skip.has(g.k));
}
export const guessedMins = gs => gs.reduce((a, g) => a + g.b - g.a, 0);
// "Duty 8:30a–1:45p, Study 4p–6:40p" (Stealth names).
export const guessLine = (gs, n = 3) => gs.slice(0, n).map(g => `${showName(g.m)} ${hm(g.a)}–${hm(g.b)}`).join(', ') + (gs.length > n ? `, +${gs.length - n} more` : '');
// Writes the guesses as real blocks (marked g:1). Returns their ids, for undo.
export function fillDay(d, gs = dayGuesses(d)) {
  const d0 = dayStart(d), now = Date.now(), ids = [];
  for (const g of gs) { const id = uid(); ids.push(id); S.blocks.push({ id, c: g.c, a: d0 + g.a * 6e4, b: Math.min(now, d0 + g.b * 6e4), note: '', g: 1, u: now }); }
  return ids;
}
export function dropGuess(d, k) { const ng = { ...(S.ui.noGuess || {}) }; for (const x of Object.keys(ng)) if (x < addDays(today(), -3)) delete ng[x]; ng[d] = [...(ng[d] || []), k]; S.ui.noGuess = ng; }
// The guess that covers a minute of a day (for a gap row).
export const guessAt = (d, a, b) => dayGuesses(d).find(g => g.a < b && g.b > a) || null;

/* ---------- forgot to stop ---------- */
// A moment running well past its usual length: 30% past your longest typical one, an hour past
// the middle one, and never under 90 minutes. Needs 3 finished blocks of it; before that, 5 hours
// (14 for Sleep).
export function overrun(now = Date.now()) {
  const r = running(); if (!r) return null;
  const el = (now - r.a) / 6e4, m = moment(r.c);
  const lens = S.blocks.filter(b => b.c === r.c && b.b != null && !b.g && b.b - b.a >= 5 * 6e4).slice(-30).map(b => (b.b - b.a) / 6e4).sort((a, b) => a - b);
  if (lens.length < 3) { const lim = r.c === 'sleep' ? 14 * 60 : 300; return el >= lim ? { r, m, el, end: null } : null; }
  const med = lens[lens.length >> 1], p90 = lens[Math.min(lens.length - 1, Math.floor(lens.length * 0.9))];
  if (el < Math.max(p90 * 1.3, med + 60, 90)) return null;
  return { r, m, el, med, end: r.a + med * 6e4 };
}

/* ---------- the moment you're usually in right now ---------- */
// Only when nothing is running, you're 15+ minutes into a usual stretch, and it isn't one PG27
// maps for you anyway.
export function usualNow(now = new Date()) {
  if (running()) return null;
  const d = today(), U = usual(d); if (!U) return null;
  const M = now.getHours() * 60 + now.getMinutes(), g = U.prof[M];
  if (!g || g.conf < 0.6 || ['sleep', 'screen'].includes(g.c)) return null;
  if (U.prof[M - 15]?.c !== g.c) return null;
  if (['duty', 'study'].includes(g.c) && pgDay(d)) return null;
  const L = paint(d); if (L.runs.some(r => r.cat && r.a <= M - 1 && r.b >= M - 1)) return null; // already mapped
  return { c: g.c, m: moment(g.c), conf: g.conf, days: U.days };
}

/* ---------- what set it off ---------- */
// Context first (it's strong evidence), then what you've tagged this habit as at this hour
// before, then the time of night. Never guesses "stress": only you know that one.
export function guessTrigger(e) {
  const have = new Set(active('triggers').map(t => t.id)), ok = id => (have.has(id) ? id : null);
  const at = e.at, d = dayOf(at), m = minOfDay(at), H = new Date(at).getHours();
  const cover = (...cs) => S.blocks.some(b => cs.includes(b.c) && b.a <= at && (b.b ?? Date.now()) >= at);
  // Logged as shared (2 or more of you): that's the company it came with.
  if ((+e.w > 1 || cover('gang', 'poker')) && ok('friends')) return 'friends';
  if (eventsOn(d, 'meal').some(x => x.at <= at && at - x.at <= 45 * 6e4) && ok('meal')) return 'meal';
  const afterDuty = (pgDay(d)?.duty?.segs || []).some(([, b]) => b <= m && m - b <= 60) || S.blocks.some(b => b.c === 'duty' && b.b != null && b.b <= at && at - b.b <= 60 * 6e4);
  if (afterDuty && ok('duty')) return 'duty';
  // What you chose yourself for this habit within an hour of this time of day (3+ times, half or more).
  const by = {}; let n = 0;
  for (const x of slipEvents(30, [e.k])) {
    if (!x.tr || x.tg || x.id === e.id) continue;
    const dm = Math.abs(minOfDay(x.at) - m); if (Math.min(dm, 1440 - dm) > 60) continue;
    by[x.tr] = (by[x.tr] || 0) + 1; n++;
  }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 3 && top[1] / n >= 0.5 && ok(top[0])) return top[0];
  if ((H >= 22 || H < 4) && cover('screen', 'sleep') && ok('bed')) return 'bed';
  if ((H >= 23 || H < 4) && ok('night')) return 'night';
  return null;
}
// Tags one log with its guess (marked tg:1). Returns the trigger, or null.
export function tagGuess(e) {
  if (!e || e.tr) return null;
  const t = guessTrigger(e); if (!t) return null;
  e.tr = t; e.tg = 1; e.u = Date.now(); return trig(t);
}
// The last week's untagged logs (Back Tap, widgets, the Action Button) get their guess.
export function autoTag() { let n = 0; for (const e of slipEvents(7)) if (!e.tr && tagGuess(e)) n++; return n; }
export const guessedTags = (days = 7) => slipEvents(days).filter(e => e.tg).sort((a, b) => b.at - a.at);

/* ---------- The Floor: "Out of bed" from evidence ---------- */
// You're up once the day shows it: duty started (PG27), a mapped moment other than Sleep or
// Screen began after 4 am, a meal was logged, or the Watch counted 1,500+ steps.
let upMemo = { key: '', m: new Map() };
evidence.up = d => {
  const key = `${blocksKey()}|${S.events.length}|${pgCache()?.at || ''}|${S.health?.[d]?.at || 0}|${Math.floor(Date.now() / 3e5)}`; // steps arriving, and the time (duty 'so far') move it
  if (upMemo.key !== key) upMemo = { key, m: new Map() };
  if (upMemo.m.has(d)) return upMemo.m.get(d);
  const d0 = dayStart(d), lo = d0 + 4 * 36e5, hi = d0 + 16 * 36e5, now = minOfDay(Date.now());
  let why = null;
  const duty = (pgDay(d)?.duty?.segs || []).find(([a]) => a >= 240 && (d < today() || a <= now));
  if (duty) why = `Duty at ${hm(duty[0])}`;
  if (!why) { const b = S.blocks.filter(x => x.a >= lo && x.a < hi && !['sleep', 'screen'].includes(x.c)).sort((x, y) => x.a - y.a)[0]; if (b) why = `${showName(moment(b.c))} at ${clock(b.a)}`; }
  if (!why) { const ml = eventsOn(d, 'meal').find(x => x.at >= lo); if (ml) why = `Meal at ${clock(ml.at)}`; }
  if (!why && stepsSrc(d).v >= 1500) why = `${stepsSrc(d).v.toLocaleString('en-IN')} steps`;
  upMemo.m.set(d, why); return why;
};

/* ---------- the Night Debrief, drafted ---------- */
// Lines from the day's own numbers, to tap instead of type. The private habit never appears.
export function debriefDrafts(d) {
  const win = [], hard = [], first = [];
  const fl = floorOn(d), nd = fl.filter(f => floorDone(d, f)).length, L = paint(d);
  if (fl.length && floorPct(d) >= 1) win.push('Won The Floor: a 100% day');
  else if (nd >= 3) win.push(`The Floor ${nd}/${fl.length}`);
  const study = L.totals.study || 0;
  if (study >= 45) win.push(`Studied ${dur(study)}`);
  const gym = L.totals.gym || 0; if (gym >= 20) win.push(`${showName(moment('gym'))} ${dur(gym)}`);
  const urges = eventsOn(d, 'urge_resisted').length; if (urges) win.push(`Beat ${plural(urges, 'urge')}`);
  const wGoal = +S.settings.waterGoal || 3000; if (water(d) >= wGoal) win.push(`${(water(d) / 1000).toFixed(1)} L of water`);
  for (const hb of active('habits')) {
    if (hb.vault) continue;
    const n = countOn(d, hb.id), cap = +hb.cap || 0, name = showName(hb), v = x => hb.unit === 'min' ? dur(x) : qty(x);
    if (n > cap) hard.push(`${name} over cap (${v(n)} of ${v(cap)})`);
    else if (cap && hb.unit !== 'min') win.push(n ? `${name} within cap (${qty(n)} of ${cap})` : `Zero ${name}`);
  }
  const sc = screenMins(d).total; if (sc >= 120) hard.push(`${dur(sc)} on screens`);
  if (study < 15 && !(pgDay(d)?.duty?.mins)) hard.push('No study today');
  const sl = sleepHours(d); if (sl && sl.h < (+S.settings.sleepGoal || 7.5) - 1) hard.push(`Only ${dur(sl.h * 60)} of sleep last night`);
  if ((peekDay(d)?.mood || 3) <= 2) hard.push('Low battery most of the day');
  const missed = fl.filter(f => !floorDone(d, f));
  if (missed.length && missed.length <= 3) hard.push(`Missed ${missed.map(f => f.name.toLowerCase()).join(', ')}`);
  // Tomorrow's first move: duty first, then what's missed most.
  const tm = addDays(d, 1), duty = (pgDay(tm)?.duty?.segs || [])[0];
  if (duty) first.push(`Shower + AM skincare before duty at ${hm(duty[0])}`);
  const up = fl.find(f => f.id === 'up'); if (up && !floorDone(d, up)) first.push('Feet on the floor, cold water, then the Get-Up Reset');
  if (study < 60) first.push('25 minutes of study before the phone');
  return { win: win.slice(0, 4), hard: hard.slice(0, 4), first };
}

/* ---------- built habits: the Floor gets quieter as things stick ---------- */
// Ready to graduate: done on each of the last 21 days (all of them tracked), not turned down lately.
export function gradReady(d = today()) {
  if (addDays(d, -21) < S.settings.start) return null;
  for (const f of floorOn(d)) {
    if (f.keep && f.keep > Date.now()) continue;
    let ok = true; for (let i = 1; i <= 21 && ok; i++) ok = floorDone(addDays(d, -i), f);
    if (ok) return f;
  }
  return null;
}
export function graduate(f) { f.grad = today(); delete f.keep; touch('lists'); }
// A built habit missed on 3 or more of the last 7 days (a week after it was built) goes back on
// the Floor. Returns the ones that went back.
export function reviewBuilt(d = today()) {
  const back = [];
  for (const f of builtOn(d)) {
    if (addDays(f.grad, 7) > d) continue;
    let miss = 0; for (let i = 1; i <= 7; i++) if (!floorDone(addDays(d, -i), f)) miss++;
    if (miss >= 3) { delete f.grad; f.keep = Date.now() + 14 * 864e5; back.push(f); }
  }
  if (back.length) touch('lists');
  return back;
}
