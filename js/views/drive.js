// Getting things started, the part procrastination fights:
// • Top 3: in the morning, 60 seconds to pick the three things that make today count. They sit at
//   the top of To do, and NOW keeps the next one in front of you.
// • If-then plans: "after duty → shower, eat, one sprint", written once, shown when the moment comes,
//   and counted (did it / not today).
// • Two-minute rescue: a repeat missed twice in a row comes back as "just 2 minutes".
// • Focus score: the day's follow-through in one number, with what made it.
// • Sunday plan: next week's three goals and gym days, after the Sunday review.
// • Weekly image: the week on one picture, to keep or send (the private habit never on it).
import { slot, S, h, today, addDays, fmtDay, parseD, plural, dur, hm, uid, touch, day, peekDay, stampDay, dayStart, running, startMoment, active, showName, countOn, tracked, floorPct, screenMins, DOW } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, INPUT, CHANGE, commit } from '../act.js';
import { card, sec, note, group, row, bars, related, pct } from './kit.js';
import { tasksOn, taskBy, isDone, addTask, dueOn, repeats, wakeAt } from '../tasks.js';
import { openFocus } from '../focus.js';
import { mondayOf } from '../coach.js';
import { paint } from '../ledger.js';
import { dutyLog } from '../analysis.js';
import { ruleMoves } from './rules.js';

const isSnz = k => S.ui.snooze?.[k] > Date.now();
const snooze = (k, ms) => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; };
const mins = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };

/* ---------- top 3 ---------- */
const candOf = d => tasksOn(d).filter(t => t.kind === 'plan' || t.kind === 'repeat' || t.kind === 'pg');
export const topOf = d => (peekDay(d)?.top || []).filter(k => taskBy(d, k));
let topD = null, topNew = '';
function topView() {
  const d = topD, L = candOf(d), sel = topOf(d), wk = weekGoals(mondayOf(d));
  return `<h3>Today's top 3</h3><p class="small muted" style="margin:-4px 0 10px">If only three things happen today, which ones? Tap in order of importance.</p>
    ${wk.length ? `<p class="small" style="margin:0 0 10px">This week: ${wk.map(x => h(x)).join(' · ')}</p>` : ''}
    <div class="top-l" data-key="top-${d}">${L.map(t => { const i = sel.indexOf(t.key); return `<button class="top-c${i >= 0 ? ' on' : ''}${isDone(d, t.key) ? ' done' : ''}" data-act="top-t" data-d="${d}" data-k="${h(t.key)}" data-key="tc-${h(t.key)}" aria-label="${i >= 0 ? `Top ${i + 1}` : 'Pick'}: ${h(t.name)}"><span class="top-n">${i >= 0 ? i + 1 : ''}</span><span class="grow">${h(t.name)}</span>${t.at ? `<small class="muted">${hm(mins(t.at))}</small>` : ''}</button>`; }).join('') || '<p class="small muted">Nothing on today yet: add one below.</p>'}</div>
    <div class="hstack" style="margin-top:10px"><input class="grow" data-in="top-new" placeholder="Something else, e.g. Call home" maxlength="80" value="${h(topNew)}"><button class="btn sm" data-act="top-add" data-d="${d}">Add</button></div>
    <button class="btn primary block" style="margin-top:12px" data-act="top-done">${sel.length ? `Done · ${sel.length} of 3` : 'Close'}</button>`;
}
export const openTop = (d = today()) => { topD = d; topNew = ''; openSheet(topView); };
ACT['top-open'] = el => openTop(el.dataset.d || today());
ACT['top-t'] = el => {
  const d = el.dataset.d, k = el.dataset.k, r = day(d), sel = topOf(d);
  if (sel.includes(k)) r.top = sel.filter(x => x !== k);
  else { if (sel.length >= 3) { toast('Three at most: untick one first.'); return; } r.top = [...sel, k]; }
  if (!r.top.length) delete r.top; stampDay(d); haptic(1); commit(); refreshSheet();
};
INPUT['top-new'] = el => { topNew = el.value; };
ACT['top-add'] = el => {
  const d = el.dataset.d, n = topNew.trim(); if (!n) return toast('Type it first.');
  const sel = topOf(d), t = addTask(d, n, 30, null);
  if (sel.length < 3) day(d).top = [...sel, `t:${t.id}`];
  stampDay(d); topNew = ''; haptic(2); commit(); refreshSheet(); toast(`Added: ${t.name}${sel.length < 3 ? ' (top ' + (sel.length + 1) + ')' : ''}`);
};
ACT['top-done'] = () => closeSheet();
// The strip at the top of To do.
export function topStrip(d = today()) {
  const sel = topOf(d); if (!sel.length) return '';
  const T = sel.map(k => taskBy(d, k)), n = T.filter(t => isDone(d, t.key)).length;
  return `<div class="card top-s" data-key="top-s"><div class="top-h"><b>Top 3</b><span class="muted small">${n} of ${sel.length} done</span><button class="link small end" data-act="top-open" data-d="${d}">Edit</button></div>
    ${T.map((t, i) => `<div class="top-r${isDone(d, t.key) ? ' done' : ''}" data-key="tr-${h(t.key)}"><span class="top-n">${i + 1}</span><span class="grow">${h(t.name)}</span>${isDone(d, t.key) ? '<span class="good-t">✓</span>' : d === today() ? `<button class="btn sm" data-act="top-go" data-k="${h(t.key)}">Start</button>` : ''}</div>`).join('')}</div>`;
}
ACT['top-go'] = el => openFocus(el.dataset.k, true);

/* ---------- if-then plans ---------- */
const EVN = { duty: 'duty ends', gym: 'the gym ends', study: 'a study block ends', wake: 'you wake up' };
const IF_PRE = [{ w: 'after', ev: 'duty', then: 'Shower, eat, then one 50-minute sprint' }, { w: 'after', ev: 'gym', then: 'Protein within 30 minutes' }, { w: 'after', ev: 'wake', then: 'Water and brush before the phone' }, { w: 'at', at: '21:30', then: 'Top 3 for tomorrow, 60 seconds' }, { w: 'at', at: '23:00', then: 'Phone on the charger across the room' }];
export const ifs = () => S.lists.ifs || [];
const ifText = x => x.w === 'at' ? `it's ${hm(mins(x.at))}` : EVN[x.ev] || x.ev;
// Did the "if" happen just now? A time: in the 30 minutes after it. An event: it ended (or you woke)
// in the last 45 minutes.
function fired(x, d, M) {
  if (x.w === 'at') { const a = mins(x.at); return M >= a && M < a + 30; }
  const now = Date.now();
  if (x.ev === 'wake') { const w = wakeAt(d); return !!w && now - w >= 0 && now - w < 60 * 6e4; }
  if (running()?.c === x.ev) return false;
  return S.blocks.some(b => b.c === x.ev && b.b && now - b.b >= 0 && now - b.b < 45 * 6e4 && b.b - b.a >= 10 * 6e4);
}
export function ifStats(x, n = 30) {
  let ok = 0, no = 0; const t = today();
  for (let i = 0; i < n; i++) { const v = peekDay(addDays(t, -i))?.c?.[`if:${x.id}`]; if (v === 1) ok++; else if (v === 0) no++; }
  return { ok, no, n: ok + no };
}
function ifMoves(add, d, M) {
  for (const x of ifs()) {
    if (peekDay(d)?.c?.[`if:${x.id}`] != null || !fired(x, d, M)) continue;
    const st = ifStats(x);
    add({ k: `if-${x.id}-${d}`, pri: 58, icon: '🔀', tag: `If ${ifText(x)}`, title: x.then, why: `Your plan: if ${ifText(x)}, then ${x.then.charAt(0).toLowerCase() + x.then.slice(1)}.${st.n ? ` Done ${st.ok} of ${st.n} times in 30 days.` : ' Deciding once beats deciding every time.'}`,
      go: ['Done ✓', () => { day(d).c[`if:${x.id}`] = 1; stampDay(d); commit(); haptic(2); toast(`Done: ${x.then}`); }],
      alt: ['Not today', () => { day(d).c[`if:${x.id}`] = 0; stampDay(d); commit(); }] });
  }
}
let ifD = null;
function ifView() {
  const X = ifD, isNew = !ifs().some(x => x.id === X.id);
  return `<h3>${isNew ? 'New if-then plan' : 'Edit plan'}</h3>
    ${isNew ? `<div class="chips" style="padding:0;margin-bottom:10px">${IF_PRE.map((p, i) => `<button class="chip" data-act="if-pre" data-i="${i}">${h(p.w === 'at' ? hm(mins(p.at)) : EVN[p.ev])} → ${h(p.then)}</button>`).join('')}</div>` : ''}
    <div class="gh">If</div><div class="chips" style="padding:0">${Object.entries(EVN).map(([k, l]) => `<button class="chip${X.w === 'after' && X.ev === k ? ' on' : ''}" data-act="if-w" data-w="after" data-ev="${k}">${h(l)}</button>`).join('')}<button class="chip${X.w === 'at' ? ' on' : ''}" data-act="if-w" data-w="at">At a time</button></div>
    ${X.w === 'at' ? `<label class="fld"><span>Time</span><input type="time" data-ch="if-at" value="${X.at || '21:30'}"></label>` : ''}
    <label class="fld"><span>Then</span><input data-in="if-then" value="${h(X.then || '')}" placeholder="e.g. Shower, then one sprint" maxlength="80"></label>
    <button class="btn primary block" data-act="if-save">Save</button>${isNew ? '' : `<button class="btn block" style="margin-top:8px" data-act="if-del" data-id="${X.id}">Delete</button>`}`;
}
export function openIf(id) { const x = ifs().find(y => y.id === id); ifD = x ? { ...x } : { id: uid(), w: 'after', ev: 'duty', then: '' }; openSheet(ifView); }
ACT['if-add'] = () => openIf(null);
ACT['if-edit'] = el => openIf(el.dataset.id);
ACT['if-pre'] = el => { const p = IF_PRE[+el.dataset.i]; ifD = { ...ifD, ...p }; refreshSheet(); };
ACT['if-w'] = el => { ifD.w = el.dataset.w; if (ifD.w === 'after') { ifD.ev = el.dataset.ev; delete ifD.at; } else { ifD.at = ifD.at || '21:30'; delete ifD.ev; } refreshSheet(); };
CHANGE['if-at'] = el => { ifD.at = el.value || '21:30'; };
INPUT['if-then'] = el => { ifD.then = el.value; };
ACT['if-save'] = () => {
  const X = ifD; if (!X?.then?.trim()) return toast('Write the "then": what you\'ll do.');
  const o = { id: X.id, w: X.w, then: X.then.trim().slice(0, 80), ...(X.w === 'at' ? { at: X.at || '21:30' } : { ev: X.ev }) };
  S.lists.ifs = [...ifs().filter(x => x.id !== o.id), o]; touch('lists'); closeSheet(); haptic(2); commit(); toast(`If ${ifText(o)}, then ${o.then.charAt(0).toLowerCase() + o.then.slice(1)}`);
};
ACT['if-del'] = el => { const x = ifs().find(y => y.id === el.dataset.id); if (!x || !confirm('Delete this plan?')) return; S.lists.ifs = ifs().filter(y => y !== x); touch('lists'); closeSheet(); commit(); toast(`Deleted: ${x.then}`); };
SCREENS.ifs = {
  title: () => 'If-then plans',
  action: () => '<button class="link" data-act="if-add">Add</button>',
  render() {
    const L = ifs();
    const list = L.length ? group('Your plans', L.map(x => { const st = ifStats(x); return row({ act: 'if-edit', data: `data-id="${x.id}"`, key: `if-${x.id}`, icon: '🔀', title: `${h(x.then)}`, sub: `If ${h(ifText(x))}${st.n ? ` · done ${st.ok} of ${st.n}, 30 days` : ''}`, value: st.n ? `<b class="${st.ok / st.n >= 0.7 ? 'good-t' : st.ok / st.n < 0.4 ? 'bad-t' : ''}">${pct(st.ok / st.n)}</b>` : '' }); }), 'ifs') : card(`<p class="small" style="margin:0 0 10px;line-height:1.5">Decide once, not every evening. "If duty ends, then shower, eat and one sprint." When the moment comes, NOW shows the plan; you tap Done or Not today, and this screen counts how often it holds.</p><button class="btn primary block" data-act="if-add">Write your first one</button>`, 'if-e');
    return `${list}${L.length ? '<button class="btn block" data-act="if-add" data-key="if-add">＋ Add a plan</button>' : ''}${note('Plans written as "if X, then Y" are followed about twice as often as plain intentions. Keep the "then" small enough to start in a minute.')}${related([['rules', null, '📌', 'Rules for tomorrow', 'Decided at night, shown and checked the next day']])}`;
  },
};

/* ---------- two-minute rescue ---------- */
// A repeat that was due and not done on each of its last two due days (skips don't count).
export function rescueOf(d = today()) {
  const out = [];
  for (const rp of repeats()) {
    const key = `r:${rp.id}`; if (!dueOn(rp, d) || isDone(d, key)) continue;
    const prev = []; for (let i = 1; i <= 14 && prev.length < 2; i++) { const x = addDays(d, -i); if (!tracked(x) && !peekDay(x)) continue; if (peekDay(x)?.c?.[`x:${key}`]) continue; if (dueOn(rp, x, true)) prev.push(x); }
    if (prev.length === 2 && prev.every(x => !isDone(x, key))) out.push({ rp, key, prev });
  }
  return out;
}
function rescueMoves(add, d, M) {
  if (M < 7 * 60 || M >= 22 * 60) return;
  for (const { rp, key } of rescueOf(d).slice(0, 1)) {
    if (rp.at && slot(mins(rp.at)) > M) continue; // its time hasn't come yet
    const k = `rescue-${rp.id}-${d}`; if (isSnz(k)) continue;
    add({ k, pri: 56, icon: '🛟', tag: 'Missed twice', title: `Just 2 minutes of ${rp.name}`, why: 'Two days in a row it didn\'t happen. Two minutes now keeps it alive: when the ring fills you can stop, and you usually won\'t.',
      go: ['Start · 2 min', () => openFocus(key, true)], alt: ['Later', () => { snooze(k, 2 * 36e5); commit(); }] });
  }
}

/* ---------- focus score ---------- */
// Follow-through, 0–100, from what you planned: how much got done (40), the top 3 (25), on time
// when you answered (15), and the phone (20: full under 2 h, none at 6 h). Parts with no data
// drop out and the rest are re-weighted.
export function focusScore(d = today()) {
  const L = tasksOn(d).filter(t => t.kind === 'plan' || t.kind === 'repeat'); if (!L.length) return null;
  const c = peekDay(d)?.c || {}, parts = [];
  parts.push({ k: 'done', n: 'Done', w: 40, v: L.filter(t => isDone(d, t.key)).length / L.length, s: `${L.filter(t => isDone(d, t.key)).length} of ${L.length} planned` });
  const top = topOf(d); if (top.length) parts.push({ k: 'top', n: 'Top 3', w: 25, v: top.filter(k => isDone(d, k)).length / top.length, s: `${top.filter(k => isDone(d, k)).length} of ${top.length}` });
  const vs = L.map(t => c[`v:${t.key}`]).filter(Boolean); if (vs.length) parts.push({ k: 'time', n: 'On time', w: 15, v: vs.filter(v => v === 'ok').length / vs.length, s: `${vs.filter(v => v === 'ok').length} of ${vs.length} answered` });
  const sm = screenMins(d).total; if (sm || tracked(d)) parts.push({ k: 'phone', n: 'Phone', w: 20, v: Math.max(0, Math.min(1, (360 - sm) / 240)), s: `${dur(sm)} on screens` });
  const W = parts.reduce((a, p) => a + p.w, 0);
  return { score: Math.round(parts.reduce((a, p) => a + p.w * p.v, 0) / W * 100), parts };
}
SCREENS.fscore = {
  title: () => 'Focus score',
  render() {
    const d = today(), F = focusScore(d), L = [...Array(14)].map((_, i) => addDays(d, i - 13)), v = L.map(x => focusScore(x)?.score ?? null), a = v.slice(0, -1).filter(x => x != null);
    const avg = a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    return `${F ? card(`<div class="hstack"><b class="num" style="font-size:40px">${F.score}</b><span class="grow muted">&nbsp;today</span>${avg != null ? `<span class="small muted">usual ${avg}</span>` : ''}</div>`, 'fs-h') : card('<p class="small" style="margin:0">Plan something for today and the score starts counting.</p>', 'fs-e')}
      ${F ? group('What made it', F.parts.map(p => row({ key: `fs-${p.k}`, title: p.n, sub: p.s, value: `${Math.round(p.v * 100)}%` })), 'fs-p') : ''}
      ${sec('14 days', 'fs14')}${card(bars(v, { dayList: L, max: 100, color: 'var(--accent)', tip: x => `${x}` }), 'fs-b')}
      ${note('Done counts 40, the top 3 25, on time 15 (when you answered) and the phone 20 (full marks under 2 hours, none at 6). A part with no data that day is left out.')}
      ${related([['rules', null, '📌', 'Rules for tomorrow'], ['ifs', null, '🔀', 'If-then plans'], ['plan', null, '🗒️', 'Plan vs actual']])}`;
  },
};

/* ---------- Sunday plan ---------- */
export const weekGoals = mon => S.weeks?.[mon]?.goals || [];
let wpD = null;
function wpView() {
  const W = wpD;
  return `<h3>Plan the week of ${fmtDay(W.mon)}</h3><p class="small muted" style="margin:-4px 0 10px">Three things that would make it a good week, and the days you'll train.</p>
    ${[0, 1, 2].map(i => `<label class="fld"><span>${i + 1}.</span><input data-in="wkp-g" data-i="${i}" value="${h(W.goals[i] || '')}" placeholder="${['e.g. 500 questions', 'e.g. No missed duty', 'e.g. Call home twice'][i]}" maxlength="60"></label>`).join('')}
    <div class="gh">Gym days</div><div class="chips" style="padding:0">${[0, 1, 2, 3, 4, 5, 6].map(i => `<button class="chip${W.gym.includes(i) ? ' on' : ''}" data-act="wkp-gym" data-i="${i}">${DOW[(i + 1) % 7]}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="wkp-save">Save the week</button>`;
}
export function openWeekPlan(mon) { const w = S.weeks?.[mon] || {}; wpD = { mon, goals: [...(w.goals || [])], gym: [...(w.gymDays || [])] }; openSheet(wpView); }
ACT['wkp-open'] = el => openWeekPlan(el.dataset.mon || addDays(mondayOf(today()), 7));
INPUT['wkp-g'] = el => { wpD.goals[+el.dataset.i] = el.value; };
ACT['wkp-gym'] = el => { const i = +el.dataset.i; wpD.gym = wpD.gym.includes(i) ? wpD.gym.filter(x => x !== i) : [...wpD.gym, i].sort(); refreshSheet(); };
ACT['wkp-save'] = () => {
  const W = wpD, goals = W.goals.map(x => (x || '').trim()).filter(Boolean).slice(0, 3);
  S.weeks = { ...(S.weeks || {}), [W.mon]: { ...(S.weeks?.[W.mon] || {}), t: Date.now(), goals, gymDays: W.gym } };
  closeSheet(); haptic(2); commit(); toast(`Week of ${fmtDay(W.mon)}: ${goals.length ? plural(goals.length, 'goal') : 'no goals'}, ${plural(W.gym.length, 'gym day')}`);
};
const gymToday = d => (S.weeks?.[mondayOf(d)]?.gymDays || []).includes((parseD(d).getDay() + 6) % 7);
function weekMoves(add, d, H, M) {
  const dow = parseD(d).getDay(), nx = addDays(mondayOf(d), 7);
  if (dow === 0 && H >= 17 && !S.weeks?.[nx]?.goals && !isSnz(`wkplan-${nx}`)) add({ k: `wkplan-${nx}`, pri: 48, icon: '🗓️', tag: 'Sunday · 3 minutes', title: 'Plan next week', why: 'Three goals and your gym days. Monday morning starts with a plan instead of a decision.', go: ['Plan it', () => openWeekPlan(nx)], alt: ['Later', () => { snooze(`wkplan-${nx}`, 3 * 36e5); commit(); }] });
  if (gymToday(d) && H >= 16 && H < 22 && !S.blocks.some(b => b.c === 'gym' && b.a >= dayStart(d)) && running()?.c !== 'gym' && !isSnz(`gymday-${d}`)) add({ k: `gymday-${d}`, pri: 45, icon: '🏋️', tag: 'Gym day', title: 'You planned the gym for today', why: 'Sunday you picked today. Shoes on is the hard part; the rest follows.', go: ['Start Gym', () => { startMoment('gym'); commit(); haptic(2); }], alt: ['Not today', () => { snooze(`gymday-${d}`, 12 * 36e5); commit(); }] });
}

/* ---------- NOW ---------- */
export function driveMoves(add, d, H, M) {
  const C = candOf(d);
  if (H >= 5 && H < 12 && C.length && !topOf(d).length && !isSnz(`top3-${d}`)) add({ k: `top3-${d}`, pri: 54, icon: '🥇', tag: '60 seconds', title: 'Pick today\'s top 3', why: 'If only three things happen today, which ones? Picking now is how the day gets steered instead of drifted.', go: ['Pick 3', () => openTop(d)], alt: ['Not today', () => { snooze(`top3-${d}`, 18 * 36e5); commit(); }] });
  const top = topOf(d).map(k => taskBy(d, k)).filter(t => t && !isDone(d, t.key));
  if (H >= 13 && H < 23 && top.length && !isSnz(`top3n-${d}`)) { const t = top[0], n = topOf(d).length - top.length;
    add({ k: `top3n-${d}`, pri: 51, icon: '🥇', tag: `Top 3 · ${n} of ${topOf(d).length} done`, title: t.name, why: 'Next of today\'s top 3. Start with 2 minutes; when the ring fills, carry on or stop.', go: ['Start · 2 min', () => openFocus(t.key, true)], alt: ['Later', () => { snooze(`top3n-${d}`, 2 * 36e5); commit(); }] }); }
  ifMoves(add, d, M); rescueMoves(add, d, M); weekMoves(add, d, H, M); ruleMoves(add, d, H);
}

/* ---------- weekly image ---------- */
// One picture of the week: study, duty, gym, the Floor, focus score and each habit against its cap.
// The private habit is never drawn; under Stealth habits show by their alias.
export function weekImage(mon = mondayOf(addDays(today(), -1))) {
  // A week that hasn't started yet: last week instead (never an empty picture).
  if (mon > today()) mon = mondayOf(addDays(today(), -1));
  const D = [...Array(7)].map((_, i) => addDays(mon, i)).filter(x => x <= today());
  const study = D.map(x => paint(x).totals.study || 0), fl = D.map(x => tracked(x) ? floorPct(x) : null).filter(x => x != null);
  const gym = D.filter(x => S.blocks.some(b => b.c === 'gym' && b.a >= dayStart(x) && b.a < dayStart(addDays(x, 1)))).length;
  const du = dutyLog(Math.max(14, Math.round((dayStart(today()) - dayStart(mon)) / 864e5) + 1)).rows.filter( /* far enough back for any week */r => r.d >= mon && r.d <= D[D.length - 1]), din = du.filter(r => r.a === 'in').length, dm = du.filter(r => r.a === 'missed').length;
  const fs = D.map(x => focusScore(x)?.score).filter(x => x != null);
  const TD = D.filter(x => tracked(x));
  const hab = !TD.length ? [] : active('habits').filter(hb => !hb.vault && !hb.quiet && hb.unit !== 'min' && +hb.cap > 0).slice(0, 4).map(hb => ({ n: hb.alias || showName(hb), icon: hb.icon || '•', v: Math.round(TD.reduce((a, x) => a + countOn(x, hb.id), 0)), cap: +hb.cap * TD.length }));
  const cv = document.createElement('canvas'), W = 1080, H = 1350; cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
  const T = (t, x, y, sz, c = '#e8edf2', w = 600) => { g.fillStyle = c; g.font = `${w} ${sz}px -apple-system, system-ui, sans-serif`; g.fillText(t, x, y); };
  T('The week', 80, 140, 72, '#e8edf2', 800); T(`${fmtDay(mon)} – ${fmtDay(D[D.length - 1])}`, 80, 200, 36, '#8a96a3', 500);
  const tiles = [[dur(study.reduce((a, x) => a + x, 0)), 'studied'], [`${din}${dm ? ` · ${dm} missed` : ''}`, 'duty days'], [`${gym}`, gym === 1 ? 'gym day' : 'gym days'], [fl.length ? `${Math.round(fl.reduce((a, x) => a + x, 0) / fl.length * 100)}%` : '–', 'the Floor'], [fs.length ? `${Math.round(fs.reduce((a, x) => a + x, 0) / fs.length)}` : '–', 'focus score']];
  tiles.forEach(([v, l], i) => { const x = 80 + (i % 2) * 470, y = 290 + Math.floor(i / 2) * 190; g.fillStyle = '#151b23'; g.beginPath(); g.roundRect(x, y, 440, 160, 28); g.fill(); T(v, x + 36, y + 88, 58, '#4fd1c5', 800); T(l, x + 36, y + 132, 30, '#8a96a3', 500); });
  let y = 900; T('Study by day', 80, y, 34, '#e8edf2', 700); const mx = Math.max(60, ...study);
  study.forEach((m, i) => { const bh = Math.round(m / mx * 160); g.fillStyle = '#4c9aff'; g.beginPath(); g.roundRect(80 + i * 130, y + 200 - bh, 96, Math.max(6, bh), 14); g.fill(); T(DOW[parseD(D[i]).getDay()], 96 + i * 130, y + 245, 26, '#8a96a3', 500); });
  y = 1210; if (hab.length) T(`Against your caps, ${TD.length} tracked ${TD.length === 1 ? 'day' : 'days'}`, 80, y - 50, 26, '#8a96a3', 500); hab.forEach((x, i) => { T(`${x.icon} ${x.n}: ${x.v} / ${x.cap}`, 80 + (i % 2) * 470, y + Math.floor(i / 2) * 50, 30, x.v <= x.cap ? '#34d399' : '#ff6b6b', 600); });
  return cv;
}
export async function shareWeek(mon) {
  const cv = weekImage(mon), blob = await new Promise(r => cv.toBlob(r, 'image/png')), name = `week-${mon || 'last'}.png`;
  if (!blob) return 'failed'; // the phone couldn't make the picture (low memory)
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My week' }); return 'shared'; } catch { return 'cancelled'; } }
  const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); return 'saved';
}
ACT['wk-img'] = el => { shareWeek(el.dataset.mon || undefined).then(r => { if (r === 'saved') toast('Saved the week as an image'); else if (r === 'failed') toast("Couldn't make the picture. Try again."); }); };
