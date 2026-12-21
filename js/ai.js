// On-device AI (Apple's Foundation Models, through DoctorMe on iOS 26) and the facts it reads.
// Everything runs on the iPhone, offline: the page writes the facts and the question, the app asks
// the model and hands the text back. Without the model (an older iPhone, Apple Intelligence off, a
// browser) the same facts still make the review, written plainly instead of by the model.
// The private habit, private timers and anything named like them never go in.
import { P as PV, savePriv, slot, nowMin, S, today, addDays, dayOf, minOfDay, dur, fmtDay, active, showName, moment, running, peekDay, protein, kcal, water, eventsOn, save } from './core.js';
import { tasksOn, isDone, tookOf, timerOf, liveTask, stepsSrc, doneAt, autoOf } from './tasks.js';
import { paint } from './ledger.js';
import { sleepHours, pgDay, pgFlow, pgLinked, pgToday, dutyAttend, internBalance } from './pg27.js';
import { wakeFor, lightsOutFor, dutyOf } from './ideal.js';
import { studyWeek } from './coach.js';
import { setsOn, gymOn, planOf, exOf } from './body.js';
import { score } from './analysis.js';
import { brief, widgetLines, words } from './brief.js';
import { calEvents } from './cal.js';
import { wxFacts } from './weather.js';

// Times as the model reads them best and as the coach writes them: "9:00 pm", never "9p".
const hm = m => { if (m == null || Number.isNaN(+m)) return ''; const x = ((Math.round(+m) % 1440) + 1440) % 1440, H = Math.floor(x / 60), M = x % 60; return `${H % 12 || 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };

/* ---------- what's private ---------- */
const privWords = () => [...active('habits'), ...active('moments')].filter(x => x.vault).flatMap(x => [x.name, x.alias]).filter(w => w && w.length >= 3).map(w => w.toLowerCase());
export const isPriv = n => { const s = String(n || '').toLowerCase(); return privWords().some(w => s.includes(w)); };
// The AI never hears about habits you count down (cigarettes, J's, the private one): their names,
// stealth names or what they are.
const habWords = () => [...active('habits').flatMap(x => [x.name, x.alias]), 'cigarette', 'ciggie', 'smok', 'joint', 'nicotine', 'tobacco']
  .filter(w => w && w.length >= 3).map(w => String(w).toLowerCase());
// Whole words only (from a word's start: "smok" still catches smoking), and a body part's joint
// ("knee joint", "joint pain") is anatomy, not a J.
const ANAT = /\b(knee|hip|shoulder|elbow|ankle|wrist|finger|toe|jaw|spine|spinal|sacroiliac|tm|synovial|facet|ball[- ]and[- ]socket)s?\s+joints?\b|\bjoints?\s+(pain|space|line|capsule|effusion|fluid|stiffness|swelling|replacement|disease|injury|aspiration)\b|\bjoint[- ]?(ly)\b/g;
const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isHab = n => {
  const s = String(n || '').toLowerCase().replace(ANAT, ' ');
  return habWords().some(w => new RegExp(`(^|[^a-z0-9])${esc(w)}`).test(s));
};
// A line that names a counted habit loses only the sentences or items that do ("Patterns from the
// last weeks: …" keeps its other findings); a line left with nothing but its heading goes.
const scrub = line => {
  if (!isHab(line)) return line;
  const m = /^([^:]{1,40}:\s*)([\s\S]*)$/.exec(line), head = m ? m[1] : '', body = m ? m[2] : line;
  if (isHab(head)) return '';
  const kept = body.split(/(?<=[.;])\s+|,\s+(?=[A-Z])/).filter(x => x.trim() && !isHab(x));
  return kept.length ? `${head}${kept.join(' ')}` : '';
};
const safeMoment = id => { const m = moment(id); return m && !m.vault && !isPriv(m.name) && !isPriv(m.alias) ? m : null; };
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function freeWindowsFor(x, fromM) {
  const r = peekDay(x), pd = pgDay(x), att = pd?.att, off = att === 'leave' || att === 'missed';
  const lo = lightsOutFor(x), endM = lo != null ? (lo < 360 ? lo + 1440 : lo) : (23 * 60 + 30);
  const cur = Math.max(Math.ceil((fromM + 2) / 5) * 5, 0);
  if (endM - cur < 25) return [];
  const segs = off ? [] : (pd?.duty?.segs?.length ? pd.duty.segs : pd?.planned?.segs?.length ? pd.planned.segs : (pgLinked() ? [] : (g => g ? [g] : [])(dutyOf(x, null, false)))).filter(([a, b]) => b > a);
  const iv = [];
  // A shift takes more than its hours: 30m to get ready and there before it, 45m to get back and unwind after.
  for (const [a, b] of segs) iv.push([a - 30, b + 45]);
  for (const b of pgFlow(x)) {
    if ((+b.got || 0) >= (+b.m || 0) * 0.8) continue;
    let a = +b.from.slice(0, 2) * 60 + +b.from.slice(3, 5); if (a < 240) a += 1440;
    iv.push([a, a + Math.round(+b.m)]);
  }
  for (const e of calEvents(x)) if (!e.all) iv.push([e.at, e.at + e.len]);
  for (const t of tasksOn(x)) {
    if (t.kind === 'floor' || t.kind === 'rep' || autoOf(t.it) || timerOf(t.it)?.vault || isPriv(t.name) || isDone(x, t.key) || r?.c?.[`x:${t.key}`] || r?.c?.[`v:${t.key}`] === 'miss') continue;
    const at = r?.c?.[`l:${t.key}`] || t.at; if (!at || !/^\d{1,2}:\d{2}/.test(at)) continue;
    const a = slot(+at.split(':')[0] * 60 + +at.split(':')[1]);
    iv.push([a, a + Math.max(10, Math.round(+t.est || 30))]);
  }
  const merged = [];
  for (const [a, b] of iv.map(([p, q]) => [Math.max(p, cur), Math.min(q, endM)]).filter(([p, q]) => q > p).sort((p, q) => p[0] - q[0])) {
    const l = merged[merged.length - 1];
    if (l && a <= l[1]) l[1] = Math.max(l[1], b); else merged.push([a, b]);
  }
  const gaps = []; let c = cur;
  for (const [a, b] of merged) { if (a - c >= 25) gaps.push([c, a]); c = Math.max(c, b); }
  if (endM - c >= 25) gaps.push([c, endM]);
  return gaps.map(([a, b]) => `${hm(a)}–${hm(b)} (${dur(b - a)})`);
}

/* ---------- the facts of a day, in plain lines ---------- */
export function facts(d = today(), o = {}) {
  const L = [], t = today(), P = paint(d), r = peekDay(d);
  L.push(`Date: ${d}${d === t ? ` (today, now ${hm(minOfDay(Date.now()))})` : ''}.`);
  const sl = sleepHours(d); if (sl) L.push(`Sleep last night: ${dur(Math.round(sl.h * 60))}${sl.bed ? `, asleep ${hm(minOfDay(sl.bed))}` : ''}${sl.wake ? `, woke ${hm(minOfDay(sl.wake))}` : ''} (${sl.src}).`);
  const wake = eventsOn(d, 'wake')[0]; if (wake) L.push(`Up at ${hm(minOfDay(wake.at))}.`);
  const sc = score(d)?.v; if (sc != null) L.push(`Day score: ${sc}/100.`);
  // Where the time went, by timer (minutes as painted on the day).
  const tot = Object.entries(P.totals).map(([id, m]) => [safeMoment(id) || (id === 'inbed' ? { name: 'In bed awake' } : null), m]).filter(([m, v]) => m && v >= 5 && !isHab(m.name) && !isHab(showName(m))).sort((a, b) => b[1] - a[1]);
  // Leisure from the check-in carries what it was (a movie, YouTube).
  const what = id => id !== 'leisure' ? '' : (n => n.length ? ` (${n.join(', ')})` : '')([...new Set(S.blocks.filter(b => b.c === 'leisure' && b.note && dayOf(b.a) === d && !isPriv(b.note) && !isHab(b.note)).map(b => b.note))].slice(0, 3));
  if (tot.length) L.push(`Time by activity: ${tot.slice(0, 10).map(([m, v]) => `${showName(m)}${what(m.id)} ${dur(v)}`).join(', ')}.`);
  if (P.unmapped >= 30) L.push(`Unaccounted awake time: ${dur(P.unmapped)}.`);
  const W = studyWeek(d); L.push(`Study: ${dur(P.totals.study || 0)} today; this week ${dur(W.done)} of ${dur(W.goal)} (${W.src === 'pg' ? "PG27's plan for the week" : 'weekly goal'}).`);
  const pgt = pgToday(d);
  if (pgt?.items?.length) {
    const po = pgt.items.filter(x => x && !x.done && !r?.c?.[`x:pg:${x.k}`]);
    const pm = po.reduce((s, x) => s + Math.max(0, Math.round((+x.m || 0) - (+x.got || 0))), 0);
    L.push(`PG27 today: ${pgt.items.length - po.length}/${pgt.items.length} done${pm ? `, ${dur(pm)} left` : ''}${po.length ? ` (${po.slice(0, 6).map(x => `${x.t}${x.m ? ` ${dur(x.m)}` : ''}`).join(', ')})` : ''}.`);
  }
  const du = dutyLine(d); if (du) L.push(du);
  // The day's fixed times, today and tomorrow: duty, PG27's study blocks, wake and lights out, plus real free windows.
  if (d === t) {
    for (const x of [d, addDays(d, 1)]) { const f = fixedFacts(x, x === d ? 'Today' : 'Tomorrow'); if (f) L.push(f); }
    const tf = freeWindowsFor(d, slot(nowMin())), tm = addDays(d, 1), tmf = freeWindowsFor(tm, wakeFor(tm) ?? 420);
    L.push(`Today's free windows: ${tf.length ? tf.join(', ') : 'none before lights out'}.`);
    L.push(`Tomorrow's free windows: ${tmf.length ? tmf.join(', ') : 'none before lights out'}${tmf.length ? ' (gym + shower take about 75m and each meal about 30m; they have to fit in these too)' : ''}.`);
  }
  const wf = wxFacts(d); if (wf) L.push(wf);
  const CE = calEvents(d); if (CE.length) L.push(`Calendar: ${CE.slice(0, 8).map(e => `${e.t}${e.all ? ' (all day)' : ` ${hm(e.at)}–${hm((e.at + e.len) % 1440)}`}`).join('; ')}.`);
  const st = stepsSrc(d); if (st.v) L.push(`Steps: ${st.v.toLocaleString('en-IN')}.`);
  const w = water(d), wg = +S.settings.waterGoal || 0; if (w || wg) L.push(`Water: ${w} ml${wg ? ` of ${wg}` : ''}.`);
  const p = Math.round(protein(d)), pgl = +S.settings.proteinGoal || 140; L.push(`Protein: ${p} g of ${pgl} g; calories ${Math.round(kcal(d))}.`);
  if (setsOn(d)) { const G = gymOn(d), pl = planOf(r?.gymT || ''); L.push(`Gym: ${pl ? `${pl[1]}, ` : ''}${setsOn(d)} sets (${G.map(e => exOf(e.x)?.n || e.x).slice(0, 6).join(', ')}).`); }
  const mood = r?.mood; if (mood) L.push(`Energy (battery) today: ${mood}/5.`);
  // To-dos: done (with how long they took and when), still open, missed times.
  const T = tasksOn(d).filter(x => x.kind !== 'rep' && !autoOf(x.it) && !timerOf(x.it)?.vault && !isPriv(x.name) && !peekDay(d)?.c?.[`x:${x.key}`]); // skipped: not a to-do
  const done = T.filter(x => isDone(d, x.key)), open = T.filter(x => !isDone(d, x.key) && !r?.c?.[`x:${x.key}`] && r?.c?.[`v:${x.key}`] !== 'miss');
  if (done.length) L.push(`Done: ${done.slice(0, 12).map(x => { const tk = tookOf(d, x.key), at = doneAt(d, x.key); return `${x.name}${tk ? ` (${dur(tk)}${x.est ? ` vs ${dur(x.est)} planned` : ''})` : ''}${at && dayOf(at) === d ? ` at ${hm(minOfDay(at))}` : ''}`; }).join('; ')}.`);
  if (open.length) L.push(`Not done yet: ${open.slice(0, 12).map(x => { const at = r?.c?.[`l:${x.key}`] || x.at; return `${x.name}${at ? ` (planned ${hm(+at.split(':')[0] * 60 + +at.split(':')[1])})` : ''}`; }).join('; ')}.`);
  const lt = liveTask(); if (d === t && lt && !isPriv(lt.m?.name)) { const x = T.find(y => y.key === lt.key); if (x) L.push(`Running now: ${x.name}, for ${dur(Math.round((Date.now() - lt.a) / 6e4))}.`); }
  else if (d === t && running() && safeMoment(running().c)) L.push(`Timer running now: ${showName(moment(running().c))}.`);
  // What the data says over the last weeks (the Brief's patterns), for advice.
  // Only when asked (a question about your days): never habit counts (the brief's habit lines).
  if (o.patterns) { try { const B = brief(new Date(), 6).filter(b => !b.hab && b.go !== 'watch' && !(b.go === 'pattern' && b.p?.k !== 'sleep')).map(b => strip(b.t)).filter(x => x && !isPriv(x)); if (B.length) L.push(`Patterns from the last weeks: ${B.join(' ')}`); } catch { /* none yet */ } }
  return L.filter(x => !isPriv(x)).map(scrub).filter(Boolean).join('\n').slice(0, 3200);
}
const span = ([a, b]) => `${hm(a % 1440)}–${hm(b % 1440)}`;
// Whether you went to duty, said so plainly that a model can't turn "no duty (missed)" into "no duty
// missed": PG27's answer, else the Duty timer, as Flow shows it.
function dutyLine(d) {
  const pd = pgDay(d), a = dutyAttend(d), segs = (pd?.planned?.segs || pd?.duty?.segs || []).filter(([x, y]) => y > x);
  const sh = segs.length ? segs.map(span).join(' and ') : (g => g ? span(g) : '')(pgLinked() ? null : dutyOf(d, null, false));
  if (a?.s === 'missed') { const B = internBalance(); return `Duty: MISSED. You were rostered${sh ? ` ${sh}` : ''} and did not go to the hospital${B?.end ? `; every missed day adds a day to the internship, which now ends ${fmtDay(B.end)}` : ''}.`; }
  if (a?.s === 'leave') return `Duty: on leave, no duty${sh ? ` (rostered ${sh})` : ''}.`;
  if (a?.s === 'in') return `Duty: went to the hospital${a.part?.mins ? `, ${dur(a.part.mins)}` : ''}${a.part?.a != null ? ` (${span([a.part.a, a.part.b])})` : sh ? ` (shift ${sh})` : ''}.`;
  if (sh && d < today()) return `Duty ${sh}: not marked as attended or missed.`;
  return '';
}
function fixedFacts(x, label) {
  const out = [], pd = pgDay(x), segs = (pd?.planned?.segs || pd?.duty?.segs || []).filter(([a, b]) => b > a);
  const att = pd?.att, activeSegs = att === 'leave' || att === 'missed' ? [] : (pd?.duty?.segs?.length ? pd.duty.segs : segs).filter(([a, b]) => b > a);
  if (att === 'missed') out.push(`duty${segs.length ? ` ${segs.map(span).join(' and ')}` : ''} was MISSED (did not go; those hours were free)`);
  else if (att === 'leave') out.push('on leave, no duty');
  else if (activeSegs.length) out.push(`duty ${activeSegs.map(span).join(' and ')}`);
  else if (pgLinked()) out.push('no duty planned');
  else { const g = dutyOf(x, null, false); if (g) out.push(`usual duty hours ${span(g)}`); }
  const F = pgFlow(x); if (F.length) out.push(`PG27 study blocks ${F.map(b => { const a = +b.from.slice(0, 2) * 60 + +b.from.slice(3, 5); return `${span([a, a + +b.m])}${b.t ? ` (${b.t})` : ''}`; }).join(', ')}`);
  const w = wakeFor(x), o = lightsOutFor(x);
  if (w != null) out.push(`planned wake ${hm(w)}`);
  if (o != null) out.push(`lights out ${hm(o % 1440)}`);
  // Worked out here, not by the model: the latest bedtime for a full night before tomorrow's first fixed time.
  if (label === 'Tomorrow') {
    const prep = +S.settings.dutyPrep || 75;
    const dFirst = activeSegs.length ? activeSegs[0][0] - prep : !pgLinked() ? (g => g ? g[0] - prep : null)(dutyOf(x, null, false)) : null;
    const first = Math.min(...[w, dFirst].filter(v => v != null));
    const sg = +S.settings.sleepGoal || 7.5;
    if (Number.isFinite(first)) out.push(`for ${sg} hours of sleep before ${hm(first)}, be asleep by ${hm(((first - sg * 60) % 1440 + 1440) % 1440)}`);
  }
  return out.length ? `${label}'s fixed times: ${out.join('; ')}.` : '';
}
// A week as one line a day, for "what changed this week".
export function weekFacts(d = today()) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const x = addDays(d, -i), P = paint(x), sl = sleepHours(x), st = stepsSrc(x).v;
    const T = tasksOn(x).filter(y => y.kind !== 'rep' && !timerOf(y.it)?.vault && !isPriv(y.name));
    out.push(`${x}: study ${dur(P.totals.study || 0)}, sleep ${sl ? dur(Math.round(sl.h * 60)) : '?'}, gym ${setsOn(x) ? `${setsOn(x)} sets` : P.totals.gym ? dur(P.totals.gym) : 'no'}, steps ${st || '?'}, protein ${Math.round(protein(x))} g, to-dos ${T.filter(y => isDone(x, y.key)).length}/${T.length}, unaccounted ${dur(P.unmapped || 0)}${score(x)?.v != null ? `, score ${score(x).v}` : ''}.`);
  }
  return out.join('\n');
}

/* ---------- the model, through the app ---------- */
const H = () => window.webkit?.messageHandlers?.dm;
export const inApp = () => !!H();
let STATE = { ok: false, why: 'Open DayPulse in the DoctorMe app on an iPhone with Apple Intelligence.' }, askedAt = 0;
const waiting = new Map();
window.__dmAIState = s => { STATE = { ok: !!s?.ok, why: String(s?.why || '') }; document.dispatchEvent(new Event('dp:render')); };
window.__dmAI = (id, res) => { const f = waiting.get(id); if (f) { waiting.delete(id); f(res || { ok: false, err: 'No answer' }); } };
// Asked once when ready; while it isn't (Apple Intelligence still downloading, or switched off), asked
// again at most once a minute and each time the app comes back to the front.
export function aiState() {
  if (H() && (!askedAt || (!STATE.ok && Date.now() - askedAt > 60e3))) { askedAt = Date.now(); try { H().postMessage({ t: 'aiq', d: {} }); } catch { /* no app */ } }
  return STATE;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !STATE.ok) askedAt = 0; });
// Ask the model. kind: 'text' (an answer) or 'entries' (a check-in typed in your words → a list of
// { what, start "HH:MM", mins }). Resolves { ok, text } or { ok, false, err }.
export function ask(prompt, { inst = '', kind = 'text', timeout = 60000 } = {}) {
  if (!H()) return Promise.resolve({ ok: false, err: STATE.why });
  const id = `ai${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return new Promise(res => {
    waiting.set(id, res);
    setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); res({ ok: false, err: 'The model took too long' }); } }, timeout);
    try { H().postMessage({ t: 'ai', d: { id, prompt: fit(prompt), inst: String(inst).slice(0, 1500), kind } }); } catch { waiting.delete(id); res({ ok: false, err: 'The app went away' }); }
  });
}

// The prompt within 6000 characters: its last part (the question and how to answer) is always kept
// whole; the facts before it are what gets cut.
function fit(prompt, max = 6000) {
  const P = String(prompt); if (P.length <= max) return P;
  const q = P.lastIndexOf('\n\nQuestion:'), cut = q >= 0 ? q : P.lastIndexOf('\n\n');
  const tail = cut > 0 ? P.slice(cut) : '';
  if (!tail || tail.length > max / 2) return P.slice(0, max);
  return `${P.slice(0, max - tail.length - 2).replace(/\n[^\n]*$/, '')}\n…${tail}`;
}

/* ---------- what it's used for ---------- */
const COACH = 'You are a frank, warm coach inside DayPulse, the day planner of an Indian doctor (intern) preparing for NEET PG while doing hospital duty. Use only the facts given; never invent numbers. Be specific: name the activities and times. Short sentences, no lists longer than asked, no preamble, no emojis. Times as 7:30 pm. Every study time you suggest MUST come strictly from the listed Free windows or PG27 study blocks (never overlap duty, calendar events, timed to-dos, or run past lights out), and every bedtime MUST use the exact "be asleep by" or "lights out" time in the fixed times. If the facts give no free window or times, say so instead of inventing a schedule. Never put study right up to duty start or right at duty end, and never as one unbroken 3–4 hour slab: suggest 50-minute sprints with breaks, leaving room for commute, decompression, gym and meals. Say whether duty was attended, missed or on leave exactly as the Duty line gives it; if there is no Duty line, say nothing about duty.';
const ONE = (d, k) => (S.ai ||= {})[d]?.[k];
const keep = (d, k, text) => { S.ai ||= {}; S.ai[d] = { ...(S.ai[d] || {}), [k]: { text, at: Date.now() } }; for (const x of Object.keys(S.ai)) if (x < addDays(today(), -30)) delete S.ai[x]; save({ quiet: true }); };
export const saved = (d, k) => ONE(d, k);

// The evening review: what went well, what slipped and why (from the times), one change for tomorrow.
export async function review(d = today()) {
  const f = facts(d);
  const a = await ask(`Facts about my day:\n${f}\n\nWrite my review of this day in 4 short parts: 1) What went well (1–2 sentences). 2) What slipped and the likely reason, from the times (1–2 sentences). 3) The single most useful change for tomorrow, concrete with a time. 4) One line on sleep tonight: use the "be asleep by" time from tomorrow's fixed times exactly as given (do not work out a new one); if there is none, the planned lights out.`, { inst: COACH });
  const text = a.ok ? a.text : plainReview(d);
  keep(d, 'review', text); return { ...a, text, ai: a.ok };
}
export async function weekReview(d = today()) {
  const a = await ask(`My last 7 days, one line each:\n${weekFacts(d)}\n\nIn 4–5 sentences: the trend in study, sleep and gym; the best and worst day and what made the difference; and the one habit to change next week.`, { inst: COACH });
  const text = a.ok ? a.text : null; if (text) keep(d, 'week', text); return { ...a, text };
}
export async function answer(q, d = today()) {
  return ask(`Facts about my day:\n${facts(d, { patterns: true })}\n\nMy last 7 days:\n${weekFacts(d)}\n\nQuestion: ${String(q).slice(0, 400)}\nAnswer in at most 4 sentences, from the facts only. If the facts don't say, say so.`, { inst: COACH });
}
// A check-in typed in your own words ("anatomy lecture 2 to 4, then slept till 5") → entries.
export async function parseCheckin(text, from, to) {
  const a = await ask(`Between ${from} and ${to} today I did: "${String(text).slice(0, 500)}". List each activity with its start time (24-hour HH:MM) and minutes. Use only what I said; split into separate activities.`, { kind: 'entries', inst: 'You turn a short diary note into a list of activities with start times and durations. Never invent activities.' });
  if (!a.ok) return a;
  try { const L = JSON.parse(a.text); return { ok: true, list: (Array.isArray(L) ? L : L.items || []).filter(x => x && x.what && /^\d{1,2}:\d{2}$/.test(x.start || '') && +x.mins > 0) }; } catch { return { ok: false, err: 'Could not read the answer' }; }
}

// Without the model: the same review from the facts, plainly.
export function plainReview(d = today()) {
  const P = paint(d), W = studyWeek(d), T = tasksOn(d).filter(x => x.kind !== 'rep' && !timerOf(x.it)?.vault && !isPriv(x.name) && !peekDay(d)?.c?.[`x:${x.key}`]); // skipped: not a to-do
  const done = T.filter(x => isDone(d, x.key)), open = T.filter(x => !isDone(d, x.key));
  const over = done.map(x => ({ x, tk: tookOf(d, x.key) })).filter(y => y.x.est && y.tk > y.x.est * 1.25).sort((a, b) => (b.tk - b.x.est) - (a.tk - a.x.est))[0];
  const out = [`Done ${done.length} of ${T.length} to-dos; studied ${dur(P.totals.study || 0)} (week ${dur(W.done)} of ${dur(W.goal)}).`];
  if (over) out.push(`${over.x.name} ran ${dur(over.tk - over.x.est)} over its ${dur(over.x.est)}.`);
  if (P.unmapped >= 60) out.push(`${dur(P.unmapped)} awake isn't accounted for.`);
  if (open.length) out.push(`Still open: ${open.slice(0, 3).map(x => x.name).join(', ')}.`);
  const sl = sleepHours(d);
  if (sl && sl.h < 6.5) {
    const lo = lightsOutFor(d), bedTxt = lo != null ? ` (lights out ${hm(lo % 1440)})` : '';
    out.push(`Only ${dur(Math.round(sl.h * 60))} of sleep last night: protect tonight${bedTxt}.`);
  }
  return out.join(' ');
}

/* ---------- widget insights: five short lines for the widgets and the Dynamic Island ---------- */
// Written by the on-device model from facts(t) (which never carry a counted or private habit), at most
// every 75 minutes, or sooner (3 minutes apart at least) when the part of the day, duty or the running
// timer changes. Kept on this device only (not synced). The widgets fall back to their own lines once
// these are 2 hours old; with no model, the worked-out lines from brief.js are used instead.
const WI = 'You write tiny glanceable lines for iPhone widgets of DayPulse, the day planner of an Indian doctor (intern) preparing for NEET PG while doing hospital duty. Use only the facts given; never invent numbers or times. Plain words, no emojis, no quotes, at most 12 words a line.';
const AIW_KEYS = ['move', 'day', 'now', 'pg', 'di'];
export function aiwKey(now = new Date()) {
  const H = now.getHours(), ph = H < 4 ? 'night' : H < 12 ? 'morning' : H < 17 ? 'afternoon' : H < 21 ? 'evening' : 'night';
  const r = running(), d = today(), M = nowMin(), onDuty = r?.c === 'duty' || (pgDay(d)?.duty?.segs || pgDay(d)?.planned?.segs || []).some(([a, b]) => a <= M && b > M);
  return `${ph}|${onDuty ? 'duty' : ''}|${r && !moment(r.c)?.vault ? r.c : ''}|${liveTask()?.key || ''}`;
}
let aiwBusy = false;
export async function refreshAiw(base, force = false) {
  const st = aiState(), key = aiwKey(), a = PV.aiw, age = a ? Date.now() - a.at : Infinity;
  if (aiwBusy || !inApp() || !st.ok) return false;
  if (!force && age < 75 * 6e4 && !(a.key !== key && age >= 3 * 6e4)) return false;
  aiwBusy = true;
  try {
    const q = `${facts(today())}\n\nWidget lines worked out from the same facts (improve on them, keep them true):\n${AIW_KEYS.filter(k => base[k] && !isHab(base[k]) && !isPriv(base[k])).map(k => `${k}: ${base[k]}`).join('\n')}\n\nQuestion: Write the five lines. move: the one next step to take now. day: how today is going so far. now: what matters this hour. pg: NEET PG study today against the week. di: a nudge for the Dynamic Island, at most 6 words. Each at most 12 words.`;
    const r = await ask(q, { inst: WI, kind: 'widget', timeout: 45000 });
    if (!r.ok) return false;
    let o; try { o = JSON.parse(r.text); } catch { return false; }
    const out = { at: Date.now(), key, src: 'ai' };
    for (const k of AIW_KEYS) { const v = words(o?.[k], k === 'di' ? 6 : 12); out[k] = v && !isHab(v) && !isPriv(v) ? v : base[k]; }
    PV.aiw = out; savePriv(); document.dispatchEvent(new Event('dp:live'));
    return true;
  } finally { aiwBusy = false; }
}
// For the snapshot: the model's lines while fresh (under 2 hours), else the worked-out ones (src 'fb').
export function aiwSnap(base) {
  setTimeout(() => refreshAiw(base).catch(() => {}), 0);
  const a = aiwFresh();
  if (a) return { at: a.at, src: 'ai', ...Object.fromEntries(AIW_KEYS.map(k => [k, a[k] || base[k]])) };
  return { at: Date.now(), src: 'fb', ...base };
}
// The model's lines while under 2 hours old and written for the day as it is now (same phase, duty
// and running timer): a line about the last timer never sits on a new one.
const aiwFresh = () => { const a = PV.aiw; return a && Date.now() - a.at < 2 * 36e5 && a.key === aiwKey() ? a : null; };
export const aiwLine = k => aiwFresh()?.[k] || null;
