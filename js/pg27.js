// PG 2027, read only. The same day ledger PG27 draws (neetpg-2027/js/views/duty.js): Apple Watch
// sleep segments, hospital duty shifts, and study (first watches + focus sessions), worked out
// per day and cached here, so DayPulse never asks you to log those hours twice.
import { S, iso, addDays, today, dayOf, minOfDay } from './core.js';
import { PG27_PATH } from './config.js';
import { num, sleepDays } from './hparse.js';

const CACHE = 'daypulse.pg27', RT = 'daypulse.rt';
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
function dutyOn(duty, d) {
  const raw = []; let untimed = 0;
  const x = duty?.[d], y = duty?.[addDays(d, -1)];
  if (typeof x === 'number') untimed = x * 60;
  for (const z of shiftsOf(x)) { const a = hhmm(z.from); raw.push([a, Math.min(1440, a + shiftMins(z))]); }
  for (const z of shiftsOf(y)) { const end = hhmm(z.from) + shiftMins(z) - 1440; if (end > 0) raw.push([0, end]); }
  raw.sort((a, b) => a[0] - b[0]);
  const segs = [];
  for (const r of raw) { const l = segs[segs.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else segs.push([...r]); }
  return { segs, untimed, mins: untimed + segs.reduce((a, [p, q]) => a + q - p, 0) };
}
// Study: each logged first watch / focus session ends at its saved time and lasts its real
// minutes (or runtime ÷ your speed when it wasn't timed).
function studyByDay(st, rt, from) {
  const speed = +st.settings?.speed || 1.5, out = {};
  const add = (d, m, t) => {
    if (d < from) return;
    const o = out[d] || (out[d] = { blocks: [], total: 0 });
    o.total += m;
    if (t) { const e = new Date(t); if (iso(e) === d) { const end = e.getHours() * 60 + e.getMinutes(); o.blocks.push([Math.max(0, Math.round(end - m)), end]); } }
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
    const hl = st.health?.[d] || {}, du = dutyOn(st.duty, d), sy = study[d];
    if (!du.mins && !sy && hl.sleep == null && !hl.slp && hl.hrv == null) continue;
    days[d] = {
      slp: hl.slp || null, sleep: hl.sleep ?? null, hrv: hl.hrv ?? null, rhr: hl.rhr ?? null, steps: hl.steps ?? null, energy: hl.energy ?? null,
      duty: du.segs.length || du.untimed ? { segs: du.segs, untimed: du.untimed, mins: du.mins } : null,
      study: sy ? { blocks: sy.blocks, total: Math.round(sy.total) } : null,
    };
  }
  return days;
}
export async function ingestPg27State(st, stamp, src = 'cloud') {
  const rt = await runtimes();
  C = { ...(C || {}), at: Date.now(), stamp, src, days: build(st, rt), live: liveOf(st) };
  store();
}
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
  C = { ...(C || {}), hk, raw: sl ? Object.fromEntries(Object.entries(sl).filter(([, x]) => x.complete || x.segs.length)) : C?.raw || null };
  store();
}
// Signed out: Safari shares storage with PG27 on this origin, so read its local copy.
export async function ingestLocal() {
  const raw = read('pg27.v1');
  if (!raw || (C?.src === 'cloud' && Date.now() - C.at < 864e5)) return false;
  await ingestPg27State(raw, null, 'local');
  return true;
}

/* ---------- what the map, health and insights read ---------- */
// Sleep segments for a calendar day: PG27's processed ones, else the raw Shortcut delivery,
// else DayPulse's own Watch import.
export function sleepSegs(d) {
  return pgDay(d)?.slp || C?.raw?.[d]?.segs || S.health[d]?.slp || null;
}
export function sleepHours(d) {
  const p = pgDay(d);
  if (p?.sleep != null) return { h: +p.sleep, src: 'PG27' };
  const r = C?.raw?.[d]; if (r?.night && r.complete) return { h: r.night / 60, src: 'Watch' };
  const own = S.health[d]?.sleep; if (own != null) return { h: +own, src: 'Watch' };
  return null;
}
export function hrvRhr(d) {
  const p = pgDay(d), own = S.health[d] || {}, hk = C?.hk?.d === d ? C.hk : null;
  return { hrv: own.hrv ?? p?.hrv ?? hk?.hrv ?? null, rhr: own.rhr ?? p?.rhr ?? hk?.rhr ?? null };
}
export const dutyMins = d => pgDay(d)?.duty?.mins || 0;
export const studyMins = d => pgDay(d)?.study?.total || 0;
export const pgLinked = () => !!C?.days;
export const nowMin = () => minOfDay(Date.now());
