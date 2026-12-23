// Flow: the day as it moves. Your timed tasks top to bottom, each a coloured pill as tall as it is
// long, joined by one line; free time between them says how much; a red "now" moves down the day.
// What's on now opens up: Start (or Start, then the next ones), and Done · next, which ticks it and
// starts what's next. Things with no time wait in a tray at the top: tap one to place it.
import { slot, S, h, today, addDays, fmtDay, parseD, peekDay, day, stampDay, dur, hm, minOfDay, minIn, moment, showName, removeBlock, DOW, plural, running, startMoment, dayOf, screenSessions, screenMins, nowMin, active, floorOn, floorDone, iso, toggleMoment, stopMoment, uid, dayStart, eventsOn, habit, kindOf, allowOf, touch } from '../core.js';
import { CHECK, haptic, toast, openSheet, closeSheet, refreshSheet, ICON, ii } from '../ui.js';
import { SECTIONS, replace, push, current } from '../nav.js';
import { ACT, CHANGE, app, commit, INPUT } from '../act.js';
import { note, related, go } from './kit.js';
import { laterTo, isDone, taskIcon, liveTask, timerOf, startTask, stopTask, setDone, tookOf, taskBy, stepsOf, orderOf, orderedAt, impactBarHtml, recalcTaskMins } from '../tasks.js';
import { blocksOf } from './blocks.js';
import { pgDay, dutyAttend, internBalance, pgUrl, pgFlow, pgToday, pgLive, sleepHours, pgLinked, pgCache } from '../pg27.js';
import { chainFrom, playing, markStart, startRun, routineOwns, routineProgress, stopRoutine } from '../player.js';
import { topBar, setVibe, dayCount } from './today.js';
import { dayName } from './day.js';
import { callOf, kitOf, rotOn } from './duty.js';
import { hidePg } from '../menu.js';
import { calEvents, calKind } from '../cal.js';
import { anchorOf, anchorMet, smallOf } from '../floorx.js';
import { proBar, energyStrip, inboxOf, freeGaps, daySlotsHtml } from '../replan.js';
import { groupsOf, groupedKeysOf, resolveGroup, groupRow, shiftTimeRelative, syncGroupTimes } from '../groups.js';
import { playSfx } from '../sfx.js';
import { bedOfDay, bedInfo, mergedFree } from '../timeline.js';
import { bedAskHtml } from '../bedask.js';
import { sensedOn } from '../sensed.js';
import { paint } from '../ledger.js';
import { openEditor } from './editor.js';
import { dayGuesses, guessedMins, guessAt } from '../guess.js';
import { fillNow } from './now.js';
import { dayNumsHtml, lateHtml } from './daynums.js';
import { dayNumbers, setLateFn } from '../playbooks.js';
const toMin = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayWord = d => d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d === addDays(today(), -1) ? 'Yesterday' : `${DOW[parseD(d).getDay()]} ${fmtDay(d).replace(/^\w+ /, '')}`;
// Zoom: Compact, Normal, Detailed, Hour by hour (buttons, or pinch the list). From Detailed up a
// pill's height is its length and free time is drawn to scale.
const ZOOM = [{ n: 'Compact', f: 0.5, max: 84 }, { n: 'Normal', f: 1.1, max: 150 }, { n: 'Detailed', f: 2, max: 1e4 }, { n: 'Hour by hour', f: 3.4, max: 1e4 }];
const zoomI = () => Math.max(0, Math.min(3, S.ui.flZoom ?? 1)), Z = () => ZOOM[zoomI()];
const pillH = len => { const z = Z(); return Math.round(Math.max(40, Math.min(z.max, (z.f >= 2 ? 16 : 26) + len * z.f))); };
// Planned against how long it took: the pill is the plan, the fill what it took, a red tail the minutes past it.
const fillOf = (got, plan) => plan > 0 && got > 0 ? `<i class="fl-fill" style="height:${Math.round(Math.min(1, got / plan) * 100)}%"></i>` : '';
const overOf = (got, plan) => plan > 0 && got > plan + 2 ? `<i class="fl-over" style="height:${Math.round(Math.max(6, Math.min(240, (got - plan) * Z().f)))}px"></i>` : '';
const vsCls = (got, plan) => !plan || !got ? '' : got <= plan * 1.1 ? 'v-ok' : got <= plan * 1.25 ? 'v-late' : 'v-miss';
// Disable global pinch-zoom everywhere; ONLY allow pinch-to-step Flow zoom inside .fl-list.
let pinch = 1, pinching = false, touchDist0 = 0, touchScale = 1, touchPinchEl = null;
const stepZoom = scale => {
  const d = scale > 1.22 ? 1 : scale < 0.82 ? -1 : 0; if (!d) return;
  const z = Math.max(0, Math.min(3, zoomI() + d));
  if (z !== zoomI()) { S.ui.flZoom = z; haptic(); commit(); }
};
document.addEventListener('gesturestart', e => {
  e.preventDefault();
  if (e.target?.closest?.('.fl-list')) { pinch = 1; pinching = true; }
}, { passive: false });
document.addEventListener('gesturechange', e => {
  e.preventDefault();
  if (pinching) pinch = e.scale;
}, { passive: false });
document.addEventListener('gestureend', () => {
  if (!pinching) return; pinching = false;
  const s = pinch; pinch = 1; stepZoom(s);
});
// 2-finger touch fallback for WKWebView with user-scalable=no, scoped strictly to .fl-list.
const dist2 = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
document.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    const fl = e.target?.closest?.('.fl-list');
    if (fl) {
      touchDist0 = dist2(e.touches);
      touchScale = 1;
      touchPinchEl = fl;
      fl.classList.add('is-pinch');
    }
  }
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (touchPinchEl && e.touches.length === 2 && touchDist0 > 10) {
    e.preventDefault();
    touchScale = dist2(e.touches) / touchDist0;
  }
}, { passive: false });
document.addEventListener('touchend', e => {
  if (!touchPinchEl || e.touches.length >= 2) return;
  touchPinchEl.classList.remove('is-pinch');
  touchPinchEl = null;
  const s = touchScale; touchDist0 = 0; touchScale = 1;
  if (!pinching) stepZoom(s);
}, { passive: true });
const colorOf = t => timerOf(t.it)?.color || 'var(--accent)';
// "2h late", "1h 20m late", "25m late".
const lateW = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };
// Where a thing really happened: its timer's start (for as long as it ran), or, ticked with no
// timer, its length before the tick. Null if it hasn't happened.
// Started counts as happening: a timer that ran or is running, a routine open in the player, or one
// with a step ticked.
const ranOf = (d, x, live) => live || (d === today() && routineOwns(x.t.key)) || tookOf(d, x.t.key) > 0 || (routineProgress(d, x.t)?.done || 0) > 0;
function realOf(x, live, d) {
  if ((x.done || ranOf(d, x, live)) && x.st != null) return { a: x.st, l: Math.max(5, Math.round(x.took || 0)) };
  if (x.done && x.dt != null) { const l = Math.max(5, x.est || 30); return { a: Math.max(0, x.dt - l), l }; }
  return null;
}
// Things that happened go where they happened: a block done 2 hours late sits 2 hours down the day,
// with its planned time and how late on it. Ones with no time that got done go in where they did.
function placed(B, lt, d) {
  const out = [], rest = [];
  for (const x of B.timed) {
    const live = lt?.key === x.t.key && lt.d === d;
    // Your own answer ("on time", "late by 40m") places it when no timer ran.
    const you = x.st == null && x.v?.by === 'you';
    const r = you ? (x.done && x.v.s === 'late' && x.v.late ? { a: x.at + x.v.late, l: x.len } : null) : realOf(x, live, d);
    // Not finished and not running: the time its timer really ran (8:42a–8:49a), not the planned length.
    out.push(r && Math.abs(r.a - x.at) > 10 ? { ...x, plan: x.at, at: r.a, span: x.done && r.l > 0 ? r.l : live ? Math.max(x.len, r.l) : r.l } : x);
  }
  for (const x of B.open) {
    const live = lt?.key === x.t.key && lt.d === d;
    const r = realOf(x, live, d);
    if (r) out.push({ ...x, len: Math.max(10, x.est || r.l), real: 1, at: r.a, span: Math.max(10, r.l) }); else rest.push(x);
  }
  return { timed: out, open: rest };
}
// Duty as it really went: the Duty timer's stretches that day (joined across gaps under 5 min).
// The one running now goes to now.
function dutySegs(d, M) {
  const L = S.blocks.filter(b => b.c === 'duty' && dayOf(b.a) === d).map(b => {
    const a = minOfDay(b.a), e = b.b == null ? (d === today() ? M : a) : minOfDay(b.b) + (dayOf(b.b) > d ? 1440 : 0);
    return [a, Math.max(a, e), b.b == null];
  }).sort((p, q) => p[0] - q[0]), out = [];
  for (const x of L) { const l = out[out.length - 1]; if (l && x[0] - l[1] < 5) { l[1] = Math.max(l[1], x[1]); l[2] = l[2] || x[2]; } else out.push([...x]); }
  return out;
}
const VLAB = { part: '◐ in progress', ok: '✓ on time', late: 'late', miss: '✗ missed', done: '✓ done', ask: 'how did it go?' };
const isRoutine = t => t.kind === 'repeat' && (t.it.steps?.length || t.it.items?.length);

let jump = true;
function sleepRow(d) {
  const sl = sleepHours(d);
  if (!sl) return '';
  const toM = v => v > 1e6 ? minOfDay(v) : v;
  const tm = sl.bed != null && sl.wake != null ? `${hm(toM(sl.bed))}<small>${hm(toM(sl.wake))}</small>` : '😴';
  return `<div class="fl-end fl-sleep" data-key="fl-sleep"><span class="fl-tm num">${tm}</span><i></i><span class="small muted">😴 Slept ${sl.checkin ? '~' : ''}${dur(Math.round(sl.h * 60))}${sl.checkin ? ' · check-in' : ' · Watch'}</span></div>`;
}
function timerStrip() {
  const r = running(), list = active('moments').filter(m => !m.vault && m.id !== 'screen' && !m.noTimer);
  const picks = [], seen = new Set(), add = m => { if (m && !seen.has(m.id)) { seen.add(m.id); picks.push(m); } };
  for (const id of ['duty', 'study', 'gym']) add(list.find(m => m.id === id));
  add(list.find(m => m.id === 'guitar' || /guitar/i.test(m.name || '')) || list.find(m => m.id === 'craft'));
  for (const m of list) { if (picks.length >= 4) break; add(m); }
  return `<div class="chips scroll fl-timers" data-key="fl-timers">${picks.slice(0, 4).map(m => {
    const on = r?.c === m.id;
    return `<button type="button" class="chip${on ? ' on' : ''}" data-act="fl-qtmr" data-id="${h(m.id)}">${h(m.icon || '⏱')} ${h(showName(m))}${on ? ' · <span class="num" data-since="' + r.a + '"></span>' : ''}</button>`;
  }).join('')}<button type="button" class="chip fl-more" data-act="fl-more">+ More</button></div>`;
}
export function renderRoot() {
  const d = S.ui.flowDay || today();
  setVibe();
  return `${topBar('Flow', d === today() ? 'Timeline & quick timers' : dayWord(d), `<button class="link" data-act="bl-add" data-d="${d}">Add</button>`)}
    ${timerStrip()}
    ${renderFlowBody(d).replace('<div class="ds"', '<div class="ds root"')}`;
}
SECTIONS.flow = {
  title: p => (p?.d && p.d !== today() ? dayName(p.d) : 'Flow'),
  action: p => `<button class="link" data-act="bl-add" data-d="${(p && p.d) || today()}">Add</button>`,
  render(p = {}) { return renderFlowBody(p.d || today()); },
};
// Everything on day d's clock, in order, exactly as Flow draws it: the one list the widget's
// Today's Timeline is built from too (js/native.js), so the two can never show different plans.
export function flowList(d) {
  const T = today(), isT = d === T, M = isT ? nowMin() : d < T ? 1e5 : -1, B0 = blocksOf(d), lt = liveTask(), P = isT ? playing() : null;
    const r = peekDay(d);
    const B = { ...B0, ...placed(B0, lt, d) };
    const wake = B.open.filter(x => x.t.wake), tray = B.open.filter(x => !x.t.wake);
    const gKeys = groupedKeysOf(d);
    const grpItems = groupsOf(d).map(g => resolveGroup(d, g)).filter(rg => rg.items.length).map(rg => ({ grp: rg, at: rg.at, len: rg.totalLen, span: rg.totalLen }));
    const soloTimed = B.timed.filter(x => !gKeys.has(x.t.key));
    // Duty: where you really were (the Duty timer's stretches, with the gaps you were away), the
    // planned shift as the frame; else the planned shift.
    const segs = pgDay(d)?.planned?.segs || [], real = d <= T ? dutySegs(d, M) : [];
    const pa = segs.length ? segs[0][0] : null, pb = segs.length ? segs[segs.length - 1][1] : null;
    const st0 = dutyState(d, { at: pa ?? real[0]?.[0] ?? 0, len: pa != null ? pb - pa : 0 }, M);
    const duty = real.length ? real.map(([a, b, live], i) => ({ duty: 1, real: 1, at: a, len: Math.max(5, b - a), live, i, n: real.length, pa, pb, st: st0,
      span: live && pb != null && pb > b ? pb - a : Math.max(5, b - a) }))
      : segs.map(([a, b]) => { const x = { duty: 1, at: a, len: b - a }; x.st = dutyState(d, x, M); return x; });
    // PG27's study blocks, skipping the cumulative lectures wrapper when individual lectures exist.
    const pgTodayRec = pgToday(d);
    const hasIndivLecs = (pgTodayRec?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
    const flowBlocks = pgFlow(d).filter(b => !(hasIndivLecs && b.kind === 'lectures'));
    const pgb = flowBlocks.map(b => ({ pg: b, at: slot(toMin(b.from)), len: +b.m }));
    // Your calendar (duty rosters, exams, classes): fixed blocks in the day. All-day ones on top.
    const CE = calEvents(d), cev = CE.filter(e => !e.all && !(duty.length && calKind(e) === 'duty')).map(e => ({ cal: e, at: e.at, len: e.len })), allDay = CE.filter(e => e.all);
    const bedI = bedInfo(d);
    let bedM = bedI.bed;
    // PG27 today's lectures/revisions/mistakes: moved (l:pg:) or timed sit at their time; inboxed (ib:pg:) excluded; untimed ones stay off the timeline.
    const pgi = [];
    if (pgTodayRec?.items?.length) {
      const pinnedPg = new Set([...B0.timed, ...B0.open].map(x => x.t.it?.pg).filter(Boolean));
      const pgItemsList = pgTodayRec.items.filter(it => it?.k && it.kind !== 'blk' && !pinnedPg.has(it.k) && !r?.c?.[`x:pg:${it.k}`]);
      const pgTimed = [];
      for (const it of pgItemsList) {
        const k = `pg:${it.k}`, movedAt = r?.c?.[`l:${k}`], inInbox = !!r?.c?.[`ib:${k}`];
        if (inInbox || gKeys.has(k)) continue;
        const est = Math.max(10, Math.round(+it.m || 30));
        if (movedAt && /^\d{1,2}:\d{2}/.test(movedAt)) {
          pgTimed.push({ pgItem: it, at: slot(toMin(movedAt)), len: est, moved: true });
        } else if (it.at && /^\d{1,2}:\d{2}/.test(it.at)) {
          const at = slot(toMin(it.at));
          if (!pgb.some(y => Math.abs(y.at - at) <= 5 && Math.abs(y.len - est) <= 10)) pgTimed.push({ pgItem: it, at, len: est });
        }
        // No time given: it stays unscheduled. It waits in "To fit in today" (the Inbox) and is never
        // put on the timeline, nor counted in any time left, free time or last-block end.
      }
      pgi.push(...pgTimed);
    }
    const timedTasks = new Set(B.timed.map(x => x.t.key));
    const blks = S.blocks.filter(b => dayOf(b.a) === d && b.c !== 'duty' && b.c !== 'sleep' && b.c !== 'screen' && !moment(b.c)?.vault && !(b.task && timedTasks.has(b.task))).map(b => {
      const a = minIn(d, b.a), e = b.b == null ? (isT ? M : a) : minIn(d, b.b);
      return { blk: b, at: a, len: Math.max(5, Math.round(e - a)), live: b.b == null };
    }).reduce((o, x) => {
      // Check-in answers hour by hour (Idle 8–9, 9–10…) read as one stretch: one row, one ×.
      const p = o[o.length - 1];
      if (p && p.blk.src === 'ck' && x.blk.src === 'ck' && p.blk.c === x.blk.c && (p.blk.note || '') === (x.blk.note || '') && x.at <= p.at + p.len + 1) { p.len = Math.max(p.len, x.at + x.len - p.at); (p.ids || (p.ids = [p.blk.id])).push(x.blk.id); }
      else o.push(x);
      return o;
    }, []);
    // Live PG27 focus/watch session on today's Flow.
    const pgL = isT ? pgLive() : null;
    if (pgL?.from) {
      const a = minIn(d, pgL.from), len = Math.max(5, Math.round(M - a));
      if (len >= 1) blks.push({ blk: { id: `pglive-${pgL.from}`, c: 'study', note: `${pgL.label || 'PG27'} · live` }, at: a, len, live: true, ro: 1 });
    }
    // Non-overlapping Watch/iPhone sensed workouts (>= 10 min) not already covered by a block/duty/task.
    const coveredForSensed = [...blks, ...soloTimed, ...duty].map(y => [y.at, y.at + (y.span || y.len)]);
    for (const [sa, sb, c, src] of sensedOn(d)) {
      const a = minIn(d, sa), b = minIn(d, sb), len = Math.round(b - a);
      if (len < 10) continue;
      if (coveredForSensed.some(([xa, xb]) => Math.max(a, xa) < Math.min(b, xb))) continue;
      const mom = moment(c); if (!mom || mom.vault) continue;
      blks.push({ blk: { id: `sensed-${c}-${sa}`, c, note: src === 'watch' ? 'Watch' : 'iPhone' }, at: a, len, live: false, ro: 1 });
    }
    const L = [...soloTimed, ...grpItems, ...blks, ...duty, ...pgb, ...pgi, ...cev].sort((a, b) => a.at - b.at);
    // How far the plan runs. Lights out (bedM) stays where it was set: what runs past it is flagged, not absorbed.
    let flowLastEnd = bedI.lastEnd;
    for (const x of L) {
      if (x.blk || x.done || x.pgItem?.done) continue;
      if (x.duty && (x.st.s === 'miss' || x.st.s === 'leave')) continue;
      if (x.grp && x.grp.items.length && x.grp.doneCount === x.grp.items.length) continue;
      const xe = x.at + (x.span || x.len || 0);
      if (xe <= 1860 && (flowLastEnd == null || xe > flowLastEnd)) flowLastEnd = xe;
    }

    return { T, isT, M, B0, lt, P, r, B, wake, tray, gKeys, grpItems, soloTimed, duty, pgb, cev, allDay, bedI, bedM, L, flowLastEnd };
}
// Everything still open that runs past Lights out (routines, tasks, Focus sets, PG27 study),
// for the past-bedtime block on Flow and in "Your day in numbers" (and PG27's Your day).
export function lateOf(d, F = flowList(d)) {
  const { isT, M, bedM, L } = F, out = [];
  if (d < F.T) return out;
  for (const x of L) {
    if (x.blk || x.done || x.cal || x.duty) continue;
    const len = Math.round(x.span || x.len || 0), a = Math.round(x.at), b = a + len;
    if (!(len > 0) || b <= bedM || (isT && b <= M)) continue;
    if (x.grp) { if (x.grp.items.length && x.grp.doneCount === x.grp.items.length) continue; out.push({ n: x.grp.g.name || 'Focus set', k: 'grp', key: x.grp.g.id, a, b, m: len }); }
    else if (x.pgItem) { if (x.pgItem.done) continue; out.push({ n: x.pgItem.t || 'Study', k: 'pg', key: `pg:${x.pgItem.k}`, a, b, m: len }); }
    else if (x.pg) { if ((+x.pg.got || 0) >= (+x.pg.m || 0) * 0.8) continue; out.push({ n: `Study: ${String(x.pg.t || 'block').slice(0, 40)}`, k: 'pgb', key: `pgb:${x.pg.id}`, a, b, m: len }); }
    else if (x.t) { if (isDone(d, x.t.key) || routineProgress(d, x.t)?.settled || x.v?.s === 'miss') continue; out.push({ n: timerOf(x.t.it)?.vault ? 'Other plans' : String(x.t.name).slice(0, 40), k: 'task', key: x.t.key, a, b, m: len }); }
  }
  return out;
}
setLateFn(d => lateOf(d));
function renderFlowBody(d) {
    const { T, isT, M, lt, P, B, wake, tray, duty, allDay, bedI, bedM, L, flowLastEnd } = flowList(d);
    // Overlap detection across open/active timed items on day d.
    const ovMeta = x => {
      if (x.blk) return null;
      if (x.duty) {
        if (x.st.s === 'miss' || x.st.s === 'leave') return null;
        return { id: `duty:${x.at}`, name: 'Duty', a: x.at, b: x.at + (x.span || x.len), movable: false };
      }
      if (x.cal) return { id: `cal:${x.cal.id}`, name: x.cal.t || 'Event', a: x.at, b: x.at + x.len, movable: false };
      if (x.pg) {
        if ((+x.pg.got || 0) >= (+x.pg.m || 0) * 0.8) return null;
        return { id: `pgb:${x.pg.id}`, name: x.pg.t || 'Study', a: x.at, b: x.at + x.len, movable: false };
      }
      if (x.pgItem) {
        if (x.pgItem.done) return null;
        return { id: `pg:${x.pgItem.k}`, kind: 'pg', key: `pg:${x.pgItem.k}`, name: x.pgItem.t || 'Study', a: x.at, b: x.at + x.len, len: x.len, movable: true };
      }
      if (x.grp) {
        if (x.grp.items.length && x.grp.doneCount === x.grp.items.length) return null;
        return { id: `grp:${x.grp.g.id}`, kind: 'grp', key: x.grp.g.id, name: x.grp.g.name, a: x.at, b: x.at + x.len, len: x.len, movable: true };
      }
      if (x.t) {
        const prog = routineProgress(d, x.t);
        if (x.done || isDone(d, x.t.key) || prog?.settled || x.v?.s === 'miss') return null;
        return { id: x.t.key, kind: 'task', key: x.t.key, name: x.t.name, a: x.at, b: x.at + (x.span || x.len), len: x.span || x.len, movable: true };
      }
      return null;
    };
    const openTimed = L.map(ovMeta).filter(Boolean);
    const ovMap = new Map(), ovPairs = [];
    for (let i = 0; i < openTimed.length; i++) {
      for (let j = i + 1; j < openTimed.length; j++) {
        const p = openTimed[i], q = openTimed[j];
        if (p.a < q.b && q.a < p.b) {
          if (!ovMap.has(p.id)) ovMap.set(p.id, q.name);
          if (!ovMap.has(q.id)) ovMap.set(q.id, p.name);
          const target = p.movable ? (q.movable ? (p.a >= q.a ? p : q) : p) : (q.movable ? q : null);
          ovPairs.push({ p, q, target });
        }
      }
    }
    const ovBanner = ovPairs.length ? `<div class="fl-ov-banner" data-key="fl-ov">${ovPairs.slice(0, 2).map(({ p, q, target }) => {
      const fmtSpan = u => u.b - u.a >= 30 ? `${hm(u.a)}–${hm(u.b % 1440)}` : hm(u.a);
      const fixBtn = target ? `<button type="button" class="btn sm" data-act="fl-ov-fix" data-d="${d}" data-kind="${target.kind}" data-k="${h(target.key)}" data-len="${target.len}" data-name="${h(target.name)}">Move ${h(target.name.length > 14 ? target.name.slice(0, 13) + '…' : target.name)} to free gap</button>` : '';
      return `<div class="fl-ov-row"><span>⚠️ Overlap: <b>${h(p.name)}</b> <small class="num">(${fmtSpan(p)})</small> & <b>${h(q.name)}</b> <small class="num">(${fmtSpan(q)})</small></span>${fixBtn}</div>`;
    }).join('')}</div>` : '';

    // What's on now: the running one, else the first not done whose time covers now.
    // Nothing timed on now: the first open first-thing one, in the morning.
    const cur = isT ? (L.find(x => x.t && (lt?.key === x.t.key || routineOwns(x.t.key))) || wake.find(x => lt?.key === x.t.key) || L.find(x => x.t && !x.done && !routineProgress(d, x.t)?.settled && x.v?.s !== 'miss' && x.at <= M && M < x.at + (x.span || x.len)) || (new Date().getHours() < 14 ? wake.find(x => !x.done && !routineProgress(d, x.t)?.settled) : null)) : null;
    const out = []; let end = null, nowPut = !isT || (!!cur && cur.at != null);
    const nowRow = gap => `<div class="fl-now" data-key="fl-now"><span class="fl-tm num"><b>${hm(M)}</b></span><i></i><span class="fl-nt">Now${gap ? ` · ${gap}` : ''}</span></div>`;
    // Screen time, greyed in between: phone stretches (sessions under 3 min apart joined), 5 min+.
    const SR = d <= T ? screenRuns(d) : []; let si = 0;
    // Phone time while on duty goes on the duty line itself, not as rows inside it.
    for (const x of duty) if (x.real) { x.scr = 0; for (const r of SR) if (r.am >= x.at && r.am < x.at + x.len) { r.inDuty = 1; x.scr += r.mins; } }
    const flushScr = upTo => { while (si < SR.length && SR[si].am < upTo) { const r = SR[si++]; if (!r.inDuty) out.push(scrRow(r)); } };
    const slRow = sleepRow(d);
    if (slRow) out.push(slRow);
    if (wake.length) out.push(`<div class="fl-sec" data-key="fl-wk">When you're up</div>${wake.map(x => item(d, x, M, cur, lt, P)).join('')}`);
    let dEnd = null;
    // Lights out: one hard line at its own minute. Free time stops there; what runs past it is flagged.
    const N = d === T ? (() => { try { return dayNumbers(d); } catch (e) { console.warn(e); return null; } })() : null;
    const late = N ? N.late : lateOf(d, { T, isT, M, bedM, L });
    let bedPut = !(d >= T || L.length || wake.length);
    const putBed = () => {
      if (bedPut) return; bedPut = true;
      const bedTag = bedI.override ? ' · custom' : '', over = late.length ? ` · <span class="fl-ov-tag">⚠️ ${late.length} past it</span>` : '';
      out.push(`<button type="button" class="fl-end fl-bed-btn" data-key="fl-end" data-act="fl-bed" data-d="${d}" data-last="${flowLastEnd ?? ''}"><span class="fl-tm num">${hm(bedM % 1440)}</span><i>${ii('moon')}</i><span class="fl-bed-lbl">🌙 Lights out · <b class="num">${hm(bedM % 1440)}</b><small class="faint">${bedTag}</small>${over}</span></button>`);
      const lw = N ? lateHtml(N, 'fl') : lateHtml(late.length ? { d, bed: bedM, late, study: null } : null, 'fl');
      if (lw) out.push(`<div class="fl-late">${lw}</div>`);
    };
    for (const x of L) {
      // Away between two stretches of duty (lunch, another block): said so, not "free".
      const away = x.duty && x.real && dEnd != null && dEnd === end;
      // Free time never runs past Lights out.
      const gEnd = Math.min(x.at, bedM), tillBed = x.at > bedM;
      if (end != null && gEnd - end >= (away ? 5 : 10)) {
        const free = gEnd - end, spansNow = isT && M >= end && M < gEnd;
        flushScr(end);
        if (spansNow) {
          const rem = gEnd - M;
          if (!nowPut) { flushScr(M); nowPut = true; out.push(nowRow(rem > 0 ? `${dur(rem)} free till ${tillBed ? `lights out ${hm(bedM)}` : hm(gEnd)}` : '')); }
          if (!away && rem >= 10) out.push(gapRow(d, M, rem));
        } else {
          // Now is inside something that ended just above (a Focus set): it comes before the gap that starts later, never after it.
          if (isT && !nowPut && end > M) { flushScr(M); nowPut = true; out.push(nowRow('')); }
          out.push(away ? `<div class="fl-scr fl-away" data-key="fl-aw-${end}"><span class="fl-tm num">${hm(end)}</span><i style="height:22px"></i><span class="fl-st">🚶 Away from duty · ${dur(free)} <small>${hm(end)}–${hm(gEnd)}</small></span></div>` : gapRow(d, end, free, tillBed ? 'free till bed' : undefined));
        }
      }
      if (!bedPut && x.at >= bedM) {
        if (isT && !nowPut && M < bedM) { flushScr(M); nowPut = true; out.push(nowRow(`lights out in ${dur(bedM - M)}`)); }
        flushScr(bedM); putBed();
      }
      if (x.duty && x.real) dEnd = x.at + x.len;
      // Inside a Focus set that is going on: Now sits right above it and says which.
      if (x.grp && isT && !nowPut && M >= x.at && M < x.at + (x.span || x.len)) { flushScr(M); nowPut = true; out.push(nowRow(`in ${h(x.grp.g?.name || 'your set')}`)); }
      if (!nowPut && M < x.at) { flushScr(M); nowPut = true; out.push(nowRow(x.t ? `next: ${h(x.t.name)} in ${dur(x.at - M)}` : '')); }
      flushScr(x.at);
      // A missed shift (or leave) keeps its place but doesn't fill the day: the hours are free again.
      const off = x.duty && (x.st.s === 'miss' || x.st.s === 'leave');
      // A shift going on now carries the now line itself, so the day doesn't look like it's past it.
      const dCur = x.duty && !off && isT && !nowPut && M >= x.at && M < x.at + (x.span || x.len);
      if (dCur || (x.blk && x.live && isT && !nowPut)) nowPut = true;
      // So does an event from your calendar going on now (a class, a meeting).
      if (x.cal && isT && !nowPut && M >= x.at && M < x.at + x.len) nowPut = true;
      out.push(
        x.grp ? groupRow(d, x.grp, M, ovMap.get(`grp:${x.grp.g.id}`) || '')
        : x.duty ? dutyRow(d, x, M, dCur)
        : x.blk ? blkRow(d, x)
        : x.pg ? pgRow(d, x, M)
        : x.pgItem ? pgItemRow(d, x, M, ovMap.get(`pg:${x.pgItem.k}`) || '')
        : x.cal ? calRow(d, x, M)
        : item(d, x, M, cur, lt, P, ovMap.get(x.t.key) || '')
      );
      if (!off) end = Math.max(end ?? 0, x.at + (x.span || x.len));
    }
    if (!nowPut) { flushScr(M); out.push(nowRow(L.length ? 'the plan is behind you' : '')); }
    flushScr(Infinity);
    // What's left before bed, counted from now once now is past the last thing.
    // M is already in this day's frame (past 1440 only while a night carries it).
    const Mx = M, fromB = isT && end != null ? Math.max(end, Mx) : null;
    if (!bedPut && fromB != null && bedM - fromB >= 20) out.push(gapRow(d, fromB, bedM - fromB, fromB === Mx ? 'left before bed' : 'free till bed'));
    putBed();
    setTimeout(bindFlowDrag, 0);
    if ((jump || !document.querySelector('#view .fl-list')) && isT) setTimeout(() => document.querySelector('#view .fl-cur, #view .fl-now')?.scrollIntoView({ block: 'center', behavior: 'instant' }), 90);
    jump = false;
    const nav = (x, lab) => `<button class="btn sm" data-act="fl-day" data-d="${x}">${lab}</button>`;
    // Done: the same count as Today's (and the widget's) header, one rule everywhere.
    const left = B.timed.filter(x => !x.done && x.at + (x.span || x.len) > M).length + wake.filter(x => !x.done).length, DC = dayCount(d);
    return `${dayStrip(d, L, isT ? M : null)}<div class="bl-nav" data-key="fl-nav">${nav(addDays(d, -1), '‹')}<b>${dayWord(d)}</b>${nav(addDays(d, 1), '›')}${isT ? '<button class="btn sm" data-act="fl-nowgo">Now</button>' : nav(T, 'Today')}</div>
      <p class="fl-sum muted" data-key="fl-sum">${L.length + wake.length ? `${DC.dn}/${DC.n} done · ${plural(left, 'thing')} ahead${SR.length ? ` · <span class="fl-sct">${ii('phone')} ${dur(Math.round(screenMins(d).total))} on screens</span>` : ''}${B.ask && isT ? ` · <button class="link small" data-act="bl-next" data-d="${d}">mark ${B.ask} that passed</button>` : ''}` : ''}</p>
      ${allDay.length ? `<p class="fl-sum small" data-key="fl-allday">${ii('cal')} ${allDay.map(e => `${calKind(e) === 'exam' ? `${ii('note')} ` : ''}<b>${h(e.t)}</b>`).join(' · ')} <span class="faint">all day</span></p>` : ''}
      ${ovBanner}
      ${isT ? bedAskHtml(d) : ''}
      ${d >= T ? proBar(d) + energyStrip(d).replace('<b class="num">⚡ ', `<b class="num">${ICON.bolt} `) : ''}
      ${d <= T ? dayNumsHtml(d) : ''}
      ${inboxPill(d, tray)}
      <div class="fl-list z${zoomI()}" data-key="fl-list">${out.map(rail).join('') || ''}</div>
      ${!L.length && !wake.length && !slRow ? `<div class="card fl-empty" data-key="fl-empty"><p>Nothing on the clock ${isT ? 'today' : 'that day'} yet.</p><button class="btn primary sm" data-act="bl-add" data-d="${d}">Add a block</button></div>` : ''}`;
}
// The 24h day-strip: every timed thing at its place and length in its colour (4 am to 4 am, the
// waking day), now as a teal line. Tap a piece to glide the list to it.
const DS0 = 240, DSW = 1440;
function stripOf(x) {
  if (x.grp) return [`fl-grp-${x.grp.g.id}`, '#4cc9c0', x.grp.items.length > 0 && x.grp.doneCount === x.grp.items.length];
  if (x.t) return [`fl-${x.t.key}`, colorOf(x.t), x.done];
  if (x.blk) { const m = moment(x.blk.c); return [`fl-b-${x.blk.id}`, m?.color || 'var(--accent)', 1]; }
  if (x.duty) return [`fl-duty-${x.at}`, '#f97316', 0];
  if (x.pg) return [`fl-pg-${x.pg.id}`, PGC[x.pg.kind] || '#3b82f6', 0];
  if (x.pgItem) return [`fl-pgi-${x.pgItem.k}`, '#818cf8', 0];
  if (x.cal) return [`fl-c-${x.cal.id}`, x.cal.c || '#64748b', 0];
  return null;
}
function dayStrip(d, L, M) {
  const pos = m => (m < DS0 ? m + 1440 : m) - DS0;
  const segs = L.map(x => { const o = x.at != null && stripOf(x); if (!o) return ''; const a = pos(x.at), w = Math.max(5, x.span || x.len || 5);
    if (a >= DSW) return '';
    return `<button class="ds-s${o[2] ? ' dn' : ''}" data-act="fl-strip" data-k="${h(o[0])}" style="--c:${o[1]};left:${(a / DSW * 100).toFixed(2)}%;width:${(Math.min(w, DSW - a) / DSW * 100).toFixed(2)}%" aria-label="${hm(x.at)}–${hm((x.at + w) % 1440)}"></button>`; }).join('');
  const now = M != null && pos(M) < DSW ? `<i class="ds-now" style="left:${(pos(M) / DSW * 100).toFixed(2)}%"></i>` : '';
  return `<div class="ds" data-key="fl-ds"><div class="ds-tr">${segs}${now}</div><div class="ds-tk" aria-hidden="true">${[[360, '6a'], [720, '12p'], [1080, '6p'], [1440, '12a']].map(([m, l]) => `<span style="left:${((m - DS0) / DSW * 100).toFixed(2)}%">${l}</span>`).join('')}</div></div>`;
}
ACT['fl-strip'] = el => {
  const t = [...document.querySelectorAll(`#view [data-key="${CSS.escape(el.dataset.k)}"]`)].pop(); if (!t) return;
  haptic(); t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  t.classList.remove('ds-hit'); void t.offsetWidth; t.classList.add('ds-hit'); setTimeout(() => t.classList.remove('ds-hit'), 1400);
};
// A timed row carries its pill's colour on the whole row, for the tinted surface and its left rail.
const rail = r => { if (!r.startsWith('<div class="fl-i')) return r; const c = /--c:([^;"]+)/.exec(r); return c ? r.replace('<div class="fl-i', `<div style="--c:${c[1]}" class="fl-i`) : r; };
// The Inbox: what has no time yet (your to-dos and PG27's open items), one pill that opens to
// chips; tap one to slot it into a real free gap, start it now, or move it on. Past days keep the
// old tray (place it where it happened).
function inboxPill(d, tray) {
  const T = today(), past = d < T;
  const I = past ? tray : inboxOf(d), n = I.length;
  const open = S.ui.flInbox === undefined ? n > 0 : !!S.ui.flInbox;
  const body = n
    ? past
      ? `<div class="chips flat px-ic">${I.map(x => `<button class="chip${x.done ? ' on' : ''}" data-act="bl-place" data-k="${h(x.t.key)}" data-d="${d}">${h(taskIcon(x.t))} ${h(x.t.name)}${x.est ? ` · ${dur(x.est)}` : ''}</button>`).join('')}</div>`
      : `<div class="chips flat px-ic">${I.map(x => `<button class="chip" data-act="px-slot" data-k="${h(x.key)}" data-d="${d}">${x.star ? '★ ' : ''}${h(x.icon)} ${h(x.name)} · ${dur(x.len)}${x.pg ? ' · <span class="faint">PG27</span>' : ''}</button>`).join('')}</div>`
    : `<p class="px-empty">Park untimed tasks here or tap Not today on any block.</p>`;
  return `<div class="px-inbox${open ? ' on' : ''}" data-key="fl-inbox">
    <div class="px-ih">
      <button class="px-ib grow" data-act="fl-inbox" data-d="${d}" aria-expanded="${!!open}"><span class="px-it">📥 To fit in today</span>${n && !past ? `<span class="px-um faint num">${dur(I.reduce((t, x) => t + (x.len || 0), 0))} unscheduled</span>` : ''}<span class="px-cnt num${n ? ' has' : ''}">${n ? n : 'Empty'}</span><span class="px-car">${ICON.chev}</span></button>
      ${!past ? `<button class="px-iadd" data-act="grp-create" data-d="${d}">＋ Group</button>` : ''}
    </div>
    ${open ? body : ''}
  </div>`;
}
ACT['fl-inbox'] = el => {
  const d = el?.dataset?.d || S.ui.flowDay || today();
  const n = d < today() ? 0 : inboxOf(d).length;
  const cur = S.ui.flInbox === undefined ? n > 0 : !!S.ui.flInbox;
  S.ui.flInbox = !cur; haptic(); app.render();
};
// Floor habits hung off an anchor (after the morning routine, off duty, dinner): waiting, due now, done.
function ancLine(d) {
  const L = floorOn(d).filter(f => anchorOf(f)); if (!L.length) return '';
  return `<div class="fl-tray fl-anc" data-key="fl-anc"><div class="lbl">Anchored habits</div><div class="chips flat">${L.map(f => {
    const a = anchorOf(f), dn = floorDone(d, f), now = !dn && anchorMet(d, f.anchor), sm = smallOf(f, d);
    return `<button class="chip${dn ? ' on' : now ? ' due' : ''}" data-act="floor" data-id="${h(f.id)}">${a[1]} ${h(a[2])} → ${h(f.icon || '')} ${h(sm || f.name)}${dn ? ' ✓' : now ? ' · now' : ''}</button>`;
  }).join('')}</div></div>`;
}
function screenRuns(d) {
  const ss = screenSessions(d).slice().sort((p, q) => p.a - q.a), R = [];
  for (const x of ss) {
    const l = R[R.length - 1], ms = x.b - x.a;
    if (l && x.a - l.b <= 3 * 6e4) { l.b = Math.max(l.b, x.b); l.ms += ms; l.apps[x.app] = (l.apps[x.app] || 0) + ms; l.dev.add(x.dev); l.est = l.est || x.est; }
    else R.push({ a: x.a, b: x.b, ms, apps: { [x.app]: ms }, dev: new Set([x.dev]), est: x.est });
  }
  return R.filter(r => r.ms >= 5 * 6e4).map(r => ({ ...r, am: minOfDay(r.a), bm: minOfDay(r.b), mins: Math.round(r.ms / 6e4) }));
}
// A quiet grey row: when, how long, on what. Not a block: it doesn't push anything around.
function scrRow(r) {
  const apps = Object.entries(r.apps).filter(([k]) => k && k !== 'App').sort((p, q) => q[1] - p[1]).slice(0, 2).map(([k]) => h(k));
  const dev = r.dev.has(2) && !r.dev.has(1) ? 'iPad' : r.dev.has(2) ? 'iPhone + iPad' : '';
  return `<div class="fl-scr" data-key="fl-s-${r.a}"><span class="fl-tm num">${hm(r.am)}</span><i style="height:${Math.round(Math.max(14, Math.min(64, 10 + r.mins * 0.5)))}px"></i><span class="fl-st">${ii('phone')} Screen time · ${r.est ? '~' : ''}${dur(r.mins)} <small>${hm(r.am)}–${hm(r.bm)}${apps.length ? ` · ${apps.join(', ')}` : ''}${dev ? ` · ${dev}` : ''}</small></span></div>`;
}
// A PG27 study block: its kind's colour, what's in it, how much got done. Opens it in PG27.
const PGC = { lectures: '#4cc9c0', new: '#4cc9c0', revision: '#8b5cf6', rev: '#8b5cf6', mis: '#f59e0b', anki: '#3b82f6', qbank: '#3b82f6', pyq: '#3b82f6', notes: '#3b82f6', blk: '#3b82f6' };
const PGI = { lectures: '🎬', new: '🎬', revision: '🔁', rev: '🔁', mis: '🎯', anki: '🃏', qbank: '❓', pyq: '📜', notes: '📝', blk: '📚' };
function pgRow(d, x, M) {
  const b = x.pg, a = x.at, e = a + x.len, got = +b.got || 0, isT = d === today();
  const s = got >= b.m * 0.8 ? 'done' : (d < today() || (isT && M >= e)) ? (got >= Math.min(10, b.m / 2) ? 'part' : 'miss') : isT && M >= a ? 'now' : 'next';
  const lab = { done: `<span class="v-ok">✓ ${dur(got)} done</span>`, part: `<span class="v-late">◐ ${dur(got)} of ${dur(b.m)}</span>`, miss: '<span class="v-miss">✗ missed</span>', now: `<span class="v-ok">now${got ? ` · ${dur(got)} done` : ''}</span>`, next: '' }[s];
  return `<div class="fl-i fl-pg s-${s === 'done' ? 'done' : s === 'miss' ? 'miss' : s === 'part' ? 'late' : ''}${s === 'now' ? ' fl-cur' : ''}" data-key="fl-pg-${h(b.id)}"><div class="fl-tm num">${hm(a)}<small>${hm(e % 1440)}</small></div><div class="fl-p fl-pv" style="--c:${PGC[b.kind] || '#3b82f6'};height:${pillH(x.len)}px">${fillOf(got, b.m)}<span>${PGI[b.kind] || '📚'}</span></div>
    <div class="fl-b"><a class="fl-n" href="${pgUrl(`blk:${b.id}`)}"><b>${h(b.t || 'Study')}</b><small>${hm(a)}–${hm(e % 1440)} · ${dur(b.m)}${lab ? ` · ${lab}` : ''}${b.what ? ` · ${h(b.what)}` : ''} · <span class="faint">PG27</span></small></a></div><span></span></div>`;
}
function pgItemRow(d, x, M, ovName = '') {
  const it = x.pgItem, a = x.at, e = a + x.len, isT = d === today(), k = `pg:${it.k}`;
  const s = it.done ? 'done' : isT && M >= a && M < e ? 'now' : '';
  const dragAttrs = !it.done ? ` data-drag-k="${h(k)}" data-drag-kind="pg" data-drag-d="${d}" data-drag-at="${a}" data-drag-len="${x.len}" data-drag-name="${h(it.t || 'Study')}"` : '';
  const ovTag = ovName ? ` · <span class="fl-ov-tag">⚠️ Overlaps ${h(ovName)}</span>` : '';
  return `<div class="fl-i fl-pg ${s === 'done' ? 's-done' : ''}${s === 'now' ? ' fl-cur' : ''}${ovName ? ' is-ov' : ''}" data-key="fl-pgi-${h(it.k)}"${dragAttrs}>
    <button class="fl-tm num" data-act="fl-pg-open" data-k="${h(k)}" data-d="${d}" data-at="${a}" aria-label="Edit time for ${h(it.t || 'Study')}">${hm(a)}<small>${hm(e % 1440)}</small></button>
    <div class="fl-p fl-pv" style="--c:${PGC[it.kind] || '#3b82f6'};height:${pillH(x.len)}px">${it.done ? '<i class="fl-fill" style="height:100%"></i>' : ''}<span>${PGI[it.kind] || '📚'}</span></div>
    <div class="fl-b"><button class="fl-n" data-act="fl-pg-open" data-k="${h(k)}" data-d="${d}" data-at="${a}"><b>${h(it.t || 'Study')}</b><small>${hm(a)}–${hm(e % 1440)} · ${dur(x.len)}${it.s ? ` · ${h(it.s)}` : ''}${it.done ? ' · <span class="v-ok">✓ done</span>' : ''}${x.moved ? ' · moved' : ''}${ovTag} · <span class="faint">PG27</span></small></button></div>
    <div class="fl-ra">${!it.done ? '<span class="fl-drag" role="button" aria-label="Drag to reschedule">⋮⋮</span>' : ''}<a class="fl-ext" href="${pgUrl(it.k)}" aria-label="Open ${h(it.t || 'Study')} in PG27">↗</a></div>
  </div>`;
}
let PGK = null; // { d, pk, key, fallbackAt }
function pgSheetCur() {
  if (!PGK) return null;
  const it = (pgToday(PGK.d)?.items || []).find(x => x?.k === PGK.pk);
  if (!it) return null;
  const r = peekDay(PGK.d), raw = r?.c?.[`l:${PGK.key}`] || it.at;
  const at = raw && /^\d{1,2}:\d{2}/.test(raw) ? slot(toMin(raw)) : PGK.fallbackAt;
  const len = Math.max(10, Math.round(+it.m || 30));
  return { ...PGK, it, at, len, hasExplicit: !!(raw && /^\d{1,2}:\d{2}/.test(raw)) };
}
// Same primary actions as any other block: Start/Stop (today) and Done / Mark not done (any day).
function pgActsHtml(d, key) {
  const done = isDone(d, key), lv = liveTask(), on = !!lv && lv.key === key;
  const play = d === today() && (!done || on) ? `<button class="btn ${on ? '' : 'primary'}" data-act="tk-play" data-k="${h(key)}">${on ? '⏹ Stop' : '▶ Start'}</button>` : '';
  return `<div class="tk-2" style="margin:4px 0 10px">${play}<button class="btn${done || !play ? '' : ''}" data-act="tk-tick" data-k="${h(key)}"${d !== today() ? ` data-d="${d}"` : ''}>${done ? '↩ Mark not done' : '✓ Done'}</button></div>`;
}
function pgSheetView() {
  const c = pgSheetCur(); if (!c) return '';
  const { d, it, at, len, key } = c, end = at != null ? at + len : null;
  const tObj = taskBy(d, key) || { key, kind: 'pg', it, name: it.t, est: len };
  return `<div class="tm-h"><span class="tm-ic">${PGI[it.kind] || '📚'}</span><div class="grow"><h3>${h(it.t || 'Study')}</h3><p class="sh-sub num">${dayWord(d)} · ${at != null ? `${hm(at)}–${hm(end % 1440)}` : 'Unscheduled'} · ${dur(len)}${it.s ? ` · ${h(it.s)}` : ''} · PG27</p></div></div>
    ${pgActsHtml(d, key)}
    ${impactBarHtml(d, tObj)}
    <div class="lbl bl-lbl"><span>Schedule</span></div>
    <div class="card flush tm-list">
      <div class="row bl-sched"><span class="em">${ICON.clock}</span><span class="grow"><div class="t num">${at != null ? `Starts ${hm(at)}` : 'No time set'}</div></span>
        <div class="bl-sched-b">
          ${at != null ? `<button class="btn sm" data-act="fl-pg-shift" data-v="-1">↑ Earlier</button><button class="btn sm" data-act="fl-pg-shift" data-v="1">↓ Later</button><button class="btn sm" data-act="fl-pg-nudge" data-v="-15">−15m</button><button class="btn sm" data-act="fl-pg-nudge" data-v="15">+15m</button>` : ''}
          <label class="btn sm tpick">Pick<input type="time" data-ch="fl-pg-at" value="${at != null ? toHM(at % 1440) : ''}" aria-label="Time"></label>
          <button class="btn sm" data-act="fl-pg-nextgap">Next gap</button>
        </div>
      </div>
      <button class="row" data-act="grp-add-for" data-k="${h(key)}" data-d="${d}"><span class="em">📦</span><span class="grow"><div class="t">Add to a Focus Set</div></span><span class="faint">›</span></button>
      <button class="row" data-act="fl-pg-inbox"><span class="em">📥</span><span class="grow"><div class="t">Not today → Inbox</div></span><span class="faint">›</span></button>
      ${!isDone(d, key) ? `<button class="row" data-act="tm-pgmute-k" data-k="${h(it.k)}"><span class="em">🙈</span><span class="grow"><div class="t">Hide until done in PG27</div></span><span class="faint">›</span></button>` : ''}
      <a class="row" href="${pgUrl(it.k)}"><span class="em">↗</span><span class="grow"><div class="t">Open in PG27</div></span><span class="faint">›</span></a>
    </div>
    ${daySlotsHtml(d, len, 'fl-pg-slot', key)}`;
}
function movePgTime(c, toHMVal) {
  const { d, key } = c, r = day(d); r.c ||= {};
  const was = { l: r.c[`l:${key}`], ib: r.c[`ib:${key}`] };
  r.c[`l:${key}`] = toHMVal;
  delete r.c[`ib:${key}`];
  stampDay(d);
  return () => {
    const R = day(d);
    if (was.l === undefined) delete R.c[`l:${key}`]; else R.c[`l:${key}`] = was.l;
    if (was.ib === undefined) delete R.c[`ib:${key}`]; else R.c[`ib:${key}`] = was.ib;
    stampDay(d); commit(); if (PGK) refreshSheet();
  };
}
ACT['fl-pg-open'] = el => {
  const d = el.dataset.d || today(), key = el.dataset.k || '', pk = key.startsWith('pg:') ? key.slice(3) : key;
  PGK = { d, pk, key: `pg:${pk}`, fallbackAt: el.dataset.at != null ? +el.dataset.at : null };
  haptic(); openSheet(pgSheetView, { cls: 'tm', onClose: () => { PGK = null; } });
};
CHANGE['fl-pg-at'] = el => {
  const c = pgSheetCur(); if (!c || !el.value) return;
  const undo = movePgTime(c, el.value);
  playSfx('tick'); haptic(); commit(); refreshSheet();
  toast(`${c.it.t || 'Study'} · ${hm(toMin(el.value))}`, undo);
};
ACT['fl-pg-slot'] = el => {
  const c = pgSheetCur(); if (!c || !el.dataset.v) return;
  const undo = movePgTime(c, el.dataset.v);
  playSfx('tick'); haptic(2); commit(); refreshSheet();
  toast(`${c.it.t || 'Study'} · ${hm(toMin(el.dataset.v))}`, undo);
};
ACT['fl-pg-nudge'] = el => {
  const c = pgSheetCur(); if (!c || c.at == null) return;
  const toM = ((c.at + +el.dataset.v) % 1440 + 1440) % 1440, to = toHM(toM);
  const undo = movePgTime(c, to);
  playSfx('tick'); haptic(); commit(); refreshSheet();
  toast(`${c.it.t || 'Study'} · ${hm(toM)}`, undo);
};
ACT['fl-pg-shift'] = el => {
  const c = pgSheetCur(); if (!c || c.at == null) return;
  const toM = shiftTimeRelative(c.d, c.key, +el.dataset.v, c.at, c.len), to = toHM(toM % 1440);
  const undo = movePgTime(c, to);
  playSfx('tick'); haptic(); commit(); refreshSheet();
  toast(`${c.it.t || 'Study'} · ${hm(toM % 1440)}`, undo);
};
ACT['fl-pg-nextgap'] = () => {
  const c = pgSheetCur(); if (!c) return;
  const gaps = freeGaps(c.d, c.len); const alt = gaps.length ? gaps : freeGaps(c.d, 5);
  if (!alt.length) { toast('No free gap left before lights out'); return; }
  const atMin = alt[0][0], to = toHM(atMin % 1440);
  const undo = movePgTime(c, to);
  haptic(2); commit(); refreshSheet();
  toast(`${c.it.t || 'Study'} → ${hm(atMin % 1440)}`, undo);
};
ACT['tm-pgmute-k'] = el => { const c = pgSheetCur(); closeSheet(); hidePg(el.dataset.k, { t: c?.it?.t }); };
ACT['fl-pg-inbox'] = () => {
  const c = pgSheetCur(); if (!c) return;
  const { d, key, it } = c, r = day(d); r.c ||= {};
  const was = { l: r.c[`l:${key}`], ib: r.c[`ib:${key}`] };
  delete r.c[`l:${key}`]; r.c[`ib:${key}`] = 1;
  stampDay(d); haptic(); commit(); closeSheet();
  toast(`Moved to Inbox · ${it.t || 'Study'}`, () => {
    const R = day(d);
    if (was.l === undefined) delete R.c[`l:${key}`]; else R.c[`l:${key}`] = was.l;
    if (was.ib === undefined) delete R.c[`ib:${key}`]; else R.c[`ib:${key}`] = was.ib;
    stampDay(d); commit();
  });
};
// An event from your calendar: fixed, in its calendar's colour; duty and exams marked.
function calRow(d, x, M) {
  const e = x.cal, a = x.at, z = a + x.len, isT = d === today(), k = calKind(e);
  const s = d < today() || (isT && M >= z) ? 'done' : isT && M >= a ? 'now' : '';
  return `<div class="fl-i fl-cal${s === 'done' ? ' s-done' : ''}${s === 'now' ? ' fl-cur' : ''}" data-key="fl-c-${h(e.id)}"><div class="fl-tm num">${hm(a)}<small>${hm(z % 1440)}</small></div><div class="fl-p fl-pv" style="--c:${h(e.c || '#64748b')};height:${pillH(x.len)}px"><span>${k === 'duty' ? '🩺' : k === 'exam' ? '📝' : '📅'}</span></div>
    <div class="fl-b"><div class="fl-n"><b>${h(e.t || 'Event')}</b><small>${hm(a)}–${hm(z % 1440)} · ${dur(x.len)}${s === 'now' ? ' · <span class="v-ok">now</span>' : ''}${e.loc ? ` · ${h(e.loc)}` : ''} · <span class="faint">${h(e.cal || 'Calendar')}</span></small></div></div><span></span></div>`;
}
function gapRow(d, a, free, word = 'free') {
  return `<button class="fl-gap" data-key="fl-g-${a}" data-act="fl-gap" data-d="${d}" data-a="${a}" data-b="${a + free}" data-at="${toHM(a % 1440)}"><span class="fl-tm num">${hm(a)}</span><i${Z().f >= 2 ? ` style="height:${Math.round(Math.max(26, Math.min(400, free * Z().f * 0.6)))}px"` : ''}></i><span class="fl-gt">${dur(free)} ${word} <b>＋</b></span></button>`;
}
// Duty: your answer in PG27 first; else a Duty timer here; else where the clock is against the shift.
function dutyState(d, x, M) {
  const a = dutyAttend(d), T = today();
  if (a?.s === 'missed') return { s: 'miss' };
  if (a?.s === 'leave') return { s: 'leave' };
  if (a?.s === 'in') return { s: 'in', part: a.part };
  const r = running();
  if (d === T && r?.c === 'duty') return { s: 'on', since: r.a, ask: 1 };
  if (S.blocks.some(b => b.c === 'duty' && dayOf(b.a) === d)) return { s: 'in', ask: 1 };
  if (d > T) return { s: 'plan' };
  if (d < T || M >= x.at + x.len) return { s: 'ask' };
  if (M >= x.at + 10) return { s: 'late', by: M - x.at };
  return { s: 'plan' };
}
const DUTY_LAB = { on: ['s-ok', 'v-ok', '✓ on duty'], in: ['s-ok', 'v-ok', '✓ on duty'], miss: ['s-miss', 'v-miss', '✗ missed'], leave: ['s-leave', 'v-ask', 'on leave'], late: ['s-late', 'v-miss', 'not there yet'], ask: ['', 'v-ask', 'how did it go?'], plan: ['', '', ''] };
function dutyRow(d, x, M, cur) {
  const st = x.st, a = x.at, b = x.at + x.len, span = `${hm(a)}–${hm(b % 1440)}`, B = internBalance(), isT = d === today();
  const [cls, vc, lab] = DUTY_LAB[st.s];
  const pgA = `<a class="btn sm" href="${pgUrl('att')}">`;
  let sub = `${span}${st.part?.a != null ? ` · there ${hm(st.part.a)}–${hm(st.part.b)}` : ''}${lab ? ` · <span class="${vc}">${lab}</span>` : ' · from PG27'}`, box = '';
  // A real stretch on duty: when you were there; the shift it belongs to on the first one, and on
  // the one going now, when the shift ends.
  if (x.real) {
    const shift = x.pa != null ? `${hm(x.pa)}–${hm(x.pb % 1440)}` : '';
    sub = `${x.n > 1 ? `part ${x.i + 1} of ${x.n} · ` : ''}there ${hm(a)}–${x.live ? 'now' : hm(b % 1440)} · ${dur(x.len)}`;
    if (x.i === 0 && shift) sub += ` · shift ${shift}${x.at - x.pa > 10 ? ` · <span class="v-late">${lateW(x.at - x.pa)} late</span>` : ''}`;
    if (x.live && x.pb != null) sub += x.pb > M ? ` · ends ${hm(x.pb % 1440)}, ${dur(x.pb - M)} left` : ` · ${dur(M - x.pb)} past the shift`;
    if (!x.live && x.i === x.n - 1 && x.pb != null && (d < today() || M > b) && x.pb - b > 10) sub += ` · <span class="v-late">left ${lateW(x.pb - b)} early</span>`;
    if (x.scr) sub += ` · ${ii('phone')} ${dur(x.scr)} on screens`;
    if (x.i === 0 && lab) sub += ` · <span class="${vc}">${lab}</span>`;
  }
  const C = callOf(d), R = rotOn(d), K = kitOf(d);
  if (C.on) sub += ' · 📟 on call';
  if (R && st.s !== 'miss') sub += ` · ${h(R.i)} ${h(R.n)}`;
  const kitB = isT && !K.all && K.n && M < a ? `<button class="btn sm" data-act="kit-open" data-d="${d}">🎒 Kit ${K.got}/${K.n}</button>` : '';
  if (x.real && x.i < x.n - 1) { /* earlier stretches: just when */ } else if (st.s === 'miss') {
    sub += B?.end ? ` · internship now ends ${fmtDay(B.end)}` : ' · +1 day to the internship';
    // The shift is gone, its hours aren't: point them at something.
    if (isT && M < b) box = `<div class="fl-c"><p class="small">The shift's gone; its hours aren't. ${dur(b - M)} of them are still ahead: one study block in there makes today count for something.</p><div class="fl-bt"><a class="btn sm primary" href="${pgUrl('blk')}">Study in PG27</a><button class="btn sm" data-act="fl-add" data-d="${d}" data-at="${toHM(Math.ceil((M + 5) / 5) * 5 % 1440)}">Plan the rest</button></div></div>`;
  } else if (st.s === 'late') {
    const left = b - M;
    box = `<div class="fl-c"><p class="small"><b class="bad-t">Started ${dur(st.by)} ago.</b> ${left >= 60 ? 'Going now still counts as a day on duty: only missed days add to the internship. ' : ''}${B?.end ? `Missing it moves your last day from ${fmtDay(B.end)} to ${fmtDay(addDays(B.end, 1))}.` : 'An unapproved missed day adds a day to the internship.'}</p>
      <div class="fl-bt">${left >= 30 ? '<button class="btn sm primary" data-act="fl-duty-in">I\'m there now</button>' : ''}${pgA}I missed it</a></div></div>`;
  } else if (cur) {
    const bE = x.real && x.pb != null ? x.pb : b;
    box = `<div class="fl-c"><p class="small"><b class="bad-t">Now</b> · ${st.since ? `on duty since ${hm(minOfDay(st.since))} · ` : ''}${bE > M ? `${dur(bE - M)} left` : 'past the shift'}</p>${st.ask || st.s === 'plan' ? `<div class="fl-bt">${pgA}Say yes in PG27</a></div>` : ''}</div>`;
  } else if (st.s === 'ask') {
    box = `<div class="fl-c"><div class="fl-bt">${pgA}Answer in PG27</a></div></div>`;
  } else if (kitB) {
    box = `<div class="fl-c"><div class="fl-bt">${kitB}</div></div>`;
  }
  return `<div class="fl-i fl-duty ${cls}${cur || st.s === 'late' ? ' fl-cur' : ''}" data-key="fl-duty-${x.at}"><div class="fl-tm num">${hm(a)}<small>${x.live ? 'now' : hm(b % 1440)}</small></div><div class="fl-p" style="--c:${st.s === 'miss' || st.s === 'late' ? 'var(--bad)' : '#38bdf8'};height:${pillH(Math.min(x.len, zoomI() >= 2 ? 45 : 120))}px"><span>🩺</span>${st.s === 'on' && (!x.real || x.live) ? '<i class="fl-pulse"></i>' : ''}</div><div class="fl-b"><div class="fl-n"><b>Duty</b><small>${sub}</small></div>${box}</div></div>`;
}
ACT['fl-duty-in'] = () => { startMoment('duty'); commit(); haptic(2); toast('Duty timer on. Say yes in PG27 so it counts.'); };
function item(d, x, M, cur, lt, P, ovName = '') {
  const { t } = x, k = t.key, done = isDone(d, k), at = x.at, len = x.len || Math.max(10, x.est || 30), isCur = cur && cur.t?.key === k, live = lt?.key === k && lt.d === d;
  // isDone is the one truth: a verdict never says done (✓, strikethrough) while the tick says not.
  const v = !done && x.v?.s === 'done' ? 'part' : x.v?.s, took = Math.round(tookOf(d, k) || 0);
  // A routine part-done (1 of 2 steps), or open in the player, is in progress, not undone.
  const prog = routineProgress(d, t), settledPart = !!prog?.partialSettled, allSk = !!prog?.allSkipped;
  const partial = !done && !!(prog && prog.done > 0 && prog.done < prog.total), playingHere = live || (d === today() && routineOwns(k));
  const early = x.plan != null && x.plan - at > 10 ? x.plan - at : 0;
  const vl = settledPart ? '' : allSk ? '⏭ skipped' : v === 'late' && x.v.late ? `${lateW(x.v.late)} late` : early && (done || playingHere || partial || took) ? `${lateW(early)} early` : !done && x.v?.partial && x.v.early > 10 ? `◐ started ${lateW(x.v.early)} early` : x.v?.partial && v === 'ok' && !(x.v.early > 10) ? '◐ started on time' : x.real ? '' : VLAB[v] || '';
  const tk = took ? ` · <span class="${done ? vsCls(took, len) : ''}">${playingHere && !done ? `${dur(took)} so far` : `took ${dur(took)}`}${done ? (Math.abs(took - len) < 3 ? ' (on plan)' : took > len ? ` (+${dur(took - len)})` : ` (−${dur(len - took)})`) : ''}</span>` : '';
  // Moved to when it really happened: that time, and the plan it was meant for. Done items show actual from–till when timed.
  const runL = done && took > 0 ? took : (x.plan != null || x.real ? (x.span || len) : len), endM = at != null ? at + runL : null;
  const how = x.st != null ? '' : done && x.dt != null ? ` · ticked ${hm(x.dt)}` : '';
  // Show real start time clearly whenever it differs from slot OR when settled as partial.
  const stDiff = x.st != null && Math.round(x.st) !== Math.round(at ?? -1);
  const stTxt = x.st != null && x.plan == null && !x.real && (settledPart || stDiff) ? ` · started ${hm(x.st)}` : '';
  const when = at == null ? `${dur(len)}` : x.plan != null ? `${settledPart && x.st != null && !stDiff ? 'started ' : ''}${hm(at)}–${hm(endM % 1440)} · planned ${hm(x.plan)}${x.st != null && stDiff ? ` · started ${hm(x.st)}` : ''}${how}` : x.real ? `${hm(at)}–${hm(endM % 1440)}${how}` : `${hm(at)}–${hm(endM % 1440)} · ${done && took > 0 ? `planned ${dur(len)}` : dur(len)}${stTxt}`;
  // Only done strikes through and fills the check; part-done (1/3 steps, a timer that ran) stays s-part.
  const st = done ? 's-done' : settledPart ? 's-part s-settled' : allSk ? 's-miss s-sk' : partial || x.v?.partial ? `s-part${v && v !== 'part' ? ` s-${v}` : ''}` : v ? `s-${v}` : '';
  const partPill = settledPart ? ` · <span class="part-pill">◐ ${prog.done}/${prog.total} done</span>` : '';
  const steps = settledPart ? '' : isRoutine(t) ? ` · ${prog && prog.done > 0 ? `${prog.done}/${prog.total} steps` : `${stepsOf(t.it, d).length} steps`}` : '';
  const frac = prog ? prog.done / prog.total : 0;
  const fill = done && !took ? '<i class="fl-fill" style="height:100%"></i>' : took ? fillOf(took, len) : partial ? fillOf(frac * len, len) : '';
  const movable = at != null && !done && !live && !settledPart && !allSk && v !== 'miss';
  const dragAttrs = movable ? ` data-drag-k="${h(k)}" data-drag-kind="task" data-drag-d="${d}" data-drag-at="${at}" data-drag-len="${runL}" data-drag-name="${h(t.name)}"` : '';
  const ovTag = ovName ? ` · <span class="fl-ov-tag">⚠️ Overlaps ${h(ovName)}</span>` : '';
  return `<div class="fl-i ${st}${isCur ? ' fl-cur' : ''}${live ? ' live' : ''}${ovName ? ' is-ov' : ''}" data-key="fl-${h(k)}"${dragAttrs}>
    <button class="fl-tm num" data-act="bl-open" data-k="${h(k)}" data-d="${d}" aria-label="Edit time for ${h(t.name)}">${at != null ? `${hm(at)}<small>${hm(endM % 1440)}</small>` : '☀️'}</button>
    <div class="fl-p fl-pv" style="--c:${colorOf(t)};height:${pillH(len)}px">${fill}<span>${h(taskIcon(t))}</span>${playingHere ? '<i class="fl-pulse"></i>' : ''}${overOf(took, len)}</div>
    <div class="fl-b"><button class="fl-n" data-act="bl-open" data-k="${h(k)}" data-d="${d}"><b>${t.it.star ? '★ ' : ''}${h(t.name)}</b><small>${when}${vl ? ` · <span class="v-${v}">${vl}</span>` : ''}${tk}${partPill}${steps}${ovTag}${ordTxt(d, t, at, done)}</small></button>
      ${ordBox(d, t, at, done, M)}${isCur && d === today() && !done && !settledPart && !allSk && v !== 'miss' ? curBox(d, x, M, lt, P, len) : ''}</div>
    <div class="fl-ra">${movable ? '<span class="fl-drag" role="button" aria-label="Drag to reschedule">⋮⋮</span>' : ''}<button class="fl-ck${done ? ' on' : partial ? ` part${settledPart ? ' settled' : ''}` : ''}" data-act="tk-tick" data-k="${h(k)}"${d !== today() ? ` data-d="${d}"` : ''}${partial ? ` style="--p:${(frac * 100).toFixed(0)}%"` : ''} aria-label="${done ? 'Not done' : settledPart ? `${prog.done} of ${prog.total} done, remaining skipped` : partial ? `${prog.done} of ${prog.total} steps done` : 'Done'}: ${h(t.name)}">${CHECK}</button></div>
  </div>`;
}
// Food you order: when to order it, and an Ordered button once it's time.
function ordTxt(d, t, at, done) {
  const o = orderOf(t.it); if (!o || at == null || done) return '';
  const oa = orderedAt(d, t.key); return oa ? ` · <span class="good-t">🛵 ordered ${hm(minOfDay(oa))}</span>` : ` · 🛵 order by ${hm((at - o + 1440) % 1440)}`;
}
function ordBox(d, t, at, done, M) {
  const o = orderOf(t.it); if (!o || at == null || done || d !== today() || orderedAt(d, t.key) || peekDay(d)?.c?.[`x:${t.key}`]) return '';
  if (M < at - o - 5 || M >= at + 30) return '';
  const eta = Math.max(at, M + o);
  return `<div class="fl-c"><p class="small"><b>🛵 Time to order</b> · ${eta > at + 4 ? `ordered now, here around ${hm(eta % 1440)}` : `about ${dur(o)} to come`}</p><div class="fl-bt"><button class="btn sm primary" data-act="tk-ordered" data-k="${h(t.key)}" data-d="${d}">Ordered</button></div></div>`;
}
// The open block: how far in, time left, and the one button that keeps the day moving.
function curBox(d, x, M, lt, P, len) {
  const k = x.t.key, live = lt?.key === k;
  if (P && P.steps.some(s => (s.g || s.k) === k)) { const s = P.steps[P.i]; return `<div class="fl-c"><button class="btn sm primary block fl-stepbtn" data-act="pl-open" aria-label="${h(`${s.n}, step ${P.i + 1} of ${P.steps.length}`)}"><span class="fl-stepn">▶︎ ${h(s.n)}</span><small>Step ${P.i + 1} of ${P.steps.length}</small></button></div>`; }
  if (live) {
    const took = tookOf(d, k), f = Math.min(1, took / len);
    return `<div class="fl-c"><i class="fl-pr"><i style="width:${(f * 100).toFixed(0)}%"></i></i><p class="small muted"><span class="num" data-since="${lt.a}"></span> · ${took >= len ? `${dur(took - len)} over` : `${dur(len - took)} left`}</p>
      <div class="fl-bt"><button class="btn sm" data-act="tk-pause">Pause</button><button class="btn sm primary" data-act="fl-next" data-k="${h(k)}">✓ Done · next</button></div></div>`;
  }
  const run = chainFrom(d, k), late = x.at != null && M > x.at + 10 ? M - x.at : 0;
  const start = isRoutine(x.t) ? `<button class="btn sm primary" data-act="pl-start" data-k="${h(k)}">▶︎ Start routine</button>`
    : run.length >= 2 ? `<button class="btn sm primary" data-act="pl-run" data-k="${h(k)}">▶︎ Start · then ${run.length - 1} more</button>` : `<button class="btn sm primary" data-act="tk-play" data-k="${h(k)}">▶︎ Start</button>`;
  return `<div class="fl-c">${late ? `<p class="small warn-t">Meant to start ${dur(late)} ago. Starting now still counts.</p>` : ''}<div class="fl-bt">${start}<button class="btn sm" data-act="fl-next" data-k="${h(k)}">✓ Done</button></div></div>`;
}

// Done (or stop its timer as done), then what's next: started now when it's due within 30 minutes.
ACT['fl-next'] = el => {
  const d = today(), k = el.dataset.k, lt = liveTask(), t = taskBy(d, k);
  if (lt?.key === k) stopTask(true); else if (!isDone(d, k)) setDone(d, k, true);
  const nx = chainFrom(d)[0], M = nowMin(), at = nx ? (peekDay(d)?.c?.[`l:${nx.key}`] || nx.at) : null, am = /^(\d{1,2}):(\d{2})/.exec(at || ''), atM = am ? +am[1] * 60 + +am[2] : null; // '9:30' as well as '09:30'
  haptic(2);
  if (nx && (atM == null || atM - M <= 30)) { commit(); toast(`✓ ${t?.name || 'Done'} · next: ${nx.name}`, () => startRun(nx.key), { label: 'Start', ms: 6000 }); return; }
  commit(); toast(nx ? `✓ ${t?.name || 'Done'}. Next: ${nx.name} at ${hm(atM)}` : `✓ ${t?.name || 'Done'}. Nothing else on the clock.`);
};
ACT['fl-add'] = el => import('../tasks.js').then(m => m.openAdd(el.dataset.d || today(), { keep: 1, d: el.dataset.d || today(), when: 'at', at: el.dataset.at }));
ACT['fl-day'] = el => {
  jump = true;
  const d = el.dataset.d;
  if (!current() && S.ui.tab === 'flow') { S.ui.flowDay = d === today() ? null : d; haptic(); app.render(); return; }
  replace('flow', { d });
};
ACT['fl-qtmr'] = el => {
  const id = el.dataset.id, r = running();
  if (r?.c === id) { ACT['m-stop']?.(); return; }
  const m = moment(id); if (!m) return;
  const nr = startMoment(id); if (nr) nr.u = Date.now();
  haptic(1, 'start'); commit(); toast(`${showName(m)} started`);
};
ACT['fl-more'] = () => {
  haptic();
  openSheet(() => {
    const r = running(), list = active('moments').filter(m => !m.vault && m.id !== 'screen' && !m.noTimer);
    return `<div class="shead"><h3>Timers & tools</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
      <div class="card flush">${list.map(m => {
        const on = r?.c === m.id;
        return `<button class="row${on ? ' on' : ''}" data-act="fl-qtmr-pick" data-id="${h(m.id)}"><span class="em">${h(m.icon || '⏱')}</span><span class="grow"><div class="t">${h(showName(m))}</div>${on ? `<div class="s num good-t">Running · <span data-since="${r.a}"></span></div>` : ''}</span><span class="btn sm${on ? '' : ' primary'}">${on ? 'Stop' : 'Start'}</span></button>`;
      }).join('')}</div>
      <div class="card flush" style="margin-top:12px">
        <button class="row" data-act="m-unplanned"><span class="em">📝</span><span class="grow"><div class="t">Log something unplanned</div><div class="s">Enter or edit past time</div></span><span class="faint">${ICON.chev}</span></button>
        <button class="row" data-act="fl-map24"><span class="em">🗺️</span><span class="grow"><div class="t">24h Map & gap guesses</div><div class="s">View unmapped gaps and fill your day</div></span><span class="faint">${ICON.chev}</span></button>
        <button class="row" data-act="fl-med"><span class="em">✏️</span><span class="grow"><div class="t">Manage Categories & timers</div></span><span class="faint">${ICON.chev}</span></button>
      </div>`;
  });
};
ACT['fl-qtmr-pick'] = el => { ACT['fl-qtmr']?.(el); closeSheet(); };
ACT['fl-map24'] = () => { closeSheet(); push('map24', { d: S.ui.flowDay || today() }); };
ACT['fl-med'] = () => { closeSheet(); ACT['m-edit']?.(); };
ACT['fl-nowgo'] = () => { haptic(); document.querySelector('#view .fl-cur, #view .fl-now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
function blkRow(d, x) {
  const b = x.blk, m = moment(b.c), a = x.at, e = a + x.len, span = `${hm(a)}–${x.live ? 'now' : hm(e % 1440)} · ${dur(x.len)}`;
  const name = m ? showName(m) : b.c, ic = m?.icon || '⏱', col = m?.color || 'var(--accent)';
  const tmEl = x.ro ? `<span class="fl-tm num">${hm(a)}<small>${x.live ? 'now' : hm(e % 1440)}</small></span>`
    : `<button class="fl-tm num" data-act="fl-blk" data-id="${h(b.id)}" data-d="${d}" aria-label="Edit time for ${h(name)}">${hm(a)}<small>${x.live ? 'now' : hm(e % 1440)}</small></button>`;
  const bodyEl = x.ro ? `<div class="fl-n"><b>${h(b.src === 'ck' && b.note ? b.note : name)}</b><small>${span}${b.note ? ` · ${h(b.note)}` : ''}${x.live ? ' · <span class="v-ok">running</span>' : ''}</small></div>`
    : `<button class="fl-n" data-act="fl-blk" data-id="${h(b.id)}" data-d="${d}"><b>${h(b.src === 'ck' && b.note ? b.note : name)}</b><small>${b.src === 'ck' && b.note ? `${h(name)} · ${span}` : `${span}${b.note ? ` · ${h(b.note)}` : ''}`}${x.live ? ' · <span class="v-ok">running</span>' : ''}</small></button>`;
  const delEl = x.ro ? '<span></span>'
    : `<button class="fl-ck" data-act="fl-blk-del" data-id="${h(b.id)}"${x.ids ? ` data-ids="${h(x.ids.join(','))}"` : ''} aria-label="Delete ${h(name)}" title="Delete">×</button>`;
  return `<div class="fl-i s-done${x.live ? ' fl-cur live' : ''}" data-key="fl-b-${h(b.id)}">${tmEl}<div class="fl-p fl-pv" style="--c:${col};height:${pillH(x.len)}px"><i class="fl-fill" style="height:100%"></i><span>${h(ic)}</span>${x.live ? '<i class="fl-pulse"></i>' : ''}</div>
    <div class="fl-b">${bodyEl}</div>${delEl}</div>`;
}
ACT['fl-blk'] = el => openBlockEdit(el.dataset.id, el.dataset.d);
ACT['fl-blk-del'] = el => {
  const ids = (el.dataset.ids || el.dataset.id).split(','), L = S.blocks.filter(x => ids.includes(x.id)); if (!L.length) return;
  const copies = L.map(b => ({ ...b })); for (const b of L) removeBlock(b.id); haptic(); commit();
  toast(copies.length > 1 ? `${copies.length} entries deleted` : 'Entry deleted', () => { for (const c of copies) { delete S.gone[c.id]; S.blocks.push(c); } S.blocks.sort((p, q) => p.a - q.a); commit(); });
};

/* ---------- Everyday Lights-Out / Bedtime Picker ---------- */
let BEDD = null; // { d, last }
const BED_CHIPS = [[1380, '11:00p'], [1410, '11:30p'], [1440, '12:00a'], [1470, '12:30a'], [1500, '1:00a']];
function bedSheetView() {
  if (!BEDD) return '';
  const { d, last } = BEDD, bi = bedInfo(d);
  const curBed = bi.bed, lastM = last || bi.lastEnd;
  return `<div class="shead"><h3>🌙 Lights out · ${dayWord(d)}</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
    <p class="lead num">Currently <b>${hm(curBed % 1440)}</b>${bi.override ? ' (custom for this day)' : ' (default)'}.${lastM != null && lastM > curBed ? ` <span class="fl-ov-tag">Your plan runs to ${hm(lastM % 1440)}: what's past it is flagged on Flow, not moved.</span>` : ''}</p>
    <div class="chips flat" style="margin-bottom:12px">
      ${BED_CHIPS.map(([m, lbl]) => `<button type="button" class="chip${curBed === m ? ' on' : ''}" data-act="fl-bed-pick" data-m="${m}">${lbl}</button>`).join('')}
      ${lastM != null ? `<button type="button" class="chip${curBed === lastM ? ' on' : ''}" data-act="fl-bed-pick" data-m="${lastM}">Match last block (${hm(lastM % 1440)})</button>` : ''}
    </div>
    <div class="card flush" style="margin-bottom:12px">
      <label class="row tpick"><span class="em">🕐</span><span class="grow"><div class="t">Custom bedtime</div></span><span class="num muted">${hm(curBed % 1440)}</span><input type="time" data-ch="fl-bed-time" value="${toHM(curBed % 1440)}" aria-label="Custom bedtime"></label>
    </div>
    ${bi.override ? `<button type="button" class="btn block" data-act="fl-bed-reset">Reset to default (${hm(bi.base % 1440)})</button>` : ''}`;
}
function saveBed(d, mins) {
  const m = mins < 240 ? mins + 1440 : mins;
  const r = day(d), prev = r.bed;
  r.bed = m; r.bedAskDone = 1; stampDay(d); haptic(2); commit(); closeSheet();
  toast(`Lights out ${dayWord(d)} · ${hm(m % 1440)}`, () => {
    const R = day(d); if (prev == null) delete R.bed; else R.bed = prev;
    stampDay(d); commit();
  });
}
ACT['fl-bed'] = el => {
  BEDD = { d: el.dataset.d || today(), last: el.dataset.last ? +el.dataset.last : null };
  haptic(); openSheet(bedSheetView, { onClose: () => { BEDD = null; } });
};
ACT['fl-bed-pick'] = el => { if (!BEDD) return; saveBed(BEDD.d, +el.dataset.m); };
CHANGE['fl-bed-time'] = el => { if (!BEDD || !el.value) return; saveBed(BEDD.d, toMin(el.value)); };
ACT['fl-bed-reset'] = () => {
  if (!BEDD) return;
  const d = BEDD.d, r = day(d), prev = r.bed;
  delete r.bed; r.bedAskDone = 1; stampDay(d); haptic(); commit(); closeSheet();
  toast(`Lights out reset to default`, () => { day(d).bed = prev; stampDay(d); commit(); });
};

/* ---------- Shared Move Helper (Overlap Fix + Drag-to-Reschedule) ---------- */
function applyBlockMove(d, kind, key, newAtMin, name) {
  const hmStr = toHM(((newAtMin % 1440) + 1440) % 1440);
  const r = day(d); r.c ||= {};
  if (kind === 'grp') {
    const gid = key.startsWith('grp:') ? key.slice(4) : key;
    const g = (r.groups || []).find(x => x.id === gid);
    if (!g) return null;
    const snap = JSON.parse(JSON.stringify(r));
    g.at = hmStr;
    syncGroupTimes(d, g);
    return () => { S.days[d] = snap; stampDay(d); commit(); };
  }
  if (kind === 'pg') {
    const was = { l: r.c[`l:${key}`], ib: r.c[`ib:${key}`] };
    r.c[`l:${key}`] = hmStr; delete r.c[`ib:${key}`];
    stampDay(d);
    return () => {
      const R = day(d);
      if (was.l === undefined) delete R.c[`l:${key}`]; else R.c[`l:${key}`] = was.l;
      if (was.ib === undefined) delete R.c[`ib:${key}`]; else R.c[`ib:${key}`] = was.ib;
      stampDay(d); commit();
    };
  }
  // task / repeat
  const wasL = r.c[`l:${key}`], wasIb = r.c[`ib:${key}`];
  const tk = key.startsWith('t:') ? (r.tasks || []).find(x => `t:${x.id}` === key) : null;
  const wasAt = tk?.at, wasWhen = tk?.when;
  r.c[`l:${key}`] = hmStr; delete r.c[`ib:${key}`];
  if (tk) { tk.at = hmStr; delete tk.when; }
  stampDay(d);
  return () => {
    const R = day(d);
    if (wasL === undefined) delete R.c[`l:${key}`]; else R.c[`l:${key}`] = wasL;
    if (wasIb === undefined) delete R.c[`ib:${key}`]; else R.c[`ib:${key}`] = wasIb;
    if (tk) {
      const t2 = (R.tasks || []).find(x => `t:${x.id}` === key);
      if (t2) { if (wasAt === undefined) delete t2.at; else t2.at = wasAt; if (wasWhen !== undefined) t2.when = wasWhen; }
    }
    stampDay(d); commit();
  };
}

ACT['fl-ov-fix'] = el => {
  const d = el.dataset.d || today(), kind = el.dataset.kind, key = el.dataset.k, len = Math.max(10, +el.dataset.len || 30), name = el.dataset.name || 'Block';
  const gaps = freeGaps(d, len), alt = gaps.length ? gaps : freeGaps(d, 10);
  if (!alt.length) { toast('No free gap left before lights out'); return; }
  const at = alt[0][0];
  const undo = applyBlockMove(d, kind, key, at, name);
  if (!undo) return;
  playSfx('tick'); haptic(2); commit();
  toast(`${name} → ${hm(at % 1440)}`, undo);
};

// Past bedtime, the three one-tap choices. Each does all the flagged items at once, with one Undo.
const snapDays = (...ds) => ds.map(x => [x, JSON.stringify(S.days[x] ?? null)]);
const restoreDays = sn => { for (const [x, j] of sn) { const v = JSON.parse(j); if (v == null) delete S.days[x]; else S.days[x] = v; stampDay(x); } commit(); };
ACT['late-fit'] = el => {
  const d = el.dataset.d || today(), late = lateOf(d).filter(x => x.k !== 'pgb'), bed = bedOfDay(d);
  if (!late.length) return;
  const sn = snapDays(d), moved = [], stuck = [];
  for (const x of late) {
    const g = freeGaps(d, x.m)[0];
    if (!g || g[0] + x.m > bed) { stuck.push(x.n); continue; }
    if (applyBlockMove(d, x.k === 'grp' ? 'grp' : x.k === 'pg' ? 'pg' : 'task', x.key, g[0], x.n)) moved.push(`${x.n} → ${hm(g[0])}`);
  }
  if (!moved.length) { toast(`No free gap of that length before ${hm(bed)}: try Tomorrow or Move bedtime`); return; }
  playSfx('tick'); haptic(2); commit();
  toast(`${moved.join(' · ')}${stuck.length ? ` · didn't fit: ${stuck.join(', ')}` : ''}`, () => restoreDays(sn));
};
ACT['late-tmr'] = el => {
  const d = el.dataset.d || today(); if (d !== today()) return;
  const late = lateOf(d).filter(x => x.k === 'task' || x.k === 'pg');
  if (!late.length) return;
  const sn = snapDays(d, addDays(d, 1)), n = late.filter(x => laterTo(x.key, 'tmr')).length;
  if (n) toast(`${plural(n, 'thing')} moved to tomorrow, first thing`, () => restoreDays(sn));
};
ACT['late-bed'] = el => { const m = +el.dataset.m; if (Number.isFinite(m) && m > 0) saveBed(el.dataset.d || today(), m); };

/* ---------- Touch-Safe Vertical Drag-to-Reschedule on Flow ---------- */
let DR = null, drTimer = null, drPill = null;
const ensurePill = () => {
  if (!drPill) {
    drPill = document.createElement('div');
    drPill.className = 'fl-drag-pill num';
    document.body.appendChild(drPill);
  }
  return drPill;
};
function dragOverlaps(listEl, selfK, a, b) {
  for (const el of listEl.querySelectorAll('[data-drag-k]')) {
    if (el.dataset.dragK === selfK) continue;
    const ea = +el.dataset.dragAt, elen = +el.dataset.dragLen || 30;
    if (Number.isFinite(ea) && a < ea + elen && ea < b) return true;
  }
  return false;
}
function startDrag(row, x0, y0) {
  const listEl = row.closest('.fl-list'); if (!listEl) return;
  DR = {
    row, listEl, x0, y0,
    k: row.dataset.dragK, kind: row.dataset.dragKind, d: row.dataset.dragD || today(),
    at0: +row.dataset.dragAt, len: Math.max(10, +row.dataset.dragLen || 30),
    name: row.dataset.dragName || 'Block', curAt: +row.dataset.dragAt,
  };
  row.classList.add('is-dragging');
  haptic(1);
  const p = ensurePill();
  p.textContent = `→ ${hm(DR.curAt % 1440)}`;
  p.className = 'fl-drag-pill num on';
  p.style.top = `${Math.max(54, y0 - 44)}px`;
}
function moveDrag(y) {
  if (!DR) return;
  const dy = y - DR.y0;
  const step = zoomI() >= 2 ? 5 : 15;
  const pxPerMin = Math.max(0.85, Z().f * 1.1);
  const rawDelta = Math.round((dy / pxPerMin) / step) * step;
  const nextAt = Math.max(240, Math.min(1740, DR.at0 + rawDelta));
  if (nextAt !== DR.curAt) {
    DR.curAt = nextAt;
    haptic();
  }
  DR.row.style.transform = `translate3d(0,${Math.max(-180, Math.min(180, dy))}px,0)`;
  const ov = dragOverlaps(DR.listEl, DR.k, DR.curAt, DR.curAt + DR.len);
  const p = ensurePill();
  p.textContent = `${ov ? '⚠️ ' : '→ '}${hm(DR.curAt % 1440)}–${hm((DR.curAt + DR.len) % 1440)}`;
  p.classList.toggle('is-ov', ov);
  p.style.top = `${Math.max(54, y - 44)}px`;
}
function endDrag(cancel = false) {
  clearTimeout(drTimer); drTimer = null;
  if (!DR) return;
  const cur = DR; DR = null;
  cur.row.classList.remove('is-dragging');
  cur.row.style.transform = '';
  if (drPill) drPill.className = 'fl-drag-pill num';
  if (cancel || cur.curAt === cur.at0) return;
  const undo = applyBlockMove(cur.d, cur.kind, cur.k, cur.curAt, cur.name);
  if (!undo) return;
  playSfx('tick'); haptic(2); commit();
  toast(`${cur.name} → ${hm(cur.curAt % 1440)}`, undo);
}
let armX = 0, armY = 0;
// Touch drag is scoped to the Flow list itself (bound once per list element after each render), never the
// whole document. touchstart is passive, so scrolling is never held up; the only non-passive listener is
// touchmove, and it is attached only while a drag is armed (drag handle touched, or a long-press pending)
// and removed again on touchend/cancel. A long-press is cancelled the moment the finger moves vertically.
const BOUND = new WeakSet();
const onDragMove = e => {
  if (e.touches.length !== 1) { endDrag(true); disarm(); return; }
  const t = e.touches[0], dx = Math.abs(t.clientX - armX), dy = Math.abs(t.clientY - armY);
  if (DR) {
    e.preventDefault();
    moveDrag(t.clientY);
  } else if (drTimer && (dy > 3 || dx > 10)) {
    clearTimeout(drTimer); drTimer = null; disarm(); // vertical scroll (or a sideways swipe) wins
  } else if (armHandle && dy > 10) {
    e.preventDefault();
    const row = armHandle; armHandle = null; startDrag(row, armX, armY); moveDrag(t.clientY);
  }
};
let armedEl = null, armHandle = null;
function arm(el) { if (armedEl === el) return; disarm(); armedEl = el; el.addEventListener('touchmove', onDragMove, { passive: false }); }
function disarm() { if (armedEl) armedEl.removeEventListener('touchmove', onDragMove, { passive: false }); armedEl = null; armHandle = null; }
function bindFlowDrag() {
  const listEl = document.querySelector('#view .fl-list');
  if (!listEl || BOUND.has(listEl)) return;
  BOUND.add(listEl);
  listEl.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { endDrag(true); disarm(); return; }
    const t = e.touches[0], handle = e.target?.closest?.('.fl-drag'), row = e.target?.closest?.('[data-drag-k]');
    if (!row) return;
    armX = t.clientX; armY = t.clientY;
    arm(listEl);
    if (handle) {
      armHandle = row; // the drag engages on the first >10px vertical move of the handle
    } else {
      clearTimeout(drTimer);
      drTimer = setTimeout(() => { drTimer = null; startDrag(row, armX, armY); }, 250);
    }
  }, { passive: true });
  listEl.addEventListener('touchend', () => { endDrag(false); disarm(); }, { passive: true });
  listEl.addEventListener('touchcancel', () => { endDrag(true); disarm(); }, { passive: true });
}
// Mouse support for desktop / iPad trackpad drag on the handle.
document.addEventListener('mousedown', e => {
  const handle = e.target?.closest?.('.fl-drag'), row = handle?.closest?.('[data-drag-k]');
  if (!row) return;
  e.preventDefault();
  startDrag(row, e.clientX, e.clientY);
});
document.addEventListener('mousemove', e => { if (DR) { e.preventDefault(); moveDrag(e.clientY); } });
document.addEventListener('mouseup', () => { if (DR) endDrag(false); });

// ── Merged from views/map.js (9.80) ──
// Map: Duty timer, quick unplanned logging, and the 24-hour timeline. PG27 pre-paints sleep, duty
// and study (badged PG27), Screen Time fills in from the App automations, groups track the rest.

const SRC = ['', 'PG27', '', 'Screen', 'Watch / iPhone'];
const MCOL = ['#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#f43f5e', '#a78bfa', '#2dd4bf', '#eab308', '#fb7185', '#22c55e'];

function timeline(L, d) {
  const isToday = d === clockDay(), sw = s => `<i style="left:${(s.a / 14.4).toFixed(2)}%;width:${((s.b - s.a) / 14.4).toFixed(2)}%;background:${s.cat.color}" class="${s.future ? 'f' : ''}${s.src === 1 ? ' pgs' : ''}"></i>`;
  const dots = eventsOn(d).filter(e => habit(e.k) || e.k === 'urge_resisted').map(e => `<span class="ev" style="left:${(minOfDay(e.at) / 14.4).toFixed(2)}%;${e.k === 'urge_resisted' ? 'background:var(--accent)' : ''}"></span>`).join('');
  return `<div class="tl">${L.runs.filter(s => s.cat).map(sw).join('')}${dots}${isToday ? `<b style="left:${(L.upTo / 14.4).toFixed(2)}%"></b>` : ''}</div>
    <div class="ticks"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>`;
}
// The 24-hour bar with its legend (each name opens its screen) and how much is mapped.
const LEG = { sleep: ['sleep'], inbed: ['sleep'], screen: ['screen'] };
export function tlCard(d) {
  const L = paint(d), mapped = L.upTo ? 1 - L.unmapped / L.upTo : 0, used = L.cats.filter(c => L.totals[c.id]);
  return `<div class="card" data-key="tl" style="margin-top:12px">${timeline(L, d)}
    <div class="legend">${used.map(c => { const sl = c.id === 'sleep' ? sleepHours(d) : null, to = LEG[c.id] || ['moment', { id: c.id }]; // the night that ended this morning, as Health counts it
      return `<button ${go(to[0], to[1])}><i style="background:${c.color}"></i>${sl ? "Night's sleep" : h(showName(c))} <b class="num">${sl ? `${sl.checkin ? '~' : ''}${dur(sl.h * 60)}` : dur(L.totals[c.id])}</b></button>`; }).join('')}</div>
    ${(() => { const M = active('moments'), g = M.filter(m => kindOf(m) === 'good').reduce((a, m) => a + (L.totals[m.id] || 0), 0), sk = M.filter(m => kindOf(m) === 'bad' && m.id !== 'screen'), b = sk.reduce((a, m) => a + (L.totals[m.id] || 0), 0), ov = sk.reduce((a, m) => a + Math.max(0, (L.totals[m.id] || 0) - allowOf(m)), 0);
      return g || b ? `<button class="hstack small gb-line" data-act="gb" data-key="gb-line" style="margin-top:12px;width:100%;text-align:left"><span class="grow muted">🌱 Good time <b class="num good-t">${dur(g)}</b></span><span class="muted">⏳ Time sinks <b class="num ${ov > 0 ? 'bad-t' : ''}">${dur(b)}</b>${ov > 0 ? ` <small class="bad-t">+${dur(ov)}</small>` : ''}</span></button>` : ''; })()}
    <div class="hstack small" style="margin-top:14px"><span class="grow muted">Mapped <b class="num" style="color:var(--text)">${Math.round(mapped * 100)}%</b> · PG27 auto <b class="num" style="color:var(--sky)">${dur(L.pgMin)}</b></span><span class="muted">Unmapped <b class="num warn-t">${dur(L.unmapped)}</b></span></div></div>`;
}
// Hour by hour: every block of the day, the gaps to name, and the guesses for them.
export function runsBlock(d) {
  const L = paint(d), rows = L.runs.filter(s => !s.future && (s.cat || s.b - s.a >= 10)), G = dayGuesses(d);
  return `${G.length ? `<button class="card tap bundle" data-key="fillday" data-act="g-fill" data-d="${d}"><span class="em">🪄</span><span class="grow"><b>Fill ${dur(guessedMins(G))} from your usual day</b><small>${G.length} ${G.length === 1 ? 'gap' : 'gaps'} below show the guess. Tap a gap to change it.</small></span><span class="btn sm">Fill</span></button>` : ''}
  <div class="card flush runs" data-key="runs">${rows.length ? rows.map(s => {
    const len = s.b - s.a, blk = s.src === 2 ? blockAt(d, s.a) : null;
    if (!s.cat) { const g = G.find(x => x.a < s.b && x.b > s.a); return `<button class="row gap" data-key="g-${s.a}" data-act="m-gap" data-d="${d}" data-a="${s.a}" data-b="${s.b}"><span class="tm">${hm(s.a)}<br>${hm(s.b)}</span><span class="sw"${g ? ` style="background:${g.m.color};opacity:.35"` : ''}></span><span class="grow"><div class="t">${g ? `Probably ${h(g.m.icon)} ${h(showName(g.m))}` : 'Unmapped · tap to name it'}</div>${g ? '<div class="s">From your usual days · tap to confirm or change</div>' : ''}</span><span class="small faint num">${dur(len)}</span></button>`; }
    return `<button class="row" data-key="r-${s.a}" ${blk ? `data-act="m-block" data-d="${d}" data-id="${blk.id}"` : ''}><span class="tm">${hm(s.a)}<br>${hm(s.b)}</span><span class="sw" style="background:${s.cat.color}"></span>
      <span class="grow"><div class="t">${h(s.cat.icon)} ${h(showName(s.cat))} ${SRC[s.src] ? `<span class="pill ${s.src === 1 ? 'pg' : ''}">${SRC[s.src]}</span>` : ''}${blk?.g ? '<span class="pill">Filled</span>' : ''}</div>${blk?.note ? `<div class="s">${h(blk.note)}</div>` : ''}</span><span class="small muted num">${dur(len)}</span></button>`;
  }).join('') : '<div class="empty">Nothing yet. The day fills in as you go.</div>'}</div>
  ${!pgLinked() ? '<p class="hint" data-key="pgh">Sign in under Settings → Cloud & PG27 to pre-paint Watch sleep, duty and study from PG27.</p>' : `<p class="hint" data-key="pgh">PG27 data as of ${pgCache()?.at ? new Date(pgCache().at).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }) : '—'}. Striped = from PG27. Edit duty and study in PG27.</p>`}`;
}
const blockAt = (d, a) => { const t = dayStart(d) + a * 6e4; return S.blocks.find(b => b.a <= t + 6e4 && (b.b ?? Date.now()) > t); };

SECTIONS.map24 = {
  title: () => '24h Map & Gaps',
  action: () => '<button class="link" data-act="m-unplanned">Log</button>',
  render(p = {}) { const d = p.d || S.ui.mapDay || clockDay(); return `${tlCard(d)}${runsBlock(d)}`; },
};

/* ---------- actions ---------- */
ACT['m-duty'] = () => {
  const was = running(), r = toggleMoment('duty');
  for (const b of S.blocks) if (b === was || b === r) b.u = Date.now();
  haptic(1, r ? 'start' : 'stop'); commit();
  if (r) toast('Duty timer started'); else stoppedToast(was, showName(moment('duty')));
};
// Stopped within a minute is usually a mis-tap: say so, and offer to drop it instead of keeping 1 minute.
function stoppedToast(b, name) {
  if (Date.now() - b.a < 60000) toast(`${name ? `${name} s` : 'S'}topped within a minute`, () => { removeBlock(b.id); commit(); }, 'Remove');
  else toast(`${name ? `${name} s` : 'S'}topped · ${dur((b.b - b.a) / 6e4)}`);
}
ACT['m-stop'] = () => { const r0 = running(); if (r0?.task && routineOwns(r0.task) && stopRoutine()) { haptic(); return; } const r = stopMoment(Date.now(), { resume: true }); if (r) { r.u = Date.now(); haptic(); commit(); stoppedToast(r); } };
ACT['m-edit'] = () => openEditor('moments');

// Log something unplanned, fill a gap, or edit/delete an existing entry.
let B = null;
const mapToHM = m => `${String(((Math.floor(m / 60) % 24) + 24) % 24).padStart(2, '0')}:${String(((Math.round(m) % 60) + 60) % 60).padStart(2, '0')}`;
const fromHM = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
function blockSheet() {
  if (!B) return '';
  const cats = active('moments').filter(c => B.id ? !['screen'].includes(c.id) : !['screen', 'sleep'].includes(c.id));
  const curLen = B.b >= B.a ? B.b - B.a : B.b + 1440 - B.a;
  return `<h3>${B.id ? 'Edit entry' : 'Log something unplanned'}</h3><p class="lead">${B.d === clockDay() ? 'Today' : fmtDay(B.d)}${B.g && !B.id ? ' · picked from your usual day' : ''}</p>
    ${!B.id && !B.g ? `<div class="seg" style="margin-bottom:12px" data-key="b-mode"><button data-act="b-mode" data-v="past" aria-pressed="${B.mode !== 'now'}">Log past time</button><button data-act="b-mode" data-v="now" aria-pressed="${B.mode === 'now'}">Time it now</button></div>` : ''}
    <div class="lbl" style="margin-top:0">Group</div>
    <div class="chips" style="padding:4px 0 12px">${cats.map(c => `<button class="chip${B.c === c.id ? ' on' : ''}" data-act="b-cat" data-id="${c.id}">${h(c.icon)} ${h(showName(c))}</button>`).join('')}<button class="chip${B.newg ? ' on' : ''}" data-act="b-newg">＋ New group</button></div>
    ${B.newg ? `<div class="card" data-key="b-newg" style="padding:10px 12px;margin:0 0 12px"><div class="lbl" style="margin-top:0">A new Category</div>
      <div class="hstack" style="gap:8px"><input class="in sm em" style="width:48px;padding:0;text-align:center" data-in="b-gi" value="${h(B.newg.icon)}" aria-label="Icon"><input class="in" data-in="b-gn" value="${h(B.newg.name)}" placeholder="Name, e.g. Errands" aria-label="Group name"></div>
      <div class="chips flat" style="margin:8px 0">${[['good', 'Good'], ['bad', 'Leisure']].map(([k, l]) => `<button class="chip${B.newg.kind === k ? ' on' : ''}" data-act="b-gk" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="hstack" style="gap:8px"><button class="btn sm primary" data-act="b-gadd">Add group</button><button class="btn sm" data-act="b-newg">Cancel</button></div></div>` : ''}
    ${B.mode === 'now' ? '' : `${!B.id ? `<div class="chips flat" style="margin:0 0 10px">${[15, 30, 45, 60, 90].map(m => `<button class="chip${curLen === m ? ' on' : ''}" data-act="b-len" data-m="${m}">${dur(m)}</button>`).join('')}</div>` : ''}
      <div class="edx"><label class="field"><span>From</span><input class="in" type="time" data-in="b-time" data-f="a" value="${mapToHM(B.a)}"></label><label class="field"><span>${B.live ? 'Running till now' : 'To'}</span><input class="in" type="time" data-in="b-time" data-f="b" value="${mapToHM(B.b)}"${B.live ? ' disabled' : ''}></label></div>`}
    <label class="field"><span>Note (optional)</span><input class="in" data-in="b-note" value="${h(B.note || '')}" placeholder="Barbell: squat 5×5"></label>
    ${B.mode === 'now' ? `<button class="btn primary block" data-act="b-start" ${B.c ? '' : 'disabled style="opacity:.5"'}>▶ Start timer</button>`
      : `<button class="btn primary block" data-act="b-save" ${B.c ? '' : 'disabled style="opacity:.5"'}>Save</button>`}
    ${B.id ? '<button class="btn danger block" style="margin-top:8px" data-act="b-del">Delete entry</button>' : ''}`;
}
const clockDay = () => iso(new Date());
export function openBlockEdit(id, dd = null) {
  const x = S.blocks.find(b => b.id === id); if (!x) return;
  const d = dd || dayOf(x.a) || clockDay(), d0 = dayStart(d);
  B = { id: x.id, d, a: Math.max(0, Math.round((x.a - d0) / 6e4)), b: Math.max(0, Math.round(((x.b ?? Date.now()) - d0) / 6e4)), c: x.c, note: x.note || '', live: x.b == null };
  openSheet(blockSheet);
}
// Unplanned logging starts on today's clock date.
ACT['m-unplanned'] = () => { const n = minOfDay(Date.now()); B = { d: iso(new Date()), a: Math.max(0, n - 30), b: n, c: null, mode: 'past' }; openSheet(blockSheet); };
export function openGapLog(d, a, b) {
  const g = guessAt(d, a, b);
  B = { d, a: g ? Math.max(a, g.a) : a, b: g ? Math.min(b, g.b) : b, c: g?.c || null, g: g ? 1 : 0 };
  openSheet(blockSheet);
}
ACT['m-gap'] = el => {
  const d = el.dataset.d || (S.ui.mapDay && S.ui.mapDay <= clockDay() ? S.ui.mapDay : clockDay()), a = +el.dataset.a, b = +el.dataset.b;
  openGapLog(d, a, b);
};
ACT['g-fill'] = el => fillNow(el.dataset.d || today());
ACT['m-block'] = el => openBlockEdit(el.dataset.id, el.dataset.d || S.ui.mapDay || clockDay());
ACT['m-note'] = () => { const r = running(); if (!r) return; openBlockEdit(r.id, dayOf(r.a) || iso(new Date())); };
ACT['b-mode'] = el => { if (!B) return; B.mode = el.dataset.v; haptic(); refreshSheet(); };
ACT['b-len'] = el => { if (!B) return; const n = minOfDay(Date.now()); B.b = n; B.a = Math.max(0, n - +el.dataset.m); haptic(); refreshSheet(); };
ACT['b-cat'] = el => { if (!B) return; B.c = el.dataset.id; haptic(); refreshSheet(); };
ACT['b-newg'] = () => { if (!B) return; B.newg = B.newg ? null : { name: '', icon: '⏱', kind: 'good' }; haptic(); refreshSheet(); if (B.newg) setTimeout(() => document.querySelector('[data-in="b-gn"]')?.focus(), 80); };
INPUT['b-gn'] = el => { if (B?.newg) B.newg.name = el.value; };
INPUT['b-gi'] = el => { if (B?.newg) B.newg.icon = el.value; };
ACT['b-gk'] = el => { if (!B?.newg) return; B.newg.kind = el.dataset.v; haptic(); refreshSheet(); };
ACT['b-gadd'] = () => {
  if (!B?.newg) return;
  const n = String(B.newg.name || '').trim(); if (!n) { toast('Give the group a name'); return; }
  const same = active('moments').find(m => [m.name, m.alias].some(x => String(x || '').trim().toLowerCase() === n.toLowerCase()));
  if (same) { B.c = same.id; B.newg = null; toast(`${showName(same)} already exists`); refreshSheet(); return; }
  const m = { id: `m${uid()}`, name: n, alias: n, icon: String(B.newg.icon || '').trim() || '⏱', color: MCOL[(S.lists.moments || []).length % MCOL.length], kind: B.newg.kind === 'bad' ? 'bad' : 'good' };
  (S.lists.moments ||= []).push(m); touch('lists'); B.c = m.id; B.newg = null;
  haptic(); commit(); toast(`New group: ${m.icon} ${n}`); refreshSheet();
};
INPUT['b-time'] = el => { if (B && el.value) B[el.dataset.f] = fromHM(el.value); };
INPUT['b-note'] = el => { if (B) B.note = el.value.slice(0, 140); };
ACT['b-start'] = () => {
  if (!B?.c) return;
  const r = startMoment(B.c); if (r) { if (B.note) r.note = B.note; r.u = Date.now(); }
  const name = showName(moment(B.c)); B = null; haptic(1, 'start'); commit(); closeSheet(); toast(`${name} started`);
};
ACT['b-save'] = () => {
  if (!B?.c) return;
  const d0 = dayStart(B.d); let a = d0 + B.a * 6e4, b = d0 + B.b * 6e4; if (b <= a) b += 864e5; // crosses midnight
  const x = B.id ? S.blocks.find(y => y.id === B.id) : null;
  const taskKey = x?.task;
  if (x) { x.c = B.c; x.note = B.note || ''; x.a = a; if (!B.live) x.b = b; x.u = Date.now(); }
  else S.blocks.push({ id: uid(), c: B.c, a, b, note: B.note || '', u: Date.now() });
  if (taskKey && !B.live) {
    const dd = dayOf(a), m = recalcTaskMins(dd, taskKey), r = day(dd);
    if (m > 0) (r.tm ||= {})[taskKey] = m; else if (r.tm) delete r.tm[taskKey];
    stampDay(dd);
  }
  B = null; haptic(); commit(); closeSheet(); toast('Saved');
};
ACT['b-del'] = () => {
  const x = B?.id ? S.blocks.find(y => y.id === B.id) : null;
  const copy = x ? { ...x } : null, dd = copy ? dayOf(copy.a) : null, prevTm = copy?.task ? peekDay(dd)?.tm?.[copy.task] : undefined;
  removeBlock(B.id);
  if (copy?.task && dd) {
    const m = recalcTaskMins(dd, copy.task), r = day(dd);
    if (m > 0) (r.tm ||= {})[copy.task] = m; else if (r.tm) delete r.tm[copy.task];
    stampDay(dd);
  }
  B = null; haptic(); commit(); closeSheet();
  toast('Entry deleted', copy ? () => {
    delete S.gone[copy.id]; S.blocks.push(copy); S.blocks.sort((p, q) => p.a - q.a);
    if (copy.task && dd) { const r = day(dd); if (prevTm === undefined) { if (r.tm) delete r.tm[copy.task]; } else (r.tm ||= {})[copy.task] = prevTm; stampDay(dd); }
    commit();
  } : null);
};
