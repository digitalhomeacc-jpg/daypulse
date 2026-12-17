// The coach on Today: one card. Any time: the rest of today planned from your real times; evenings
// the review of the day; and questions about your days. Written by Apple's on-device model when DoctorMe has it
// (offline, nothing leaves the iPhone); otherwise the review is written plainly from the same facts.
import { h, today, dur, running, startMoment, moment, showName } from '../core.js';
import { haptic, toast } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { restOfDay, applyPlan } from '../dayplan.js';
import { aiState, review, weekReview, answer, saved, inApp } from '../ai.js';
import { PG27_PATH } from '../config.js';
import { push } from '../nav.js';
import { tasksOn, isDone, isRoutine } from '../tasks.js';
import { openShutdown, openDebrief, openShield } from './flows.js';

let busy = '', asked = '', reply = null, q = '', planFor = '';
const para = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => `<p class="small">${h(x.replace(/^\*+|\*+$/g, '').replace(/\*\*/g, ''))}</p>`).join('');
// When a saved text was written ("written 9:40p"), so an old review isn't read as fresh.
const at = x => { if (!x?.at) return ''; const d = new Date(x.at); return `<span class="faint small">written ${ap(d.getHours() * 60 + d.getMinutes())}</span> `; };
const ap = m => { const H = Math.floor(m / 60) % 24, M = m % 60; return `${H % 12 || 12}${M ? `:${String(M).padStart(2, '0')}` : ''}${H < 12 ? 'a' : 'p'}`; };

function coachActions(text, d) {
  const s = String(text || ''), sl = s.toLowerCase(); if (!s) return '';
  const acts = [], seen = new Set(), add = x => { const k = x.href || x.id; if (!seen.has(k)) { seen.add(k); acts.push(x); } };
  const openTasks = tasksOn(d).filter(t => !isDone(d, t.key));
  for (const rt of openTasks.filter(t => isRoutine(t))) {
    const nm = String(rt.name || '').toLowerCase();
    if (nm && (sl.includes(nm) || (nm.includes('morning') && /\bmorning\b/.test(sl)) || (nm.includes('night') && /\bnight\b/.test(sl)))) {
      add({ id: `rt:${rt.key}`, label: `▶ ${rt.name}` });
    }
  }
  if (/pg27|neet|sprint|lecture|q-?bank|anki|pyq|\bstudy\b|\bmcq/i.test(s)) {
    add({ href: PG27_PATH, label: '📚 Open PG27 ↗' });
    if (running()?.c !== 'study') add({ id: 'mom:study', label: '⏱ Start Study' });
  }
  if (/\bfloor\b|checklist/i.test(s)) add({ id: 'scr:floor', label: '✅ Open Floor' });
  if (/\bgym\b|workout|barbell|\blift\b|protein/i.test(s)) add({ id: 'scr:gym', label: '🏋️ Open Gym' });
  if (/urge|crav|90.?s/i.test(s)) add({ id: 'urge', label: '🌊 90s Urge Wave' });
  if (/shutdown|wind.?down|lights out/i.test(s)) add({ id: 'shutdown', label: '🌙 Shutdown' });
  if (/debrief|journal/i.test(s)) add({ id: 'debrief', label: '📓 Night debrief' });
  for (const t of openTasks) {
    if (acts.length >= 4) break;
    if (isRoutine(t) || t.kind === 'pg') continue;
    const nm = String(t.name || '').trim();
    if (nm.length >= 4 && sl.includes(nm.toLowerCase())) add({ id: `tk:${t.key}`, label: `▶ ${nm}` });
  }
  if (!acts.length) return '';
  return `<div class="chips scroll ai-acts">${acts.slice(0, 4).map(x => x.href
    ? `<a class="chip" href="${h(x.href)}">${h(x.label)}</a>`
    : `<button type="button" class="chip" data-act="ai-act" data-v="${h(x.id)}">${h(x.label)}</button>`).join('')}</div>`;
}

// The rest of today, from your real times (to-dos, duty, calendar): worked out here, instantly,
// with or without the model. Fixed things show as set; moved ones say where they came from.
function planBlock(d) {
  const P = restOfDay(d); if (!P) return '';
  if (!P.rows.length && !P.left.length) return `<div class="ai-t" data-key="ai-pl"><p class="small">Nothing open for the rest of today. ${P.free ? `${dur(P.free)} free until lights out (${ap(P.bed % 1440)}).` : ''}</p></div>`;
  return `<div class="ai-t" data-key="ai-pl"><div class="ai-pl">${P.rows.map(x => `<div class="ai-r${x.fixed ? ' fx' : ''}"><span class="num">${ap(x.at)}</span><span class="grow">${h(x.icon || '')} ${h(x.name)}${x.move && x.was != null ? ` <i class="faint">was ${ap(x.was)}</i>` : ''}</span><span class="faint small">${dur(x.len)}</span>${!x.fixed && x.key && !isDone(d, x.key) ? `<button type="button" class="btn sm" data-act="tk-play" data-k="${h(x.key)}" aria-label="Start ${h(x.name)}">▶</button>` : ''}</div>`).join('')}</div>
    <p class="small faint">${dur(P.free)} free until lights out (${ap(P.bed % 1440)}); the open to-dos take ${dur(P.used)}.${P.left.length ? ` Won't fit today: ${h(P.left.slice(0, 4).join(', '))}${P.left.length > 4 ? ` +${P.left.length - 4}` : ''}.` : ''}</p>
    ${P.rows.some(x => x.move) ? '<button class="btn sm" data-act="ai-use">Use these times</button> ' : ''}<button class="link small" data-act="ai-plan-x">Hide</button></div>`;
}
export function aiCard(d = today()) {
  const H = new Date().getHours(), st = aiState(), rv = saved(d, 'review'), wk = saved(d, 'week');
  const evening = H >= 19 || H < 3, plan = planFor === d;
  const main = evening ? (rv ? '' : `<button class="btn primary sm" data-act="ai-review"${busy ? ' disabled' : ''}>${busy === 'review' ? 'Writing…' : '✨ Review my day'}</button>`)
    : plan ? '' : '<button class="btn primary sm" data-act="ai-plan">Plan the rest of today</button>';
  return `<div class="card ai-c" data-key="ai-c"><div class="ai-h"><b>✨ Coach</b><span class="faint small">${st.ok ? 'on-device · private' : inApp() ? 'plain review' : 'from your numbers'}</span>${main}</div>
    ${plan ? planBlock(d) : ''}
    ${rv ? `<div class="ai-t" data-key="ai-rv">${para(rv.text)}${coachActions(rv.text, d)}${at(rv)}<button class="link small" data-act="ai-review"${busy ? ' disabled' : ''}>${busy === 'review' ? 'Writing…' : 'Again'}</button></div>` : ''}
    ${wk ? `<div class="ai-t" data-key="ai-wk"><p class="small faint">This week</p>${para(wk.text)}${coachActions(wk.text, d)}${at(wk)}<button class="link small" data-act="ai-week"${busy ? ' disabled' : ''}>${busy === 'week' ? 'Reviewing…' : 'Again'}</button></div>` : ''}
    ${reply ? `<div class="ai-t ai-q" data-key="ai-a"><p class="small faint">${h(asked)}</p>${para(reply)}${coachActions(reply, d)}</div>` : ''}
    ${st.ok ? `<div class="ai-ask" data-key="ai-ask"><input class="in" data-in="ai-q" value="${h(q)}" maxlength="300" placeholder="Ask about your days: why did study slip on Tuesday?" enterkeyhint="send" autocomplete="off"><button class="btn sm" data-act="ai-ask"${busy ? ' disabled' : ''}>${busy === 'ask' ? '…' : 'Ask'}</button></div>${wk ? '' : `<button class="link small" data-act="ai-week"${busy ? ' disabled' : ''}>${busy === 'week' ? 'Reviewing the week…' : 'Review my week'}</button>`}` : ''}
    ${!evening && !rv ? `<button class="link small" data-act="ai-review"${busy ? ' disabled' : ''}>${busy === 'review' ? 'Writing…' : 'Review the day so far'}</button>` : ''}</div>`;
}
const run = async (k, fn) => { if (busy) return; busy = k; haptic(); app.render(); try { const r = await fn(); if (r && r.ok === false && r.err && k !== 'review') toast(r.err); return r; } finally { busy = ''; app.render(); } };
ACT['ai-review'] = () => run('review', () => review());
ACT['ai-plan'] = () => { planFor = today(); haptic(); app.render(); };
ACT['ai-plan-x'] = () => { planFor = ''; app.render(); };
ACT['ai-use'] = () => { const n = applyPlan(restOfDay(today())); haptic(2); commit(); toast(n ? `${n} to-do${n > 1 ? 's' : ''} set for today` : 'Nothing to move'); };
ACT['ai-week'] = () => run('week', () => weekReview());
ACT['ai-act'] = el => {
  const v = el.dataset.v || ''; haptic();
  if (v.startsWith('rt:') || v.startsWith('tk:')) { ACT['tk-play']?.({ dataset: { k: v.slice(3) } }); return; }
  if (v.startsWith('mom:')) { const id = v.slice(4), m = moment(id); if (m) { const nr = startMoment(id); if (nr) nr.u = Date.now(); commit(); toast(`${showName(m)} started`); } return; }
  if (v.startsWith('scr:')) { push(v.slice(4)); return; }
  if (v === 'shutdown') { openShutdown(); return; }
  if (v === 'debrief') { openDebrief(); return; }
  if (v === 'urge') openShield();
};
INPUT['ai-q'] = el => { q = el.value; };
ACT['ai-ask'] = () => { const s = (q || document.querySelector('[data-in="ai-q"]')?.value || '').trim(); if (!s) return toast('Type a question first'); return run('ask', async () => { const r = await answer(s); if (r.ok) { asked = s; reply = r.text; q = ''; } return r; }); };
// Return on the keyboard sends the question.
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target?.matches?.('[data-in="ai-q"]')) { e.preventDefault(); q = e.target.value; ACT['ai-ask'](); } });

// Settings: whether the model is there, and if not, exactly why.
export function aiStatusRow() {
  const st = aiState();
  return `<div class="row lrow" data-key="ai-st"><span class="em">✨</span><span class="grow"><div class="t">On-device AI</div><div class="s">${st.ok ? 'Ready: reviews, plans and answers are written on this iPhone, offline.' : h(st.why || 'Not available')}</div></span>${st.ok ? '<span class="pill good">On</span>' : ''}</div>`;
}

// Settings → Siri & AI: the model's state and everything you can say (or run from Shortcuts,
// Spotlight and the Action button).
const SAY = [
  ['Say to Siri', [['"What\'s next in DoctorMe"', 'the next to-do, its time and usual length'], ['"Start next in DoctorMe"', 'starts it, or stops what\'s running'], ['"Start Anatomy in DoctorMe"', 'any of today\'s to-dos by name'], ['"Done in DoctorMe"', 'finishes what\'s running'], ['"Log water in DoctorMe"', 'a glass'], ['"Log a set in DoctorMe"', 'the next set of your workout, at its target'], ['"I\'m up in DoctorMe"', 'Sleep ends, the morning starts']]],
  ['Ask Siri', [['"How\'s my day in DoctorMe"', 'score, study, steps, water, protein, to-dos'], ['"How much have I studied in DoctorMe"', 'today and this week'], ['"How did I sleep in DoctorMe"', 'last night, from your Watch'], ['"Review my day in DoctorMe"', 'the coach\'s review (on-device AI)'], ['"Ask DoctorMe"', 'any question about your day (on-device AI)']]],
  ['In Shortcuts, Spotlight and the Action button', [['Add a to-do', 'name, time and length'], ['Start a workout', 'the next in your rotation, or one you pick'], ['Going to bed', 'the shutdown'], ['Battery', 'how you feel, 1 to 5'], ['Weight', 'in kg'], ['Duty', 'start or stop duty'], ['Water (ml)', 'any amount'], ['What\'s my next set', 'exercise, weight and reps'], ['Start or stop what\'s due', 'also a Control: put it on the Action button']]],
];
export function siriView() {
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Siri & AI</h3><span></span></div>
    <div class="card flush">${aiStatusRow()}</div>
    ${SAY.map(([t, L]) => `<div class="lbl">${t}</div><div class="card flush">${L.map(([s, d]) => `<div class="row lrow"><span class="grow"><div class="t">${h(s)}</div><div class="s">${h(d)}</div></span></div>`).join('')}</div>`).join('')}
    <p class="hint">Siri understands these after the app has been opened once. Each is also in the Shortcuts app (search DoctorMe) and in Spotlight, where your to-dos and timers show up too. Action button: Settings → Action Button → Controls → DoctorMe → Start or stop what's due. Needs DoctorMe 1.0.29 or later.</p>`;
}
