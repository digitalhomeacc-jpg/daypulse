// PG 2027, read only. The same day ledger PG27 draws (neetpg-2027/js/views/duty.js): Apple Watch
// sleep segments, hospital duty shifts, and study (first watches + focus sessions), worked out
// per day and cached here, so DayPulse never asks you to log those hours twice.
import { S, WRAP, iso, addDays, today, dayOf, dayStart, minOfDay, hooks, dayHooks, touch } from './core.js';
import { PG27_PATH } from './config.js';
import { num, sleepDays } from './hparse.js';

const CACHE = 'daypulse.pg27', RT = 'daypulse.rt';
export const PGV = 7; // cache shape; an older cache is rebuilt from PG27 on the next sync
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let C = read(CACHE);
const store = () => { try { localStorage.setItem(CACHE, JSON.stringify(C)); } catch { /* ignore */ } };
export const pgCache = () => C;
export const pgDay = d => C?.days?.[d] || null;

/* ---------- video runtimes (from PG27's own data files, same origin) ---------- */
async function runtimes() {
  const r = read(RT);
  if (r?.at && Date.now() - r.at < 7 * 864e5 && Object.keys(r.m || {}).length) return r.m;
  const m = {};
  for (const f of ['js/data-wor.js', 'js/data-btr.js']) {
    try {
      const res = await fetch(PG27_PATH + f, { cache: 'force-cache' });
      if (!res.ok) continue;
      const txt = await res.text();
      for (const x of txt.matchAll(/"id":"([^"]+)","[^{}]*?"mins":([\d.]+)/g)) m[x[1]] = +x[2];
    } catch { /* PG27 not reachable from here: estimates below */ }
  }
  if (Object.keys(m).length) try { localStorage.setItem(RT, JSON.stringify({ at: Date.now(), m })); } catch { /* ignore */ }
  return Object.keys(m).length ? m : (r?.m || {});
}

/* ---------- PG27's rules, copied ---------- */
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const shiftMins = x => { let n = hhmm(x.to) - hhmm(x.from); if (n <= 0) n += 1440; return n; };
const shiftsOf = x => Array.isArray(x) ? x : x && typeof x === 'object' ? [x] : [];
// The hours you gave in PG27 for a day you were on duty (in for part of the shift), as a shift.
const hoursOf = am => am?.s === 'in' && /^\d\d:\d\d$/.test(am.from || '') && /^\d\d:\d\d$/.test(am.to || '') ? { from: am.from, to: am.to } : null;
function dutyOn(duty, d, attend = {}) {
  const raw = []; let untimed = 0;
  // Yesterday's night shift runs into today only if you went: missed or on leave, nothing spills
  // over; on duty for part of it, the hours you gave decide where it ends.
  const yd = addDays(d, -1), ya = attend?.[yd], x = duty?.[d], y = ya?.s === 'missed' || ya?.s === 'leave' ? null : hoursOf(ya) || duty?.[yd];
  if (typeof x === 'number') untimed = x * 60;
  let over = 0; // how far past midnight the day's own shift runs (a night shift)
  for (const z of shiftsOf(x)) { const a = hhmm(z.from), e = a + shiftMins(z); raw.push([a, Math.min(1440, e)]); if (e > 1440) over = Math.max(over, e - 1440); }
  for (const z of shiftsOf(y)) { const end = hhmm(z.from) + shiftMins(z) - 1440; if (end > 0) raw.push([0, end]); }
  raw.sort((a, b) => a[0] - b[0]);
  const segs = [];
  for (const r of raw) { const l = segs[segs.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else segs.push([...r]); }
  return { segs, untimed, over, mins: untimed + segs.reduce((a, [p, q]) => a + q - p, 0) };
}
// Study: each logged first watch / focus session ends at its saved time and lasts its real
// minutes (or runtime ÷ your speed when it wasn't timed).
function studyByDay(st, rt, from) {
  const speed = +st.settings?.speed || 1.5, out = {};
  const add = (d, m, t) => {
    if (d < from) return;
    const o = out[d] || (out[d] = { blocks: [], total: 0 });
    o.total += m;
    // Painted where it really ran, split at midnight (a session that began before midnight, or one
    // that ended after it on a night shift, shows on both days; its minutes count on its own day).
    const e = t ? new Date(t).getTime() : NaN; if (!(e > 0) || !(m > 0)) return;
    const s0 = e - m * 6e4, ed = iso(new Date(e));
    if (ed !== d && ed !== addDays(d, 1)) return;
    for (let dd = iso(new Date(s0)); dd <= ed; dd = addDays(dd, 1)) {
      if (dd < from) continue;
      const d0 = dayStart(dd), a = Math.max(0, Math.round((s0 - d0) / 6e4)), b = Math.min(1440, Math.round((e - d0) / 6e4));
      if (b > a) (out[dd] || (out[dd] = { blocks: [], total: 0 })).blocks.push([a, b]);
    }
  };
  const btr = Object.fromEntries((st.btrVideos || []).filter(v => v?.id).map(v => [v.id, +v.mins || +v.sheetMins || 0]));
  for (const [vid, p] of Object.entries(st.progress || {})) {
    const x = p?.fr; if (!x?.d) continue;
    const mins = +st.runtimes?.[vid] || btr[vid] || rt[vid] || 25;
    add(x.d, x.m != null ? +x.m : mins / speed, x.t);
  }
  for (const x of st.sessions || []) if (x?.d) add(x.d, +x.m || 0, x.t);
  return out;
}
function build(st, rt) {
  const from = addDays(today(), -60), to = addDays(today(), 7), days = {};
  const study = studyByDay(st, rt, from);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const hl = st.health?.[d] || {}, du = dutyOn(st.duty, d, st.attend), sy = study[d], am = st.attend?.[d], att = am?.s || null;
    if (!du.mins && !sy && !att && hl.sleep == null && !hl.slp && hl.hrv == null) continue;
    const shift = du.segs.length || du.untimed ? { segs: du.segs, untimed: du.untimed, mins: du.mins, over: du.over } : null;
    // On duty for part of the shift: the hours you gave in PG27 replace the planned ones.
    const hx = att === 'in' && /^\d\d:\d\d$/.test(am.from || '') && /^\d\d:\d\d$/.test(am.to || '') ? (() => { const a = hhmm(am.from), len = ((hhmm(am.to) - a + 1440) % 1440) || 1440, b = Math.min(1440, a + len); return { segs: [[a, b]], untimed: 0, mins: b - a, over: Math.max(0, a + len - 1440), from: am.from, to: am.to }; })() : null;
    days[d] = {
      // src 'health' = the Watch via PG27's Health Shortcut (hat: when that delivery came); else a check-in.
      slp: hl.slp || null, sleep: hl.sleep ?? null, src: hl.src || null, hat: hl.hat || null, bed: hl.bed ?? null, wake: hl.wake ?? null, parts: hl.parts ?? null, hrv: hl.hrv ?? null, rhr: hl.rhr ?? null, steps: hl.steps ?? null, energy: hl.energy ?? null,
      // Your answer in PG27: a shift you missed or took leave for stays planned, not painted.
      duty: att === 'missed' || att === 'leave' ? null : hx || shift, planned: shift, att, why: att === 'missed' ? am.why || null : null,
      study: sy ? { blocks: sy.blocks, total: Math.round(sy.total) } : null,
    };
  }
  return days;
}
export async function ingestPg27State(st, stamp, src = 'cloud') {
  // The cloud row is older than PG27's own copy taken in already (its save hasn't reached the cloud yet).
  const ta = s => Date.parse(s?.digest?.at || s?.at || '') || 0;
  if (src === 'cloud' && C?.v === PGV && ta(st) && ta(st) < ta({ digest: C?.today })) return false;
  const rt = await runtimes();
  C = { ...(C || {}), v: PGV, at: Date.now(), stamp, src, days: build(st, rt), live: liveOf(st), away: awayOf(st), today: st.digest?.d ? st.digest : C?.today || null };
  store();
  clearDoneMutes();
}
// A muted item PG27 now reports done: its mute has done its job. Run on new PG27 data, not on reads.
function clearDoneMutes() {
  const M = S.settings?.pgMuted; if (!M || !Object.keys(M).length) return;
  const T = C?.today, all = [...(T?.items || []), ...Object.values(T?.byDay || {}).flatMap(b => b?.items || [])];
  for (const x of all) if (x?.k && x.done && M[x.k]) unmutePg(x.k);
}
// Duty balance from PG27 (matches PG27 v109): allowed leaves (before + since tracking began)
// count as present up to the leave limit; leaves past the limit and any unapproved missed days
// (before + since) extend the internship day-for-day.
function awayOf(st) {
  const g = st.settings || {}, t = today();
  const from = [g.attendFrom, g.internStart].filter(Boolean).sort().pop() || '';
  const lv = g.leaveLimit, limit = lv === 0 || lv === '0' ? 0 : Math.max(0, +lv || 15);
  const leave0 = Math.max(0, Math.round(+g.leave0 || 0)), missed0 = Math.max(0, Math.round(+g.missed0 || 0));
  const hasDuty = !st.duty || !Object.keys(st.duty).length
    ? () => true
    : d => { const x = st.duty[d]; return typeof x === 'number' ? x > 0 : shiftsOf(x).length > 0; };
  let postLeave = 0, postMissed = 0;
  for (const [d, x] of Object.entries(st.attend || {})) {
    if (d < from || d > t || !hasDuty(d)) continue;
    if (x?.s === 'leave') postLeave++;
    else if (x?.s === 'missed') postMissed++;
  }
  const leaves = leave0 + postLeave, missed = missed0 + postMissed;
  const left = Math.max(0, limit - leaves), leaveOver = Math.max(0, leaves - limit), over = missed + leaveOver;
  let end0 = g.internEnd || null; if (!end0 && g.internStart) { const [y, m, d] = g.internStart.split('-'); end0 = addDays(`${+y + 1}-${m}-${d}`, -1); }
  return { leaves, missed, n: leaves + missed, limit, left, leaveOver, over, before: leave0 + missed0, leave0, missed0, postLeave, postMissed, start: g.internStart || null, end0, end: end0 ? addDays(end0, over) : null, finishBy: g.finishBy || null };
}
// Your internship's balance, from PG27: allowed leaves against the limit, missed days, and the
// projected last day of internship.
export function internBalance() {
  const a = C?.away; if (!a) return null;
  if (a.leaves != null) return a;
  const leaves = a.n || 0, limit = a.limit ?? 15, left = Math.max(0, limit - leaves);
  return { ...a, leaves, missed: 0, left, leaveOver: a.over || 0, leave0: a.before || 0, missed0: 0, postLeave: Math.max(0, leaves - (a.before || 0)), postMissed: 0 };
}
// Were you on duty that day: your answer in PG27 (on duty, with the hours if it was part of the
// shift; on leave; missed), or null while it's unanswered.
// Minutes on DayPulse's Duty timer that day (arrivals at the hospital start it by themselves).
export function dutyTimerMins(d) {
  const a0 = dayStart(d), a1 = dayStart(addDays(d, 1)), now = Date.now();
  return Math.round(S.blocks.filter(b => b.c === 'duty').reduce((m, b) => m + Math.max(0, Math.min(b.b ?? now, a1) - Math.max(b.a, a0)), 0) / 6e4);
}
// Your answer in PG27; with none, an hour or more on the Duty timer counts as on duty (src 'timer'),
// so a day the phone saw you at the hospital isn't scored as missing an answer.
export function dutyAttend(d) {
  const p = pgDay(d);
  if (!p?.att) { const m = dutyTimerMins(d); return m >= 60 ? { s: 'in', why: null, src: 'timer', part: { a: null, b: null, mins: m } } : null; }
  return { s: p.att, why: p.why || null, part: p.att === 'in' && p.duty?.from ? { a: p.duty.segs[0][0], b: p.duty.segs[0][1], mins: p.duty.mins } : null };
}
// A day you said you were in (PG27): those hours are duty, timer or not, so phone time in them
// isn't drift. The shift as PG27 has it (where you were), else as planned.
hooks.good.push(d => {
  const p = pgDay(d); if (p?.att !== 'in') return [];
  const segs = p.duty?.segs?.length ? p.duty.segs : p.planned?.segs || [], d0 = dayStart(d);
  return segs.map(([a, b]) => [d0 + a * 6e4, d0 + b * 6e4]);
});
// PG27's list for day d (revisions due, lectures planned, study blocks, mistakes), as PG27 last
// saved it: { d, items: [{ k, t, s, m, kind, at?, done?, got? }] }.
// PG27 keeps a list per calendar day (byDay: today and yesterday), so after midnight the day you're
// still living in keeps its own items while PG27 already plans tomorrow. byDay[d] over the shared
// parts (tests, the week's questions, flow); an older PG27 sends only today's.
// "Hide until done in PG27": S.settings.pgMuted[pk] = { n: name, at }. A muted item is left out of every
// list here (Today, Flow, Bat, widgets, alarms); the mute clears itself once PG27 reports it done.
export const isPgMuted = k => !!(k && S.settings?.pgMuted?.[k]);
export const mutedPg = () => Object.entries(S.settings?.pgMuted || {}).map(([k, v]) => ({ k, n: v?.n || k, at: v?.at || 0 }));
export function mutePg(pk, it) {
  if (!pk) return;
  S.settings.pgMuted = { ...(S.settings.pgMuted || {}), [pk]: { n: String(it?.t || it?.name || pk).slice(0, 80), at: Date.now() } };
  touch('settings');
}
export function unmutePg(pk) {
  if (!S.settings?.pgMuted?.[pk]) return;
  const m = { ...S.settings.pgMuted }; delete m[pk]; S.settings.pgMuted = m; touch('settings');
}
function unmuted(g) {
  const M = S.settings?.pgMuted; if (!g || !M || !Object.keys(M).length || !g.items) return g;
  const items = g.items.filter(x => {
    if (!x?.k || !M[x.k]) return true;
    if (x.done) return true; // PG27 says it's done: shown again (the mute itself is cleared when PG27's data comes in, never on a read)
    return false;
  });
  return items.length === g.items.length ? g : { ...g, items };
}
export const pgToday = d => { const T = C?.today, b = T?.byDay?.[d]; return unmuted(b ? { ...T, ...b } : T?.d === d ? T : null); };
// The day PG27's list is already for, when that's after d (you planned tomorrow before sleeping).
export const pgAhead = d => { const x = C?.today?.d; return x && x > d && !pgToday(d) ? x : null; };
// PG27's study blocks for d (yesterday, today or tomorrow), as its Flow has them: kind, what's in it, minutes done.
export const pgFlow = d => { const f = C?.today?.flow?.[d]; return Array.isArray(f) ? f.filter(b => /^\d\d:\d\d$/.test(b?.from || '') && +b.m > 0) : []; };
// Open PG27 right at an item: "rev:<video>:r1", "new:<video>", "blk:<id>", "mis".
export const pgUrl = k => `${PG27_PATH}${k ? `?open=${encodeURIComponent(k)}` : ''}`;
export const dutyPlanned = d => pgDay(d)?.planned || pgDay(d)?.duty || null;
// A focus session (Anki, Q-bank, PYQs, notes) or a video timer running in PG27 right now. Paused
// ones aren't live; their minutes arrive with the saved session.
const KINDS = { anki: 'Anki', qbank: 'Q-bank', pyq: 'PYQs', notes: 'Notes', other: 'Focus' };
function liveOf(st) {
  const f = st.focus, w = st.watch;
  if (f?.running && f.startedAt) return { from: f.startedAt - (+f.elapsed || 0) * 1000, label: KINDS[f.kind] || 'Focus', goal: +f.goal || null };
  if (w?.phase === 'run' && w.running && w.startedAt) return { from: w.startedAt - (+w.elapsed || 0) * 1000, label: 'Video' };
  return null;
}
// Studying in PG27 now: { from, label }. Four hours at most, in case PG27 was left running.
export function pgLive(now = Date.now()) {
  const l = C?.live; if (!l?.from || l.from > now || now - l.from > 4 * 36e5) return null;
  return l;
}
// pg27_health: the raw delivery from the Health Shortcut. HRV/RHR always; sleep segments too,
// so the map shows last night even if PG27 hasn't been opened to process it yet.
export function ingestPg27Health(data, at) {
  const t = Date.parse(data?.at || at) || Date.now();
  const hk = { hrv: num(data?.hrv, 1, 300, 'avg'), rhr: num(data?.rhr, 20, 200, 'avg'), at: t, d: dayOf(t) };
  const sl = data?.ss || data?.se ? sleepDays(data.ss, data.se, t) : null;
  // An older delivery read after a newer one never replaces it.
  if (!(C?.hk?.at > t)) C = { ...(C || {}), hk, raw: sl ? Object.fromEntries(Object.entries(sl).filter(([, x]) => x.complete || x.segs.length)) : C?.raw || null, span: sl ? sl.span : C?.span ?? null };
  keepNights(sl, t);
  store();
}
// pg27_health holds only the latest delivery, so every complete night in it is kept here: asleep
// minutes (6 pm to 6 pm, under the morning you woke, as the Health app counts), when you fell asleep
// and woke, in how many parts, and when the delivery came. A newer delivery replaces a night (the
// Watch can sync late after you wake); an older one never does. No sleep in a night = unknown, not 0h.
function keepNights(sl, at) {
  const N = { ...(C?.nights || {}) };
  for (const [d, x] of Object.entries(sl || {})) {
    if (!x.complete || !x.night || (N[d] && N[d].at > at)) continue;
    N[d] = { m: x.night, bed: x.bed, wake: x.wake, parts: x.parts, iv: x.iv, at };
  }
  const floor = addDays(dayOf(at), -180);
  for (const d of Object.keys(N)) if (d < floor) delete N[d];
  C = { ...(C || {}), nights: N };
}
// First run of this version: the last delivery is already cached, so its nights count at once.
if (C?.raw && !C.nights) { keepNights(C.raw, C.hk?.at || Date.now()); store(); }
// PG27 saves its own copy on this origin the moment you change something (pick today's topics, tick a
// lecture). When that copy is newer than what DayPulse last took in, it's read straight away: back
// from PG27 in the app, or from another tab, without waiting for PG27's save to reach the cloud.
export async function ingestNewer() {
  const raw = read('pg27.v1'), at = Date.parse(raw?.digest?.at || '') || 0;
  if (!raw || !(at > (Date.parse(C?.today?.at || '') || 0))) return false;
  const pa = read('pg27.auth'), da = read('daypulse.auth'); // only your own PG27
  if (pa?.uid && da?.uid && pa.uid !== da.uid) return false;
  await ingestPg27State(raw, C?.stamp ?? null, C?.src || 'local');
  return true;
}
// Signed out: Safari shares storage with PG27 on this origin, so read its local copy.
export async function ingestLocal() {
  const raw = read('pg27.v1');
  // Never someone else's study: when DayPulse and PG27 are both signed in, it must be the same account.
  // (DayPulse signed out uses PG27's account; PG27 signed out is this phone's own local copy.)
  const pu = read('pg27.auth')?.uid, du = read('daypulse.auth')?.uid;
  if (pu && du && pu !== du) return false;
  if (!raw || (C?.src === 'cloud' && C?.v === PGV && Date.now() - C.at < 864e5)) return false;
  await ingestPg27State(raw, null, 'local');
  return true;
}

/* ---------- what the map, health and insights read ---------- */
// Sleep segments for a calendar day: PG27's processed ones, else the raw Shortcut delivery,
// else DayPulse's own Watch import.
// The kept Watch nights that touch day d (the night ending that morning, and the one starting that
// evening) come first, joined with whatever else has segments for it.
export function sleepSegs(d) {
  const d0 = dayStart(d), d1 = dayStart(addDays(d, 1)), out = [];
  for (const w of [d, addDays(d, 1)]) for (const [a, b] of C?.nights?.[w]?.iv || []) { const x = Math.max(a, d0), y = Math.min(b, d1); if (y > x) out.push([Math.round((x - d0) / 6e4), Math.round((y - d0) / 6e4)]); }
  const rest = pgDay(d)?.slp || C?.raw?.[d]?.segs || S.health[d]?.slp || [];
  if (!out.length) return rest.length ? rest : null;
  const all = [...out, ...rest].sort((x, y) => x[0] - y[0]), m = [];
  for (const x of all) { const l = m[m.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else m.push([...x]); }
  return m;
}
// One night from the Watch: the newest delivery that covered all of it, whichever app saved it.
export function watchNight(d) {
  const n = C?.nights?.[d], p = pgDay(d), o = S.health[d];
  let ownBed = null, ownWake = null;
  if (o?.slp?.length && !(o.bed > 1e9 && o.wake > 1e9)) {
    const d0 = dayStart(d), pts = o.slp.filter(([a, b]) => b > a);
    if (pts.length) {
      ownBed = d0 + Math.min(...pts.map(x => x[0])) * 6e4;
      ownWake = d0 + Math.max(...pts.map(x => x[1])) * 6e4;
    }
  }
  const c = [
    n && { ...n, by: 'Watch' },
    p?.sleep != null && p.src === 'health' && { m: Math.round(p.sleep * 60), bed: p.bed > 1e9 ? p.bed : null, wake: p.wake > 1e9 ? p.wake : null, parts: p.parts, at: p.hat || 0, by: 'Watch via PG27' },
    o?.sleep != null && (o.src == null || o.src === 'watch') && { m: Math.round(o.sleep * 60), bed: o.bed > 1e9 ? o.bed : ownBed, wake: o.wake > 1e9 ? o.wake : ownWake, at: o.at || 0, by: 'Watch (DP Health)' },
  ].filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0));
  return c[0] || null;
}
// Hours asleep for the night you woke on day d. The Watch first; a PG27 check-in (the 5h–9h
// buttons) only when the Watch has nothing for that night. Never guessed.
export function sleepHours(d) {
  const w = watchNight(d); if (w) return { h: w.m / 60, src: w.by, bed: w.bed, wake: w.wake, parts: w.parts };
  const p = pgDay(d); if (p?.sleep != null) return { h: +p.sleep, src: 'PG27 check-in', checkin: true };
  const t = sleepTimer(d); if (t) return { h: t.m / 60, src: 'Sleep timer', bed: t.bed, wake: t.wake, timer: true };
  return null;
}
// The night on DayPulse's Sleep timer (the Sleep Control): blocks of 2h+ that ended on day d before
// 4 pm, so a free Apple ID with no Watch Shortcut still gets its nights. Naps (under 2h) don't count.
export function sleepTimer(d) {
  const d0 = dayStart(d), bs = S.blocks.filter(b => b.c === 'sleep' && b.b && b.b >= d0 && b.b < d0 + 16 * 36e5 && b.b - b.a >= 2 * 36e5 && b.b - b.a <= 16 * 36e5);
  if (!bs.length) return null;
  return { m: Math.round(bs.reduce((m, b) => m + (b.b - b.a), 0) / 6e4), bed: Math.min(...bs.map(b => b.a)), wake: Math.max(...bs.map(b => b.b)) };
}
// When the night that ended on day d started and ended (ms), from its times or its segments.
export function nightSpan(d) {
  const w = watchNight(d); if (!w) return null;
  if (w.bed > 1e9 && w.wake > 1e9) return [w.bed, w.wake];
  const d0 = dayStart(d), pts = [];
  for (const x of [addDays(d, -1), d]) { const x0 = dayStart(x); for (const [a, b] of sleepSegs(x) || []) pts.push([x0 + a * 6e4, x0 + b * 6e4]); }
  const inN = pts.filter(([a, b]) => b > d0 - 6 * 36e5 && a < d0 + 18 * 36e5);
  return inN.length ? [Math.min(...inN.map(x => x[0])), Math.max(...inN.map(x => x[1]))] : null;
}
export function hrvRhr(d) {
  const p = pgDay(d), own = S.health[d] || {}, hk = C?.hk?.d === d ? C.hk : null;
  return { hrv: own.hrv ?? p?.hrv ?? hk?.hrv ?? null, rhr: own.rhr ?? p?.rhr ?? hk?.rhr ?? null };
}
export const dutyMins = d => pgDay(d)?.duty?.mins || dutyTimerMins(d);
export const studyMins = d => pgDay(d)?.study?.total || 0;
export const pgLinked = () => !!C?.days;
// This week's study target from PG27 (its digest's wk: Monday to Sunday, minutes of your time):
// min = the bare minimum, need = the full plan. Null when PG27 hasn't sent one for this week.
export const pgWeek = mon => { const w = C?.today?.wk; return w && w.mon === mon && (+w.need > 0 || +w.min > 0) ? { min: Math.round(+w.min), need: Math.round(+w.need || 0) } : null; };
// Signs the Health Shortcut is set up so the numbers can't match the Health app:
// short — it looks back fewer than 3 days, so a night missed by both apps is never filled in;
// oneBlock — the last 5+ Watch nights each came as one unbroken block. A Watch night almost always
// has short wakes, so awake (or in-bed) time is probably being counted as sleep: the Shortcut's
// Find Health Samples needs "Value is not In Bed" and "Value is not Awake".
export function shortcutCheck() {
  const ns = Object.entries(C?.nights || {}).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 7).map(([, n]) => n).filter(n => n.parts != null);
  return { short: C?.span != null && C.span < 3, span: C?.span ?? null, oneBlock: ns.length >= 5 && ns.every(n => n.parts === 1) };
}

/* ---------- night shifts keep their day (core.js dayOf) ---------- */
// Until when the hours after midnight still belong to day y: the end of a PG27 shift that began on
// y and ran past midnight (cut short if you left the hospital), or of a Duty timer that was on at
// midnight. Never more than 16 hours into the next day. Worked out once per second per day.
let carry = new Map(), cC = -1, cN = -1, cA = -1;
let sigRef = null, sigVal = 0, sigFresh = false;
function blocksSig(B) {
  if (sigFresh && sigRef === B) return sigVal;
  let x = B.length | 0;
  for (const k of B) { x = (Math.imul(x, 31) + ((k.a / 1000) | 0)) | 0; x = (Math.imul(x, 31) + (k.b == null ? -7 : (k.b / 1000) | 0)) | 0; const cs = k.c || ''; for (let i = 0; i < cs.length; i++) x = (Math.imul(x, 31) + cs.charCodeAt(i)) | 0; }
  sigRef = B; sigVal = x; sigFresh = true; queueMicrotask(() => { sigFresh = false; });
  return x;
}
function untilOf(y) {
  const mid = dayStart(addDays(y, 1)), cap = mid + 16 * 36e5;
  let end = 0;
  const du = pgDay(y)?.duty, ov = +du?.over || 0;
  if (ov > 0) {
    end = mid + ov * 6e4;
    const aw = S.days?.[y]?.away; // left the hospital (Places) during the shift: the day ends there
    if (aw?.c === 'duty' && aw.at > dayStart(y)) end = Math.min(end, aw.at);
  }
  const y0 = dayStart(y);
  for (const b of S.blocks || []) {
    if (b.c !== 'duty' || b.a < y0 || b.a >= mid) continue;
    if (b.b == null) end = Math.max(end, Math.max(Date.now() + 6e4, mid)); // still on: carries on while it runs
    else if (b.b > mid) end = Math.max(end, b.b);
  }
  return end > mid ? Math.min(end, cap) : 0;
}
// Your own day runs from waking after the main sleep to the next main sleep, so the hours after
// midnight stay yesterday's until that sleep starts: a Sleep timer of 3 hours or more (or one still
// running), or the Watch's bedtime. A nap doesn't end the day. With no sleep known, 4 am.
function awakeUntil(y) {
  const mid = dayStart(addDays(y, 1)), lo = mid - 6 * 36e5, hi = mid + 8 * 36e5;
  let s = null;
  for (const b of S.blocks || []) {
    if (b.c !== 'sleep' || !(b.a >= lo && b.a < hi) || (b.b != null && b.b - b.a < 3 * 36e5)) continue;
    if (s == null || b.a < s) s = b.a;
  }
  const bed = +watchNight(addDays(y, 1))?.bed;
  if (bed > 1e9 && bed > lo && bed < hi && (s == null || bed < s)) s = bed;
  return s != null ? (s > mid ? s : 0) : mid + WRAP * 6e4;
}
dayHooks.until = y => {
  // Worked out again whenever a timer starts or stops, PG27 syncs, or you leave the hospital.
  // Keyed on every block (an edit to any one, not only the last, can move a night's end), hashed once per turn.
  const B = S.blocks || [], c = C?.at || 0, a = blocksSig(B);
  if (c !== cC || B.length !== cN || a !== cA) { cC = c; cN = B.length; cA = a; carry = new Map(); dayHooks.ver++; }
  const aw = S.days?.[y]?.away?.at || 0;
  let v = carry.get(y);
  if (!v || v.aw !== aw || (v.u && v.live && v.u < Date.now() + 6e4)) { v = { u: Math.max(untilOf(y), awakeUntil(y)), aw, live: B.some(x => x.c === 'duty' && x.b == null) }; carry.set(y, v); }
  return v.u;
};
