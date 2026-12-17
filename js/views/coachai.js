// The coach on Today: one card. Mornings it plans the rest of the day, evenings it reviews it, and
// any time you can ask it about your days. Written by Apple's on-device model when DoctorMe has it
// (offline, nothing leaves the iPhone); otherwise the review is written plainly from the same facts.
import { h, today } from '../core.js';
import { haptic, toast } from '../ui.js';
import { ACT, INPUT, app } from '../act.js';
import { aiState, review, planDay, weekReview, answer, saved, inApp } from '../ai.js';

let busy = '', asked = '', reply = null, q = '';
const para = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => `<p class="small">${h(x.replace(/^\*+|\*+$/g, '').replace(/\*\*/g, ''))}</p>`).join('');

export function aiCard(d = today()) {
  const H = new Date().getHours(), st = aiState(), rv = saved(d, 'review'), pl = saved(d, 'plan'), wk = saved(d, 'week');
  const evening = H >= 18 || H < 3, morning = H >= 5 && H < 15;
  const show = rv || pl || wk || reply || evening || (morning && st.ok);
  if (!show) return '';
  const main = evening ? (rv ? '' : `<button class="btn primary sm" data-act="ai-review"${busy ? ' disabled' : ''}>${busy === 'review' ? 'Writing…' : '✨ Review my day'}</button>`)
    : morning && st.ok && !pl ? `<button class="btn primary sm" data-act="ai-plan"${busy ? ' disabled' : ''}>${busy === 'plan' ? 'Planning…' : '✨ Plan the rest of today'}</button>` : '';
  return `<div class="card ai-c" data-key="ai-c"><div class="ai-h"><b>✨ Coach</b><span class="faint small">${st.ok ? 'on-device · private' : inApp() ? 'plain review' : 'from your numbers'}</span>${main}</div>
    ${pl && !evening ? `<div class="ai-t" data-key="ai-pl">${para(pl.text)}</div>` : ''}
    ${rv ? `<div class="ai-t" data-key="ai-rv">${para(rv.text)}<button class="link small" data-act="ai-review">Again</button></div>` : ''}
    ${wk ? `<div class="ai-t" data-key="ai-wk"><p class="small faint">This week</p>${para(wk.text)}</div>` : ''}
    ${reply ? `<div class="ai-t ai-q" data-key="ai-a"><p class="small faint">${h(asked)}</p>${para(reply)}</div>` : ''}
    ${st.ok ? `<div class="ai-ask" data-key="ai-ask"><input class="in" data-in="ai-q" value="${h(q)}" maxlength="300" placeholder="Ask about your days: why did study slip on Tuesday?" enterkeyhint="send" autocomplete="off"><button class="btn sm" data-act="ai-ask"${busy ? ' disabled' : ''}>${busy === 'ask' ? '…' : 'Ask'}</button></div>${wk ? '' : `<button class="link small" data-act="ai-week"${busy ? ' disabled' : ''}>${busy === 'week' ? 'Reviewing the week…' : 'Review my week'}</button>`}` : ''}</div>`;
}
const run = async (k, fn) => { if (busy) return; busy = k; haptic(); app.render(); try { const r = await fn(); if (r && r.ok === false && r.err && k !== 'review') toast(r.err); return r; } finally { busy = ''; app.render(); } };
ACT['ai-review'] = () => run('review', () => review());
ACT['ai-plan'] = () => run('plan', () => planDay());
ACT['ai-week'] = () => run('week', () => weekReview());
INPUT['ai-q'] = el => { q = el.value; };
ACT['ai-ask'] = () => { const s = (q || document.querySelector('[data-in="ai-q"]')?.value || '').trim(); if (!s) return toast('Type a question first'); return run('ask', async () => { const r = await answer(s); if (r.ok) { asked = s; reply = r.text; q = ''; } return r; }); };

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
