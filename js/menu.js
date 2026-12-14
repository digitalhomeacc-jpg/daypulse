// The task menu: long-press any task (or tap its ⋯) for everything you can do with it, in one
// sheet: start or stop it, done (and how long it took), later, skip, its length, its timer, edit
// it, move it to tomorrow, its history, remove it. Repeats get pause and their full editor.
import { S, h, today, addDays, fmtDay, day, peekDay, stampDay, chk, dur, hm, showName, touch } from './core.js';
import { openSheet, closeSheet, refreshSheet, toast, haptic } from './ui.js';
import { ACT, CHANGE, commit } from './act.js';
import { push } from './nav.js';
import { taskBy, isDone, tookOf, liveTask, askTime, openLater, laterTo, openLink, openRepeat, openEdit, timerOf, taskIcon, scheduleText, pauseText, autoOf, pgLink, PG_KIND, tasksOn } from './tasks.js';
import { norm } from './pva.js';

const svg = (b, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"'}>${b}</svg>`;
const IC = {
  play: svg('<path d="M8 5.6v12.8a.8.8 0 0 0 1.2.7l10-6.4a.8.8 0 0 0 0-1.4l-10-6.4A.8.8 0 0 0 8 5.6z"/>', 1),
  stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>', 1),
  done: svg('<path d="M5 12.6l4.4 4.4L19 7.4"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  later: svg('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6V12l3 2"/>'),
  skip: svg('<path d="M4.5 6.6v10.8l7.6-5.4zM12.5 6.6v10.8l7.6-5.4z"/>', 1),
};
const KIND = { plan: 'Today only', repeat: 'Repeat', floor: 'The Floor', rep: 'Personality rep', pg: 'PG27' };
const LENS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];
const mins = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };

// The task behind a key on a day, even a repeat that isn't due that day.
function taskOf(d, key) {
  const t = taskBy(d, key); if (t) return t;
  if (key.startsWith('r:')) { const rp = (S.lists.repeats || []).find(x => `r:${x.id}` === key); if (rp) return { key, kind: 'repeat', it: rp, name: rp.name, est: +rp.est || null, at: rp.at || null, wake: rp.when === 'wake' }; }
  return null;
}
// Where its length lives: the day's task, the repeat, the Floor item or the rep.
function holder(d, t) {
  if (t.kind === 'plan') return (peekDay(d)?.tasks || []).find(x => x.id === t.it.id) || null;
  const L = { repeat: 'repeats', floor: 'floor', rep: 'reps' }[t.kind];
  return L ? (S.lists[L] || []).find(x => x.id === t.it.id) || null : null;
}
const histId = t => t.kind === 'plan' ? `n:${norm(t.name)}` : t.key;

let M = null; // { d, key }
export function openMenu(d, key) { if (!taskOf(d, key)) return; M = { d, key }; openSheet(view, { cls: 'tm', onClose: () => { M = null; } }); }
function view() {
  if (!M) return ''; const { d, key } = M, t = taskOf(d, key); if (!t) return '';
  const T = today(), done = isDone(d, key), lt = liveTask(), on = lt?.key === key && lt.d === d, took = tookOf(d, key);
  const past = d < T, fut = d > T, it = t.it, skipped = chk(d, `x:${key}`), auto = autoOf(it), pg = t.kind === 'pg', m = timerOf(it);
  const at = peekDay(d)?.c?.[`l:${key}`] || t.at;
  const meta = [KIND[t.kind], t.kind === 'repeat' ? scheduleText(it) : t.wake ? '☀️ First thing' : at ? `🕐 ${hm(mins(at))}` : '', pg ? PG_KIND[t.pg?.kind] : '', !pg && t.est ? dur(t.est) : '', pauseText(it), d !== T ? (fut ? (d === addDays(T, 1) ? 'tomorrow' : fmtDay(d)) : fmtDay(d)) : ''].filter(Boolean).join(' · ');
  const Q = [];
  const measured = !['steps', 'protein', 'water', 'sleep', 'duty'].includes(auto?.k);
  if (!past && !fut && measured && !(pg && done)) Q.push(on ? [IC.stop, 'Stop', 'tm-play', ' on'] : [IC.play, 'Start', 'tm-play']);
  if (!fut) Q.push(done ? [IC.undo, 'Not done', 'tm-tick', ' dim'] : [IC.done, 'Done', 'tm-tick', ' good']);
  if (!past && !fut && !done && !['floor', 'rep'].includes(t.kind)) Q.push([IC.later, 'Later', 'tm-later', ' warn']);
  if (!past && !done && ['plan', 'repeat', 'pg'].includes(t.kind)) Q.push(skipped ? [IC.undo, 'Unskip', 'tm-skip', ' dim'] : [IC.skip, fut ? 'Skip it' : 'Skip today', 'tm-skip', ' dim']);
  const hd = holder(d, t), est = +hd?.est || null;
  const rows = [];
  if (done && measured && !pg) rows.push(['tm-took', '⏱', took ? `Took ${dur(took)}` : 'How long did it take?', took ? 'Change the time it took' : 'Give it a time: it lands on your map', '']);
  if (t.kind === 'plan') rows.push(['tm-edit', '✏️', 'Edit', 'Name, day, time and alarm, timer', '›']);
  if (t.kind === 'repeat') rows.push(['tm-edit', '✏️', 'Edit repeat', 'Schedule, time, icon, timer · pause, skip next, duplicate', '›']);
  if (t.kind === 'floor') rows.push(['tm-edit', '✏️', 'Customize the Floor', 'Rename, reorder, add or retire items', '›']);
  if (t.kind === 'rep') rows.push(['tm-edit', '✏️', 'Edit personality reps', 'Rename, add or retire reps', '›']);
  if (!pg && measured) rows.push(['tm-link', m?.icon || '⏱', `Timer: ${m ? showName(m) : 'its own'}`, 'Which Map timer its time goes to', '›']);
  if (!past && !done && (t.kind === 'plan' || pg) && d === T) rows.push(['tm-tmr', '☀️', 'Tomorrow, first thing', 'Off today; waiting for you when you wake', '']);
  rows.push(['tm-hist', '📊', 'History & analysis', 'Done rate, plan vs real time, when you start it', '›']);
  if (t.kind === 'floor') rows.push(['tm-streak', '🔥', 'Streak & calendar', 'Every day it was done or missed', '›']);
  if (t.kind === 'plan') rows.push(['tm-drop', '🗑', `Remove from ${d === T ? 'today' : fut && d === addDays(T, 1) ? 'tomorrow' : fmtDay(d)}`, 'Gone from the plan; undo from the message', '', ' bad']);
  if (t.kind === 'repeat') rows.push(['tm-delrep', '🗑', 'Delete repeat', 'Its past ticks stay in your history', '', ' bad']);
  return `<div class="tm-h" data-key="tm-h"><span class="tm-ic">${h(taskIcon(t))}</span><div class="grow"><h3>${h(t.name)}</h3><p>${h(meta)}${done ? ' · <span class="good-t">done</span>' : skipped ? ' · skipped' : on ? ' · <span class="tk-live">running</span>' : ''}</p></div></div>
    ${Q.length ? `<div class="tm-q" data-key="tm-q" style="--n:${Q.length}">${Q.map(([i, l, a, c = '']) => `<button class="${c.trim()}" data-act="${a}"><b>${i}</b>${l}</button>`).join('')}</div>` : ''}
    ${hd && !pg && measured ? `<div class="lbl">${t.kind === 'repeat' ? 'Length · every time' : t.kind === 'plan' ? 'Length · planned' : 'Length · usually'}</div>
    <div class="chips flat tm-len" data-key="tm-len">${LENS.map(n => `<button class="chip${est === n ? ' on' : ''}" data-act="tm-est" data-v="${n}">${dur(n)}</button>`).join('')}<label class="chip mins${est && !LENS.includes(est) ? ' on' : ''}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="tm-mins" value="${est && !LENS.includes(est) ? est : ''}" placeholder="Other"> min</label></div>` : ''}
    ${pg ? `<a class="btn block" href="${h(pgLink(t.pg?.k || it.pg))}" style="margin:0 0 12px">↗ Open in PG27</a>` : ''}
    <div class="card flush tm-list" data-key="tm-list">${rows.map(([a, i, ti, s, chev, c = '']) => `<button class="row" data-act="${a}"><span class="em">${h(i)}</span><span class="grow"><div class="t${c ? ' bad-t' : ''}">${h(ti)}</div><div class="s">${h(s)}</div></span>${chev ? `<span class="faint">${chev}</span>` : ''}</button>`).join('')}</div>`;
}
const cur = () => M && { ...M, t: taskOf(M.d, M.key) };
const then = fn => { const c = cur(); if (!c?.t) return; closeSheet(); setTimeout(() => fn(c), 40); };
const fake = (o) => ({ dataset: o });

ACT['tm-open'] = el => { haptic(); openMenu(el.dataset.d || today(), el.dataset.k); };
ACT['tm-play'] = () => then(({ key }) => ACT['tk-play']?.(fake({ k: key })));
ACT['tm-tick'] = () => then(({ d, key, t }) => {
  if (t.kind === 'floor') ACT.floor?.(fake({ id: t.it.id, d }));
  else if (t.kind === 'rep') ACT.rep?.(fake({ id: t.it.id, d }));
  else ACT['tk-tick']?.(fake({ k: key, d }));
});
ACT['tm-later'] = () => then(({ key }) => openLater(key));
ACT['tm-tmr'] = () => then(({ key }) => laterTo(key, 'tmr'));
ACT['tm-skip'] = () => {
  const c = cur(); if (!c?.t) return; const { d, key, t } = c, r = day(d), k = `x:${key}`, was = !!r.c[k];
  if (was) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); closeSheet();
  toast(was ? `Back on · ${t.name}` : `Skipped ${d === today() ? 'today' : fmtDay(d)} · ${t.name}`, was ? null : () => { delete day(d).c[k]; stampDay(d); commit(); });
};
function setEst(v) {
  const c = cur(); if (!c?.t) return; const hd = holder(c.d, c.t); if (!hd) return;
  if (v) hd.est = v; else delete hd.est;
  if (c.t.kind === 'plan') stampDay(c.d); else touch('lists');
  haptic(); commit(); refreshSheet();
}
ACT['tm-est'] = el => { const c = cur(); const v = +el.dataset.v; setEst(+holder(c.d, c.t)?.est === v ? null : v); };
CHANGE['tm-mins'] = el => { const v = Math.round(+el.value); setEst(v >= 1 ? Math.min(600, v) : null); };
ACT['tm-took'] = () => then(({ d, key }) => askTime(d, key));
ACT['tm-link'] = () => then(({ d, key }) => openLink(d, key));
ACT['tm-edit'] = () => then(({ d, t }) => {
  if (t.kind === 'plan') openEdit(d, t.it.id);
  else if (t.kind === 'repeat') openRepeat(t.it.id);
  else import('./views/editor.js').then(x => x.openEditor(t.kind === 'floor' ? 'floor' : 'reps'));
});
ACT['tm-hist'] = () => then(({ t }) => push('task', { id: histId(t) }));
ACT['tm-streak'] = () => then(({ t }) => push('fitem', { id: t.it.id }));
ACT['tm-drop'] = () => then(({ d, t }) => ACT['tk-drop']?.(fake({ d, id: t.it.id })));
ACT['tm-delrep'] = () => then(({ t }) => {
  const L = S.lists.repeats || [], i = L.findIndex(y => y.id === t.it.id); if (i < 0) return;
  const [gone] = L.splice(i, 1); touch('lists'); haptic(); commit();
  toast(`Deleted · ${gone.name}`, () => { L.splice(i, 0, gone); touch('lists'); commit(); });
});

// Skipped today: one row on Today brings any of them back.
export const skippedOn = d => tasksOn(d).filter(t => chk(d, `x:${t.key}`) && ['plan', 'pg'].includes(t.kind))
  .concat((S.lists.repeats || []).filter(rp => !rp.archived && chk(d, `x:r:${rp.id}`)).map(rp => ({ key: `r:${rp.id}`, kind: 'repeat', it: rp, name: rp.name })));
let SK = null;
function skView() {
  const L = SK ? skippedOn(SK) : []; if (!L.length) { setTimeout(closeSheet, 0); return ''; }
  return `<h3>Skipped today</h3><p class="lead">Tap one to put it back on today's list.</p>
    <div class="card flush" data-key="sk">${L.map(t => `<button class="row" data-act="tm-unskip" data-k="${h(t.key)}"><span class="em">${h(taskIcon(t))}</span><span class="grow"><div class="t">${h(t.name)}</div><div class="s">${KIND[t.kind]}</div></span><span class="btn sm">Bring back</span></button>`).join('')}</div>`;
}
ACT['tm-skipped'] = el => { SK = el.dataset.d || today(); haptic(); openSheet(skView, { onClose: () => { SK = null; } }); };
ACT['tm-unskip'] = el => { const d = SK || today(); delete day(d).c[`x:${el.dataset.k}`]; stampDay(d); haptic(); commit(); toast('Back on today'); };

/* ---------- long-press ---------- */
// Hold a task for half a second: it sinks a little, the phone ticks, and the menu comes up. The tap
// that ends the hold doesn't also tick it.
let LP = null, swallow = 0;
const cancel = () => { if (!LP) return; clearTimeout(LP.t); LP.el.classList.remove('lp-arm'); LP = null; };
addEventListener('pointerdown', e => {
  cancel(); if (swallow && Date.now() - swallow > 60) swallow = 0; const el = e.target.closest?.('[data-menu]');
  if (!el || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.fx, a, input')) return;
  LP = { el, x: e.clientX, y: e.clientY, id: e.pointerId, t: setTimeout(() => fire(el), 480) };
  el.classList.add('lp-arm');
}, { passive: true });
addEventListener('pointermove', e => { if (LP && e.pointerId === LP.id && Math.hypot(e.clientX - LP.x, e.clientY - LP.y) > 9) cancel(); }, { passive: true });
addEventListener('pointerup', cancel); addEventListener('pointercancel', cancel);
addEventListener('scroll', cancel, { passive: true, capture: true });
function fire(el) {
  LP = null; el.classList.remove('lp-arm'); swallow = Date.now();
  el.classList.add('lp-pop'); setTimeout(() => el.classList.remove('lp-pop'), 400);
  haptic(2); openMenu(el.dataset.d || today(), el.dataset.menu);
}
document.addEventListener('click', e => { if (swallow && Date.now() - swallow < 800) { swallow = 0; e.stopPropagation(); e.preventDefault(); } }, true);
addEventListener('contextmenu', e => { const el = e.target.closest?.('[data-menu]'); if (!el) return; e.preventDefault(); cancel(); if (Date.now() - swallow > 800) { swallow = Date.now(); haptic(2); openMenu(el.dataset.d || today(), el.dataset.menu); } });
