// Life Playbooks engine: pure, live maths and rule evaluation for the five pillars.
// No DOM, no views. Imports only from core, timeline, pg27, body, coach, ideal and tasks.
import { S, today, addDays, dayStart, nowMin, slot, peekDay, active, sumOn, protein, kcal, water, floorOn, floorDone, parseD, dayOf, minOfDay, minIn, moment } from './core.js';
import { bedInfo, actualSpans, mergedFree, wakeOfDay } from './timeline.js';
import { pgDay, dutyPlanned, pgToday, studyMins, sleepHours, hrvRhr, pgFlow } from './pg27.js';
import { carbs, fat, macroGoals, kcalGoal, sessions7, weekSets, MUSCLES, nextPlan, nextSet, exOf, gymOn } from './body.js';
import { studyWeek, shutdownStats, riskWindow, minsToWindow } from './coach.js';
import { isSunday, dutyMorning, wakeFor } from './ideal.js';
import { tasksOn, dayParts, timerOf } from './tasks.js';

export const MODES = [['all', 'All'], ['normal', 'Normal'], ['duty', 'Duty'], ['night', 'Night'], ['postcall', 'Post-call'], ['sunday', 'Sunday']];
export const CONDS = [['always', 'Always'], ['behind_study', 'Behind study'], ['low_sleep', 'Sleep < goal'], ['protein_gap', 'Protein gap'], ['gym_day', 'Gym day'], ['risk_soon', 'Risk window < 1h']];
export const ANCHORS = [['any', 'Anytime'], ['fixed', 'Fixed time'], ['wake', 'Wake ±'], ['bed', 'Bedtime ±'], ['duty_start', 'Duty start ±'], ['duty_end', 'Duty end ±'], ['free', 'Next free slot']];
export const METRICS = {
  study_today: ['Study today', 'min'], study_week: ['Study this week', 'min'], protein: ['Protein', 'g'], kcal: ['Calories', 'kcal'], water: ['Water', 'mL'],
  gym_sets: ['Sets today', ' sets'], gym_sessions: ['Sessions (7 days)', ''], sleep_h: ['Sleep last night', 'h'], floor: ['Floor done', ''], bat: ['Bat score', '%'],
};
export const PILLAR_METRICS = {
  study: ['study_today', 'study_week'], food: ['protein', 'kcal', 'water'], gym: ['gym_sets', 'gym_sessions'], duty: ['sleep_h'], life: ['floor', 'bat'],
};

const hhmm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
const clamp01 = x => Math.max(0, Math.min(1, x));
const R = Math.round;
export const fmtMins = m => { m = Math.max(0, R(m)); const H = Math.floor(m / 60), M = m % 60; return H ? `${H}h${M ? ` ${String(M).padStart(2, '0')}m` : ''}` : `${M}m`; };

/* ---------- the day ---------- */
function segsOf(d) {
  const pd = pgDay(d);
  if (pd?.att === 'leave' || pd?.att === 'missed') return [];
  const s = pd?.duty?.segs?.length ? pd.duty.segs : dutyPlanned(d)?.segs || [];
  return s.filter(x => Array.isArray(x) && x[1] > x[0]);
}
const isNightSeg = ([a, b]) => b > 1440 || a >= 18 * 60;
export function dayMode(d = today()) {
  const segs = segsOf(d);
  if (segs.some(isNightSeg)) return 'night';
  if (segsOf(addDays(d, -1)).some(([, b]) => b > 1440)) return 'postcall';
  if (segs.length || dutyMorning(d)) return 'duty';
  if (isSunday(d)) return 'sunday';
  return 'normal';
}
export const MODE_LABEL = { night: 'Night shift', postcall: 'Post-call', duty: 'Duty day', sunday: 'Sunday', normal: 'Normal day' };

/** What is left of today before you sleep: free windows (ms), the biggest gap, and the bedtime. */
// What's busy on day d from minute "from" on: timed tasks still open, duty, and what really ran.
function busyOf(d, from, now) {
  const c = peekDay(d)?.c || {}, busy = [];
  for (const t of tasksOn(d)) {
    if (t.kind === 'floor' || t.kind === 'rep' || !t.at || c[`x:${t.key}`] || c[`ib:${t.key}`]) continue;
    const at = /^\d{1,2}:\d{2}$/.test(c[`l:${t.key}`] || '') ? c[`l:${t.key}`] : t.at, a = hhmm(at); if (a == null) continue;
    if (c[t.key]) continue;
    busy.push([slot(a), slot(a) + Math.max(5, R(+t.est || 30))]);
  }
  for (const [a, b] of segsOf(d)) busy.push([a, b]);
  for (const s of actualSpans(d, now) || []) if (s.kind !== 'sleep' && s.b > from) busy.push([s.a, s.b]);
  return busy;
}
export function freeBudget(d = today(), now = Date.now()) {
  const bi = bedInfo(d), d0 = dayStart(d), bedM = bi.bed, bedMs = d0 + bedM * 6e4;
  const nowS = d === today() ? slot(nowMin()) : 0;
  const mf = mergedFree(busyOf(d, nowS, now), Math.max(nowS, 0), bedM);
  const windows = mf.windows.map(([a, b]) => ({ a, b, ms: d0 + a * 6e4, me: d0 + b * 6e4, mins: R(b - a) }));
  return {
    bedMs, bedM, hoursToBed: Math.max(0, (bedMs - now) / 36e5), freeMinsLeft: mf.freeMins, freeWindows: windows,
    largestGapMins: windows.reduce((m, w) => Math.max(m, w.mins), 0),
  };
}
// The whole waking day's free time (wake to bed, same busy rule as freeBudget) and what's left of it.
export function freeDay(d = today(), now = Date.now()) {
  const fb = freeBudget(d, now), w = wakeOfDay(d), from = Number.isFinite(w) ? w : 7 * 60;
  const total = from < fb.bedM ? mergedFree(busyOf(d, from, now), from, fb.bedM).freeMins : 0;
  return { left: fb.freeMinsLeft, total, wake: from, bed: fb.bedM };
}
// Where you really were on duty that day: the Duty timer's stretches (joined across gaps under
// 5 min); the one running now goes to now. [start, end, live] in minutes of the day.
export function dutyPresence(d, M = nowMin()) {
  const L = (S.blocks || []).filter(b => b.c === 'duty' && dayOf(b.a) === d).map(b => {
    const a = minOfDay(b.a), e = b.b == null ? (d === today() ? M : a) : minOfDay(b.b) + (dayOf(b.b) > d ? 1440 : 0);
    return [a, Math.max(a, e), b.b == null ? 1 : 0];
  }).sort((p, q) => p[0] - q[0]), out = [];
  for (const x of L) { const l = out[out.length - 1]; if (l && x[0] - l[1] < 5) { l[1] = Math.max(l[1], x[1]); l[2] = l[2] || x[2]; } else out.push([...x]); }
  return out;
}
// Your day in numbers, on the waking-day rule (wake after the main sleep to the planned sleep):
// so far (wake to now) split into groups that add up to the time awake, and the rest (now to
// sleep) as the planned things, each with its own minutes, and the free time left, adding up to
// the time till sleep. Each minute counts once (study, then duty, gym, routines and tasks, other).
// No names of private things: their minutes count as "other".
export const DN_LABEL = { nap: 'Nap', study: 'Study', duty: 'Duty', gym: 'Gym & exercise', routine: 'Routines & tasks', other: 'Other logged', unlogged: 'Unlogged', free: 'Free', task: 'Planned' };
const toMinHM = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
// What's planned that runs past Lights out (Flow builds it: routines, tasks, Focus sets, PG27 blocks).
// Set by flow.js so this file needn't import the Flow view.
let lateFn = null;
export const setLateFn = fn => { lateFn = fn; };
export function dayNumbers(d = today(), now = Date.now()) {
  const t = today(), isT = d === t, w0 = wakeOfDay(d), wake = Number.isFinite(w0) ? Math.round(w0) : 7 * 60;
  const bed = Math.max(wake + 60, Math.round(bedInfo(d).bed)), M = isT ? Math.min(bed, Math.max(wake, slot(nowMin()))) : d < t ? bed : wake;
  const len = bed - wake, cat = new Array(len).fill(null);
  const vw0 = active('habits').filter(x => x.vault).flatMap(x => [x.name, x.alias]).filter(x => x && x.length >= 3).map(x => x.toLowerCase()), isPrivName = n => !!n && vw0.some(x => String(n).toLowerCase().includes(x));
  const paint = (a, b, k, upto = M) => { let n = 0; for (let i = Math.max(wake, Math.round(a)); i < Math.min(upto, Math.round(b)); i++) if (!cat[i - wake]) { cat[i - wake] = k; n++; } return n; };
  // So far: what really ran.
  const all = actualSpans(d, now) || [], sp = all.filter(x => x.kind !== 'sleep' && x.kind !== 'cal');
  // Sleep after getting up (an afternoon nap) is its own group, not unlogged time awake.
  for (const x of all) if (x.kind === 'sleep') paint(x.a, x.b, 'nap');
  const pres = dutyPresence(d, slot(nowMin()));
  const blk = (S.blocks || []).filter(b => b.b == null ? isT : true).filter(b => dayOf(b.a) === d);
  for (const x of sp) if (x.cat === 'study' || x.kind === 'pg_study' || x.kind === 'pg_live') paint(x.a, x.b, 'study');
  if (pres.length) for (const [a, b] of pres) paint(a, b, 'duty'); else for (const x of sp) if (x.kind === 'duty' || x.cat === 'duty') paint(x.a, x.b, 'duty');
  for (const x of sp) if (x.kind !== 'block' && x.kind !== 'duty' && !String(x.kind).startsWith('pg_')) paint(x.a, x.b, 'gym'); // Watch workouts, motion
  for (const x of sp) if (x.kind === 'block' && /gym|walk|run|sport|workout|exercise|yoga/i.test(x.cat)) paint(x.a, x.b, 'gym');
  for (const b of blk) if (b.task && b.c !== 'sleep') { const a = minIn(d, b.a), e = minIn(d, b.b ?? now); paint(a, e, 'routine'); }
  for (const x of sp) if (x.kind === 'block' && x.cat === 'routine') paint(x.a, x.b, 'routine');
  // Other logged groups, each by its short name (the alias: never a private habit's own name).
  const oN = new Map(), nameOf = c => { const m = moment(c); return !m || m.vault || isPrivName(m.name) || isPrivName(m.alias) ? 'Other' : String(m.alias || m.name).slice(0, 30); };
  for (const x of sp) if (x.kind === 'block' && x.cat !== 'screen') { const n = paint(x.a, x.b, 'other'); if (n) { const k = nameOf(x.cat); oN.set(k, (oN.get(k) || 0) + n); } }
  const past = { total: M - wake, g: { nap: 0, duty: 0, study: 0, gym: 0, routine: 0, other: 0, unlogged: 0 }, other: [...oN].map(([n, m]) => ({ n, m })).sort((p, q) => q.m - p.m) };
  for (let i = 0; i < M - wake; i++) { const k = cat[i] || 'unlogged'; past.g[k]++; if (!cat[i]) cat[i] = 'unlogged'; }
  // The rest: what's planned, in the order it comes; the minutes nothing else has are free.
  const items = [], c = peekDay(d)?.c || {}, vw = active('habits').filter(x => x.vault).flatMap(x => [x.name, x.alias]).filter(x => x && x.length >= 3).map(x => x.toLowerCase());
  const priv = n => vw.some(x => String(n).toLowerCase().includes(x));
  const plan = (n, k, a, b) => { const m = paint(a, b, k === 'task' ? 'task' : k, bed); if (m > 0) items.push({ n, k, a: Math.max(M, Math.round(a)), b: Math.min(bed, Math.round(b)), m }); };
  if (M < bed) {
    const live = pres.length && pres[pres.length - 1][2];
    if (!pres.length || live) for (const [a, b] of segsOf(d)) if (b > M) plan('Duty', 'duty', Math.max(a, M), b);
    for (const b of pgFlow(d)) { const a = toMinHM(b.from); if (a == null || !(+b.m > 0)) continue; const A = slot(a), e = A + +b.m - Math.min(+b.got || 0, +b.m); if (e > M) plan(`Study: ${String(b.t || 'block').slice(0, 40)}`, 'study', Math.max(A, M), A + +b.m); }
    const T = tasksOn(d).filter(x => x.kind !== 'floor' && x.kind !== 'rep' && x.kind !== 'pg' && x.at && !c[x.key] && !c[`x:${x.key}`] && !c[`ib:${x.key}`])
      .map(x => { const at = /^\d{1,2}:\d{2}$/.test(c[`l:${x.key}`] || '') ? c[`l:${x.key}`] : x.at, a = toMinHM(at); return a == null ? null : { x, a: slot(a), e: slot(a) + Math.max(5, Math.round(+x.est || 30)) }; })
      .filter(Boolean).sort((p, q) => p.a - q.a);
    for (const { x, a, e } of T) if (e > M) plan(timerOf(x.it)?.vault || priv(x.name) ? 'Other plans' : String(x.name).slice(0, 40), 'task', Math.max(a, M), e);
  }
  const rest = { total: bed - M, items: items.sort((p, q) => p.a - q.a), free: 0 };
  for (let i = M - wake; i < len; i++) if (!cat[i]) { cat[i] = 'free'; rest.free++; }
  // Study check: today's target (PG27's own goal when it sent one), done, left, and what fits.
  const W = isT ? studyWeek(d) : null, ahead = items.filter(x => x.k === 'study').reduce((s2, x) => s2 + x.m, 0);
  const study = W ? (() => { const left = Math.max(0, W.dayGoal - W.dayDone), fits = Math.min(left, ahead + rest.free); return { target: W.dayGoal, done: W.dayDone, left, ahead, fits, short: left - fits, src: W.daySrc }; })() : null;
  // The bar: runs of one kind from wake to sleep.
  const segs = []; for (let i = 0; i < len;) { let j = i; while (j < len && cat[j] === cat[i]) j++; segs.push([wake + i, wake + j, cat[i]]); i = j; }
  let late = []; if (lateFn && d >= t) try { late = lateFn(d) || []; } catch (e) { console.warn(e); }
  late = late.map(x => ({ ...x, n: priv(x.n) ? 'Other plans' : x.n }));
  return { d, wake, now: M, bed, past, rest, study, segs, late };
}
// For PG27's "Your day": yesterday and today, as DayPulse's Flow sees them: duty presence and free time.
export function dayOut(now = Date.now()) {
  const out = {};
  for (const d of [addDays(today(), -1), today()]) {
    const duty = dutyPresence(d), f = freeDay(d, now);
    let nums = null; try { nums = dayNumbers(d, now); } catch (e) { console.warn(e); }
    out[d] = { bed: Math.round(bedInfo(d).bed), duty, free: { left: d === today() ? f.left : 0, total: f.total, wake: f.wake, bed: f.bed }, nums, at: now };
  }
  return out;
}

/* ---------- the pillars ---------- */
const settingN = (k, def) => { const v = +S.settings[k]; return Number.isFinite(v) && v > 0 ? v : def; };
export const targets = () => ({
  studyWeek: Math.round(studyWeek().goal / 6) / 10, proteinGoal: settingN('proteinGoal', 140), kcalGoal: kcalGoal() || 0, waterGoal: settingN('waterGoal', 3000),
  gymGoal: settingN('gymGoal', 4), muscleSetGoal: settingN('muscleSetGoal', 10), gymMins: settingN('gymMins', 60),
  sleepGoal: settingN('sleepGoal', 7.5), caffHours: settingN('caffHours', 8), windDownMins: settingN('windDownMins', 45),
});
const mealSlots = (d, mode) => (S.settings.plans?.food || []).filter(r => r?.macros && (r.mode || 'all') === 'all' || r?.macros && (r.mode === mode));

export function pillarMath(p, d = today(), now = Date.now()) {
  const fb = freeBudget(d, now), T = targets(), mode = dayMode(d);
  if (p === 'study') {
    const sw = studyWeek(d), today0 = sw.days.find(x => x.d === d)?.m ?? studyMins(d) ?? 0;
    const remWeek = Math.max(0, R(sw.goal - sw.done)), daysLeft = 7 - ((parseD(d).getDay() + 6) % 7);
    const rate = Math.ceil(remWeek / daysLeft), requiredToday = Math.ceil(Math.max(0, sw.goal - (sw.done - today0)) / daysLeft);
    const todayRem = Math.max(0, requiredToday - R(today0)), fits = todayRem <= fb.freeMinsLeft;
    const pg = pgToday(d)?.items || [];
    return { p, mode, fb, goal: sw.goal, done: R(sw.done), pace: R(sw.pace), remWeek, daysLeft, rate, studyToday: R(today0), requiredToday, todayRem, fits,
      short: fits ? 0 : todayRem - fb.freeMinsLeft, feas: fits ? 'Fits' : `Short by ${fmtMins(todayRem - fb.freeMinsLeft)} before bed`, pgOpen: pg.filter(x => !x.done).length };
  }
  if (p === 'food') {
    const g = macroGoals(), pr = R(protein(d)), kc = R(kcal(d)), cb = carbs(d), ft = fat(d), wt = R(water(d));
    const slots = mealSlots(d, mode), c = peekDay(d)?.c || {};
    const open = slots.filter(r => !c[`pb:${r.id}`]);
    const remMeals = open.length || Math.max(1, Math.ceil(fb.hoursToBed / 4));
    const remP = Math.max(0, T.proteinGoal - pr), remK = T.kcalGoal ? Math.max(0, T.kcalGoal - kc) : 0, remW = Math.max(0, T.waterGoal - wt);
    const sum = k => slots.reduce((a, r) => a + (+r.macros?.[k] || 0), 0);
    const plannedP = sum('p'), plannedK = sum('kcal');
    return { p, mode, fb, pr, kc, cb, ft, wt, goals: g, proteinGoal: T.proteinGoal, kcalGoal: T.kcalGoal, waterGoal: T.waterGoal, remMeals, mealsOpen: open.length,
      perMealP: R(remP / remMeals), perMealK: R(remK / remMeals), waterPerHour: R(remW / Math.max(1, fb.hoursToBed)), remP, remK, remW,
      audit: { n: slots.length, p: R(plannedP), kcal: R(plannedK), cb: R(sum('cb')), ft: R(sum('ft')), water: R(sum('water')), dP: R(plannedP - T.proteinGoal), dK: T.kcalGoal ? R(plannedK - T.kcalGoal) : null } };
  }
  if (p === 'gym') {
    const s7 = sessions7(d), sets = weekSets(d), np = nextPlan(d), per = T.muscleSetGoal;
    const items = np?.[2] || [];
    let cue = null;
    for (const x of items) { const n = nextSet(x, d), e = exOf(x); if (!e) continue; const c = { name: e.name || x, kg: n.kg, reps: n.reps, up: !!n.up, why: n.why }; if (!cue || (c.up && !cue.up)) cue = c; if (c.up) break; }
    return { p, mode, fb, s7, goal: T.gymGoal, left: Math.max(0, T.gymGoal - s7), sets: MUSCLES.map(m => ({ m, n: sets[m] || 0, under: (sets[m] || 0) < per })), per,
      planName: np?.[1] || null, cue, gymMins: T.gymMins, fits: fb.largestGapMins >= T.gymMins, setsToday: gymOn(d).reduce((a, x) => a + (x.s || []).length, 0) };
  }
  if (p === 'duty') {
    const sl = sleepHours(d), goal = T.sleepGoal, bi = bedInfo(d), bedMs = dayStart(d) + bi.bed * 6e4;
    const wk = wakeFor(addDays(d, 1)), wakeMs = wk != null ? dayStart(addDays(d, 1)) + wk * 6e4 : null;
    let debt = 0, nights = 0;
    for (let i = 0; i < 7; i++) { const s = sleepHours(addDays(d, -i)); if (s?.h > 0) { nights++; debt += Math.max(0, goal - s.h); } }
    const cut = bedMs - T.caffHours * 36e5, wind = bedMs - T.windDownMins * 6e4;
    const ago = Math.round((now - cut) / 6e4), left = Math.round((cut - now) / 6e4);
    return { p, mode, fb, last: sl ? sl.h : null, goal, debt: Math.round(debt * 10) / 10, nights, bedMs, wakeMs, projected: wakeMs ? Math.round((wakeMs - bedMs) / 36e5 * 10) / 10 : null,
      caffMs: cut, caff: left > 0 ? `Open · ${fmtMins(left)} left` : `Cutoff passed ${fmtMins(ago)} ago`, caffOpen: left > 0, windMs: wind, windMins: Math.round((wind - now) / 6e4),
      vitals: hrvRhr(d), shutdown: shutdownStats(7) };
  }
  // life
  const dp = dayParts(d), F = floorOn(d), fDone = F.filter(f => floorDone(d, f)).length, H = active('habits').filter(hb => !hb.vault);
  let tight = null;
  for (const hb of H) { if (hb.cap == null || !Number.isFinite(+hb.cap)) continue; const left = +hb.cap - sumOn(d, hb.id); if (!tight || left < tight.left) tight = { id: hb.id, hb, left, used: sumOn(d, hb.id), cap: +hb.cap }; }
  const rw = riskWindow(), win = rw?.from != null ? { w: rw, mins: minsToWindow(rw, new Date(now)) } : null;
  return { p, mode, fb, bat: dp.pct, floorLeft: F.length - fDone, floorN: F.length, floorDone: fDone, tight, risk: win, shutdown: shutdownStats(7) };
}

/* ---------- rules ---------- */
export const plansOf = p => (Array.isArray(S.settings.plans?.[p]) ? S.settings.plans[p] : []);

function metricValue(key, d, now) {
  switch (key) {
    case 'study_today': return pillarMath('study', d, now).studyToday;
    case 'study_week': return pillarMath('study', d, now).done;
    case 'protein': return R(protein(d));
    case 'kcal': return R(kcal(d));
    case 'water': return R(water(d));
    case 'gym_sets': return gymOn(d).reduce((a, x) => a + (x.s || []).length, 0);
    case 'gym_sessions': return sessions7(d);
    case 'sleep_h': return sleepHours(d)?.h ?? null;
    case 'floor': return floorOn(d).filter(f => floorDone(d, f)).length;
    case 'bat': return dayParts(d).pct;
    default: return key?.startsWith('habit:') ? sumOn(d, key.slice(6)) : null;
  }
}
export const metricUnit = k => k?.startsWith('habit:') ? '' : METRICS[k]?.[1] || '';

function condOn(cond, d, now) {
  switch (cond) {
    case 'behind_study': { const sw = studyWeek(d); return sw.done < sw.pace; }
    case 'low_sleep': { const s = sleepHours(d); return !!s && s.h < targets().sleepGoal; }
    case 'protein_gap': return targets().proteinGoal - protein(d) > 10;
    case 'gym_day': return !gymOn(d).length && sessions7(d) < targets().gymGoal;
    case 'risk_soon': { const w = riskWindow(); return w?.from != null && minsToWindow(w, new Date(now)) <= 60; }
    default: return true;
  }
}

/** Where the rule lands today, in ms (null when it has no time). `fb` is freeBudget(d, now). */
function resolve(rule, d, fb, now) {
  const d0 = dayStart(d), off = (+rule.off || 0) * 6e4, an = rule.anchor || 'any';
  if (an === 'fixed') { const m = hhmm(rule.at); return m == null ? null : d0 + slot(m) * 6e4; }
  if (an === 'wake') { const w = wakeOfDay(d); return w == null ? null : d0 + w * 6e4 + off; }
  if (an === 'bed') return fb.bedMs + off;
  if (an === 'duty_start' || an === 'duty_end') {
    const s = segsOf(d); if (!s.length) return null;
    return d0 + (an === 'duty_start' ? Math.min(...s.map(x => x[0])) : Math.max(...s.map(x => x[1]))) * 6e4 + off;
  }
  if (an === 'free') {
    const need = Math.max(5, +rule.dur || 15), w = fb.freeWindows.find(x => x.mins >= need && x.me > now);
    return w ? Math.max(w.ms, now) : null;
  }
  return null;
}

export function evalRule(rule, p, d = today(), now = Date.now()) {
  const mode = dayMode(d), fb = freeBudget(d, now);
  const modeOk = !rule.mode || rule.mode === 'all' || rule.mode === mode;
  const act = modeOk && condOn(rule.cond || 'always', d, now);
  const manual = !!peekDay(d)?.c?.[`pb:${rule.id}`];
  const resolvedMs = act ? resolve(rule, d, fb, now) : null;
  const out = { active: act, resolvedMs, status: 'inactive', badge: '', progress: null, checked: manual, fb };
  if (!act) return out;
  const dur = +rule.dur || 0;
  let metric = null;
  if (rule.metric && rule.metric !== 'none' && Number.isFinite(+rule.target) && +rule.target > 0) {
    const v = metricValue(rule.metric, d, now), tg = +rule.target, up = (rule.op || '>=') !== '<=', u = metricUnit(rule.metric);
    if (v != null) {
      const vv = Math.round(v * 10) / 10;
      metric = { v: vv, tg, up, u };
      out.progress = clamp01(vv / tg);
      const met = up ? vv >= tg : vv <= tg;
      out.checked = up ? met : manual && met;
      if (up && met) { out.status = 'done'; out.badge = `✓ ${vv}/${tg}${u}`; return out; }
      if (!up && vv > tg) { out.status = 'over'; out.badge = `Over by ${Math.round((vv - tg) * 10) / 10}${u}`; return out; }
      if (!up) { out.status = 'ready'; out.badge = `${vv}/${tg}${u} · ${Math.round((tg - vv) * 10) / 10}${u} left`; }
      else out.badge = `Needs ${Math.round((tg - vv) * 10) / 10}${u}`;
    }
  }
  if (manual && !metric) { out.status = 'done'; out.badge = '✓ Done'; out.checked = true; return out; }
  const ms = resolvedMs;
  if (ms != null) {
    const end = ms + dur * 6e4, mins = Math.round((ms - now) / 6e4);
    if (now >= ms && (dur ? now < end : now < ms + 15 * 6e4)) { out.status = 'live'; out.badge = 'LIVE NOW'; return out; }
    if (mins > 0) {
      const fits = rule.anchor === 'free' || !dur ? '' : fb.largestGapMins >= dur ? ' · fits' : '';
      out.status = mins <= 60 ? 'soon' : 'ready';
      out.badge = `In ${fmtMins(mins)}${rule.anchor === 'free' ? ' · fits' : fits}`;
      if (metric && out.status === 'ready') out.badge = `${out.badge} · ${metric.up ? `Needs ${Math.round((metric.tg - metric.v) * 10) / 10}${metric.u}` : ''}`.replace(/ · $/, '');
      return out;
    }
    out.status = 'behind'; out.badge = `Behind ${fmtMins(-mins - (dur ? dur : 15))}`; if (-mins - (dur || 15) <= 0) { out.status = 'live'; out.badge = 'LIVE NOW'; }
    return out;
  }
  if (rule.anchor === 'free') { out.status = 'over'; out.badge = 'No free slot left'; return out; }
  if (rule.macros && !metric) { const m = rule.macros; out.status = 'ready'; out.badge = [m.p ? `${m.p}g P` : '', m.kcal ? `${m.kcal} kcal` : ''].filter(Boolean).join(' · ') || 'Ready'; return out; }
  if (!metric) out.status = 'ready';
  return out;
}

/** Rules split into today's active ones (timed first, then by your order) and the rest. */
export function planFor(p, d = today(), now = Date.now()) {
  const L = plansOf(p).filter(x => x && x.id).map((rule, i) => ({ rule, i, ev: evalRule(rule, p, d, now) }));
  const act = L.filter(x => x.ev.active).sort((a, b) => (a.ev.resolvedMs ?? Infinity) - (b.ev.resolvedMs ?? Infinity) || a.i - b.i);
  return { active: act, inactive: L.filter(x => !x.ev.active), total: L.length };
}

/** One-tap starting points, all editable. */
export const STARTERS = {
  study: [
    { t: 'Morning revision block', sub: 'Due revisions first, then new material.', anchor: 'wake', off: 60, dur: 60 },
    { t: 'Deep-focus block', sub: 'Phone away. Two 50/10 sprints.', anchor: 'free', dur: 100, cond: 'behind_study' },
    { t: 'Q-bank set of 40', sub: 'Review every wrong answer.', anchor: 'free', dur: 45 },
    { t: 'Study target for today', metric: 'study_today', target: 180, op: '>=' },
  ],
  food: [
    { t: 'Breakfast', sub: 'Eggs or curd and fruit.', anchor: 'wake', off: 45, dur: 20, macros: { p: 30, kcal: 450, cb: 45, ft: 15, water: 300 } },
    { t: 'Lunch', sub: 'Dal or chicken, rice, salad.', anchor: 'fixed', at: '13:30', dur: 30, macros: { p: 40, kcal: 650, cb: 80, ft: 18, water: 300 } },
    { t: 'Post-gym shake', sub: 'Within an hour of training.', cond: 'gym_day', macros: { p: 30, kcal: 250, cb: 20, ft: 4, water: 400 } },
    { t: 'Dinner', sub: 'Protein first, light carbs.', anchor: 'bed', off: -180, dur: 30, macros: { p: 40, kcal: 600, cb: 60, ft: 20, water: 300 } },
  ],
  gym: [
    { t: 'Warm-up', sub: '5 min easy cardio, then two light ramp-up sets.', dur: 10 },
    { t: 'Main lifts: add weight or a rep', sub: 'Double progression: top of the range on every set, then add weight.', dur: 45 },
    { t: 'Sets today', metric: 'gym_sets', target: 15, op: '>=', cond: 'gym_day' },
    { t: 'Sessions this week', metric: 'gym_sessions', target: 4, op: '>=' },
  ],
  duty: [
    { t: 'Wind down', sub: 'Phone on the charger, lights low.', anchor: 'bed', off: -45, dur: 30 },
    { t: 'Caffeine cutoff', sub: 'No tea or coffee after this.', anchor: 'bed', off: -480 },
    { t: 'Post-call: sleep first', sub: 'Dark room, 4 to 6 hours, then a walk. No study until after.', mode: 'postcall', anchor: 'duty_end', off: 60, dur: 240 },
    { t: 'Sleep last night', metric: 'sleep_h', target: 7, op: '>=' },
  ],
  life: [
    { t: 'The Floor', sub: 'Water, brush, shower, outside: the basics first.', metric: 'floor', target: 4, op: '>=' },
    { t: 'Plan tomorrow', sub: 'Three things, written down.', anchor: 'bed', off: -60, dur: 10 },
    { t: 'Urge plan', sub: 'Walk, water, then decide.', cond: 'risk_soon' },
    { t: 'Bat score', metric: 'bat', target: 70, op: '>=' },
  ],
};
