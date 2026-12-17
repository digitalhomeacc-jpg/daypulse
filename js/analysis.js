// Analysis: the numbers behind the deep screens and Self-analysis. One record of facts per day
// (kept until that day changes), context factors any metric can be split by, a day score, the
// per-habit maths (gaps, chains, first of the day, weekly totals, effects, a taper), and the
// questions a day raises. All of it from your own logs; each result says how many days it rests on.
import { nowMin, driftScreen, S, P, iso, today, addDays, parseD, dayOf, minOfDay, active, habit, moment, kindOf, allowOf, sinks, countOn, sumOn, eventsOn, tracked, peekDay, floorOn, floorDone, floorPct, water, screenMins, protein, kcal, meals, showName, vault, plural, dur, qty, hm, spentOn } from './core.js';
import { paint } from './ledger.js';
import { sleepHours, dutyMins, dutyAttend, dutyPlanned, pgCache } from './pg27.js';
import { setsOn, kcalGoal, weightOn, sessions7 } from './body.js';
import { wakeAt, usualWake, studyGoalDay } from './tasks.js';
import { mondayOf, trig, shutdownMin, shutdownEv, onTime } from './coach.js';

export const f1 = x => x == null ? '–' : (Math.round(x * 10) / 10).toString();
export const SG = () => +S.settings.sleepGoal || 7.5;
export const PG = () => +S.settings.proteinGoal || 140;
export const SD = () => studyGoalDay();
export const SCAP = () => +S.settings.screenCap || 90;
export const pctOf = x => x == null ? '–' : `${Math.round(x * 100)}%`;
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
export const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
const spread = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) : 0; };
// A locked vault habit is left out of every list on these screens.
export const visible = hb => !!hb && !(hb.vault && !vault.open);
export const fmtH = (hb, n) => hb.unit === 'min' ? dur(n || 0) : qty(n || 0);
// An average: one decimal (4.4 a day), minutes for timed habits.
export const fmtA = (hb, n) => n == null ? '–' : hb.unit === 'min' ? dur(n) : f1(n);

/* ---------- one record of facts per day ---------- */
const memo = new Map();
const evKey = d => { const e = eventsOn(d); return `${e.length}:${e[e.length - 1]?.id || ''}`; };
// Any timer edited (not only added): the newest change stamp, worked out at most once a second.
let bAt = 0, bV = '';
const blockSig = () => { const n = Date.now(); if (n - bAt > 1000) { bAt = n; let m = 0; for (const b of S.blocks) if ((b.u || 0) > m) m = b.u; bV = `${S.blocks.length}:${m}`; } return bV; };
const verOf = d => `${S.days[d]?.t || 0}|${evKey(d)}|${blockSig()}|${S.health?.[d]?.at || 0}|${pgCache()?.at || 0}|${S.t?.lists || 0}|${S.t?.settings || 0}|${d === today() ? Math.floor(Date.now() / 3e5) : today()}`;
export function fx(d) {
  const k = verOf(d), c = memo.get(d); if (c && c.k === k) return c.v;
  const v = facts(d); if (memo.size > 500) memo.clear(); memo.set(d, { k, v }); return v;
}
function facts(d) {
  const T = d > today() ? {} : paint(d).totals, sl = sleepHours(d), at = dutyAttend(d), w = d > today() ? null : wakeAt(d), uw = w ? usualWake(d) : null, fl = floorOn(d);
  const hb = {}; let slips = 0, over = 0, capped = 0;
  for (const x of active('habits')) { const n = countOn(d, x.id), cap = +x.cap || 0; hb[x.id] = n; if (x.unit !== 'min') slips += n; capped++; if (n > cap) over++; }
  // Time sinks (9.20): minutes on timers you marked bad, and how far past their allowances.
  let sink = 0, sinkOver = 0, good = 0; const SK = sinks();
  for (const m of SK) { const v = T[m.id] || 0; sink += v; sinkOver += Math.max(0, v - allowOf(m)); }
  for (const m of active('moments')) if (kindOf(m) === 'good') good += T[m.id] || 0;
  return {
    d, wd: parseD(d).getDay(), tr: tracked(d),
    sleep: sl ? sl.h : null, wake: w ? minOfDay(w) : null, late: w && uw != null ? minOfDay(w) - uw : null,
    duty: dutyMins(d), att: at?.s || null, planned: !!dutyPlanned(d),
    study: T.study || 0, gymMin: T.gym || 0, gang: T.gang || 0, sets: setsOn(d), gym: setsOn(d) > 0 || (T.gym || 0) >= 20 || +S.health?.[d]?.wcount > 0,
    screen: driftScreen(d), scrOn: hasScreen(d), protein: Math.round(protein(d)), kcal: Math.round(kcal(d)), meals: meals(d).length, water: water(d),
    floor: fl.length ? floorPct(d) : null, mood: peekDay(d)?.mood ?? null,
    slips: Math.round(slips * 1000) / 1000, over, capped, hb, urges: sumOn(d, 'urge_resisted'), weight: weightOn(d),
    sink, sinkOver, sinkN: SK.length, sinkAllow: SK.reduce((a, m) => a + allowOf(m), 0), good, tm: { ...T },
  };
}
// Finished days you used the app on, oldest first (today is never in it: it isn't over).
export function pastDays(n = 60) {
  const t = today(), out = [];
  for (let i = n; i >= 1; i--) { const d = addDays(t, -i); if (d >= S.settings.start && tracked(d)) out.push(d); }
  return out;
}

/* ---------- the day score: how close the day came to the doctor you're building ---------- */
// Duty (counts double: a missed day can extend the internship), study and the caps (1.5 each),
// sleep, gym, fuel and the Floor (1 each), screens (0.5). Only what applies to the day counts.
// Today counts what's settled so far: sleep, duty, the caps, screens, and whatever's already done.
export const PARTS = [['duty', '🩺', 'Duty', 2], ['study', '📚', 'Study', 1.5], ['habits', '🎯', 'Habits within cap', 1.5], ['sleep', '😴', 'Sleep', 1], ['gym', '🏋️', 'Gym', 1], ['fuel', '🍗', 'Fuel', 1], ['clean', '🧼', 'The Floor', 1], ['screen', '📱', 'Leisure screen', 0.5], ['sink', '⏳', 'Time sinks', 1]];
export function score(d) {
  const x = fx(d), t = today(); if (d > t || d < S.settings.start || (!x.tr && d !== t)) return null;
  // Today: what's still open (study, gym, fuel, the Floor) counts more as the day goes, from nothing at
  // 8 am to in full by 9 pm, so a morning with nothing done reads as a start, not a perfect 100.
  const parts = [], live = d === t, hr = nowMin() / 60, open = live && hr < 21, due = Math.max(0, Math.min(1, (hr - 8) / 13));
  const add = (k, v, txt) => { const P = PARTS.find(p => p[0] === k); v = Math.max(0, Math.min(1, v)); const soft = open && v < 1 && !['duty', 'sleep', 'habits', 'screen', 'sink'].includes(k); if (soft && !due) return; parts.push({ k, i: P[1], n: P[2], w: soft ? P[3] * due : P[3], v, txt }); };
  if (x.att === 'in') add('duty', 1, x.duty ? `On duty ${dur(x.duty)}` : 'On duty');
  else if (x.att && x.att !== 'leave') add('duty', 0, 'Missed duty');
  if (x.sleep != null) add('sleep', x.sleep >= SG() - 0.25 ? 1 : (x.sleep - (SG() - 3)) / 2.75, `${dur(x.sleep * 60)} asleep`);
  add('study', x.study / SD(), `${dur(x.study)} of ${dur(SD())}`);
  if (x.gym) add('gym', 1, x.sets ? plural(x.sets, 'set') : dur(x.gymMin));
  else if (sessions7(d) < 3) add('gym', 0, 'No gym');
  const kg = kcalGoal(), pv = x.protein / PG(), kv = kg ? x.kcal / kg : null;
  add('fuel', kv == null ? pv : (Math.min(1, pv) + Math.min(1, kv)) / 2, x.meals ? `${x.protein} g protein${kg ? ` · ${x.kcal.toLocaleString('en-IN')} kcal` : ''}` : 'No meals logged');
  if (x.floor != null) add('clean', x.floor, `${pctOf(x.floor)} of the Floor`);
  if (x.capped) add('habits', (x.capped - x.over) / x.capped, x.over ? `${x.over} over cap` : 'All within cap');
  // No Screen Time data (Shortcut not set up, nothing typed) = no screen part, rather than a free full mark.
  if (x.scrOn) add('screen', x.screen <= SCAP() ? 1 : 1 - (x.screen - SCAP()) / SCAP(), `${dur(x.screen)} of leisure screen time`);
  // Time on timers you marked as time sinks, past their allowances (the gang, poker…).
  if (x.sinkN && x.tr) add('sink', x.sinkOver <= 0 ? 1 : 1 - x.sinkOver / Math.max(60, x.sinkAllow), x.sink ? `${dur(x.sink)} on time sinks${x.sinkOver > 0 ? `, ${dur(x.sinkOver)} over` : ''}` : 'No time sinks');
  const W = parts.reduce((a, p) => a + p.w, 0); if (!W) return null;
  return { v: Math.round(parts.reduce((a, p) => a + p.w * p.v, 0) / W * 100), parts, live };
}
export const scoreTone = v => v == null ? '' : v >= 75 ? 'good-t' : v >= 50 ? 'warn-t' : 'bad-t';

/* ---------- context: what was going on that day ---------- */
// Each factor splits days in two (null = neither side, so the comparison stays clean). "Day before"
// factors look at the evening before: a late night with the gang shows up the next morning.
const hasScreen = d => { const m = screenMins(d); return m.sessions.length > 0 || Object.keys(m.typed).length > 0; };
const appOnly = (fn, x) => x.tr ? fn(x) : null;
export const FACTORS = [
  { id: 'sleep', i: '😴', n: 'A short night before', yes: 'After short nights', no: 'After full nights', f: x => x.sleep == null ? null : x.sleep < SG() - 1 ? true : x.sleep >= SG() - 0.5 ? false : null },
  { id: 'late', i: '⏰', n: 'Getting up late', yes: 'Up 45m+ later than usual', no: 'Up on time', f: x => x.late == null ? null : x.late >= 45 ? true : x.late <= 15 ? false : null },
  { id: 'duty', i: '🩺', n: 'A duty day', yes: 'Duty days', no: 'Days off duty', f: x => x.att === 'in' ? true : !x.planned || x.att === 'leave' ? false : null },
  { id: 'gym', i: '🏋️', n: 'A gym day', yes: 'Gym days', no: 'Days without the gym', f: x => appOnly(y => y.gym, x) },
  { id: 'gang', i: '🫂', n: 'Time with the gang', yes: '1h+ with the gang', no: 'No time with the gang', f: x => appOnly(y => y.gang >= 60 ? true : y.gang === 0 ? false : null, x) },
  { id: 'screen', i: '📱', n: '2h+ leisure screen', yes: '2h+ leisure screen', no: 'Under 1h leisure screen', f: x => appOnly(y => !y.scrOn ? null : y.screen >= 120 ? true : y.screen < 60 ? false : null, x) },
  { id: 'study', i: '📚', n: 'Studying 2h+', yes: '2h+ of study', no: 'Under 30m of study', f: x => appOnly(y => y.study >= 120 ? true : y.study < 30 ? false : null, x) },
  { id: 'fed', i: '🍗', n: 'Eating to target', yes: 'Protein on target', no: 'Under half the protein', f: x => appOnly(y => !y.meals ? null : y.protein >= PG() * 0.9 ? true : y.protein < PG() / 2 ? false : null, x) },
  { id: 'floor', i: '🧼', n: 'Winning the Floor', yes: 'Floor 85%+', no: 'Floor under 50%', f: x => appOnly(y => y.floor == null ? null : y.floor >= 0.85 ? true : y.floor < 0.5 ? false : null, x) },
  { id: 'mood', i: '🔋', n: 'A low battery', yes: 'Battery 1–2', no: 'Battery 4–5', f: x => x.mood == null ? null : x.mood <= 2 ? true : x.mood >= 4 ? false : null },
  { id: 'wkend', i: '📅', n: 'The weekend', yes: 'Saturdays and Sundays', no: 'Weekdays', f: x => appOnly(y => y.wd === 0 || y.wd === 6, x) },
  { id: 'pover', i: '🌙', n: 'Over a cap the day before', yes: 'After an over-cap day', no: 'After a day within caps', prev: true, f: x => appOnly(y => y.capped ? y.over > 0 : null, x) },
  { id: 'pscreen', i: '🌃', n: '2h+ leisure screen the day before', yes: 'After 2h+ leisure screen', no: 'After under 1h', prev: true, f: x => appOnly(y => !y.scrOn ? null : y.screen >= 120 ? true : y.screen < 60 ? false : null, x) },
  // What you did on purpose (9.17): the top 3, a call home, an if-then plan, the shutdown.
  { id: 'top3', i: '🥇', n: 'Picking a top 3', yes: 'Days with a top 3', no: 'Days without one', act: 1, f: (x, d) => appOnly(() => (peekDay(d)?.top || []).length > 0, x) },
  { id: 'ppl', i: '🤝', n: 'Talking to someone close', yes: 'Days you talked to someone', no: 'Days you didn\'t', act: 1, f: (x, d) => (S.lists.people || []).length && d >= (S.lists.people.map(p => p.start).filter(Boolean).sort()[0] || '') /* someone without a start date doesn't make every day count */ ? appOnly(() => Object.keys(peekDay(d)?.c || {}).some(k => k.startsWith('ppl:')), x) : null },
  { id: 'ifthen', i: '🔀', n: 'Following an if-then plan', yes: 'Days you followed one', no: 'Days you skipped one', act: 1, f: (x, d) => { const v = Object.entries(peekDay(d)?.c || {}).filter(([k]) => k.startsWith('if:')).map(([, v]) => v); return v.length ? v.some(y => y === 1) : null; } },
  { id: 'pshut', i: '🔌', n: 'Shutdown on time the night before', yes: 'After an on-time shutdown', no: 'After a late or missed one', prev: true, act: 1, f: (x, d) => shutdownMin() == null || !x.tr ? null : onTime(shutdownEv(d)) },
  { id: 'pgang', i: '🍻', n: 'The gang the day before', yes: 'After 1h+ with the gang', no: 'After no gang time', prev: true, f: x => appOnly(y => y.gang >= 60 ? true : y.gang === 0 ? false : null, x) },
];
// 9.20: past their allowances on the timers you marked as time sinks, and every other timer of
// yours (poker, guitar, ones you add) as a factor of its own.
FACTORS.push(
  { id: 'sink', i: '⏳', n: 'Past a time-sink allowance', yes: 'Over an allowance', no: 'No time on time sinks', bad: 1, f: x => appOnly(y => !y.sinkN ? null : y.sinkOver > 0 ? true : y.sink === 0 ? false : null, x) },
  { id: 'psink', i: '🌒', n: 'Time sinks the day before', yes: 'After a day over an allowance', no: 'After a day with none', prev: true, bad: 1, f: x => appOnly(y => !y.sinkN ? null : y.sinkOver > 0 ? true : y.sink === 0 ? false : null, x) },
);
const OWN = new Set(['duty', 'study', 'gym', 'gang', 'screen', 'sleep']);
export function allFactors() {
  const more = active('moments').filter(m => !OWN.has(m.id)).map(m => ({ id: `m:${m.id}`, i: m.icon || '⏺', n: `Time on ${showName(m)}`, yes: `1h+ on ${showName(m)}`, no: `No ${showName(m).toLowerCase()}`, mom: m.id, f: x => appOnly(y => (y.tm?.[m.id] || 0) >= 60 ? true : !(y.tm?.[m.id]) ? false : null, x) }));
  return [...FACTORS, ...more];
}
export const factorOf = id => allFactors().find(F => F.id === id) || null;
// Whether a factor is something good you do, or a bad habit / time sink.
const GOODF = new Set(['gym', 'study', 'fed', 'floor', 'top3', 'ppl', 'ifthen', 'pshut']), BADF = new Set(['screen', 'pscreen', 'pover', 'sink', 'psink']);
export function factorTone(F) {
  if (!F) return null;
  const m = F.mom ? moment(F.mom) : F.id === 'gang' || F.id === 'pgang' ? moment('gang') : null;
  if (m) { const k = kindOf(m); return k === 'neutral' ? null : k; }
  return GOODF.has(F.id) ? 'good' : BADF.has(F.id) ? 'bad' : null;
}
export const fval = (F, d) => { const x = F.prev ? addDays(d, -1) : d; return F.f(fx(x), x); };

/* ---------- metrics anything can be explained for ---------- */
// good: +1 more is better, −1 less is better. rate: a yes/no per day, shown as a %.
const missed = x => !!x.att && x.att !== 'in' && x.att !== 'leave';
const dutyVal = x => x.att === 'in' ? 1 : missed(x) ? 0 : null;
export const METRICS = {
  score: { n: 'Day score', i: '⭐', good: 1, fmt: v => String(Math.round(v)), val: d => score(d)?.v ?? null, skip: [] },
  duty: { n: 'Duty attendance', i: '🩺', good: 1, rate: true, val: d => dutyVal(fx(d)), skip: ['duty'] },
  study: { n: 'Study', i: '📚', good: 1, fmt: dur, val: d => fx(d).study, skip: ['study'] },
  sleep: { n: 'Sleep that night', i: '😴', good: 1, fmt: v => dur(v * 60), val: d => fx(addDays(d, 1)).sleep, skip: [] },
  gym: { n: 'Gym', i: '🏋️', good: 1, rate: true, val: d => fx(d).gym ? 1 : 0, skip: ['gym'] },
  protein: { n: 'Protein', i: '🍗', good: 1, fmt: v => `${Math.round(v)} g`, val: d => fx(d).meals ? fx(d).protein : null, skip: ['fed'] },
  floor: { n: 'The Floor', i: '🧼', good: 1, fmt: pctOf, val: d => fx(d).floor, skip: ['floor'] },
  screen: { n: 'Leisure screen', i: '📱', good: -1, fmt: dur, val: d => fx(d).scrOn ? fx(d).screen : null, skip: ['screen'] },
  mood: { n: 'Battery', i: '🔋', good: 1, fmt: v => `${f1(v)}/5`, val: d => fx(d).mood, skip: ['mood'] },
  slips: { n: 'Slips', i: '🎯', good: -1, fmt: f1, val: d => fx(d).slips, skip: [] },
  sink: { n: 'Time sinks', i: '⏳', good: -1, fmt: dur, val: d => fx(d).sinkN ? fx(d).sink : null, skip: ['sink'] },
  late: { n: 'Getting up late', i: '⏰', good: -1, fmt: v => `${v > 0 ? '+' : ''}${Math.round(v)}m`, val: d => fx(d).late, skip: ['late'] },
};
export function metricOf(m) {
  if (!m) return null;
  if (METRICS[m]) return { id: m, fmt: v => f1(v), ...METRICS[m] };
  if (m.startsWith('h:')) {
    const hb = habit(m.slice(2)); if (!hb) return null;
    return { id: m, hb, n: showName(hb), i: hb.icon, good: -1, fmt: v => hb.unit === 'min' ? dur(v) : f1(v), val: d => fx(d).hb[hb.id] ?? countOn(d, hb.id), skip: [] };
  }
  if (m.startsWith('f:')) {
    const f = active('floor').find(x => x.id === m.slice(2)); if (!f) return null;
    return { id: m, fl: f, n: f.name, i: f.icon || '•', good: 1, rate: true, fmt: pctOf, val: d => floorDone(d, f) ? 1 : 0, skip: ['floor'] };
  }
  return null;
}
export const showVal = (M, v) => v == null ? '–' : M.rate ? pctOf(v) : M.fmt(v);
// Days with the factor vs without, for one metric. A/B: [day, value] pairs.
export function splitBy(M, F, n = 60) {
  const A = [], B = [];
  for (const d of pastDays(n)) { const s = fval(F, d); if (s == null) continue; const v = M.val(d); if (v == null) continue; (s ? A : B).push([d, v]); }
  const ok = A.length >= 3 && B.length >= 3, m = a => mean(a.map(p => p[1]));
  return { F, A, B, ok, a: A.length ? m(A) : null, b: B.length ? m(B) : null, diff: ok ? m(A) - m(B) : null };
}
// Every factor for one metric, the biggest difference first. eff > 0 = the factor helps it.
export function drivers(m, n = 60) {
  const M = typeof m === 'string' ? metricOf(m) : m; if (!M) return null;
  const vals = pastDays(n).map(M.val).filter(v => v != null), sd = spread(vals) || 1;
  const all = allFactors().filter(F => !M.skip.includes(F.id)).map(F => { const s = splitBy(M, F, n); return { ...s, eff: s.ok ? s.diff / sd * M.good : null }; });
  return { M, days: vals.length, avg: mean(vals), ok: all.filter(x => x.ok).sort((a, b) => Math.abs(b.eff) - Math.abs(a.eff)), wait: all.filter(x => !x.ok) };
}
export const strength = eff => eff == null ? '' : Math.abs(eff) >= 0.5 ? 'strong' : Math.abs(eff) >= 0.25 ? 'some' : 'none';
export function driverLine(M, s) {
  const fmt = v => showVal(M, v);
  if (!s.ok) return `Needs ${Math.max(0, 3 - s.A.length) + Math.max(0, 3 - s.B.length)} more days (${s.A.length} vs ${s.B.length})`;
  return `${fmt(s.a)} vs ${fmt(s.b)} · ${s.A.length} vs ${s.B.length} days`;
}

/* ---------- one habit ---------- */
export function habitEvents(id, n = 30) { const from = Date.now() - n * 864e5; return S.events.filter(e => e.k === id && e.at >= from).sort((a, b) => a.at - b.at); }
// Time between logs. Gaps over 10 hours are mostly sleep, so the median leaves them out.
export const GAPS = [['Under 30 min', 0, 30], ['30 min – 2 h', 30, 120], ['2 – 6 h', 120, 360], ['6 h or more', 360, Infinity]];
export function gaps(id, n = 30) {
  const ev = habitEvents(id, n), g = [];
  for (let i = 1; i < ev.length; i++) g.push({ m: (ev[i].at - ev[i - 1].at) / 6e4, a: ev[i - 1].at, b: ev[i].at });
  const since = ev.length ? { m: (Date.now() - ev[ev.length - 1].at) / 6e4, a: ev[ev.length - 1].at, b: null } : null;
  const day = g.filter(x => x.m < 600).map(x => x.m), longest = [...g, ...(since ? [since] : [])].sort((a, b) => b.m - a.m)[0] || null;
  return { n: ev.length, g, med: median(day), buckets: GAPS.map(([l, a, b]) => ({ l, n: g.filter(x => x.m >= a && x.m < b).length })), longest, since, quick: g.filter(x => x.m < 30).length };
}
// After one of this, how often another habit follows within an hour (and the other way round).
export function chains(id, n = 30, win = 60) {
  const mine = habitEvents(id, n), W = win * 6e4, out = [];
  if (!mine.length) return { self: null, list: [] };
  const again = mine.filter((e, i) => mine[i + 1] && mine[i + 1].at - e.at <= 2 * 36e5).length;
  for (const x of active('habits')) {
    if (x.id === id || !visible(x)) continue;
    const o = habitEvents(x.id, n); if (!o.length) continue;
    const after = mine.filter(e => o.some(y => y.at > e.at && y.at - e.at <= W)).length;
    const before = mine.filter(e => o.some(y => y.at <= e.at && e.at - y.at <= W)).length;
    if (after || before) out.push({ hb: x, after, before, of: mine.length });
  }
  return { self: { again, of: mine.length }, list: out.sort((a, b) => b.after + b.before - a.after - a.before) };
}
// What you were doing when you logged it: the moment on the map at that minute.
export function doingAt(e) {
  // The map is the clock's day: a 1:30 am log during a night shift is on that date's map.
  const d = iso(new Date(e.at)), m = minOfDay(e.at), r = paint(d).runs.find(x => x.a <= m && m < x.b);
  return r?.cat || null;
}
export function doing(id, n = 30) {
  const by = new Map(); let none = 0;
  for (const e of habitEvents(id, n)) { const c = doingAt(e); if (!c) { none++; continue; } const k = c.id; by.set(k, { c, n: (by.get(k)?.n || 0) + 1 }); }
  return { list: [...by.values()].sort((a, b) => b.n - a.n), none };
}
// The first and last one of each day, and how long after getting up the first one came.
export function firstLast(id, n = 30) {
  const t = today(), rows = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(t, -i), ev = habitEvents(id, n + 1).filter(e => dayOf(e.at) === d);
    const w = fx(d).wake, first = ev.length ? minOfDay(ev[0].at) : null;
    rows.push({ d, first, last: ev.length ? minOfDay(ev[ev.length - 1].at) : null, wake: w, after: first != null && w != null && first >= w ? first - w : null, n: ev.length });
  }
  return rows;
}
// Weekly totals, Monday to Sunday, oldest first; per day counts only days you used the app.
export function weekly(id, w = 12) {
  const t = today(), mon = mondayOf(t), hb = habit(id), cap = +hb?.cap || 0, out = [];
  for (let i = w - 1; i >= 0; i--) {
    const a = addDays(mon, -7 * i), ds = [...Array(7)].map((_, j) => addDays(a, j)).filter(d => d <= t && d >= S.settings.start && (tracked(d) || d === t));
    const tot = ds.reduce((s, d) => s + countOn(d, id), 0), under = ds.filter(d => d < t && countOn(d, id) <= cap).length;
    out.push({ mon: a, days: ds.length, tot: Math.round(tot * 100) / 100, per: ds.length ? tot / ds.length : null, under, money: ds.reduce((s, d) => s + spentOn(d, id), 0) });
  }
  return out;
}
export function weekdayAvg(id, n = 56) {
  const D = pastDays(n), v = [0, 1, 2, 3, 4, 5, 6].map(i => { const ds = D.filter(d => parseD(d).getDay() === i); return ds.length ? mean(ds.map(d => countOn(d, id))) : null; });
  return { v, days: D.length };
}
// Urges you rode out for this habit vs the times it won.
export function urgeStats(id, n = 30) {
  const from = Date.now() - n * 864e5, u = S.events.filter(e => e.k === 'urge_resisted' && e.on === id && e.at >= from), s = habitEvents(id, n);
  const wk = [3, 2, 1, 0].map(i => { const a = Date.now() - (i + 1) * 7 * 864e5, b = Date.now() - i * 7 * 864e5, uu = u.filter(e => e.at >= a && e.at < b).length, ss = s.filter(e => e.at >= a && e.at < b).length; return { u: uu, s: ss, r: uu + ss ? uu / (uu + ss) : null }; });
  return { u: u.length, gum: u.filter(e => e.sw === 'nrt').length, s: s.length, r: u.length + s.length ? u.length / (u.length + s.length) : null, wk };
}
// What it costs you: the day after a day with it (or over cap, or heavier than usual) vs without.
export function effects(id, n = 60) {
  const hb = habit(id); if (!hb) return null;
  const t = today(), cap = +hb.cap || 0, D = pastDays(n), cnt = d => countOn(d, id);
  const sides = f => ({ yes: D.filter(f), no: D.filter(d => !f(d)) });
  let mode = 'any', S1 = sides(d => cnt(d) > 0);
  if (S1.yes.length < 3 || S1.no.length < 3) { mode = 'over'; S1 = sides(d => cnt(d) > cap); }
  if (S1.yes.length < 3 || S1.no.length < 3) { const md = median(D.map(cnt)); mode = 'heavy'; S1 = sides(d => cnt(d) > md); S1.md = md; }
  const label = mode === 'any' ? ['Days with it', 'Days without'] : mode === 'over' ? ['Over-cap days', 'Days within cap'] : [`Heavier days (over ${fmtH(hb, S1.md)})`, 'Lighter days'];
  const nx = d => addDays(d, 1), done = d => nx(d) < t, OUT = [
    ['sleep', '😴', 'Sleep that night', d => fx(nx(d)).sleep, v => dur(v * 60), 1, ['sleep', null]],
    ['late', '⏰', 'Getting up the next day', d => fx(nx(d)).late, v => `${v > 0 ? '+' : ''}${Math.round(v)}m vs usual`, -1, null],
    ['duty', '🩺', 'Duty the next day', d => dutyVal(fx(nx(d))), pctOf, 1, ['sa-duty', null]],
    ['study', '📚', 'Study the next day', d => done(d) && fx(nx(d)).tr ? fx(nx(d)).study : null, dur, 1, ['study', null]],
    ['studyS', '📖', 'Study the same day', d => fx(d).study, dur, 1, ['study', null]],
    ['mood', '🔋', 'Battery the next day', d => done(d) ? fx(nx(d)).mood : null, v => `${f1(v)}/5`, 1, null],
    ['floor', '🧼', 'The Floor the next day', d => done(d) && fx(nx(d)).tr ? fx(nx(d)).floor : null, pctOf, 1, ['floor', null]],
    ['gym', '🏋️', 'Gym the next day', d => done(d) && fx(nx(d)).tr ? (fx(nx(d)).gym ? 1 : 0) : null, pctOf, 1, ['gym', null]],
    ['score', '⭐', 'Day score the next day', d => done(d) ? score(nx(d))?.v ?? null : null, v => String(Math.round(v)), 1, ['sa-score', null]],
  ];
  const rows = OUT.map(([k, i, name, val, fmt, good, go]) => {
    const A = S1.yes.map(d => [d, val(d)]).filter(p => p[1] != null), B = S1.no.map(d => [d, val(d)]).filter(p => p[1] != null), ok = A.length >= 3 && B.length >= 3;
    const a = ok ? mean(A.map(p => p[1])) : null, b = ok ? mean(B.map(p => p[1])) : null, all = [...A, ...B].map(p => p[1]), sd = spread(all) || 1;
    return { k, i, name, fmt, good, go, A, B, ok, a, b, eff: ok ? (a - b) / sd * good : null };
  });
  return { mode, label, yes: S1.yes.length, no: S1.no.length, rows };
}
// A taper: from where you really are (last week's average, rounded up; the cap if there's no data)
// down to the goal, about 15% less each week (at least one, or 5 minutes). Starting at a cap you
// keep going over only sets up a week of failing it.
export function taperPlan(hb) {
  const isMin = hb.unit === 'min', unit = isMin ? 5 : 1, goal = Math.max(0, +(hb.goal ?? 0) || 0);
  const D = pastDays(7), a7 = D.length ? mean(D.map(d => countOn(d, hb.id))) : null, cap = +hb.cap || 0;
  const from = Math.max(goal, a7 != null ? Math.ceil(a7 / unit - 1e-9) * unit : cap);
  const caps = []; let c = from;
  while (caps.length < 16) { caps.push(c); if (c <= goal) break; c = Math.max(goal, c - Math.max(unit, Math.round(c * 0.15 / unit) * unit)); }
  return { from, goal, caps, a7, weeks: caps.length };
}
export const planWeek = (hb, d = today()) => hb.plan?.mon ? Math.round((parseD(mondayOf(d)) - parseD(hb.plan.mon)) / (7 * 864e5)) /* whole weeks, safe across a clock change */ : null;
export function planCap(hb, d = today()) { const w = planWeek(hb, d); if (w == null || w < 0) return null; const c = hb.plan.caps || []; return c.length ? c[Math.min(w, c.length - 1)] : null; }
// A new week of the taper has started and the cap hasn't come down yet.
export function planDue(hb) { const c = planCap(hb); return c != null && c < (+hb.cap || 0) ? { week: planWeek(hb) + 1, cap: c } : null; }

/* ---------- the questions a day raises ---------- */
// Asked from the day's own numbers; answered with a tap (and a line if you like). Never about the
// private habit. Answers: day(d).qa[id] = { c: [chips], t, at }.
export const QL = {
  duty: ['🩺', 'Why duty got missed'], sleep: ['😴', 'What keeps you up'], over: ['🎯', 'What pushes a habit over cap'], study: ['📚', 'What takes the place of study'],
  gym: ['🏋️', 'What stops the gym'], floor: ['🧼', 'What stops the basics'], mood: ['🔋', 'What drains your battery'], screen: ['📱', 'What the screen time does for you'],
  urges: ['🛡️', 'What beats an urge'], good: ['⭐', 'What makes a strong day'],
};
export function questions(d) {
  const x = fx(d), t = today(), H = new Date().getHours(), late = d < t || H >= 20, out = [], s = score(d);
  if (missed(x)) out.push({ id: 'duty', i: '🩺', q: 'Duty was on and you missed it. What got in the way?', c: ['Overslept', 'Too tired', 'Felt low', 'Unwell', 'Avoided it', 'Out late the night before', 'Something came up'] });
  if (x.sleep != null && x.sleep < SG() - 1) out.push({ id: 'sleep', i: '😴', q: `You slept ${dur(x.sleep * 60)} (goal ${f1(SG())} h). What kept you up?`, c: ['Phone in bed', "Couldn't fall asleep", 'Overthinking', 'Studying late', 'Night duty', 'Out with people', 'A late habit'] });
  const trigs = (S.lists.triggers || []).map(tg => `${tg.icon} ${tg.name}`);
  for (const hb of active('habits')) {
    if (hb.vault) continue;
    const n = x.hb[hb.id] || 0, cap = +hb.cap || 0;
    if (n > cap) out.push({ id: `over:${hb.id}`, hb: hb.id, i: hb.icon, q: `${showName(hb)}: ${fmtH(hb, n)} against a cap of ${fmtH(hb, cap)}. What was going on?`, c: [...trigs.slice(0, 7), 'Pure autopilot'] });
  }
  if (late && x.study < 30 && x.duty < 360) out.push({ id: 'study', i: '📚', q: `${x.study ? `Only ${dur(x.study)} of` : 'No'} study${x.duty ? ' after duty' : ''}. What took its place?`, c: ['Phone / reels', 'Too tired', 'Low mood', 'Duty ran long', 'With friends', "Didn't plan a slot", "Couldn't start"] });
  const lifts = [...Array(14)].some((_, i) => fx(addDays(d, -i - 1)).gym);
  if (late && !x.gym && lifts && sessions7(d) < 3) out.push({ id: 'gym', i: '🏋️', q: 'No gym today. What stopped it?', c: ['Tired', 'Sore', 'No time', 'Duty', "Didn't feel like it", 'Planned rest'] });
  if ((d < t || H >= 21) && x.floor != null && x.floor < 0.5) out.push({ id: 'floor', i: '🧼', q: `The Floor stayed at ${pctOf(x.floor)}. What stopped the basics?`, c: ['Woke up late', 'Rushed to duty', 'Low mood', 'Forgot', 'Phone first thing', "Didn't care today"] });
  if (x.mood != null && x.mood <= 2) out.push({ id: 'mood', i: '🔋', q: 'Battery was low. What drained it?', c: ['Poor sleep', 'Duty', 'Missing someone', 'Lonely', "Didn't eat enough", 'Stress', 'Comparing myself'] });
  if (x.screen >= Math.max(150, SCAP() * 1.5)) out.push({ id: 'screen', i: '📱', q: `${dur(x.screen)} of leisure screen time. What was it doing for you?`, c: ['Boredom', 'Avoiding study', 'Loneliness', 'Reels', 'Chatting', 'Winding down'] });
  if (x.urges) out.push({ id: 'urges', i: '🛡️', q: `You beat ${plural(x.urges, 'urge')}. What worked?`, c: ['Urge Shield breathing', 'Nicotine gum', 'Left the place', 'Called someone', 'Waited it out', 'Went to the gym'] });
  if (s && s.v >= 75 && (d < t || H >= 20)) out.push({ id: 'good', i: '⭐', q: `A strong day: ${s.v}. What made it work?`, c: ['Slept well', 'Planned it the night before', 'Gym', 'Stayed busy', 'Good people', 'Phone away'] });
  return out;
}
// The words you add stay on this phone while "private notes local" is on; the tapped reasons sync.
export const qaText = (d, id) => S.settings.privLocal ? P.qa?.[d]?.[id] || '' : peekDay(d)?.qa?.[id]?.t || '';
export const answerOf = (d, id) => { const a = peekDay(d)?.qa?.[id], t = qaText(d, id); return a || t ? { c: a?.c || [], t, at: a?.at || null } : null; };
export const answered = a => !!a && ((a.c || []).length > 0 || !!String(a.t || '').trim());
export const openQs = d => questions(d).filter(q => !answered(answerOf(d, q.id)));
// Every answer over n days, by kind (and by habit for "over cap"): reason → count, and the days.
export const PG_WHY = { sick: 'Unwell', tired: 'Too tired', overslept: 'Overslept', study: 'Studying', personal: 'Personal', other: 'Something came up' };
export function reasons(n = 90) {
  const out = {};
  for (let i = 0; i <= n; i++) {
    const d = addDays(today(), -i), qa = peekDay(d)?.qa || {}, w = dutyAttend(d);
    if (w?.why && w.s !== 'in' && w.s !== 'leave' && !answered(answerOf(d, 'duty'))) { const o = out.duty || (out.duty = { n: 0, c: {}, days: [], hb: {} }), c = PG_WHY[w.why] || w.why; o.n++; o.days.push(d); o.c[c] = (o.c[c] || 0) + 1; }
    if (!Object.keys(qa).length) continue;
    for (const id of Object.keys(qa)) {
      const a = answerOf(d, id); if (!answered(a)) continue;
      const [kind, hid] = id.split(':'); if (hid && !visible(habit(hid))) continue;
      const o = out[kind] || (out[kind] = { n: 0, c: {}, days: [], hb: {} });
      o.n++; o.days.push(d); for (const c of a.c || []) o.c[c] = (o.c[c] || 0) + 1;
      if (hid) o.hb[hid] = (o.hb[hid] || 0) + 1;
    }
  }
  return out;
}
export const topReason = o => o ? Object.entries(o.c).sort((a, b) => b[1] - a[1])[0] || null : null;

/* ---------- a day against your usual ---------- */
// Usual = the median of the 28 finished days before it that have a value.
export function usualOf(val, d, n = 28) {
  const v = []; for (let i = 1; i <= n + 14 && v.length < n; i++) { const x = addDays(d, -i); if (x < S.settings.start) break; if (!tracked(x)) continue; const y = val(x); if (y != null) v.push(y); }
  return v.length >= 4 ? median(v) : null;
}
export const ROWS = () => [
  ['sleep', '😴', 'Sleep, the night before', d => fx(d).sleep, v => dur(v * 60), 1, ['sleep', null]],
  ['wake', '☀️', 'Got up at', d => fx(d).wake, hm, -1, null],
  ['study', '📚', 'Study', d => fx(d).study, dur, 1, ['study', null]],
  ['sets', '🏋️', 'Gym sets', d => fx(d).sets, v => String(Math.round(v)), 1, ['gym', null]],
  ['protein', '🍗', 'Protein', d => fx(d).meals ? fx(d).protein : null, v => `${Math.round(v)} g`, 1, ['fuel', null]],
  ['kcal', '🔥', 'Calories', d => fx(d).meals ? fx(d).kcal : null, v => Math.round(v).toLocaleString('en-IN'), 1, ['fuel', null]],
  ['water', '💧', 'Water', d => fx(d).water || null, v => `${(v / 1000).toFixed(1)} L`, 1, ['water', null]],
  ['floor', '🧼', 'The Floor', d => fx(d).floor, pctOf, 1, ['floor', null]],
  ['screen', '📱', 'Leisure screen', d => fx(d).scrOn ? fx(d).screen : null, dur, -1, ['screen', null]],
  ['mood', '🔋', 'Battery', d => fx(d).mood, v => `${f1(v)}/5`, 1, null],
  ['urges', '🛡️', 'Urges beaten', d => fx(d).urges, v => String(Math.round(v)), 1, null],
  ...active('habits').filter(visible).map(hb => [`h:${hb.id}`, hb.icon, showName(hb), d => fx(d).hb[hb.id] ?? 0, v => fmtH(hb, v), -1, ['hday', { id: hb.id }]]),
  ['weight', '⚖️', 'Weight', d => fx(d).weight, v => `${f1(v)} kg`, 1, ['weight', null]],
];
// Best days vs worst days of the last n: what was different, biggest gap first.
export function bestWorst(n = 30) {
  const D = pastDays(n).map(d => ({ d, s: score(d)?.v })).filter(x => x.s != null).sort((a, b) => b.s - a.s);
  if (D.length < 6) return { need: 6 - D.length, days: D.length };
  const k = D.length >= 10 ? 5 : 3, best = D.slice(0, k), worst = D.slice(-k).reverse();
  const rows = ROWS().map(([id, i, name, val, fmt, good, go]) => {
    const a = best.map(x => val(x.d)).filter(v => v != null), b = worst.map(x => val(x.d)).filter(v => v != null);
    if (a.length < 2 || b.length < 2) return null;
    const all = D.map(x => val(x.d)).filter(v => v != null), sd = spread(all) || 1, ma = mean(a), mb = mean(b);
    return { id, i, name, fmt, good, go, a: ma, b: mb, eff: (ma - mb) / sd * (good || 1) };
  }).filter(Boolean).sort((x, y) => Math.abs(y.eff) - Math.abs(x.eff));
  return { best, worst, rows, days: D.length, k };
}
// Twelve weeks of the things that make the doctor, week by week.
export function weeks12(w = 12) {
  const t = today(), mon = mondayOf(t), out = [];
  for (let i = w - 1; i >= 0; i--) {
    const a = addDays(mon, -7 * i), ds = [...Array(7)].map((_, j) => addDays(a, j)).filter(d => d < t && d >= S.settings.start && tracked(d));
    const X = ds.map(fx), att = X.filter(x => x.att === 'in' || missed(x));
    const avgOf = f => { const v = X.map(f).filter(v => v != null); return v.length ? mean(v) : null; };
    out.push({ mon: a, n: ds.length,
      score: (() => { const v = ds.map(d => score(d)?.v).filter(v => v != null); return v.length ? mean(v) : null; })(),
      duty: att.length ? att.filter(x => x.att === 'in').length / att.length : null, study: ds.length ? X.reduce((s, x) => s + x.study, 0) : null,
      gym: ds.length ? X.filter(x => x.gym).length : null, sleep: avgOf(x => x.sleep), protein: avgOf(x => x.meals ? x.protein : null),
      floor: avgOf(x => x.floor), screen: avgOf(x => x.scrOn ? x.screen : null), slips: avgOf(x => x.slips), weight: avgOf(x => x.weight) });
  }
  return out;
}
// Duty: planned days, how many you made it to, and the days you didn't.
export function dutyLog(n = 90) {
  const t = today(), rows = [];
  for (let i = n; i >= 0; i--) { const d = addDays(t, -i), x = dutyAttend(d), s = x?.s || null, a = s && s !== 'in' && s !== 'leave' ? 'missed' : s, pl = !!dutyPlanned(d); if (a || pl) rows.push({ d, a, pl, why: x?.why || null, mins: dutyMins(d) }); }
  const ans = rows.filter(r => r.a === 'in' || r.a === 'missed'), miss = rows.filter(r => r.a === 'missed');
  let streak = 0; for (const r of ans.slice().reverse()) { if (r.a !== 'in') break; streak++; }
  return { rows, in: ans.filter(r => r.a === 'in').length, missed: miss.length, leave: rows.filter(r => r.a === 'leave').length, open: rows.filter(r => !r.a && r.d < t).length, rate: ans.length ? (ans.length - miss.length) / ans.length : null, streak, miss };
}
export const _a = { mean, spread, trig };

/* ---------- a good habit's payback (9.54) ---------- */
// Days it was done against days it wasn't (finished days only): the same day's score, study,
// Battery, and slips on the habits you track by count. The private habit never counts.
export function payback(f, n = 60) {
  const D = pastDays(n), yes = D.filter(d => floorDone(d, f)), no = D.filter(d => !floorDone(d, f));
  const HB = active('habits').filter(x => !x.vault && x.unit !== 'min');
  const slips = d => { const x = fx(d); return HB.reduce((a, b) => a + (x.hb[b.id] || 0), 0); };
  const OUT = [
    ['score', '⭐', 'Day score', d => score(d)?.v ?? null, v => String(Math.round(v)), 1, ['sa-score', null]],
    ['study', '📚', 'NEET PG study', d => fx(d).study, dur, 1, ['study', null]],
    ['mood', '🔋', 'Battery', d => fx(d).mood, v => `${f1(v)}/5`, 1, null],
    ['slips', '🚭', 'Slips', d => HB.length ? slips(d) : null, v => f1(v), -1, ['danger', null]],
  ];
  const rows = OUT.map(([k, i, name, val, fmt, good, go]) => {
    const A = yes.map(val).filter(v => v != null), B = no.map(val).filter(v => v != null), ok = A.length >= 3 && B.length >= 3;
    const a = ok ? mean(A) : null, b = ok ? mean(B) : null, sd = spread([...A, ...B]) || 1;
    return { k, i, name, fmt, good, go, ok, a, b, nA: A.length, nB: B.length, eff: ok ? (a - b) / sd * good : null };
  });
  return { yes: yes.length, no: no.length, rows };
}
// The weekday it's missed most (8 weeks) and what's different about that day.
export function weakDay(f, n = 56) {
  const D = pastDays(n); if (D.length < 14) return null;
  const by = [0, 1, 2, 3, 4, 5, 6].map(w => { const ds = D.filter(d => fx(d).wd === w); return { w, ds, r: ds.length >= 2 ? ds.filter(d => floorDone(d, f)).length / ds.length : null }; });
  const ok = by.filter(x => x.r != null); if (ok.length < 4) return null;
  const lo = ok.reduce((a, b) => b.r < a.r ? b : a), rest = D.filter(d => fx(d).wd !== lo.w), rr = rest.length ? rest.filter(d => floorDone(d, f)).length / rest.length : null;
  if (rr == null || rr - lo.r < 0.15) return { w: lo.w, r: lo.r, rr, why: null };
  const A = lo.ds.map(fx), B = rest.map(fx), m = (X, g) => mean(X.map(g).filter(v => v != null));
  const C = [
    ['duty', x => x.att === 'in' ? 1 : 0, (a, b) => a - b >= 0.25 ? `you're on duty ${Math.round(a * 100)}% of them (${Math.round(b * 100)}% other days)` : null],
    ['sleep', x => x.sleep, (a, b) => a != null && b != null && b - a >= 0.5 ? `you sleep ${dur((b - a) * 60)} less the night before` : null],
    ['late', x => x.late, (a, b) => a != null && b != null && a - b >= 30 ? `you're up ${dur(a - b)} later` : null],
    ['mood', x => x.mood, (a, b) => a != null && b != null && b - a >= 0.6 ? `Battery runs lower (${f1(a)} vs ${f1(b)})` : null],
    ['wkend', x => x.wd === 0 || x.wd === 6 ? 1 : 0, (a) => a ? 'the routine loosens on a weekend' : null],
  ];
  const why = C.map(([, g, txt]) => txt(m(A, g), m(B, g))).find(Boolean) || null;
  return { w: lo.w, r: lo.r, rr, why };
}
// When in the day it gets done (from the tick's own time), and how long it takes against the plan.
export function timing(f, n = 60) {
  const t = [];
  for (const d of pastDays(n).concat(today())) { const at = +peekDay(d)?.c?.[`dt:f:${f.id}`] || 0; if (at && floorDone(d, f)) t.push(minOfDay(at)); }
  const b = [t.filter(m => m < 720).length, t.filter(m => m >= 720 && m < 1020).length, t.filter(m => m >= 1020).length];
  const tm = pastDays(30).concat(today()).map(d => +peekDay(d)?.tm?.[`f:${f.id}`] || 0).filter(Boolean);
  return { n: t.length, med: median(t), b, tm, avgTm: tm.length ? mean(tm) : null };
}

/* ---------- the Good-Day Blueprint (9.55) ---------- */
// Your 80+ days against the rest: which things you did were there on nearly all of them and much
// less often otherwise. Only what you can do something about; never the private habit.
const BP = [['sleep', false], ['late', false], ['gym', true], ['study', true], ['fed', true], ['floor', true], ['screen', false], ['sink', false], ['top3', true], ['pshut', true], ['ifthen', true], ['pover', false], ['pscreen', false]];
const ACCUM = new Set(['floor', 'study', 'gym', 'fed', 'top3', 'ifthen', 'screen', 'sink']);
export function blueprint(n = 60, cut = 80) {
  const D = pastDays(n), sc = D.map(d => [d, score(d)?.v]).filter(p => p[1] != null), best = sc.filter(p => p[1] >= cut).map(p => p[0]), rest = sc.filter(p => p[1] < cut).map(p => p[0]);
  const top = sc.length ? Math.max(...sc.map(p => p[1])) : null;
  if (best.length < 3) return { n: best.length, top, items: [] };
  const items = [];
  for (const [id, want] of BP) {
    const F = factorOf(id); if (!F) continue;
    const share = L => { const v = L.map(d => fval(F, d)).filter(x => x != null); return v.length ? { k: v.filter(x => x === want).length, of: v.length } : null; };
    const a = share(best), b = share(rest); if (!a || a.of < 3) continue;
    const pa = a.k / a.of, pb = b && b.of ? b.k / b.of : null;
    if (pa >= 0.6 && (pb == null || pa - pb >= 0.15)) items.push({ F, want, label: want ? F.yes : F.no, k: a.k, of: a.of, pb, gap: pa - (pb ?? 0), now: (v => v == null ? null : v === want ? true : want && ACCUM.has(id) ? null : false)(fval(F, today())) });
  }
  return { n: best.length, of: sc.length, top, items: items.sort((x, y) => y.gap - x.gap).slice(0, 5) };
}
// What lifts the day score and what drains it, strongest first, leaving out what you can't change.
export function balance(n = 60) {
  const D = drivers(metricOf('score'), n); if (!D) return { lift: [], drain: [], days: 0 };
  const can = x => !['duty', 'wkend', 'mood'].includes(x.F.id) && strength(x.eff) !== 'none';
  return { days: D.days, lift: D.ok.filter(x => can(x) && x.eff > 0).slice(0, 3), drain: D.ok.filter(x => can(x) && x.eff < 0).slice(0, 3) };
}
// Good minutes against bad ones, day by day: good timers vs time sinks plus the time the counted
// habits cost (their minutes each). The private habit stays out.
export function goodBadMins(d) {
  const x = fx(d); let bad = x.sink || 0;
  for (const hb of active('habits')) if (!hb.vault) bad += hb.unit === 'min' ? (x.hb[hb.id] || 0) : (x.hb[hb.id] || 0) * (+hb.mins || 0);
  return { good: x.good || 0, bad: Math.round(bad) };
}
