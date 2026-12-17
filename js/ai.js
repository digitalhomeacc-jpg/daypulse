// On-device AI (Apple's Foundation Models, through DoctorMe on iOS 26) and the facts it reads.
// Everything runs on the iPhone, offline: the page writes the facts and the question, the app asks
// the model and hands the text back. Without the model (an older iPhone, Apple Intelligence off, a
// browser) the same facts still make the review, written plainly instead of by the model.
// The private habit, private timers and anything named like them never go in.
import { S, today, addDays, dayOf, minOfDay, dur, active, showName, moment, running, peekDay, protein, kcal, water, eventsOn, save } from './core.js';
import { tasksOn, isDone, tookOf, timerOf, liveTask, stepsSrc, doneAt } from './tasks.js';
import { paint } from './ledger.js';
import { sleepHours, pgDay, pgFlow, pgLinked } from './pg27.js';
import { wakeFor, lightsOutFor, dutyOf } from './ideal.js';
import { studyWeek } from './coach.js';
import { setsOn, gymOn, planOf, exOf } from './body.js';
import { score } from './analysis.js';
import { brief } from './brief.js';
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
const isHab = n => { const s = String(n || '').toLowerCase(); return habWords().some(w => s.includes(w)); };
const safeMoment = id => { const m = moment(id); return m && !m.vault && !isPriv(m.name) && !isPriv(m.alias) ? m : null; };
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- the facts of a day, in plain lines ---------- */
export function facts(d = today(), o = {}) {
  const L = [], t = today(), P = paint(d), r = peekDay(d);
  L.push(`Date: ${d}${d === t ? ` (today, now ${hm(minOfDay(Date.now()))})` : ''}.`);
  const sl = sleepHours(d); if (sl) L.push(`Sleep last night: ${dur(Math.round(sl.h * 60))}${sl.bed ? `, asleep ${hm(minOfDay(sl.bed))}` : ''}${sl.wake ? `, woke ${hm(minOfDay(sl.wake))}` : ''} (${sl.src}).`);
  const wake = eventsOn(d, 'wake')[0]; if (wake) L.push(`Up at ${hm(minOfDay(wake.at))}.`);
  const sc = score(d)?.v; if (sc != null) L.push(`Day score: ${sc}/100.`);
  // Where the time went, by timer (minutes as painted on the day).
  const tot = Object.entries(P.totals).map(([id, m]) => [safeMoment(id) || (id === 'inbed' ? { name: 'In bed awake' } : null), m]).filter(([m, v]) => m && v >= 5 && !isHab(m.name) && !isHab(showName(m))).sort((a, b) => b[1] - a[1]);
  if (tot.length) L.push(`Time by activity: ${tot.slice(0, 10).map(([m, v]) => `${showName(m)} ${dur(v)}`).join(', ')}.`);
  if (P.unmapped >= 30) L.push(`Unaccounted awake time: ${dur(P.unmapped)}.`);
  const W = studyWeek(d); L.push(`Study: ${dur(P.totals.study || 0)} today; this week ${dur(W.done)} of ${dur(W.goal)} goal.`);
  const pg = pgDay(d); if (pg?.duty?.mins) L.push(`Hospital duty: ${dur(pg.duty.mins)}.`);
  // The day's fixed times, today and tomorrow: duty, PG27's study blocks, wake and lights out.
  // Any time the coach suggests has to fit these (it once made up a bedtime and a morning study
  // block that sat on top of the shift).
  if (d === t) for (const x of [d, addDays(d, 1)]) { const f = fixedFacts(x, x === d ? 'Today' : 'Tomorrow'); if (f) L.push(f); }
  const wf = wxFacts(d); if (wf) L.push(wf);
  const CE = calEvents(d); if (CE.length) L.push(`Calendar: ${CE.slice(0, 8).map(e => `${e.t}${e.all ? ' (all day)' : ` ${hm(e.at)}–${hm((e.at + e.len) % 1440)}`}`).join('; ')}.`);
  const st = stepsSrc(d); if (st.v) L.push(`Steps: ${st.v.toLocaleString('en-IN')}.`);
  const w = water(d), wg = +S.settings.waterGoal || 0; if (w || wg) L.push(`Water: ${w} ml${wg ? ` of ${wg}` : ''}.`);
  const p = Math.round(protein(d)), pgl = +S.settings.proteinGoal || 140; L.push(`Protein: ${p} g of ${pgl} g; calories ${Math.round(kcal(d))}.`);
  if (setsOn(d)) { const G = gymOn(d), pl = planOf(r?.gymT || ''); L.push(`Gym: ${pl ? `${pl[1]}, ` : ''}${setsOn(d)} sets (${G.map(e => exOf(e.x)?.n || e.x).slice(0, 6).join(', ')}).`); }
  const mood = r?.mood; if (mood) L.push(`Energy (battery) today: ${mood}/5.`);
  // To-dos: done (with how long they took and when), still open, missed times.
  const T = tasksOn(d).filter(x => x.kind !== 'rep' && !timerOf(x.it)?.vault && !isPriv(x.name) && !peekDay(d)?.c?.[`x:${x.key}`]); // skipped: not a to-do
  const done = T.filter(x => isDone(d, x.key)), open = T.filter(x => !isDone(d, x.key) && !r?.c?.[`x:${x.key}`]);
  if (done.length) L.push(`Done: ${done.slice(0, 12).map(x => { const tk = tookOf(d, x.key), at = doneAt(d, x.key); return `${x.name}${tk ? ` (${dur(tk)}${x.est ? ` vs ${dur(x.est)} planned` : ''})` : ''}${at && dayOf(at) === d ? ` at ${hm(minOfDay(at))}` : ''}`; }).join('; ')}.`);
  if (open.length) L.push(`Not done yet: ${open.slice(0, 12).map(x => `${x.name}${x.at ? ` (planned ${hm(+x.at.split(':')[0] * 60 + +x.at.split(':')[1])})` : ''}`).join('; ')}.`);
  const lt = liveTask(); if (d === t && lt && !isPriv(lt.m?.name)) { const x = T.find(y => y.key === lt.key); if (x) L.push(`Running now: ${x.name}, for ${dur(Math.round((Date.now() - lt.a) / 6e4))}.`); }
  else if (d === t && running() && safeMoment(running().c)) L.push(`Timer running now: ${showName(moment(running().c))}.`);
  // What the data says over the last weeks (the Brief's patterns), for advice.
  // Only when asked (a question about your days): never habit counts (the brief's habit lines).
  if (o.patterns) { try { const B = brief(new Date(), 6).filter(b => !b.hab && b.go !== 'watch' && !(b.go === 'pattern' && b.p?.k !== 'sleep')).map(b => strip(b.t)).filter(x => x && !isPriv(x)); if (B.length) L.push(`Patterns from the last weeks: ${B.join(' ')}`); } catch { /* none yet */ } }
  return L.filter(x => !isPriv(x) && !isHab(x)).join('\n').slice(0, 3200);
}
const span = ([a, b]) => `${hm(a % 1440)}–${hm(b % 1440)}`;
function fixedFacts(x, label) {
  const out = [], pd = pgDay(x), segs = (pd?.planned?.segs || pd?.duty?.segs || []).filter(([a, b]) => b > a);
  const att = pd?.att;
  if (att === 'leave' || att === 'missed') out.push(`no duty (${att === 'leave' ? 'on leave' : 'missed'})`);
  else if (segs.length) out.push(`duty ${segs.map(span).join(' and ')}`);
  else if (pgLinked()) out.push('no duty planned');
  else { const g = dutyOf(x, null, false); if (g) out.push(`usual duty hours ${span(g)}`); }
  const F = pgFlow(x); if (F.length) out.push(`PG27 study blocks ${F.map(b => { const a = +b.from.slice(0, 2) * 60 + +b.from.slice(3, 5); return `${span([a, a + +b.m])}${b.t ? ` (${b.t})` : ''}`; }).join(', ')}`);
  const w = wakeFor(x), o = lightsOutFor(x);
  if (w != null) out.push(`planned wake ${hm(w)}`);
  if (o != null) out.push(`lights out ${hm(o % 1440)}`);
  // Worked out here, not by the model: the latest bedtime for a full night before tomorrow's first fixed time.
  if (label === 'Tomorrow') {
    const first = Math.min(...[w, segs.length ? segs[0][0] : null].filter(v => v != null));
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
let STATE = { ok: false, why: 'Open DayPulse in the DoctorMe app on an iPhone with Apple Intelligence.' }, asked = false;
const waiting = new Map();
window.__dmAIState = s => { STATE = { ok: !!s?.ok, why: String(s?.why || '') }; document.dispatchEvent(new Event('dp:render')); };
window.__dmAI = (id, res) => { const f = waiting.get(id); if (f) { waiting.delete(id); f(res || { ok: false, err: 'No answer' }); } };
export function aiState() { if (!asked && H()) { asked = true; try { H().postMessage({ t: 'aiq', d: {} }); } catch { /* no app */ } } return STATE; }
// Ask the model. kind: 'text' (an answer) or 'entries' (a check-in typed in your words → a list of
// { what, start "HH:MM", mins }). Resolves { ok, text } or { ok: false, err }.
export function ask(prompt, { inst = '', kind = 'text', timeout = 60000 } = {}) {
  if (!H()) return Promise.resolve({ ok: false, err: STATE.why });
  const id = `ai${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return new Promise(res => {
    waiting.set(id, res);
    setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); res({ ok: false, err: 'The model took too long' }); } }, timeout);
    try { H().postMessage({ t: 'ai', d: { id, prompt: String(prompt).slice(0, 6000), inst: String(inst).slice(0, 1500), kind } }); } catch { waiting.delete(id); res({ ok: false, err: 'The app went away' }); }
  });
}

/* ---------- what it's used for ---------- */
const COACH = 'You are a frank, warm coach inside DayPulse, the day planner of an Indian doctor (intern) preparing for NEET PG while doing hospital duty. Use only the facts given; never invent numbers. Be specific: name the activities and times. Short sentences, no lists longer than asked, no preamble, no emojis. Times as 7:30 pm. Every time you suggest (bed, wake, study) must fit around the fixed times given (duty, study blocks, planned wake, lights out) and never overlap duty; prefer the times already given. If the facts give no times for something, say so instead of making a schedule up.';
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
  const sl = sleepHours(d); if (sl && sl.h < 6.5) out.push(`Only ${dur(Math.round(sl.h * 60))} of sleep last night: protect tonight.`);
  return out.join(' ');
}
