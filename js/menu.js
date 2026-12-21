// The task menu: long-press any task (or tap its ⋯) for everything you can do with it, in one
// sheet: start or stop it, done (and how long it took), later, skip, its length, its timer, edit
// it, move it to tomorrow, its history, remove it. Repeats get pause and their full editor.
import { slot, nowMin, S, h, today, addDays, fmtDay, day, peekDay, stampDay, chk, dur, hm, showName, touch, uid } from './core.js';
import { openSheet, closeSheet, refreshSheet, toast, haptic, CHECK } from './ui.js';
import { ACT, CHANGE, INPUT, commit, later } from './act.js';
import { push } from './nav.js';
import { taskBy, isDone, tookOf, liveTask, askTime, openLater, laterTo, openLink, openRepeat, openEdit, timerOf, taskIcon, scheduleText, pauseText, autoOf, pgLink, PG_KIND, tasksOn, mutePg, unmutePg, mutedPg, addTask, moveTask, startTask, isRoutine, routineMin, stepTimes, bumpStep, isOnFloor, setOnFloor, routinesOf, inRoutine, toggleRoutineMember, gymBox, gymProgress, nextOf, priOf, baseWeightOf, impactBarHtml, timerable, alarmOf, stepsChanged } from './tasks.js';
import { dd, entSections, dangerZone } from './dd.js';
import { gymOn, exOf } from './body.js';
import { openFocus } from './focus.js';
import { playing, routineOwns } from './player.js';
import { norm } from './pva.js';
import { groupedKeysOf, groupsOf, toggleInGroup } from './groups.js';
import { openStepSheet } from './tasks.js';
import { hooks } from './core.js';
hooks.stepGroups = { list: groupsOf, toggle: toggleInGroup };

const svg = (b, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"'}>${b}</svg>`;
const IC = {
  play: svg('<path d="M8 5.6v12.8a.8.8 0 0 0 1.2.7l10-6.4a.8.8 0 0 0 0-1.4l-10-6.4A.8.8 0 0 0 8 5.6z"/>', 1),
  stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>', 1),
  done: svg('<path d="M5 12.6l4.4 4.4L19 7.4"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  later: svg('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6V12l3 2"/>'),
  skip: svg('<path d="M4.5 6.6v10.8l7.6-5.4zM12.5 6.6v10.8l7.6-5.4z"/>', 1),
};
const KIND = { plan: 'Today only', repeat: 'Routine', floor: 'The Floor', rep: 'Personality rep', pg: 'PG27' };
const LENS = [10, 15, 30, 45, 60];
const mins = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };

// The task behind a key on a day, even a repeat that isn't due that day.
function taskOf(d, key) {
  const t = taskBy(d, key); if (t) return t;
  if (key.startsWith('r:')) { const rp = (S.lists.repeats || []).find(x => `r:${x.id}` === key); if (rp) return { key, kind: 'repeat', it: rp, name: rp.name, est: isRoutine(rp) ? routineMin(rp, d) : +rp.est || null, at: rp.at || null, wake: rp.when === 'wake' }; }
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
  const T = today(), done = isDone(d, key), lt = liveTask(), P = d === T ? playing() : null;
  const rtOn = !!P && (P.src === key || routineOwns(key));
  const on = (lt?.key === key && lt.d === d) || rtOn, took = tookOf(d, key);
  const past = d < T, fut = d > T, it = t.it, skipped = chk(d, `x:${key}`), auto = autoOf(it), pg = t.kind === 'pg', m = timerOf(it);
  const at = peekDay(d)?.c?.[`l:${key}`] || t.at;
  const miss = peekDay(d)?.c?.[`v:${key}`] === 'miss' && (!at || d !== T || nowMin() >= slot(mins(at)));
  const nf = t.kind === 'repeat' && it.n ? nextOf(it, done ? addDays(d, 1) : d) : null;
  const nx = nf ? (nf > d ? nf : addDays(d, +it.n)) : null;
  const meta = [t.kind === 'repeat' ? '' : KIND[t.kind], t.kind === 'repeat' ? scheduleText(it) : t.wake ? '☀️ First thing' : at ? `🕐 ${hm(mins(at))}` : '', pg ? PG_KIND[t.pg?.kind] : '', !pg && t.est ? dur(t.est) : '', pauseText(it), nx ? `Next ${fmtDay(nx)}` : '', d !== T ? (fut ? (d === addDays(T, 1) ? 'tomorrow' : fmtDay(d)) : fmtDay(d)) : ''].filter(Boolean).join(' · ');
  const Q = [];
  const measured = !['steps', 'protein', 'water', 'sleep', 'duty'].includes(auto?.k);
  if (!past && !fut && measured && !(pg && done) && (!miss || on)) Q.push(on ? [IC.stop, 'Stop', 'tm-play', ' on'] : [IC.play, 'Start', 'tm-play']);
  if (!fut) Q.push(done ? [IC.undo, 'Not done', 'tm-tick', ' dim'] : [IC.done, 'Done', 'tm-tick', ' good']);
  if (!past && !fut && !done && !['floor', 'rep'].includes(t.kind)) Q.push([IC.later, 'Later', 'tm-later', ' warn']);
  if (!past && !done && ['plan', 'repeat', 'pg'].includes(t.kind)) {
    Q.push(skipped ? [IC.undo, 'Unskip', 'tm-skip', ' dim'] : [IC.skip, fut ? 'Skip it' : 'Skip today', 'tm-skip', ' dim']);
  }
  const hd = holder(d, t), est = +hd?.est || null;
  const rt = t.kind === 'repeat' && hd && isRoutine(hd), named = ['plan', 'repeat', 'floor'].includes(t.kind) && hd;
  // Rules & Actions: one line each (icon · label · value ›); Category, length and time live in Identity.
  const rows = [], live = !past && !fut && measured && !pg && !done && !miss;
  if (t.kind === 'repeat') rows.push(['tm-edit', '✏️', rt ? 'Edit routine & steps' : 'Edit routine', '', '›']);
  if (t.kind === 'plan') rows.push(['tm-edit', '✏️', 'Edit everything', '', '›']);
  if (t.kind === 'floor') rows.push(['tm-step', '🧩', 'Step settings (icon, notes)', '', '›']);
  if (t.kind === 'floor') rows.push(['tm-edit', '✏️', 'Customize the Floor', '', '›']);
  if (t.kind === 'rep') rows.push(['tm-edit', '✏️', 'Edit personality reps', '', '›']);
  if (['plan', 'repeat'].includes(t.kind)) rows.push(['tm-star', '⭐', 'Important', `<span class="tgl${it.star ? ' on' : ''}" aria-hidden="true"></span>`, '', '', it.star ? 'true' : 'false']);
  if (t.kind === 'plan') rows.push(['tm-carry', '↪︎', 'Auto-carry to the next day if not done', `<span class="tgl${it.carry ? ' on' : ''}" aria-hidden="true"></span>`, '', '', it.carry ? 'true' : 'false']);
  if (live) rows.push(['tm-focus', '🎯', on ? 'Focus mode' : 'Start in Focus', '', '›']);
  if (done && measured && !pg) rows.push(['tm-took', '⏱', took ? 'Time it took' : 'How long did it take?', took ? dur(took) : '', '›']);
  if (pg && !done) rows.push(['tm-pgmute', '🙈', 'Hide until done in PG27', '', '']);
  if (['plan', 'repeat', 'floor'].includes(t.kind)) rows.push(['tm-dup', '⧉', 'Duplicate', '', '›']);
  rows.push(['tm-hist', '📊', 'History', '', '›']);
  if (t.kind === 'floor') rows.push(['tm-streak', '🔥', 'Streak & calendar', '', '›']);
  const lenOn = hd && !pg && measured && !rt, custom = est && !LENS.includes(est);
  const pri = priOf(t, d), bw = baseWeightOf(t);
  const priRow = ['plan', 'repeat', 'pg'].includes(t.kind)
    ? `<div class="tm-lenrow" data-key="tm-pri"><span class="tm-ll">Priority</span><div class="chips scroll tm-len">${[['high', 'High · ×3'], ['normal', `Normal · ×${bw}`], ['low', 'Low · ×0.5']].map(([v, lbl]) => `<button class="chip${pri === v ? ' on' : ''}" data-act="tm-pri" data-v="${v}" aria-pressed="${pri === v}">${lbl}</button>`).join('')}</div></div>`
    : '';
  // Identity & Timing.
  const cat = !pg && named && measured ? dd('ent:cat', '<span>Category</span>', `<div class="chips flat" data-key="tm-cat"><button type="button" class="chip${!hd.m ? ' on' : ''}" data-act="tm-cat" data-v="">✨ From its name${!hd.m && m ? ` · ${h(m.icon || '')} ${h(showName(m))}` : ''}</button>${timerable().map(x => `<button type="button" class="chip${hd.m === x.id ? ' on' : ''}" data-act="tm-cat" data-v="${x.id}">${h(x.icon || '')} ${h(showName(x))}</button>`).join('')}<button type="button" class="chip${hd.m === 'none' ? ' on' : ''}" data-act="tm-cat" data-v="none">None</button></div>`, { sub: m ? `${h(m.icon || '')} ${h(showName(m))}` : 'None' }) : '';
  const lenRow = lenOn ? `<div class="tm-lenrow" data-key="tm-len"><span class="tm-ll">Duration</span><div class="chips scroll tm-len">${LENS.map(n => `<button class="chip${est === n ? ' on' : ''}" data-act="tm-est" data-v="${n}">${n % 60 ? dur(n) : `${n / 60}h`}</button>`).join('')}<label class="chip mins${custom ? ' on' : ''}"><input type="number" inputmode="numeric" min="1" max="600" data-ch="tm-mins" value="${custom ? est : ''}" placeholder="1–600" aria-label="Duration in minutes (1 to 600)">${custom ? ' min' : ''}</label></div></div>` : '';
  const anchorOn = ['plan', 'repeat'].includes(t.kind) && hd && !past, atNow = t.kind === 'plan' ? (peekDay(d)?.c?.[`l:${key}`] || hd?.at) : hd?.at, wakeNow = hd?.when === 'wake';
  const anchor = anchorOn ? `<div class="tm-lenrow" data-key="tm-anc"><span class="tm-ll">When</span><div class="chips scroll tm-len">
      <button type="button" class="chip${!atNow && !wakeNow ? ' on' : ''}" data-act="tm-anc" data-v="none" aria-pressed="${!atNow && !wakeNow}">Unscheduled</button>
      <button type="button" class="chip${wakeNow ? ' on' : ''}" data-act="tm-anc" data-v="wake" aria-pressed="${wakeNow}">☀️ First thing</button>
      <label class="chip tpick${atNow && !wakeNow ? ' on' : ''}">🕐 ${atNow && !wakeNow ? hm(mins(atNow)) : 'Fixed time'}<input type="time" data-ch="tm-anct" value="${atNow && !wakeNow ? h(atNow) : ''}" aria-label="Fixed time"></label></div></div>
    ${atNow && !wakeNow ? `<button type="button" class="row tm-r" data-act="tm-alarm" role="switch" aria-checked="${alarmOf(hd) >= 0}"><span class="em">⏰</span><span class="grow t">Alarm${alarmOf(hd) > 0 ? ` · ${alarmOf(hd)} min before` : alarmOf(hd) === 0 ? ' · at the time' : ''}</span><span class="tgl${alarmOf(hd) >= 0 ? ' on' : ''}" aria-hidden="true"></span></button>` : ''}` : '';
  const identity = `${named && !pg ? `<div class="lbl">Title</div><input class="in" data-ch="tm-name" data-key="tm-name" maxlength="80" value="${h(hd.name || t.name)}" aria-label="Title" enterkeyhint="done" style="margin:8px 0 10px">` : ''}
    ${cat}${lenRow}${anchor}
    ${rt ? routineSteps(d, hd) : ''}
    ${hd && !done && !past && ['plan', 'repeat'].includes(t.kind) && m?.id === 'gym' ? (d === T && gymOn(d).length ? gymSteps(d) : gymBox(hd.gp, 'tm-gp')) : ''}
    ${t.kind === 'plan' ? subBlock(d, it) : ''}
    ${t.kind === 'plan' && (it.note || M.note) ? `<textarea class="in tm-note" data-key="tm-note" data-ch="tm-note" rows="2" maxlength="600" placeholder="A note: which ward, what to bring, the link…">${h(it.note || '')}</textarea>` : ''}
    ${pg ? `<a class="btn block" href="${h(pgLink(t.pg?.k || it.pg))}" style="margin:0 0 12px">↗ Open in PG27</a>` : ''}`;
  const membership = where(d, t, skipped, past);
  const rules = `${priRow}
    ${t.kind === 'plan' && !past ? `<div class="chips scroll tm-x" data-key="tm-x">${d !== T ? '<button class="chip" data-act="tm-today">Do it today</button>' : ''}<label class="chip tpick">📅 Move to a day<input type="date" data-ch="tm-move" min="${T}" aria-label="Move to a day"></label></div>` : ''}
    <div class="card flush tm-list" data-key="tm-list">${rows.map(([a, i, ti, v, chev, , pr]) => `<button class="row tm-r" data-act="${a}"${pr ? ` role="switch" aria-checked="${pr}"` : ''}><span class="em">${h(i)}</span><span class="grow t">${h(ti)}</span>${v ? `<span class="rv">${v}</span>` : ''}${chev ? `<span class="faint">${chev}</span>` : ''}</button>`).join('')}</div>`;
  const danger = t.kind === 'plan' ? dangerZone('todo', { k: key, d }, t.name, 'Deletes this to-do and its time, skip and Focus Set place. Undo brings it back.')
    : t.kind === 'repeat' ? dangerZone('routine', { k: key, d }, t.name, `Deletes this routine on every day. ${rt ? 'Its steps stay as items (on the Floor or in your library).' : ''} Past days keep their history. Undo brings it back.`)
    : t.kind === 'floor' ? dangerZone('lib', { id: it.id, d }, t.name, 'Removes it from the Floor, every routine and any Focus Set. Past ticks stay in your history. Undo brings it all back.')
    : '';
  return `<div class="tm-h" data-key="tm-h"><span class="tm-ic">${h(taskIcon(t))}</span><div class="grow"><h3>${h(t.name)}</h3><p>${h(meta)}${done ? ' · <span class="good-t">done</span>' : skipped ? ' · hidden today' : on ? ` · <span class="tk-live">${rtOn && P.p ? 'paused' : 'running'}</span>` : ''}</p></div></div>
    ${Q.length ? `<div class="tm-q" data-key="tm-q" style="--n:${Q.length}">${Q.map(([i, l, a, c = '']) => `<button class="${c.trim()}" data-act="${a}"><b>${i}</b>${l}</button>`).join('')}</div>` : ''}
    ${on ? `<button type="button" class="btn block tm-notnow" data-key="tm-notnow" data-act="tm-notnow">✕ Stop timer · don't count</button>` : ''}
    ${impactBarHtml(d, t)}
    ${entSections({ identity, membership, rules, danger })}`;
}
// Membership & Placement: the Floor, any number of Routines, today's Focus Sets, and Show Today.
// Leaving one only takes it out of that one: the to-do / item itself is never deleted here.
function where(d, t, skipped, past) {
  const chip = (a, id, lbl, v) => `<button type="button" class="chip${v ? ' on' : ''}" data-act="${a}" data-id="${h(id)}" aria-pressed="${v}">${v ? '✓ ' : ''}${h(lbl)}</button>`;
  const gs = groupsOf(d), inG = gs.filter(g => g.keys.includes(t.key));
  const sets = ['floor', 'plan', 'repeat', 'pg'].includes(t.kind) ? dd('ent:sets', '<span>In Focus Set</span>', `<div class="chips flat" data-key="tm-wg">${gs.map(g => chip('tm-gtog', g.id, g.name, g.keys.includes(t.key))).join('')}<button type="button" class="chip" data-act="grp-add-for" data-d="${d}" data-k="${h(t.key)}">＋ New Focus Set</button></div>`, { sub: inG.length ? h(inG.map(g => g.name).join(', ')) : 'None' }) : '';
  const showT = ['plan', 'repeat', 'pg', 'floor'].includes(t.kind) && !past ? `<button type="button" class="row tm-r" data-act="tm-show" role="switch" aria-checked="${!skipped}"><span class="em">📅</span><span class="grow t">Show ${d === today() ? 'Today' : fmtDay(d)}</span><span class="tgl${skipped ? '' : ' on'}" aria-hidden="true"></span></button>` : '';
  if (!['floor', 'plan', 'repeat'].includes(t.kind) || (t.kind === 'repeat' && isRoutine(t.it))) return showT || sets ? `<div class="card flush tm-where" data-key="tm-where">${showT}</div>${sets}` : '';
  const on = isOnFloor(t), rts = routinesOf(), inR = rts.filter(rp => inRoutine(rp, t));
  return `<div class="card flush tm-where" data-key="tm-where">
    <button type="button" class="row tm-r" data-act="tm-onfloor" role="switch" aria-checked="${on}"><span class="em">🧼</span><span class="grow t">On the Floor</span><span class="tgl${on ? ' on' : ''}" aria-hidden="true"></span></button>${showT}</div>
    ${dd('ent:rts', '<span>In Routine</span>', `<div class="chips flat" data-key="tm-wr">${rts.length ? rts.map(rp => chip('tm-rtog', rp.id, rp.name, inRoutine(rp, t))).join('') : '<span class="faint small">No routines yet</span>'}</div>`, { sub: inR.length ? h(inR.map(x => x.name).join(', ')) : 'None' })}
    ${sets}
    <p class="hint">Leaving the Floor, a Routine or a Focus Set only takes it out of that one. The item stays.</p>`;
}
ACT['tm-onfloor'] = () => { const c = cur(); if (!c?.t) return; const on = isOnFloor(c.t); if (!setOnFloor(c.t, !on)) return; haptic(); commit(); refreshSheet(); toast(on ? 'Off the Floor · still in its routines' : 'On the Floor'); };
ACT['tm-rtog'] = el => { const c = cur(); const rp = c?.t && (S.lists.repeats || []).find(x => x.id === el.dataset.id); if (!rp) return; const r = toggleRoutineMember(rp, c.t); if (r === 'last') { toast('A routine needs at least one step'); return; } haptic(); commit(); refreshSheet(); toast(r === 'in' ? `Added to ${rp.name}` : `Removed from ${rp.name} · kept as a to-do`); };
ACT['tm-gtog'] = el => { const c = cur(); if (!c?.t) return; const r = toggleInGroup(c.d, el.dataset.id, c.key); if (r == null) return; haptic(); commit(); refreshSheet(); toast(r ? 'Added to the Focus Set' : 'Out of the Focus Set · the item is kept'); };
// A routine's steps right in its menu: each one's time and length (− / +); the routine's length is
// their sum. Add, reorder or remove them in Edit repeat.
function routineSteps(d, rp) {
  const L = stepTimes(rp, d), sum = L.reduce((a, x) => a + x.min, 0), first = L[0]?.at;
  return `<div class="lbl">Steps · ${dur(sum)}${first != null ? ` · ${hm(first)}–${hm(first + sum)}` : ''}</div>
    <div class="card flush tm-steps" data-key="tm-steps">${L.map((x, i) => `<div class="row" data-key="tms-${i}-${h(x.f || x.n)}"><span class="em">${h(x.icon)}</span><span class="grow"><div class="t">${h(x.n)}</div>${x.at != null ? `<div class="s num">${hm(x.at)}</div>` : ''}</span>
      <span class="rp-mn"><button class="iconbtn sm" data-act="tm-smin" data-i="${i}" data-v="-1" aria-label="A minute less">−</button><b class="num">${x.min}m</b><button class="iconbtn sm" data-act="tm-smin" data-i="${i}" data-v="1" aria-label="A minute more">+</button></span></div>`).join('')}
      <button class="row" data-act="tm-edit"><span class="em faint">＋</span><span class="grow"><span class="link">Add, reorder or remove steps</span></span><span class="faint">›</span></button></div>`;
}
// Today's session in a gym to-do's menu: each exercise and its sets so far; the one on now first.
function gymSteps(d) {
  const G = gymOn(d), p = gymProgress(d);
  return `<div class="lbl">Workout · ${p.done} of ${p.n} done</div>
    <div class="card flush tm-steps" data-key="tm-gym">${G.map(e => { const s = (e.s || []).length, n = e.t?.sets || 3, ok = s >= n; return `<div class="row${ok ? ' done' : ''}" data-key="tmg-${e.x}"><span class="em">${ok ? '✓' : e === p.cur ? '▶' : '·'}</span><span class="grow"><div class="t">${h(exOf(e.x)?.n || e.x)}</div><div class="s num">${s}/${n} sets${e.t ? ` · ${e.t.reps} reps` : ''}</div></span></div>`; }).join('')}
      <button class="row" data-act="tm-gymgo"><span class="em faint">🏋️</span><span class="grow"><span class="link">Open the Gym screen</span></span><span class="faint">›</span></button></div>`;
}
ACT['tm-gymgo'] = () => { closeSheet(); push('gym'); };
ACT['tm-gp'] = el => { const c = cur(); const hd = c?.t && holder(c.d, c.t); if (!hd) return; if (el.dataset.v === 'next') delete hd.gp; else hd.gp = el.dataset.v; if (c.t.kind === 'plan') stampDay(c.d); else touch('lists'); haptic(); commit(); refreshSheet(); };
let smT = 0;
ACT['tm-smin'] = el => { const c = cur(); const rp = c?.t && holder(c.d, c.t); if (!rp || !bumpStep(rp, +el.dataset.i, +el.dataset.v)) return; touch('lists'); haptic(); clearTimeout(smT); smT = setTimeout(commit, 250); refreshSheet(); };
// A one-off task's checklist: tick the steps, add one, hold the × to remove. Ticking the last one
// asks whether the task is done.
function subBlock(d, it) {
  const L = it.sub || []; if (!L.length && !M.sub) return '';
  const n = L.filter(x => x.done).length;
  return `<div class="lbl">Checklist <span class="faint num">${n}/${L.length}</span></div><div class="card flush tm-sub" data-key="tm-sub">${L.map((x, i) => `<div class="frow" data-key="tms-${x.id}"><button class="row${x.done ? ' on done' : ''}" data-act="tm-sub" data-i="${i}"><span class="chk">${CHECK}</span><span class="grow"><div class="t">${h(x.n)}</div></span></button><button class="fx" data-act="tm-subdel" data-i="${i}" aria-label="Remove ${h(x.n)}">×</button></div>`).join('')}
    <div class="row tm-subadd"><span class="em faint">＋</span><input class="in bare" data-ch="tm-subadd" maxlength="80" placeholder="Add a step" enterkeyhint="done"></div></div>`;
}
const cur = () => M && { ...M, t: taskOf(M.d, M.key) };
// The menu slides away first, then the action runs: still one undoable tap (label kept generic, so a private name never shows).
const then = (fn, label = 'Task') => { const c = cur(); if (!c?.t) return; closeSheet(); later(label, () => fn(c)); };
const fake = (o) => ({ dataset: o });

ACT['tm-open'] = el => {
  haptic(); const k = el.dataset.k || '', d = el.dataset.d || today();
  // A routine step's row (st:<routine key>:<index>) opens that step's settings.
  const st = /^st:(.+):(\d+)$/.exec(k); if (st) { ACT['ent-open']?.(fake({ type: 'step', k: st[1], i: st[2], d })); return; }
  openMenu(d, k);
};
// Identity & Timing.
const saveHd = (c, hd) => { if (c.t.kind === 'plan') stampDay(c.d); else touch('lists'); };
CHANGE['tm-name'] = el => {
  const c = cur(); const hd = c?.t && holder(c.d, c.t); const v = el.value.trim(); if (!hd || !v || v === hd.name) return;
  hd.name = v.slice(0, c.t.kind === 'plan' ? 80 : 40);
  // A Floor item's name is also its name in every routine that has it as a step.
  if (c.t.kind === 'floor') for (const rp of S.lists.repeats || []) for (const s of rp.steps || []) if ((s.f || s.ref) === hd.id) s.n = hd.name;
  saveHd(c, hd); haptic(); commit(); refreshSheet();
};
ACT['tm-cat'] = el => { const c = cur(); const hd = c?.t && holder(c.d, c.t); if (!hd) return; const v = el.dataset.v; if (v) hd.m = v; else delete hd.m; saveHd(c, hd); haptic(); commit(); refreshSheet(); };
function setAnchor(c, v, at) {
  const hd = holder(c.d, c.t); if (!hd) return;
  const r = c.t.kind === 'plan' ? day(c.d) : null;
  if (r) delete r.c[`l:${c.key}`];
  if (v === 'wake') { delete hd.at; hd.when = 'wake'; }
  else if (v === 'at' && at) { hd.at = at; delete hd.when; }
  else { delete hd.at; delete hd.when; }
  if (r) stampDay(c.d); else touch('lists');
  haptic(); commit(); refreshSheet();
}
ACT['tm-anc'] = el => { const c = cur(); if (c?.t) setAnchor(c, el.dataset.v); };
CHANGE['tm-anct'] = el => { const c = cur(); if (c?.t && /^\d{1,2}:\d{2}$/.test(el.value)) setAnchor(c, 'at', el.value); };
ACT['tm-alarm'] = () => { const c = cur(); const hd = c?.t && holder(c.d, c.t); if (!hd) return; if (alarmOf(hd) >= 0) hd.alarm = -1; else delete hd.alarm; saveHd(c, hd); haptic(); commit(); refreshSheet(); };
// Rules & Actions.
ACT['tm-carry'] = () => { const c = planIt(); if (!c?.it) return; if (c.it.carry) delete c.it.carry; else c.it.carry = 1; stampDay(c.d); haptic(); commit(); refreshSheet(); toast(c.it.carry ? 'Auto-carry on: moves to the next day if not done' : 'Auto-carry off'); };
// Membership: Show Today (the same skip as "Skip today", without closing the sheet).
ACT['tm-show'] = () => { const c = cur(); if (!c?.t) return; const r = day(c.d), k = `x:${c.key}`; if (r.c[k]) delete r.c[k]; else r.c[k] = 1; stampDay(c.d); haptic(); commit(); refreshSheet(); toast(r.c[k] ? `Hidden ${c.d === today() ? 'today' : fmtDay(c.d)} · ${c.t.name} (kept)` : `Back on · ${c.t.name}`); };
ACT['tm-play'] = () => then(({ key }) => ACT['tk-play']?.(fake({ k: key })), 'Started');
ACT['tm-notnow'] = () => {
  const c = cur(); if (!c?.t) return;
  closeSheet();
  notNowLive(c.key);
  toast('Stopped · nothing counted');
};
ACT['tm-tick'] = () => then(({ d, key, t }) => {
  if (t.kind === 'floor') ACT.floor?.(fake({ id: t.it.id, d }));
  else if (t.kind === 'rep') ACT.rep?.(fake({ id: t.it.id, d }));
  else ACT['tk-tick']?.(fake({ k: key, d }));
}, 'Done');
ACT['tm-later'] = () => then(({ key }) => openLater(key));
ACT['tm-skip'] = () => {
  const c = cur(); if (!c?.t) return; const { d, key, t } = c, r = day(d), k = `x:${key}`, was = !!r.c[k];
  if (was) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); closeSheet();
  toast(was ? `Back on · ${t.name}` : `Skipped ${d === today() ? 'today' : fmtDay(d)} · ${t.name}`, was ? null : () => { delete day(d).c[k]; stampDay(d); commit(); });
};
// "Hide until done in PG27": gone from every list here until PG27 reports it done (or you restore it).
export function hidePg(pk, it, then) {
  if (!pk) return;
  mutePg(pk, it); haptic(); commit();
  toast(`Hidden until done in PG27 · ${it?.t || it?.name || 'item'}`, () => { unmutePg(pk); commit(); then?.(); });
}
ACT['tm-pgmute'] = () => { const c = cur(); if (!c?.t || c.t.kind !== 'pg') return; const pk = c.t.pg?.k || c.t.it?.pg; closeSheet(); hidePg(pk, { t: c.t.name }); };
ACT['pg-unmute'] = el => { unmutePg(el.dataset.k); haptic(); commit(); refreshSheet(); toast('Back on your lists'); };
function setEst(v) {
  const c = cur(); if (!c?.t) return; const hd = holder(c.d, c.t); if (!hd) return;
  if (v) hd.est = v; else delete hd.est;
  if (c.t.kind === 'plan') stampDay(c.d); else touch('lists');
  haptic(); commit(); refreshSheet();
}
ACT['tm-est'] = el => { const c = cur(); const v = +el.dataset.v; setEst(+holder(c.d, c.t)?.est === v ? null : v); };
CHANGE['tm-mins'] = el => { const v = Math.round(+el.value); setEst(v >= 1 ? Math.min(600, v) : null); };
ACT['tm-pri'] = el => {
  const c = cur(); if (!c?.t) return; const v = el.dataset.v;
  if (c.t.kind === 'pg') {
    const r = day(c.d), k = `pri:${c.key}`;
    if (v === 'normal') delete r.c[k]; else r.c[k] = v;
    stampDay(c.d);
  } else {
    const hd = holder(c.d, c.t); if (!hd) return;
    if (v === 'normal') delete hd.pri; else hd.pri = v;
    if (c.t.kind === 'plan') stampDay(c.d); else touch('lists');
  }
  haptic(); commit(); refreshSheet();
};
ACT['tm-took'] = () => then(({ d, key }) => askTime(d, key));
ACT['tm-link'] = () => then(({ d, key }) => openLink(d, key));
ACT['tm-edit'] = () => then(({ d, t }) => {
  if (t.kind === 'plan') openEdit(d, t.it.id);
  else if (t.kind === 'repeat') openRepeat(t.it.id);
  else import('./views/editor.js').then(x => x.openEditor(t.kind === 'floor' ? 'floor' : 'reps'));
});
const planIt = () => { const c = cur(); return c?.t?.kind === 'plan' ? { ...c, it: (peekDay(c.d)?.tasks || []).find(x => x.id === c.t.it.id) } : null; };
ACT['tm-star'] = () => { const c = cur(); if (!c?.t) return; const it = c.t.kind === 'plan' ? planIt()?.it : (S.lists.repeats || []).find(x => x.id === c.t.it.id); if (!it) return; if (it.star) delete it.star; else it.star = 1; if (c.t.kind === 'plan') stampDay(c.d); else touch('lists'); haptic(2); commit(); refreshSheet(); toast(it.star ? `⭐ ${c.t.name} · to the top` : `${c.t.name} · back in its place`); };
ACT['tm-dup'] = () => {
  const c = cur(); if (!c?.t) return;
  if (c.t.kind === 'repeat' || c.t.kind === 'floor') {
    const L = c.t.kind === 'repeat' ? (S.lists.repeats ||= []) : (S.lists.floor ||= []), src = L.find(x => x.id === c.t.it.id); if (!src) return;
    const n = { ...JSON.parse(JSON.stringify(src)), id: c.t.kind === 'floor' ? `f${uid()}` : uid(), name: `${src.name} copy`.slice(0, 40) }; delete n.grad;
    L.push(n); if (n.steps) stepsChanged(n); touch('lists'); haptic(2); commit(); toast(`Duplicated · ${n.name}`);
    openMenu(c.d, `${c.t.kind === 'floor' ? 'f' : 'r'}:${n.id}`); return;
  }
  ACT['tm-dup-plan']();
};
ACT['tm-dup-plan'] = () => then(({ d, t }) => { const n = addTask(d, t.name, t.est, t.it.m, { ...t.it, sub: (t.it.sub || []).map(x => ({ id: uid(), n: x.n })) }); if (t.it.alarm != null) n.alarm = t.it.alarm; haptic(2); commit(); toast(`Duplicated · ${n.name}`, () => { day(d).tasks = day(d).tasks.filter(x => x !== n); stampDay(d); commit(); }); }, 'Duplicated');
CHANGE['tm-note'] = el => { const c = planIt(); if (!c?.it) return; const v = el.value.trim(); if (v) c.it.note = v.slice(0, 600); else delete c.it.note; stampDay(c.d); commit(); };
CHANGE['tm-subadd'] = el => { const c = planIt(); if (!c?.it) return; const v = el.value.trim(); if (!v) return; el.value = ''; c.it.sub = [...(c.it.sub || []), { id: uid(), n: v.slice(0, 80) }]; stampDay(c.d); haptic(); commit(); refreshSheet(); setTimeout(() => document.querySelector('.sheet [data-ch="tm-subadd"]')?.focus(), 60); };
ACT['tm-sub'] = el => {
  const c = planIt(); const x = c?.it?.sub?.[+el.dataset.i]; if (!x) return;
  if (x.done) delete x.done; else x.done = 1; stampDay(c.d); haptic(x.done ? 2 : 1); commit(); refreshSheet();
  if (x.done && c.it.sub.every(y => y.done) && !isDone(c.d, c.key)) toast('Every step done. Tick the task?', () => { closeSheet(); ACT['tk-tick']?.(fake({ k: c.key, d: c.d })); }, 'Tick it');
};
ACT['tm-subdel'] = el => { const c = planIt(); if (!c?.it?.sub) return; c.it.sub.splice(+el.dataset.i, 1); if (!c.it.sub.length) delete c.it.sub; stampDay(c.d); haptic(); commit(); refreshSheet(); };
CHANGE['tm-move'] = el => { const c = planIt(); const to = el.value; if (!c?.it || !to || to === c.d) return; const from = c.d; closeSheet(); moveTask(from, c.it.id, to < today() ? today() : to); haptic(2); commit(); toast(`Moved to ${to === addDays(today(), 1) ? 'tomorrow' : fmtDay(to)} · ${c.t.name}`, () => { moveTask(to, c.it.id, from); commit(); }); };
ACT['tm-today'] = () => { const c = planIt(); if (!c?.it) return; closeSheet(); moveTask(c.d, c.it.id, today()); haptic(2); commit(); toast(`On today · ${c.t.name}`); };
ACT['tm-focus'] = () => then(({ key }) => openFocus(key), 'Focus');
ACT['tm-hist'] = () => then(({ t }) => push('task', { id: histId(t) }));
ACT['tm-streak'] = () => then(({ t }) => push('fitem', { id: t.it.id }));

// Skipped today: one row on Today brings any of them back (excludes grouped & inboxed items).
export const skippedOn = d => {
  const gKeys = groupedKeysOf(d);
  return tasksOn(d).filter(t => chk(d, `x:${t.key}`) && !chk(d, `ib:${t.key}`) && !gKeys.has(t.key) && ['plan', 'pg'].includes(t.kind))
    .concat((S.lists.repeats || []).filter(rp => !rp.archived && chk(d, `x:r:${rp.id}`) && !chk(d, `ib:r:${rp.id}`) && !gKeys.has(`r:${rp.id}`)).map(rp => ({ key: `r:${rp.id}`, kind: 'repeat', it: rp, name: rp.name })))
    .concat((S.lists.floor || []).filter(f => !f.archived && f.onFloor !== false && chk(d, `x:f:${f.id}`)).map(f => ({ key: `f:${f.id}`, kind: 'floor', it: f, name: f.name })));
};
let SK = null;
function skView() {
  const L = SK ? skippedOn(SK) : [], hid = mutedPg(); if (!L.length && !hid.length) { setTimeout(closeSheet, 0); return ''; }
  return `<h3>Skipped today</h3>${L.length ? '<p class="lead">Tap one to put it back on today\'s list.</p>' : ''}
    ${L.length ? `<div class="card flush" data-key="sk">${L.map(t => `<button class="row" data-act="tm-unskip" data-k="${h(t.key)}"><span class="em">${h(taskIcon(t))}</span><span class="grow"><div class="t">${h(t.name)}</div><div class="s">${KIND[t.kind]}</div></span><span class="btn sm">Bring back</span></button>`).join('')}</div>` : ''}
    ${hid.length ? `<h3 style="margin-top:14px">Hidden PG27 items</h3><p class="lead">Hidden here until you finish them in PG27.</p><div class="card flush" data-key="hid">${hid.map(m => `<button class="row" data-act="pg-unmute" data-k="${h(m.k)}"><span class="em">🙈</span><span class="grow"><div class="t">${h(m.n)}</div><div class="s">PG27</div></span><span class="btn sm">Restore</span></button>`).join('')}</div>` : ''}`;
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

/* ---------- swipe a task ---------- */
// Swipe a task row right to tick it, left for Later (today) or to skip it. The row follows your
// finger over a coloured backing that says what letting go will do; short of the mark it springs back.
// Today's rows (data-swipe-row) are gestures.js's: there left finds the next free gap by itself.
let SW = null;
const MARK = 88;
addEventListener('pointerdown', e => {
  const r = e.target.closest?.('.frow.tk-r'); SW = null;
  if (!r || r.hasAttribute('data-swipe-row') || e.pointerType === 'mouse' || e.clientX < 30 || e.target.closest('input, a, .tk-more') || r.closest('.sheet')) return;
  SW = { r, x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0, on: false };
}, { passive: true });
addEventListener('pointermove', e => {
  if (!SW || e.pointerId !== SW.id) return; const dx = e.clientX - SW.x, dy = e.clientY - SW.y;
  if (!SW.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { SW = null; return; } if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.6) return; SW.on = true; cancel(); SW.r.classList.add('sw-on'); }
  const done = isDone(SW.r.dataset.d || today(), SW.r.dataset.menu), d = SW.r.dataset.d || today();
  const can = dx > 0 ? true : d >= today() && !done;
  SW.dx = can ? (Math.abs(dx) > MARK ? Math.sign(dx) * (MARK + (Math.abs(dx) - MARK) * 0.35) : dx) : dx * 0.15;
  SW.r.style.setProperty('--sx', `${SW.dx.toFixed(1)}px`);
  SW.r.dataset.sw = SW.dx > 0 ? (done ? 'undo' : 'done') : d === today() ? 'later' : 'skip';
  const arm = Math.abs(SW.dx) >= MARK * 0.98 && can; if (arm !== !!SW.arm) { SW.arm = arm; SW.r.classList.toggle('sw-arm', arm); if (arm) haptic(); }
}, { passive: true });
const swEnd = (e, cancelled = false) => {
  if (!SW || e.pointerId !== SW.id) return; const { r, on, arm, dx } = SW; SW = null; if (!on) return;
  swallow = Date.now(); r.classList.remove('sw-on', 'sw-arm'); r.classList.add('sw-back'); r.style.setProperty('--sx', '0px');
  setTimeout(() => { r.classList.remove('sw-back'); delete r.dataset.sw; }, 260);
  // Taken away by the system (a call, a scroll it claimed): springs back, does nothing.
  if (!arm || cancelled) return; const d = r.dataset.d || today(), key = r.dataset.menu;
  if (dx > 0) ACT['tk-tick']?.(fake(d === today() ? { k: key } : { k: key, d }));
  else if (d === today()) openLater(key);
  else { const x = day(d); x.c[`x:${key}`] = 1; stampDay(d); haptic(); commit(); toast(`Skipped ${fmtDay(d)}`, () => { delete day(d).c[`x:${key}`]; stampDay(d); commit(); }); }
};
addEventListener('pointerup', swEnd); addEventListener('pointercancel', e => { if (SW?.on) swEnd(e, true); else SW = null; });

ACT['tm-step'] = () => { const c = cur(); if (c?.t?.kind === 'floor') openStepSheet(c.t.it.id, null, 'Menu'); };
