// Planned vs actual: today's plan on Today, each day's on its Day page, and the screen that
// learns how long things really take you.
import { studyWeek } from '../coach.js';
import { slot, S, h, today, addDays, fmtDay, parseD, dur, peekDay, chk, showName, plural, hm, modeOf, DOW, touch, uid, minOfDay, nowMin } from '../core.js';
import { CHECK, ICON, haptic, toast } from '../ui.js';
import { SCREENS } from '../nav.js';
import { ACT, app, commit } from '../act.js';
import { PG27_PATH } from '../config.js';
import { pgToday, pgAhead, pgLinked, internBalance } from '../pg27.js';
import { go, row, group, card, sec, stats, note, related, bars, days, avg, pct } from './kit.js';
import { tasksOn, isDone, tookOf, liveTask, pgItem, timerOf, leftFrom, usualOf, taskIcon, autoOf, autoProg, isRoutine, routineMin, scheduleText, repeats, dueOn, pgLink, PG_KIND, alarmRow, alarmOf, PRESETS, openRepeat, doctorWeek, pauseText, orderOf, orderedAt, gymProgress, gymPlanFor } from '../tasks.js';
import { exOf, planOf } from '../body.js';
import { allTasks, startStats, norm } from '../pva.js';
import { skippedOn } from '../menu.js';
import { canCopy } from '../templates.js';
import { chainFrom, playing, routineStepDone, routineStepSkipped, routineOwns, routineProgress, firstStartOf } from '../player.js';
import { stepsOf } from '../tasks.js';
import { dd } from '../dd.js';
import { internCount } from './duty.js';
import { topStrip, focusScore } from './drive.js';

// What was planned for a day: your tasks and PG27's list (its lectures and revisions are planned
// time too); not routines, the Floor, or the goals that tick themselves.
const plans = d => tasksOn(d).filter(t => t.kind === 'pg' || ((t.kind === 'plan' || (t.kind === 'repeat' && !t.it.items?.length)) && !autoOf(t.it)));
// Which tier a task sits in: routines (on the Floor card), today, PG27, ticks-itself, this week.
export const isChore = it => !!it?.n || (it?.days?.length > 0 && it.days.length <= 2);
// A chore at a time (Laundry at 6p, with its alarm), or on its own day, is today's to-do; one that's
// overdue or "any day now" stays in This week.
const choreWeek = t => isChore(t.it) && !t.at && (!!t.it.n || !t.since || t.since < today());
export const tierOf = t => t.kind === 'pg' || (t.kind === 'plan' && t.it.pg) ? 'pg' : t.kind === 'repeat' ? (isRoutine(t.it) ? 'routine' : choreWeek(t) ? 'week' : autoOf(t.it) ? 'auto' : 'today') : t.kind === 'plan' ? (autoOf(t.it) ? 'auto' : 'today') : t.kind;
const atOf = (d, t) => peekDay(d)?.c?.[`l:${t.key}`] || t.at || null;
const mins = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
// A timed task today whose time has come and gone with no tick, no timer and no answer: it needs a
// check, not a place in "still planned". 'miss' when you said so; 'ask' when nobody has.
export function passedOf(d, t, live = liveTask()) {
  if (d !== today() || isDone(d, t.key) || t.wake || t.kind === 'pg' || (live?.key === t.key && live.d === d)) return null;
  const prog = routineProgress(d, t);
  if (prog?.allSkipped) return 'miss';
  // Started or settled partial is not "passed".
  if (prog?.settled || (prog?.done || 0) > 0 || routineOwns(t.key) || tookOf(d, t.key) > 0) return null;
  const at = atOf(d, t); if (!at) return null;
  const v = peekDay(d)?.c?.[`v:${t.key}`]; const M = nowMin();
  /* A 'missed' saved before its time came (an end-of-day routine read as last night's) doesn't count. */
  if (v === 'miss') return M >= slot(mins(at)) ? 'miss' : null; if (v || tookOf(d, t.key)) return null; return M >= slot(mins(at)) + Math.max(10, t.est || 30) ? 'ask' : null;
}
// First-thing tasks, then timed ones by their time, then the rest; done ones sink.
export const order = (d, L) => [...L].sort((a, b) => (isDone(d, a.key) - isDone(d, b.key)) || ((b.it.star ? 1 : 0) - (a.it.star ? 1 : 0)) || ((b.wake ? 1 : 0) - (a.wake ? 1 : 0)) || ((atOf(d, a) ? slot(mins(atOf(d, a))) : 1e4) - (atOf(d, b) ? slot(mins(atOf(d, b))) : 1e4)));
// "45m planned · took 52m (+7m)", or the live timer, or which timer it runs.
// A gym to-do: where the session is ("Upper A · 2 of 6 · next Biceps curl 3×10"), or the workout it will load.
function gymBit(d, t) {
  const p = gymProgress(d), P = p && planOf(peekDay(d)?.gymT || '');
  if (p) return `🏋️ ${P ? `${h(P[1])} · ` : ''}${p.done} of ${p.n}${p.cur ? ` · next ${h(exOf(p.cur.x)?.n || p.cur.x)}${p.cur.t ? ` ${p.cur.t.sets}×${p.cur.t.reps}` : ''}` : ' · all done'}`;
  const W = gymPlanFor(t, d); return W ? `🏋️ ${h(W[1])} · ${W[3] ? W[3].items.length : W[2].length} exercises` : '';
}
export function taskSub(d, t, live = liveTask()) {
  const done = isDone(d, t.key), took = tookOf(d, t.key), m = timerOf(t.it), gb = m?.id === 'gym' && !done && d === today() ? gymBit(d, t, live) : '';
  const prog = routineProgress(d, t), settledPart = !!prog?.partialSettled, allSk = !!prog?.allSkipped;
  const partial = !done && !!(prog && prog.done > 0 && prog.done < prog.total), stepTxt = prog && prog.done > 0 && !done ? `${prog.done}/${prog.total} steps` : '';
  const st0 = firstStartOf(d, t.key), at0 = atOf(d, t);
  if (live?.key === t.key && live.d === d) return `${at0 && st0 != null ? `🕐 ${hm(mins(at0))} · started ${hm(st0)} · ` : ''}<span class="tk-live">⏱ <span class="num" data-since="${live.a}"></span>${took - Math.round((Date.now() - live.a) / 6e4) > 0 ? ` + ${dur(took - Math.round((Date.now() - live.a) / 6e4))}` : ''}</span>${t.est ? ` of ${dur(t.est)}` : ''}${stepTxt ? ` · ${stepTxt}` : ''}${gb ? ` · ${gb}` : ''}`;
  // Open in the routine player (its current step's own timer may be another task's): say so.
  if (!done && d === today() && routineOwns(t.key)) return `${at0 ? `🕐 ${hm(mins(at0))}${st0 != null ? ` · started ${hm(st0)}` : ''} · ` : ''}<span class="tk-live">▶︎ playing now</span>${stepTxt ? ` · ${stepTxt}` : ''}${took ? ` · ${dur(took)} so far` : ''}`;
  const gap = t.est && took ? took - t.est : null;
  const g = gap == null ? '' : Math.abs(gap) < 3 ? ' <span class="good-t">on plan</span>' : gap > 0 ? ` <span class="${gap > t.est * 0.25 ? 'bad-t' : 'warn-t'}">+${dur(gap)}</span>` : ` <span class="good-t">−${dur(-gap)}</span>`;
  const bits = [], at = atOf(d, t), short = +peekDay(d)?.c?.[`s:${t.key}`] || 0, ap = autoOf(t.it) ? autoProg(t.it, d) : null;
  if (t.wake && !done) bits.push('☀️ First thing');
  else if (at && !done) {
    if (settledPart) bits.push(`🕐 ${hm(mins(at))}${st0 != null ? ` · started ${hm(st0)}` : ''}`);
    else if (allSk) bits.push(`🕐 ${hm(mins(at))} · <span class="faint">⏭ skipped today</span>`);
    else { const ps = passedOf(d, t, live); bits.push(`🕐 ${hm(mins(at))}${at !== t.at && t.at ? ' (moved)' : ''}${st0 != null ? ` · started ${hm(st0)}` : ''}${ps === 'miss' ? ' · <span class="bad-t">✗ missed</span>' : ps ? ' · <span class="warn-t">passed: did you?</span>' : alarmOf(t.it) >= 0 && t.kind !== 'pg' ? ' ⏰' : ''}`); }
  } else if (!done && allSk) bits.push('<span class="faint">⏭ skipped today</span>');
  if (t.kind === 'pg') bits.push(h(t.pg?.s || PG_KIND[t.pg?.kind] || 'PG27'));
  if (at && !done && orderOf(t.it)) { const oa = orderedAt(d, t.key); bits.push(oa ? `<span class="good-t">🛵 ordered ${hm(minOfDay(oa))}</span>` : `🛵 order by ${hm((mins(at) - orderOf(t.it) + 1440) % 1440)}`); }
  if (t.since && t.since < d && !done) bits.push(`<span class="warn-t">due since ${t.since === addDays(d, -1) ? 'yesterday' : fmtDay(t.since)}</span>`);
  if (gb) bits.push(gb);
  if (ap) { bits.push(`${ap.done ? '✓ ' : ''}${h(ap.text)} · ${h(ap.src)}`); return bits.join(' · '); }
  if (short && !done) bits.push(`short version ${dur(short)}`);
  if (t.it.from && t.it.from !== d) bits.push(`from ${fmtDay(t.it.from)}`);
  if (done && at && st0 != null) bits.push(`🕐 ${hm(mins(at))} · started ${hm(st0)}`);
  if (done && took) bits.push(`${t.est ? `${dur(t.est)} planned · ` : ''}took ${dur(took)}${g}`);
  else if (took) bits.push(`took ${dur(took)}${t.est ? ` of ${dur(t.est)}` : ''}`);
  else if (t.est) bits.push(`${dur(t.est)}`);
  if (settledPart) bits.push(`<span class="part-pill">◐ ${prog.done}/${prog.total} done</span>`);
  else if (stepTxt) bits.push(partial ? `<span class="part-t">◐ ${stepTxt}</span>` : stepTxt);
  if (!done && !took && t.kind !== 'pg' && !at && !t.wake) bits.push(m ? `${m.icon || '⏱'} ${h(showName(m))}` : '⏱ its own timer');
  if (t.it.moved) bits.push(`moved to ${fmtDay(t.it.moved)}`);
  return bits.join(' · ');
}
// A task row: tap to tick (or stop it if it's running); ▶ starts its timer.
// Minutes from now until bedtime (your shutdown time + 30 min, else 11:30 pm).
export const awakeLeft = () => { const now = new Date(), M = now.getHours() * 60 + now.getMinutes(), s = S.settings.shutdown ? (+S.settings.shutdown.split(':')[0] * 60 + +S.settings.shutdown.split(':')[1] + 30) % 1440 : 1410; const end = s < 240 ? s + 1440 : s; return Math.max(0, end - (M < 240 ? M + 1440 : M)); };
// Small marks after a task's name: it has a note, and how far its checklist is.
const tkBadges = it => `${it.note ? '<i class="tk-b" aria-label="Has a note">📝</i>' : ''}${it.sub?.length ? `<i class="tk-b num${it.sub.every(x => x.done) ? ' good-t' : ''}" aria-label="Checklist">☑︎${it.sub.filter(x => x.done).length}/${it.sub.length}</i>` : ''}`;
export function taskRow(d, t, live = liveTask()) {
  const done = isDone(d, t.key), on = live?.key === t.key && live.d === d, past = d < today(), miss = passedOf(d, t, live) === 'miss';
  const prog = routineProgress(d, t), partial = !done && !!prog?.partial, settledPart = !!prog?.partialSettled, settled = !!prog?.settled;
  return `<div class="frow tk-r${on ? ' run' : ''}" data-key="tk-${t.key}" data-menu="${h(t.key)}"${d !== today() ? ` data-d="${d}"` : ''}><button class="row${done ? ' on done' : ''}" data-act="tk-tick" data-k="${h(t.key)}"${past ? ` data-d="${d}"` : ''}>
      <span class="chk${partial ? ` part${settledPart ? ' settled' : ''}` : ''}"${partial ? ` style="--p:${Math.round(prog.done / prog.total * 100)}%"` : ''}>${CHECK}</span><span class="em">${h(taskIcon(t))}</span>
      <span class="grow"><div class="t">${t.it.star ? '<i class="tk-star" aria-label="Important">★</i>' : ''}${h(t.name)}${tkBadges(t.it)}</div><div class="s">${taskSub(d, t, live)}</div>${(ap => ap && !ap.done && ap.frac > 0 ? `<i class="tk-bar"><i style="width:${Math.round(ap.frac * 100)}%"></i></i>` : '')(autoOf(t.it) ? autoProg(t.it, d) : null)}</span></button>
    ${t.kind === 'pg' || t.it.pg ? `<a class="fx pg-go" href="${h(pgLink(t.pg?.k || t.it.pg))}" aria-label="Open in PG27">↗</a>` : ''}${past || (miss && !on) || (settled && !on) || (done && t.kind === 'pg') || ['steps', 'protein', 'water', 'sleep', 'duty'].includes(autoOf(t.it)?.k) ? '' : `<button class="fx tk-play${on ? ' on' : ''}" data-act="tk-play" data-k="${h(t.key)}" aria-label="${on ? 'Stop' : 'Start'} ${h(t.name)}">${on ? '■' : '▶'}</button>`}<button class="fx tk-more" data-act="tm-open" data-k="${h(t.key)}"${d !== today() ? ` data-d="${d}"` : ''} aria-label="More for ${h(t.name)}"><i></i><i></i><i></i></button></div>`;
}
export const totals = d => { const P = plans(d); return { n: P.length, done: P.filter(t => isDone(d, t.key)).length, est: P.reduce((a, t) => a + (t.est || 0), 0), took: tasksOn(d).reduce((a, t) => a + tookOf(d, t.key), 0), doneEst: P.filter(t => isDone(d, t.key)).reduce((a, t) => a + (t.est || 0), 0) }; };

// now.js hands over its "are you on it?" card (no import cycle).
export const autoAskRef = { fn: null };

/* ---------- Today ---------- */
// Three tiers. The basics (Floor + routines) sit on the Floor card; here: today's tasks (first
// thing, timed, the rest), PG27's list one tap down, habits that tick themselves; then this week.
export function planCard(d = today()) {
  const all = tasksOn(d).filter(t => !chk(d, `x:${t.key}`)), live = liveTask(), left = leftFrom(d), H = new Date().getHours(), sk = d === today() ? skippedOn(d) : [];
  const by = k => all.filter(t => tierOf(t) === k);
  const main = order(d, by('today')), autos = by('auto'), pg = by('pg');
  // The goals that tick themselves (steps, water, protein, study hours...) aren't to-dos: they sit on
  // one line under the list, and the count is what you planned.
  // PG27's list for the day counts with the rest: it's planned time like any to-do.
  const counted = [...main, ...pg], done = counted.filter(t => isDone(d, t.key)).length;
  // Done without a timer still counts its planned minutes (you did it; there's just no clock on it).
  const est = counted.reduce((a, t) => a + (t.est || 0), 0), took = counted.reduce((a, t) => a + (tookOf(d, t.key) || (isDone(d, t.key) ? t.est || 0 : 0)), 0);
  const fs = d === today() && H >= 12 ? focusScore(d) : null;
  const head = counted.length ? `<span class="end num">${fs ? `<button class="pill fs-pill" ${go('fscore')} aria-label="Focus score ${fs.score}">🎯 ${fs.score}</button> ` : ''}${done}/${counted.length}${est ? ` · ${dur(took)} of ${dur(est)}` : ''}</span>` : '';
  const empty = !main.length ? `<button class="row tk-empty" data-act="tk-new"><span class="em">🗒️</span><span class="grow"><div class="t">${H < 14 ? 'What does today need?' : 'What\'s left for today?'}</div><div class="s">Add what today needs: first thing after waking, at a time (with an alarm), or whenever. Each gets a timer.</div></span><span class="faint">${ICON.chev}</span></button>` : '';
  const y = addDays(d, -1), cp = d === today() && main.length < 2 && canCopy(y, d), tp = (S.lists.tpl || []).length;
  const quick = d === today() && (cp || (tp && !main.length)) ? `<div class="chips flat tk-quick" data-key="tk-quick">${cp ? `<button class="chip" data-act="tk-copy" data-f="${y}" data-d="${d}">⧉ Copy yesterday's plan</button>` : ''}${tp ? `<button class="chip" data-act="tpl-open" data-d="${d}">📋 From a template</button>` : ''}</div>` : '';
  const passed = main.filter(t => passedOf(d, t, live) === 'ask');
  const awake = d === today() ? awakeLeft() : null, need = counted.filter(t => !isDone(d, t.key) && !t.wake && !passedOf(d, t, live)).reduce((a, t) => a + Math.max(0, (t.est || 0) - tookOf(d, t.key)), 0);
  const over = awake != null && need > awake + 15 ? need - awake : 0;
  const chk1 = passed.length ? `<button class="link small" data-act="bl-next" data-d="${d}">${passed.length === 1 ? `${h(passed[0].name)} passed: did you?` : `${passed.length} passed: did you?`}</button>` : '';
  const fit = awake != null && (need || chk1) ? `<p class="hint tk-fit${over ? ' bad-t' : ''}" data-key="tk-fit">${over ? `⚠️ Overplanned: ${dur(need)} left to do, ${dur(awake)} of your day left. Move ${dur(over)} to tomorrow, or shorten something.` : need ? `${dur(need)} still planned${pg.some(t => !isDone(d, t.key)) ? ' (PG27 included)' : ''} · ${dur(awake)} of your day left` : `Nothing else planned · ${dur(awake)} of your day left`}${chk1 ? ` · ${chk1}` : ''}</p>` : '';
  return `<div class="sec" data-key="plan-h"><button class="sec-l" ${go('plan')}>To do<span class="faint">${ICON.chev}</span></button>${head}<button class="iconbtn sm bl-go" ${go('flow')} aria-label="Flow: the day as it moves">🌊</button></div>${fit}${d === today() ? topStrip(d) : ''}
  <div class="card flush" data-key="plan">${d === today() ? runRow(d) : ''}${empty}${quick}${main.map(t => taskRow(d, t, live)).join('')}
    ${pgDrop(d, pg, live)}
    ${autoLine(d, autos)}
    ${d === today() ? alarmRow() : ''}
    ${left.length ? `<button class="row tk-left" data-act="tk-carry"><span class="em">↪︎</span><span class="grow"><div class="t">${plural(left.length, 'task')} left from ${left[0].d === addDays(d, -1) ? 'yesterday' : fmtDay(left[0].d)}</div><div class="s">${h(left.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="btn sm">Move here</span></button>` : ''}
    ${sk.length ? `<button class="row tk-sk" data-key="tk-sk" data-act="tm-skipped"><span class="em faint">⏭</span><span class="grow"><div class="s">${plural(sk.length, 'thing')} skipped today: ${h(sk.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="link small">Bring back</span></button>` : ''}
    ${main.length ? `<button class="row" data-act="tk-new"><span class="em faint">＋</span><span class="link">Add a task</span></button>` : ''}
    ${H >= 17 ? tomorrowRow(d) : ''}</div>
  ${weekCard(d)}`;
}
// The goals that tick themselves, at a glance: a tidy grid of tiles, each with its progress; tap
// one for its menu. Water has its own + (a glass) so the commonest log is one tap from here.
// The Gym tile: ▶ Start loads the workout and opens it (exercise → sets → rest → next); running,
// it shows where you are and opens the session; a day with no workout ticks by hand.
function gymAdd(d, t) {
  const lt = liveTask(), on = lt?.key === t.key, p = gymProgress(d);
  if (on || p) return `<button class="ta-add" ${go('gym')} aria-label="Open the workout">${p ? `🏋️ ${p.done}/${p.n}` : '🏋️ Open'}</button>`;
  return `<button class="ta-add" data-act="tk-play" data-k="${h(t.key)}" aria-label="Start: ${h(t.name)}">▶ Start</button>`;
}
function gymShort(d, t) {
  const p = gymProgress(d); if (p) return p.cur ? `next ${h(exOf(p.cur.x)?.n || p.cur.x)}` : 'all done';
  const W = gymPlanFor(t, d); return W ? h(W[1]) : '';
}
export function autoLine(d, L) {
  if (!L.length) return '';
  const IC = { steps: '👣', water: '💧', protein: '🍗', study: '📚', sleep: '😴', gym: '🏋️', duty: '🩺' };
  const it = L.map(t => {
    const p = autoProg(t.it, d), k = autoOf(t.it)?.k; if (!p) return '';
    // Water: a glass in one tap. Gym (and any goal no sensor can see): ticked by hand in one tap.
    const add = d === today() && !p.done ? (k === 'water' ? `<button class="ta-add" data-act="water" aria-label="Log a glass of water">＋${+S.settings.glass || 250}</button>`
      : k === 'gym' ? gymAdd(d, t) : '') : '';
    return `<div class="ta${p.done ? ' on' : ''}" data-key="ta-${h(t.key)}"><button class="ta-b" data-act="tm-open" data-k="${h(t.key)}"${d !== today() ? ` data-d="${d}"` : ''}>
      <span class="ta-i">${p.done ? '✓' : IC[k] || h(taskIcon(t))}</span><span class="ta-t"><b>${h(t.name)}</b><small class="num">${k === 'gym' && !p.done && d === today() ? gymShort(d, t) || h(p.text) : h(p.text.replace(/ steps$/, ''))}</small></span>
      <i class="ta-bar"><i style="width:${Math.round((p.frac || 0) * 100)}%"></i></i></button>${add}</div>`;
  }).join('');
  if (!it) return '';
  const n = L.filter(t => autoProg(t.it, d)?.done).length;
  return `<div class="tk-auto" data-key="tk-auto"><div class="ta-h"><span>Ticks itself</span><span class="faint num">${n} of ${L.length}</span></div><div class="ta-g">${it}</div></div>`;
}
// One Start for what's next: the run of tasks back to back (or what's playing now).
export function runRow(d) {
  const P = playing();
  if (P) { const x = P.steps[P.i]; return `<button class="row tk-run on" data-key="tk-run" data-act="pl-open"><span class="em">${h(x?.icon || '▶︎')}</span><span class="grow"><div class="t">${h(P.name)} · ${h(x?.n || '')}</div><div class="s">Step ${P.i + 1} of ${P.steps.length}${P.p ? ' · paused' : ''}</div></span><span class="btn sm">Open</span></button>`; }
  const L = chainFrom(d); if (L.length < 2) return '';
  const mins = L.reduce((a, t) => a + (t.est || 0), 0);
  return `<button class="row tk-run" data-key="tk-run" data-act="pl-run"><span class="em">▶︎</span><span class="grow"><div class="t">${h(L.slice(0, 4).map(t => t.name).join(' → '))}${L.length > 4 ? ' …' : ''}</div><div class="s">One after another${mins ? ` · about ${dur(mins)}` : ''} · Next ticks each and marks your schedule</div></span><span class="btn sm primary">Start</span></button>`;
}
// PG27's list for today, folded into one row; tap it open.
export function pgDrop(d, pg, live) {
  // Planned tomorrow in PG27 after midnight: today's list is empty only because PG27's is for tomorrow.
  const ahead = !pgToday(d) && pgLinked() && d === today() ? pgAhead(d) : null;
  if (ahead) return `<a class="row pg-dd" data-key="pg-dd" href="${PG27_PATH}"><span class="em">📚</span><span class="grow"><div class="t">PG27 · ${parseD(ahead).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} plan ready</div><div class="s">Starts when you wake</div></span><span class="faint">↗</span></a>`;
  if (!pgToday(d)) return pgLinked() && d === today() ? `<a class="row pg-dd" data-key="pg-dd" href="${PG27_PATH}"><span class="em">📚</span><span class="grow"><div class="t">PG27 today</div><div class="s">Open PG27 once today and its revisions, lectures and study blocks show up here.</div></span><span class="faint">↗</span></a>` : '';
  if (!pg.length) return '';
  const open = !!S.ui.pgOpen, left = pg.filter(t => !isDone(d, t.key)), m = left.reduce((a, t) => a + (t.est || 0), 0);
  const kindOf = t => (t.pg || pgItem(d, t.it.pg))?.kind || 'new';
  const kinds = Object.entries(left.reduce((o, t) => { o[kindOf(t)] = (o[kindOf(t)] || 0) + 1; return o; }, {})).map(([k, n]) => `${n} ${({ rev: n > 1 ? 'revisions' : 'revision', new: n > 1 ? 'lectures' : 'lecture', blk: n > 1 ? 'blocks' : 'block', mis: 'mistakes' })[k] || k}`).join(' · ');
  const L = order(d, pg);
  return `<button class="row pg-dd${open ? ' on' : ''}" data-key="pg-dd" data-act="pg-dd" aria-expanded="${open}"><span class="em">📚</span><span class="grow"><div class="t">PG27 today <span class="num faint">${pg.length - left.length}/${pg.length}</span></div><div class="s">${left.length ? `${kinds}${m ? ` · ${dur(m)} left` : ''}` : '<span class="good-t">All done in PG27</span>'}</div></span><span class="pg-car">${ICON.chev}</span></button>
    ${open ? `<div class="pg-list" data-key="pg-list">${L.map(t => taskRow(d, t, live)).join('')}<a class="row pg-open" href="${PG27_PATH}"><span class="em faint">↗</span><span class="link">Open PG27</span></a></div>` : ''}`;
}
ACT['pg-dd'] = () => { S.ui.pgOpen = !S.ui.pgOpen; haptic(); app.render(); };
// After 5 pm: what tomorrow starts with, and a way to plan it now.
export function tomorrowRow(d) {
  const t = addDays(d, 1), T = tasksOn(t).filter(x => x.kind === 'plan' || (x.kind === 'repeat' && (x.wake || x.at))).sort((a, b) => (a.wake ? -1 : atOf(t, a) ? slot(mins(atOf(t, a))) : 1e4) - (b.wake ? -1 : atOf(t, b) ? slot(mins(atOf(t, b))) : 1e4)), first = T.filter(x => x.wake);
  return `<button class="row tk-tmr-row" data-act="tk-new" data-d="${t}"><span class="em">🌙</span><span class="grow"><div class="t">${T.length ? `Tomorrow: ${plural(T.length, 'thing')} planned` : 'Plan tomorrow'}</div><div class="s">${first.length ? `First thing: ${h(first.map(x => x.name).join(', '))}` : T.length ? h(T.slice(0, 3).map(x => x.name).join(' · ')) : 'Pick what you\'ll do first thing after waking. It\'ll be waiting.'}</div></span><span class="btn sm">Add</span></button>`;
}
// The next day a repeat is due after d.
export const nextDue = (rp, d) => { for (let i = 1; i <= 60; i++) { const x = addDays(d, i), u = dueOn(rp, x); if (u && u.since === x) return x; } return null; };
// Weekly chores and every-few-days ones: due now (and since when), then the rest of the week.
export function weekCard(d) {
  if (d !== today()) return '';
  const rs = repeats().filter(isChore);
  if (!rs.length) return `<button class="card tap slim" data-key="wk-empty" ${go('repeats')}><span class="em">🧺</span><span class="grow"><b>Weekly chores & routines</b> <span class="muted">Laundry, room deep clean, bedsheets, groceries, a morning routine with a time and its own timer.</span></span><span class="faint">${ICON.chev}</span></button>`;
  const due = order(d, tasksOn(d).filter(t => tierOf(t) === 'week')), live = liveTask();
  const onToday = new Set(tasksOn(d).filter(t => t.kind === 'repeat').map(t => t.it.id));
  const up = rs.filter(rp => !onToday.has(rp.id)).map(rp => ({ rp, x: nextDue(rp, d) })).filter(o => o.x && o.x <= addDays(d, 6)).sort((a, b) => a.x < b.x ? -1 : 1);
  const nd = due.filter(t => isDone(d, t.key)).length;
  if (!due.length && !up.length) return '';
  return `<div class="sec" data-key="wk-h"><button class="sec-l" ${go('repeats')}>This week<span class="faint">${ICON.chev}</span></button>${due.length ? `<span class="end num">${nd}/${due.length} today</span>` : ''}</div>
  <div class="card flush" data-key="wk">${due.map(t => taskRow(d, t, live)).join('')}
    ${up.map(({ rp, x }) => `<button class="row wk-up" data-key="wk-${rp.id}" data-act="rp-edit" data-id="${rp.id}" data-menu="r:${rp.id}"><span class="em">${h(rp.icon || '🔁')}</span><span class="grow"><div class="t">${h(rp.name)}</div><div class="s">${x === addDays(d, 1) ? 'Tomorrow' : DOW[parseD(x).getDay()]}${rp.est ? ` · ${dur(rp.est)}` : ''}</div></span><span class="faint">${ICON.chev}</span></button>`).join('')}
    ${!due.length && !up.length ? '<div class="row"><span class="em">✨</span><span class="grow"><div class="s">Nothing due this week.</div></span></div>' : ''}</div>`;
}
// A routine (brush + shower + skincare under one name, one time, one timer) on the Floor card.
export function routineRow(d, t, live = liveTask()) {
  // Its steps, each ticked in this routine (a Brush shared with the Night routine has its own tick here).
  const items = stepsOf(t.it, d), prog = routineProgress(d, t);
  const P = playing(), mine = P?.src === t.key, miss = passedOf(d, t, live) === 'miss';
  const go_ = d === today() && !isDone(d, t.key) && !prog?.settled && (!miss || mine) ? `<button class="chip rt-go${mine ? ' on' : ''}" data-act="${mine ? 'pl-open' : 'pl-start'}" data-k="${h(t.key)}">${mine ? `▶︎ Playing · step ${P.i + 1}` : `▶︎ Start · ${items.length} steps`}</button>` : '';
  return `${taskRow(d, t, live)}<div class="rt-items" data-key="rti-${t.key}">${go_}${items.map(s => { const dn = routineStepDone(d, t, s), sk = !dn && routineStepSkipped(d, t, s); return `<button class="chip${dn ? ' on' : sk ? ' sk' : ''}" data-act="rt-step" data-k="${h(t.key)}"${d !== today() ? ` data-d="${d}"` : ''} ${s.f || s.ref ? `data-f="${h(s.f || s.ref)}"` : `data-n="${h(s.n)}"`}>${sk ? '⏭ ' : ''}${h(s.icon || '•')} ${h(s.n)}</button>`; }).join('')}</div>`;
}
// A routine on Today as one compact dropdown: its title, steps done of all, total time, ▶ and ⋯.
// Open, each step is a row: the circle ticks it, the rest of the row (or its ⋯) opens its settings.
export function routineDD(d, t, live = liveTask()) {
  const items = stepsOf(t.it, d), prog = routineProgress(d, t), T = today();
  const P = playing(), mine = P?.src === t.key, miss = passedOf(d, t, live) === 'miss';
  const dn = items.filter(s => routineStepDone(d, t, s)).length, mins = isRoutine(t.it) ? routineMin(t.it, d) : +t.est || 0;
  const settled = isDone(d, t.key) || !!prog?.settled;
  const at = peekDay(d)?.c?.[`l:${t.key}`] || t.at;
  const play = d === T && !settled && (!miss || mine) ? `<button type="button" class="chip rt-go${mine ? ' on' : ''}" data-act="${mine ? 'pl-open' : 'pl-start'}" data-k="${h(t.key)}" aria-label="${mine ? 'Open the player' : `Start ${h(t.name)}`}">${mine ? `▶︎ ${P.i + 1}/${items.length}` : '▶︎'}</button>` : '';
  const more = `<button type="button" class="dd-more" data-act="ent-open" data-type="routine" data-k="${h(t.key)}" data-d="${d}" aria-label="${h(t.name)} settings">⋯</button>`;
  const head = `<span class="em">${h(taskIcon(t))}</span><b class="dd-n">${h(t.name)}</b>`;
  const sub = `${dn}/${items.length}${mins ? ` · ${dur(mins)}` : ''}${t.wake ? ' · ☀️' : /^\d{1,2}:\d{2}$/.test(at || '') ? ` · ${hm(+at.split(':')[0] * 60 + +at.split(':')[1])}` : ''}`;
  const body = items.map((s, i) => {
    const ok = routineStepDone(d, t, s), sk = !ok && routineStepSkipped(d, t, s);
    const ref = s.f || s.ref ? `data-f="${h(s.f || s.ref)}"` : `data-n="${h(s.n)}"`;
    return `<div class="frow rt-st" data-key="rts-${h(t.key)}-${i}" data-menu="st:${h(t.key)}:${i}" data-d="${d}"><button type="button" class="row${ok ? ' on done' : ''}" data-act="rt-step" data-k="${h(t.key)}"${d !== T ? ` data-d="${d}"` : ''} ${ref} aria-pressed="${ok}" aria-label="${h(s.n)}${ok ? ', done' : ''}"><span class="chk">${CHECK}</span><span class="em">${h(s.icon || '•')}</span><span class="grow"><div class="t">${h(s.n)}</div><div class="s num">${sk ? '⏭ skipped · ' : ''}${s.min ? dur(+s.min) : ''}</div></span></button><button type="button" class="fx dd-more" data-act="ent-open" data-type="step" data-k="${h(t.key)}" data-i="${i}" data-d="${d}" aria-label="${h(s.n)} settings">⋯</button></div>`;
  }).join('') || '<div class="row"><span class="grow s faint">No steps yet. Add them from ⋯.</span></div>';
  return dd(`rt:${t.key}`, head, body, { cls: `dd-rt${settled ? ' done' : ''}`, side: `${play}${more}`, sub });
}
// The task-only live card (tasks whose timer isn't a Map timer).
export function liveTaskCard() {
  const lt = liveTask(); if (!lt || lt.m) return '';
  const t = tasksOn(lt.d).find(x => x.key === lt.key); if (!t) return '';
  if (lt.auto) return autoAskRef.fn ? autoAskRef.fn(t, lt.a, null) : '';
  return `<div class="card live" data-key="live-t" style="--c:var(--accent)"><span class="em">⏱</span><span class="grow"><b>${h(t.name)}</b><small><span class="num" data-since="${lt.a}"></span>${t.est ? ` · planned ${dur(t.est)}` : ''}</small></span><button class="btn sm fo-go" data-act="tk-focus" data-k="${h(lt.key)}" aria-label="Focus mode">🎯</button><button class="btn sm" data-act="tk-pause">Pause</button><button class="btn sm primary" data-act="tk-done">Done</button></div>`;
}

/* ---------- a Day page ---------- */
export function planGroup(d) {
  const P = plans(d), done = tasksOn(d).filter(t => t.kind !== 'plan' && tookOf(d, t.key));
  if (!P.length && !done.length) return d === today() ? '' : '';
  const T = totals(d);
  return `${sec('Plan vs actual', 'dplan', P.length ? `${T.done}/${T.n} done${T.est ? ` · ${dur(T.took)} of ${dur(T.est)}` : ''}` : '')}
    <div class="card flush" data-key="dplan">${P.map(t => taskRow(d, t)).join('')}
    ${done.map(t => row({ key: `dtk-${t.key}`, icon: h(taskIcon(t)), title: h(t.name), sub: t.est ? `${dur(t.est)} usual` : 'Timed', value: dur(tookOf(d, t.key)), chev: false })).join('')}
    <button class="row" ${go('pday', { d })}><span class="em">📊</span><span class="grow"><div class="t">Plan against the clock</div><div class="s">Planned times and lengths vs the timers that ran</div></span><span class="faint">${ICON.chev}</span></button>
    ${d === today() ? '' : `<button class="row" data-act="tk-new" data-d="${d}"><span class="em faint">＋</span><span class="link">Add what you did</span></button>`}</div>`;
}

/* ---------- the screen ---------- */
// Estimates vs reality over the last 28 days: done planned tasks with both numbers.
function learn(end = today(), n = 28) {
  const rows = [];
  for (let i = 0; i < n; i++) { const d = addDays(end, -i); for (const t of plans(d)) { const took = tookOf(d, t.key); if (isDone(d, t.key) && t.est && took) rows.push({ d, t, took, est: t.est, m: timerOf(t.it) }); } }
  const sum = k => rows.reduce((a, x) => a + x[k], 0);
  const ratio = rows.length >= 3 ? sum('took') / sum('est') : null;
  const by = {}; for (const x of rows) { const k = x.m?.id || '_'; const o = by[k] ||= { m: x.m, est: 0, took: 0, n: 0 }; o.est += x.est; o.took += x.took; o.n++; }
  return { rows, ratio, within: rows.length ? rows.filter(x => x.took <= x.est * 1.1).length / rows.length : null, by: Object.values(by).filter(o => o.n >= 2).sort((a, b) => b.took / b.est - a.took / a.est) };
}
const ratioLine = r => r == null ? 'Do a few planned tasks with a timer and this learns how long things really take you.'
  : r > 1.15 ? `Things take you <b>${r.toFixed(1)}×</b> what you plan. Plan a 45-minute task as ${dur(Math.round(45 * r / 5) * 5)}, and the day stops running over.`
  : r < 0.85 ? `You finish in <b>${Math.round(r * 100)}%</b> of the time you plan. You can plan more into a day.`
  : `Your plans are honest: things take <b>${r.toFixed(2)}×</b> what you plan.`;
SCREENS.plan = { title: () => 'Plan vs actual', action: () => '<button class="link" data-act="tk-new">Add</button>', render() {
  const d = today(), T = totals(d), L = learn(d), D = days(14), live = liveTask();
  const doneV = D.map(x => { const P = plans(x); return P.length ? Math.round(P.filter(t => isDone(x, t.key)).length / P.length * 100) : null; });
  const tookV = D.map(x => { const m = tasksOn(x).reduce((a, t) => a + tookOf(x, t.key), 0); return m ? Math.round(m) : null; });
  const pushed = {}; for (let i = 0; i < 28; i++) for (const t of peekDay(addDays(d, -i))?.tasks || []) if ((t.moves || 0) >= 2) pushed[t.name.toLowerCase()] = Math.max(pushed[t.name.toLowerCase()] || 0, t.moves);
  const fl = tasksOn(d).filter(t => t.kind !== 'plan').map(t => ({ t, u: usualOf(t.key, d) })).filter(x => x.u);
  const past = D.slice(0, -1).reverse().filter(x => plans(x).length || tasksOn(x).some(t => +peekDay(x)?.tm?.[t.key]));
  return `${stats([[`${T.done}/${T.n}`, 'done today'], [T.est ? dur(T.est) : '–', 'planned'], [dur(T.took), 'on tasks'], [L.ratio == null ? '–' : `${L.ratio.toFixed(1)}×`, 'plan → real', L.ratio > 1.3 ? 'bad-t' : L.ratio && L.ratio <= 1.1 ? 'good-t' : '']])}
    ${plans(d).length ? `<div class="card flush" data-key="pl-today">${plans(d).map(t => taskRow(d, t, live)).join('')}<button class="row" ${go('pday', { d })}><span class="em">📊</span><span class="grow"><div class="t">Today: plan against the clock</div><div class="s">When each started vs when you planned it</div></span><span class="faint">${ICON.chev}</span></button></div>` : ''}
    ${card(`<p class="small" style="margin:0;line-height:1.5">${ratioLine(L.ratio)}${L.within != null ? ` ${pct(L.within)} of your planned tasks finish inside the plan.` : ''}</p>`, 'pl-l')}
    ${L.by.length ? group('By Category', L.by.map(o => row({ id: o.m ? 'ptimer' : undefined, p: o.m ? { m: o.m.id } : undefined, key: `pl-m-${o.m?.id || 'own'}`, icon: h(o.m?.icon || '⏱'), title: h(o.m ? showName(o.m) : 'No group'), sub: `${plural(o.n, 'task')} · planned ${dur(o.est)}, took ${dur(o.took)}`, value: `<span class="${o.took / o.est > 1.3 ? 'bad-t' : o.took / o.est <= 1.1 ? 'good-t' : 'warn-t'}">${(o.took / o.est).toFixed(1)}×</span>`, chev: !!o.m || false })), 'pl-by') : ''}
    ${sec('Planned tasks done', 'pl-d', '% a day, 2 weeks')}${card(bars(doneV, { dayList: D, max: 100, goal: 100, color: 'var(--accent)', tip: v => `${v}% of the plan done` }), 'pl-db')}
    ${sec('Time on tasks', 'pl-t', 'timed or told, 2 weeks')}${card(bars(tookV, { dayList: D, color: 'var(--violet)', tip: v => dur(v) }), 'pl-tb')}
    ${Object.keys(pushed).length ? group('Pushed again and again', Object.entries(pushed).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => row({ id: 'task', p: { id: `n:${norm(k)}` }, key: `pl-p-${k.replace(/\W/g, '')}`, icon: '↪︎', title: h(k[0].toUpperCase() + k.slice(1)), sub: `Moved ${n} times. Do 10 minutes of it first thing, or drop it.` })), 'pl-push') : ''}
    ${fl.length ? group('How long your Floor and reps take', fl.map(({ t, u }) => row({ id: 'task', p: { id: t.key }, key: `pl-f-${t.key}`, icon: h(taskIcon(t)), title: h(t.name), sub: timerOf(t.it) ? `${h(showName(timerOf(t.it)))} group` : 'No group', value: `usually ${dur(u)}` })), 'pl-fl') : ''}
    ${past.length ? group('Past days', past.map(x => { const t = totals(x); return row({ id: 'pday', p: { d: x }, key: `pl-d-${x}`, icon: '🗓️', title: x === addDays(d, -1) ? 'Yesterday' : fmtDay(x), sub: t.n ? `${t.done}/${t.n} planned done${t.est ? ` · ${dur(t.took)} of ${dur(t.est)}` : ''}` : `${dur(t.took)} timed`, value: t.n ? pct(t.done / t.n) : '' }); }), 'pl-past') : ''}
    ${pvaExtra()}
    ${group('When you tick something', [row({ act: 'tk-ask', key: 'pl-ask', icon: '⏱', title: 'Ask how long it took', sub: 'Optional chips, or start its timer if you\'re only starting', value: S.settings.askTime === false ? 'Off' : 'On', chev: false })], 'pl-set')}
    ${note('Every task belongs to a group: from its name, or the one you pick when you add or tick it.')}
    ${related([['day', { d }, '🗓️', 'Today, all of it'], ['calendar', null, '📅', 'Calendar']])}`;
} };

/* ---------- routines & repeats ---------- */
const lastDone = (rp, d) => { for (let i = 0; i <= 120; i++) { const x = addDays(d, -i); if (chk(x, `r:${rp.id}`)) return i; } return null; };
SCREENS.repeats = { title: () => 'Routines & repeats', action: () => '<button class="link" data-act="rp-new">Add</button>', render() {
  const d = today(), R = repeats(), have = new Set(R.map(r => r.name.toLowerCase()));
  const sub = rp => [pauseText(rp) ? `⏸ ${pauseText(rp)}` : '', scheduleText(rp), rp.when === 'wake' ? '☀️ first thing' : '', (isRoutine(rp) ? routineMin(rp) : rp.est) ? dur(isRoutine(rp) ? routineMin(rp) : rp.est) : '', rp.items?.length ? plural(rp.items.length, "Floor item") : '', autoOf(rp) ? '✓ ticks itself' : '', rp.at && alarmOf(rp) >= 0 ? `⏰ ${alarmOf(rp) ? `${alarmOf(rp)} min before` : 'at the time'}` : '', rp.at && orderOf(rp) ? `🛵 order ${orderOf(rp)} min before` : ''].filter(Boolean).join(' · ');
  const rate = rp => { let due = 0, dn = 0; for (let i = 1; i <= 28; i++) { const x = addDays(d, -i); if (x < (rp.start || S.settings.start)) break; const u = dueOn(rp, x, true); if (u && u.since === x) { due++; if (isDone(x, `r:${rp.id}`)) dn++; } } return due >= 3 ? Math.round(dn / due * 100) : null; };
  const val = rp => { const r = rate(rp); if (r != null) return `<span class="num ${r >= 80 ? 'good-t' : r >= 50 ? 'warn-t' : 'bad-t'}">${r}%</span>`; const n = lastDone(rp, d); return n == null ? '' : n === 0 ? '<span class="good-t">✓ today</span>' : n === 1 ? 'yesterday' : `${n}d ago`; };
  const grp = (title, list, key) => group(title, list.map(rp => row({ act: 'rp-edit', data: `data-id="${rp.id}" data-menu="r:${rp.id}"`, key: `rp-${rp.id}`, icon: h(rp.icon || '🔁'), title: h(rp.name), sub: sub(rp), value: val(rp), chev: true })), key);
  const ps = PRESETS.map((p, i) => ({ p, i })).filter(x => !have.has(x.p.name.toLowerCase()));
  return `${R.length ? '' : card(`<p class="small" style="margin:0;line-height:1.5"><b>Things that come back.</b> Brushing and showering under one Morning routine with a time and its own timer; laundry every Sunday; bedsheets every 14 days. They show on Today when they're due, stay until they're done, start their timer at their time, and ring an alarm first if you want.</p>`, 'rp-intro')}
    ${grp('Routines', R.filter(r => r.items?.length && !pauseText(r)), 'rp-r')}
    ${grp('Every day', R.filter(r => !r.items?.length && !isChore(r) && !pauseText(r)), 'rp-d')}
    ${grp('Weekly & every few days', R.filter(r => !r.items?.length && isChore(r) && !pauseText(r)), 'rp-w')}
    ${grp('Paused', R.filter(r => pauseText(r)), 'rp-p')}
    ${ps.length ? group('Add in one tap', ps.map(({ p, i }) => row({ act: 'rp-padd', data: `data-i="${i}"`, key: `rp-p${i}`, icon: p.icon, title: h(p.name), sub: sub(p), value: '<span class="link">Add</span>', chev: false })), 'rp-pre') : ''}
    ${R.length ? note('Tap one to change anything about it. Hold any task, here or on Today, for the quick menu: start, done, later, skip, length, history.') : ''}
    ${note('Weekly ones stay on Today until they\'re done (up to their next day), marked "due since". Habits like steps, protein, water and study tick themselves from the Watch, your meals and PG27.')}
    ${related([['plan', null, '🗒️', 'Plan vs actual'], ['floor', null, '🧱', 'The Floor']])}`;
} };
ACT['rp-padd'] = el => {
  const p = PRESETS[+el.dataset.i]; if (!p) return;
  const x = { id: uid(), start: today(), ...JSON.parse(JSON.stringify(p)) };
  const L = S.lists.repeats = S.lists.repeats || []; L.push(x); touch('lists'); haptic(2); commit();
  toast(`${x.icon} ${x.name} · ${scheduleText(x)}`, () => { const i = L.indexOf(x); if (i >= 0) { L.splice(i, 1); touch('lists'); commit(); } });
};

/* ---------- Doctor mode: the six things that make the doctor, this week ---------- */
const DW_GO = { gym: ['gym', null], fuel: ['fuel', null], sleep: ['sleep', null], study: ['study', null], clean: ['floor', null] };
const DW_C = { duty: '#64d2ff', gym: '#ff9f0a', fuel: '#30d158', sleep: '#bf5af2', study: '#4cc9c0', clean: '#ffd60a' };
const DW_T = ['missed', 'done', 'halfway', 'today, still open', 'leave', 'no answer in PG27'];
export function doctorCard(d = today()) {
  const W = doctorWeek(d); if (!W) return '';
  const col = (parseD(d).getDay() + 6) % 7, delta = W.score != null && W.last != null ? W.score - W.last : null;
  const open = W.p.filter(p => p.v[col] === 3);
  return `<div class="card dw" data-key="doctor">
    <div class="dw-h"><b>Doctor mode</b><span class="muted small">this week</span>${((B, K) => B || K ? `<button class="pill ib-pill ${B?.over ? 'bad' : B && B.left <= 3 ? 'warn' : ''}" ${go('sa-duty')} aria-label="Internship duty balance and days left">${B ? `🩺 ${B.leaves}/${B.limit}${B.over ? ` +${B.over}d` : ''}` : ''}${B && K ? ' · ' : ''}${K ? `🎓 ${K.left}d` : ''}</button>` : '')(internBalance(), internCount())}<span class="end">${W.score != null ? `<b class="num">${W.score}%</b>` : ''}${delta ? ` <span class="small ${delta > 0 ? 'good-t' : 'warn-t'}">${delta > 0 ? '↑' : '↓'}${Math.abs(delta)} vs last week</span>` : ''}</span></div>
    <div class="dw-r dw-days" aria-hidden="true"><span class="dw-l"></span><span class="dw-dots">${'MTWTFSS'.split('').map((x, i) => `<i class="${i === col ? 'on' : ''}">${x}</i>`).join('')}</span><span class="dw-n"></span></div>
    ${W.p.map(p => `<button class="dw-r" ${p.k === 'duty' ? go('sa-duty') : go(...DW_GO[p.k])} style="--c:${DW_C[p.k]}" aria-label="${p.n}: ${fmtN(p.got)} of ${p.goal} this week"><span class="dw-l">${p.i} ${p.n}</span><span class="dw-dots">${p.v.map((v, i) => `<i class="v${v ?? 'n'}${i === col ? ' on' : ''}"${v != null ? ` title="${DW_T[v]}"` : ''}></i>`).join('')}</span><span class="dw-n num${p.goal && p.got >= p.goal ? ' good-t' : ''}">${fmtN(p.got)}/${p.goal}</span></button>`).join('')}
    ${pgWeek(d)}
    ${open.length ? `<p class="hint dw-open">Still open today: ${open.map(p => `<b>${p.i} ${p.n}</b> <span class="faint">${h(p.now)}</span>`).join(' · ')}</p>` : W.score != null ? '<p class="hint dw-open">Nothing left open today. That\'s the doctor you\'re building.</p>' : ''}
  </div>`;
}
const fmtN = n => String(Math.round(n * 10) / 10);
// NEET PG's week in one line under Doctor mode: done of the target, ahead or behind.
function pgWeek(d) {
  const W = studyWeek(d), gap = W.done - W.pace;
  const st = W.done >= W.goal ? '<span class="good-t">target hit</span>' : Math.abs(gap) < 30 ? 'on pace' : gap > 0 ? `<span class="good-t">${dur(gap)} ahead</span>` : `<span class="bad-t">${dur(-gap)} behind</span>`;
  return `<button class="dw-pg" ${go('study')}>📚 NEET PG week: <b class="num">${dur(W.done)}</b> of ${dur(W.goal)} · ${st}</button>`;
}

/* ---------- Plan vs actual, in depth ---------- */
const lateTxt = m => Math.abs(m) <= 10 ? 'on time' : m > 0 ? `+${dur(m)}` : `${dur(-m)} early`;
function pvaExtra() {
  const A = allTasks(28), st = startStats(28), bad = st.worst.filter(x => x.late > 15);
  return `${st.n >= 3 ? `${sec('Starting on time', 'pl-st', '4 weeks')}${card(`<p class="small" style="margin:0;line-height:1.5">${st.late > 15 ? `You usually start things about <b>${dur(st.late)}</b> after the time you set for them.` : `<b>${pct(st.onTime)}</b> of timed tasks started within 10 minutes of their time.`}${st.nLate >= 2 ? ` When you're late, it's by about <b>${dur(st.lateBy)}</b> (${st.nLate} of ${st.n}). That's the gap an alarm ${dur(Math.round(st.lateBy / 5) * 5)} earlier closes.` : ''}</p>`, 'pl-stc')}
    ${bad.length ? group('', bad.map(x => row({ id: 'task', p: { id: x.id }, key: `pl-w-${x.d}-${x.key}`, icon: '⏰', title: h(x.name), sub: `${x.d === today() ? 'Today' : fmtDay(x.d)} · planned ${hm(+String(x.at).split(':')[0] * 60 + (+String(x.at).split(':')[1] || 0))}`, value: `<span class="bad-t">${lateTxt(x.late)}</span>` })), 'pl-w') : ''}` : ''}
    ${A.length ? group('Every task, 4 weeks', A.slice(0, 20).map(o => row({ id: 'task', p: { id: o.id }, key: `pl-a-${o.id.replace(/\W/g, '')}`, icon: o.kind === 'floor' ? '🧼' : o.kind === 'rep' ? '🎸' : o.kind === 'repeat' ? '🔁' : '🗒️', title: h(o.name), sub: `${o.done} of ${plural(o.n, 'day')} done${o.both ? ` · ${(o.took / o.est).toFixed(1)}× the plan` : ''}` })), 'pl-all') : ''}`;
}
