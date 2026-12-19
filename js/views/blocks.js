// Time blocks: the day as a timeline, full screen. Every planned task with a time is a block where
// it's meant to happen (its length = its height), PG27 duty is a band behind them, a thin rail on the
// right shows when the timers really ran, and a red line is now. Tap a block to control everything
// for it in one sheet: start/pause, steps, sessions, schedule & verdict.
import { slot, S, h, today, addDays, dayOf, fmtDay, parseD, peekDay, day, stampDay, dur, hm, minOfDay, plural, DOW, nowMin, dayStart, removeBlock, uid, moment, running, iso } from '../core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, ICON, CHECK } from '../ui.js';
import { playSfx } from '../sfx.js';
import { SCREENS, replace } from '../nav.js';
import { ACT, CHANGE, INPUT, commit, app, later } from '../act.js';
import { card, sec, stats, note, related, bars, days, pct } from './kit.js';
import { tasksOn, isDone, taskIcon, autoOf, setDone, tookOf, startTask, stopTask, laterTo, liveTask, taskBy, runner, addTask, dropTask, timerOf, recalcTaskMins, stepSkipKey } from '../tasks.js';
// A timer that started by itself at the block's time isn't proof you started: it counts once you
// confirm it (or tick the task).
import { dayPlan } from '../pva.js';
import { pgDay, dutyAttend } from '../pg27.js';
import { openFocus } from '../focus.js';
import { openBlockEdit } from './map.js';
import { routineOwns, routineProgress, startRoutine, startRoutineStep, startRun, playing, pauseRoutine, advanceRoutine, toggleRoutineStep, toggleRoutineStepSkip } from '../player.js';
import { openCockpit } from '../cockpit.js';
import { freeGaps, daySlotsHtml } from '../replan.js';

const PX = 1.15; // pixels a minute: an hour is 69 px
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayWord = d => d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d === addDays(today(), -1) ? 'Yesterday' : `${DOW[parseD(d).getDay()]} ${fmtDay(d).replace(/^\w+ /, '')}`;
const isPlan = t => (t.kind === 'plan' || t.kind === 'repeat') && !['steps', 'protein', 'water', 'sleep', 'duty'].includes(autoOf(t.it)?.k);

// How a block went: settled skips/partials first, explicit manual override (`vo:`), real timer,
// manual verdict (`x.st == null`), then ticked/partial/now/ask/next.
export function verdict(d, x) {
  const c = peekDay(d)?.c || {}, k = x.t.key, v = c[`v:${k}`], vo = !!c[`vo:${k}`];
  const lt = liveTask(), auto = lt?.auto && lt.key === k && lt.d === d, live = lt?.key === k && lt.d === d;
  const active = live || (d === today() && routineOwns(k)), prog = routineProgress(d, x.t);
  const partial = !!prog?.partial, ran = x.st != null || tookOf(d, k) > 0;

  if (prog?.allSkipped) return { s: 'miss', by: 'you', allSkipped: true };
  if (prog?.partialSettled) {
    const L = x.st != null && x.at != null && !auto ? Math.round(slot(x.st) - x.at) : null;
    return {
      s: 'part', settled: true, partial: true, done: prog.done, total: prog.total,
      by: x.st != null ? 'timer' : 'tick',
      ...(L != null ? (L > 10 ? { late: L } : L < -10 ? { early: -L } : { onTime: true }) : {}),
    };
  }

  /* A 'missed' saved for a block whose time is still ahead today is stale: ignore it. */
  const stale = v === 'miss' && d === today() && x.at != null && nowMin() < x.at;
  if (v && !stale && (vo || x.st == null || v === 'miss')) {
    return {
      s: v,
      late: v === 'late' ? +c[`vm:${k}`] || null : null,
      by: 'you',
      ...(vo ? { override: true } : {}),
      ...(!x.done && (partial || active) ? { partial: true } : {}),
    };
  }

  if ((x.done || active || partial || ran) && x.st != null && x.at != null && !auto) {
    const L = Math.round(slot(x.st) - x.at), p = !x.done && (partial || active) ? { partial: true } : {};
    return Math.abs(L) <= 10 ? { s: 'ok', by: 'timer', ...p } : L > 10 ? { s: 'late', late: L, by: 'timer', ...p } : { s: 'done', early: -L, by: 'timer', ...p };
  }
  // Ticked with no timer: it ended at the tick, so it started about its length before.
  if (x.done && x.dt != null && x.at != null) {
    const L = Math.round(slot(x.dt) - (x.est || 30) - x.at);
    return Math.abs(L) <= 10 ? { s: 'ok', by: 'tick' } : L > 10 ? { s: 'late', late: L, by: 'tick' } : { s: 'done', early: -L, by: 'tick' };
  }
  if (x.done) return { s: 'done', by: 'tick' };
  if (partial || ran || active) return { s: 'part', by: ran ? 'timer' : 'tick', partial: true };
  const end = x.at + (x.est || 30), M = d === today() ? nowMin() : d < today() ? 1e5 : -1;
  if (M >= x.at && M < end) return { s: 'now' };
  if (M >= end) return { s: 'ask' };
  return { s: 'next' };
}
// Part-done routines say so clearly (and settled partials show ◐ X/Y done).
export const labOf = v => {
  if (v.allSkipped) return '⏭ Skipped';
  if (v.settled && v.partial) return `◐ ${v.done}/${v.total} done`;
  if (v.partial && v.s !== 'part') return v.s === 'late' ? '◐ Started late' : '◐ Started';
  return LAB[v.s];
};
const LAB = { part: '◐ In progress', ok: '✓ On time', late: '⏰ Late', miss: '✗ Missed', done: '✓ Done', now: 'Now', ask: 'How did it go?', next: '' };

// The day's blocks (timed) and the rest (no time yet), with their verdicts.
export function blocksOf(d) {
  const dp = dayPlan(d), r = peekDay(d);
  const L = dp.items.filter(x => isPlan(x.t) && !r?.c?.[`x:${x.t.key}`]);
  const timed = L.filter(x => x.at != null && !r?.c?.[`ib:${x.t.key}`]).map(x => ({ ...x, v: verdict(d, x), len: Math.max(10, x.est || 30) })).sort((a, b) => a.at - b.at);
  const open = L.filter(x => x.at == null || !!r?.c?.[`ib:${x.t.key}`]);
  const n = k => timed.filter(x => x.v.s === k).length;
  const judged = n('ok') + n('late') + n('miss');
  const lates = timed.filter(x => x.v.s === 'late' && x.v.late).map(x => x.v.late);
  return { dp, timed, open, ok: n('ok'), late: n('late'), miss: n('miss'), done: n('done'), ask: n('ask'), judged, onTime: judged ? n('ok') / judged : null, lateAvg: lates.length ? Math.round(lates.reduce((a, b) => a + b, 0) / lates.length) : null };
}

// Side-by-side columns where blocks overlap.
function lanes(L) {
  const out = []; let grp = [], end = -1;
  const flush = () => { const cols = []; for (const x of grp) { let i = cols.findIndex(e => e <= x.at); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = x.at + x.len; x.col = i; } for (const x of grp) x.cols = cols.length; out.push(...grp); grp = []; };
  for (const x of L) { if (x.at >= end && grp.length) flush(); grp.push(x); end = Math.max(end, x.at + x.len); }
  if (grp.length) flush(); return out;
}

let jump = false;
SCREENS.blocks = {
  title: () => 'Time blocks',
  action: p => `<button class="link" data-act="bl-add" data-d="${(p && p.d) || today()}">Add</button>`,
  render(p = {}) {
    const d = p.d || today(), T = today(), B = blocksOf(d), M = nowMin();
    const duty = (pgDay(d)?.planned?.segs || []).map(([a, b]) => ({ a, b }));
    const real = B.dp.blocks.filter(b => b.b > b.a);
    const lo = Math.max(0, Math.min(6 * 60, ...B.timed.map(x => Math.floor(x.at / 60) * 60), ...duty.map(x => Math.floor(x.a / 60) * 60), ...real.map(x => Math.floor(x.a / 60) * 60)));
    const hi = Math.min(1440 + 360, Math.max(23 * 60, ...B.timed.map(x => Math.ceil((x.at + x.len) / 60) * 60), ...duty.map(x => Math.ceil(x.b / 60) * 60)));
    const y = m => ((m - lo) * PX).toFixed(1);
    const hrs = []; for (let m = lo; m <= hi; m += 60) hrs.push(`<div class="bl-h" style="top:${y(m)}px"><span>${hm(m % 1440)}</span></div>`);
    const nav = (x, lab) => `<button class="btn sm" data-act="bl-day" data-d="${x}">${lab}</button>`;
    const blocks = lanes(B.timed).map(x => {
      const { t, v } = x, k = t.key, end = x.at + x.len;
      const sub = `${hm(x.at)}–${hm(end % 1440)}${v.s === 'late' && v.late ? ` · ${dur(v.late)} late` : ''}${v.settled && v.late ? ` · ${dur(v.late)} late` : ''}${v.by === 'timer' ? ' · timer' : ''}`;
      return `<button class="bl-b s-${v.s}${v.partial && v.s !== 'part' ? ' s-part' : ''}${v.settled ? ' s-settled' : ''}${x.cols > 1 ? ' nar' : ''}" data-key="bl-${k}" data-act="bl-open" data-k="${h(k)}" data-d="${d}" style="top:${y(x.at)}px;height:${Math.max(30, x.len * PX - 3).toFixed(1)}px;left:calc(${(x.col / x.cols * 100).toFixed(2)}% + 2px);width:calc(${(100 / x.cols).toFixed(2)}% - 4px)" aria-label="${h(t.name)}, ${hm(x.at)}, ${labOf(v) || 'coming up'}">
        <span class="bl-i">${h(taskIcon(t))}</span><span class="bl-t"><b>${t.it.star ? '★ ' : ''}${h(t.name)}</b><small>${sub}</small></span>${labOf(v) ? `<em class="bl-v">${labOf(v)}</em>` : ''}</button>`;
    }).join('');
    const now = d === T && M >= lo && M <= hi ? `<div class="bl-now" data-key="bl-now" style="top:${y(M)}px"><span>${hm(M)}</span></div>` : '';
    if ((jump || !document.querySelector('#view .bl-tl')) && d === T) setTimeout(() => document.querySelector('#view .bl-now')?.scrollIntoView({ block: 'center', behavior: 'instant' }), 80);
    jump = false;
    const D = days(14), rate = D.map(x => { const b = x <= T ? blocksOf(x) : null; return b?.onTime == null ? null : Math.round(b.onTime * 100); });
    return `<div class="bl-nav" data-key="bl-nav">${nav(addDays(d, -1), '‹')}<b>${dayWord(d)}</b>${nav(addDays(d, 1), '›')}${d === T ? '<button class="btn sm" data-act="bl-now">Now</button>' : `<button class="btn sm" data-act="bl-day" data-d="${T}">Today</button>`}</div>
      ${stats([[B.ok, 'on time', 'good-t'], [B.late, B.lateAvg ? `late · avg ${dur(B.lateAvg)}` : 'late', B.late ? 'warn-t' : ''], [B.miss, 'missed', B.miss ? 'bad-t' : ''], [B.ask, d < T || d === T ? 'to mark' : 'planned', B.ask ? 'warn-t' : '']].map((x, i) => i === 3 && d > T ? [B.timed.length, 'planned'] : x))}
      ${B.ask && d <= T ? `<button class="btn block bl-mark" data-key="bl-mark" data-act="bl-next" data-d="${d}">Mark ${plural(B.ask, 'block')} that ${B.ask > 1 ? 'have' : 'has'} passed</button>` : ''}
      ${B.open.length ? `${sec('Not on the clock yet', 'bl-o', 'tap to give it a time')}<div class="chips flat bl-open" data-key="bl-open">${B.open.map(x => `<button class="chip" data-act="bl-place" data-k="${h(x.t.key)}" data-d="${d}">${h(taskIcon(x.t))} ${h(x.t.name)}${x.est ? ` · ${dur(x.est)}` : ''}${x.t.wake ? ' · ☀️' : ''}</button>`).join('')}</div>` : ''}
      <div class="bl-tl" data-key="bl-tl" style="height:${((hi - lo) * PX + 24).toFixed(0)}px">
        ${hrs.join('')}
        ${duty.map(x => { const at = dutyAttend(d)?.s, w = at === 'missed' ? ' · missed' : at === 'leave' ? ' · leave' : at === 'in' ? ' · ✓' : ''; return `<div class="bl-duty${at === 'missed' ? ' miss' : at === 'leave' ? ' off' : ''}" style="top:${y(Math.max(lo, x.a))}px;height:${((Math.min(hi, x.b) - Math.max(lo, x.a)) * PX).toFixed(1)}px"><span>🩺 Duty ${hm(x.a)}–${hm(x.b % 1440)}${w}</span></div>`; }).join('')}
        <div class="bl-col">${blocks}</div>
        <div class="bl-real" aria-hidden="true">${real.map(b => `<i style="top:${y(Math.max(lo, b.a))}px;height:${Math.max(3, (Math.min(hi, b.b) - Math.max(lo, b.a)) * PX).toFixed(1)}px"></i>`).join('')}</div>
        ${now}
        ${!B.timed.length ? `<div class="bl-empty"><p>Nothing on the clock ${d === T ? 'today' : d > T ? 'yet' : 'that day'}.</p><button class="btn primary sm" data-act="bl-add" data-d="${d}">Add a block</button></div>` : ''}
      </div>
      <div class="bl-key"><span><i class="s-ok"></i>On time</span><span><i class="s-late"></i>Late</span><span><i class="s-miss"></i>Missed</span><span><i class="s-next"></i>Coming</span><span><i class="bl-rk"></i>Timer ran</span></div>
      ${sec('On time, 2 weeks', 'bl-r', '% of the blocks you marked')}${card(bars(rate, { dayList: D, max: 100, goal: 80, color: 'var(--accent)', tip: v => `${v}% on time` }), 'bl-rb')}
      ${note('A block counts as on time when it started within 10 minutes of its time. A timer you start answers for you (and its start is the real time); everything else, you mark: it takes one tap, and the pattern is the point.')}
      ${related([['pday', { d: d <= T ? d : T }, '📊', 'Plan vs actual'], ['plan', null, '⏱', 'How long things really take']])}`;
  },
};
const rerender = d => replace('blocks', { d });

/* ---------- unified block & routine control sheet ---------- */
let K = null; // { d, key, lateOpen, overrideOpen, manOpen, manMins, manAt }
const cur = () => { if (!K) return null; const B = blocksOf(K.d), x = B.timed.find(y => y.t.key === K.key) || B.open.find(y => y.t.key === K.key); return x ? { ...K, x } : null; };

function sheet() {
  const c = cur(); if (!c) return '';
  const { d, x } = c, { t } = x, k = t.key, T = today(), done = isDone(d, k);
  const v = x.at != null ? verdict(d, x) : null;
  const end = x.at != null ? x.at + Math.max(10, x.est || 30) : null;
  const took = tookOf(d, k), lt = liveTask(), live = lt?.key === k && lt.d === d;
  const auto = !!(lt?.auto && live), prog = routineProgress(d, t), P = playing();
  const owning = d === T && routineOwns(k), playingHere = live || owning;
  const blks = S.blocks.filter(b => b.task === k && dayOf(b.a) === d).sort((p, q) => p.a - q.a);

  // 1. Multi-line non-truncated header
  const subParts = [x.at != null ? `${dayWord(d)} · planned ${hm(x.at)}–${hm(end % 1440)}${x.est ? ` (${dur(x.est)})` : ''}` : `${dayWord(d)} · No time yet`];
  if (x.st != null) subParts.push(`started ${hm(x.st)}`);
  if (took) subParts.push(playingHere && !done ? `${dur(took)} so far` : `took ${dur(took)}`);
  if (prog) subParts.push(`${prog.done}/${prog.total} steps${prog.skipped ? ` (${prog.skipped} skipped)` : ''}`);
  const headerHtml = `<div class="tm-h"><span class="tm-ic">${h(taskIcon(t))}</span><div class="grow"><h3>${t.it.star ? '★ ' : ''}${h(t.name)}</h3><p class="sh-sub">${subParts.join(' · ')}</p></div></div>`;

  // 2. Context-aware Primary Action Row
  let primHtml = '';
  if (d === T && !done && !prog?.settled && v?.s !== 'miss') {
    if (playingHere) {
      if (owning && P) {
        primHtml = `<div class="bl-prim" data-key="bl-prim">
          <button class="btn" data-act="bl-pl-pause">${P.p ? '▶︎ Resume' : '⏸ Pause'}</button>
          <button class="btn" data-act="bl-cockpit">Open Cockpit</button>
          <button class="btn primary" data-act="bl-finish">✓ ${P.i < P.steps.length - 1 ? 'Next step' : 'Finish'}</button>
        </div>`;
      } else {
        primHtml = `<div class="bl-prim" data-key="bl-prim">
          <button class="btn" data-act="bl-pause">⏸ Pause</button>
          <button class="btn" data-act="bl-cockpit">Open Cockpit</button>
          <button class="btn primary" data-act="bl-finish">✓ Finish</button>
        </div>`;
      }
    } else if (prog && prog.left > 0) {
      const nxStep = prog.steps.find(s => !s.done && !s.skipped) || prog.steps.find(s => !s.done);
      if (nxStep) {
        primHtml = `<div class="bl-prim" data-key="bl-prim">
          <button class="btn primary grow" data-act="bl-step-go" data-sid="${h(nxStep.id)}">▶︎ ${prog.done > 0 ? 'Resume' : 'Start'} · ${h(nxStep.s.n)}</button>
          <button class="btn" data-act="bl-cockpit-start">Cockpit</button>
        </div>`;
      }
    } else if (!prog) {
      primHtml = `<div class="bl-prim" data-key="bl-prim">
        <button class="btn primary grow" data-act="bl-start">▶︎ Start</button>
        <button class="btn" data-act="bl-cockpit-start">Cockpit</button>
      </div>`;
    }
  }

  // 3. Inline Routine Steps / Checklist Card
  let stepsHtml = '';
  if (prog) {
    const rows = prog.steps.map(st => {
      const subTxt = st.blk
        ? `${hm(minOfDay(st.blk.a))}–${st.blk.b == null ? 'now' : hm(minOfDay(st.blk.b))} · ${st.blk.b == null ? 'live' : dur(st.mins)}`
        : st.done && st.mins ? `took ${dur(st.mins)}`
        : st.skipped ? 'Skipped for today'
        : `${st.s.min}m`;
      return `<div class="frow bl-srow${st.done ? ' is-done' : ''}${st.skipped ? ' is-sk' : ''}" data-key="bls-${h(st.id)}">
        <button class="row${st.done ? ' on done' : ''}${st.skipped ? ' sk' : ''}" data-act="bl-step-tog" data-sid="${h(st.id)}">
          <span class="chk">${CHECK}</span><span class="em">${h(st.s.icon || '•')}</span>
          <span class="grow"><div class="t">${h(st.s.n)}</div><div class="s num">${subTxt}</div></span>
        </button>
        ${!st.done ? `<div class="bl-sacts">${!st.skipped && d === T ? `<button class="btn sm bl-sgo" data-act="bl-step-go" data-sid="${h(st.id)}" aria-label="Start ${h(st.s.n)}">▶︎</button>` : ''}<button class="btn sm bl-ssk${st.skipped ? ' on' : ''}" data-act="bl-step-skip" data-sid="${h(st.id)}">${st.skipped ? 'Undo' : 'Skip'}</button></div>` : ''}
      </div>`;
    }).join('');
    const foot = prog.done >= 1 && prog.left >= 1
      ? `<div class="bl-sfoot" data-key="bl-sfoot"><button class="btn sm" data-act="bl-skip-rem">Done for now (skip remaining)</button>${d >= T ? `<button class="btn sm" data-act="bl-gap-rem">Move remaining to next free gap</button>` : ''}</div>`
      : '';
    stepsHtml = `<div class="lbl bl-lbl"><span>Steps</span><span class="faint num">${prog.done}/${prog.total}${prog.skipped ? ` · ${prog.skipped} skipped` : ''}</span></div><div class="card flush bl-steps" data-key="bl-steps">${rows}${foot}</div>`;
  } else if (t.kind === 'plan' && t.it.sub?.length) {
    const sub = t.it.sub, nDone = sub.filter(y => y.done).length;
    stepsHtml = `<div class="lbl bl-lbl"><span>Checklist</span><span class="faint num">${nDone}/${sub.length}</span></div><div class="card flush bl-steps" data-key="bl-steps">${sub.map((y, i) => `<button class="row${y.done ? ' on done' : ''}" data-act="bl-sub" data-i="${i}"><span class="chk">${CHECK}</span><span class="grow"><div class="t">${h(y.n)}</div></span></button>`).join('')}</div>`;
  }

  // 4. Smart Status / Outcome Bar (Never Contradictory)
  let statusHtml = '';
  if (prog?.partialSettled) {
    statusHtml = `<div class="bl-ver settled" data-key="bl-ver"><span class="part-pill">◐ Partial · ${prog.done}/${prog.total} done</span><span class="grow small muted">${x.st != null ? `Started ${hm(x.st)}` : ''}${took ? `${x.st != null ? ' · ' : ''}took ${dur(took)}` : ''}</span><button class="link small" data-act="bl-restore-skip">Restore skipped</button></div>`;
  } else if (prog?.allSkipped) {
    statusHtml = `<div class="bl-ver skipped" data-key="bl-ver"><span class="grow small muted">⏭ All steps skipped today</span><button class="link small" data-act="bl-restore-skip">Restore steps</button></div>`;
  } else if (x.at != null && d <= T) {
    const hasTimer = x.st != null && !auto;
    const L = hasTimer ? Math.round(slot(x.st) - x.at) : null;
    if (hasTimer && !K.overrideOpen && !v?.override) {
      const tag = Math.abs(L) <= 10 ? 'on time' : L > 10 ? `${dur(L)} late` : `${dur(-L)} early`;
      const icon = L > 10 ? '⏰' : '✓';
      statusHtml = `<div class="bl-ver timer" data-key="bl-ver"><div class="grow"><b>${icon} Started ${hm(x.st)} · ${tag}${took ? ` · took ${dur(took)}` : ''}</b><small class="muted">Verified from your timer</small></div><button class="link small" data-act="bl-override">Override</button></div>`;
    } else {
      const showChips = !prog?.partial || K.overrideOpen || v?.override;
      const showLate = showChips && (K.lateOpen || (v?.s === 'late' && v?.by === 'you'));
      const skipLab = t.kind === 'repeat' && d === T ? 'Skip today' : 'Missed';
      const skipVal = t.kind === 'repeat' && d === T ? 'skip' : 'miss';
      statusHtml = `${showChips ? `<div class="bl-q" data-key="bl-q">
        <button class="ok${v?.s === 'ok' || v?.s === 'done' ? ' on' : ''}" data-act="bl-v" data-v="ok"><b>✓</b>Done</button>
        <button class="late${v?.s === 'late' || K.lateOpen ? ' on' : ''}" data-act="bl-v" data-v="late"><b>⏰</b>Late</button>
        <button class="miss${v?.s === 'miss' ? ' on' : ''}" data-act="bl-v" data-v="${skipVal}"><b>✕</b>${skipLab}</button></div>` : ''}
      ${showLate ? `<div class="lbl">How late did it start?</div><div class="chips flat" data-key="bl-lm">${[5, 10, 15, 20, 30, 45, 60, 90, 120].map(n => `<button class="chip${v?.s === 'late' && v.late === n ? ' on' : ''}" data-act="bl-late" data-v="${n}">${dur(n)}</button>`).join('')}<label class="chip tpick">Started at…<input type="time" data-ch="bl-st" aria-label="Started at"></label></div>` : ''}
      ${v?.by === 'you' ? '<p class="hint">Marked by you. <button class="link small" data-act="bl-clear">Reset / Clear</button></p>' : K.overrideOpen && hasTimer ? '<p class="hint"><button class="link small" data-act="bl-override-cancel">Back to timer-verified</button></p>' : ''}`;
    }
  }

  // 5. All Logged Timer Sessions Inline + inline manual logging
  const defAt = K.manAt || (x.at != null ? toHM(x.at) : toHM(Math.max(0, minOfDay(Date.now()) - K.manMins)));
  const sessionsHtml = `<div class="lbl bl-lbl"><span>Logged time${blks.length ? ` · ${blks.length} ${blks.length === 1 ? 'session' : 'sessions'}` : ''}</span><button class="link small" data-act="bl-man-tog">${K.manOpen ? 'Close' : '+ Log time manually'}</button></div>
    ${blks.length ? `<div class="card flush bl-sess" data-key="bl-sess">${blks.map(b => {
      const m = Math.max(1, Math.round(((b.b ?? Date.now()) - b.a) / 6e4));
      return `<div class="row bl-sitem" data-key="bs-${h(b.id)}"><span class="em">⏱</span><span class="grow num"><div class="t">${hm(minOfDay(b.a))}–${b.b == null ? 'now' : hm(minOfDay(b.b))} · ${b.b == null ? 'live' : dur(m)}</div>${b.src === 'tick' || b.note ? `<div class="s">${h(b.note || 'Logged manually')}</div>` : ''}</span><button class="btn sm" data-act="bl-edit-blk" data-id="${h(b.id)}" data-d="${d}">Edit</button><button class="iconbtn sm bl-sdel" data-act="bl-del-blk" data-id="${h(b.id)}" data-d="${d}" aria-label="Delete session">×</button></div>`;
    }).join('')}</div>` : ''}
    ${K.manOpen ? `<div class="card bl-man" data-key="bl-man">
      <div class="chips scroll" data-key="bl-man-m">${[5, 10, 15, 20, 30, 45, 60].map(m => `<button class="chip${K.manMins === m ? ' on' : ''}" data-act="bl-man-m" data-v="${m}">${dur(m)}</button>`).join('')}</div>
      <div class="bl-man-r"><label class="grow">Started <input type="time" class="in sm" data-in="bl-man-at" value="${defAt}" aria-label="Manual start time"></label><button class="btn sm primary" data-act="bl-man-save">Save</button></div>
    </div>` : ''}`;

  // 6. Compact Unified Schedule & Reschedule Strip
  const schedHtml = `<div class="lbl bl-lbl"><span>Schedule</span></div><div class="card flush tm-list" data-key="bl-acts">
    <div class="row bl-sched" data-key="bl-sched"><span class="em">${ICON.clock}</span><span class="grow"><div class="t num">${x.at != null ? `Starts ${hm(x.at)}` : 'No time set'}</div></span>
      <div class="bl-sched-b">${x.at != null ? `<button class="btn sm" data-act="bl-shift" data-v="-1" aria-label="Move earlier">↑ Earlier</button><button class="btn sm" data-act="bl-shift" data-v="1" aria-label="Move later">↓ Later</button><button class="btn sm" data-act="bl-nudge" data-v="-15" aria-label="15 minutes earlier">−15m</button><button class="btn sm" data-act="bl-nudge" data-v="15" aria-label="15 minutes later">+15m</button>` : ''}<label class="btn sm tpick">Pick<input type="time" data-ch="bl-at" value="${x.at != null ? toHM(x.at) : ''}" aria-label="Time"></label>${d >= T ? '<button class="btn sm" data-act="bl-nextgap">Next gap</button>' : ''}</div></div>
    ${!done && d >= T ? `<button class="row" data-act="grp-add-for" data-k="${h(k)}" data-d="${d}"><span class="em">📦</span><span class="grow"><div class="t">Add to group</div></span><span class="faint">›</span></button>` : ''}
    ${x.at != null && !done && d >= T ? '<button class="row" data-act="bl-inbox"><span class="em">📥</span><span class="grow"><div class="t">Not today → Inbox</div></span><span class="faint">›</span></button>' : ''}
    ${t.kind === 'plan' && !done ? '<button class="row" data-act="bl-tmr"><span class="em">☀️</span><span class="grow"><div class="t">Move to tomorrow</div></span><span class="faint">›</span></button>' : ''}
    ${t.kind === 'repeat' && d === T && !done && !prog?.settled ? '<button class="row" data-act="bl-skip-today"><span class="em">⏭</span><span class="grow"><div class="t">Skip today</div></span><span class="faint">›</span></button>' : ''}
    <button class="row" data-act="bl-menu"><span class="em">⋯</span><span class="grow"><div class="t">Edit task / repeat settings</div></span><span class="faint">›</span></button>
  </div>${d >= T ? daySlotsHtml(d, Math.max(10, x.est || 30), 'bl-slot', k) : ''}`;

  return `${headerHtml}${primHtml}${stepsHtml}${statusHtml}${sessionsHtml}${schedHtml}`;
}

const openBlock = (d, key, asking = false) => {
  K = { d, key, asking, lateOpen: false, overrideOpen: false, manOpen: false, manMins: 15, manAt: '' };
  haptic();
  openSheet(sheet, { cls: 'tm', onClose: () => { K = null; } });
};

function mark(v, late = null) {
  const c = cur(); if (!c) return;
  const { d, x } = c, r = day(d), k = x.t.key, prog = routineProgress(d, x.t);
  const isPartRt = !!(prog && prog.done > 0 && prog.done < prog.total);
  if (v === 'miss') {
    if (isDone(d, k)) setDone(d, k, false);
    r.c[`v:${k}`] = 'miss';
    delete r.c[`vm:${k}`]; delete r.c[`va:${k}`]; delete r.c[`vt:${k}`];
    if (x.st != null) r.c[`vo:${k}`] = 1; else delete r.c[`vo:${k}`];
  } else {
    r.c[`v:${k}`] = v;
    if (late) r.c[`vm:${k}`] = late; else delete r.c[`vm:${k}`];
    if (x.st != null) r.c[`vo:${k}`] = 1; else delete r.c[`vo:${k}`];
    // For partial routines, NEVER silently force-tick unfinished steps.
    if (!isDone(d, k) && !isPartRt) {
      setDone(d, k, true);
      r.c[`va:${k}`] = 1;
      if (!tookOf(d, k) && x.est) { (r.tm ||= {})[k] = x.est; r.c[`vt:${k}`] = 1; }
    }
  }
  stampDay(d); haptic(v === 'ok' ? 2 : 1); commit();
}

ACT['bl-open'] = el => openBlock(el.dataset.d || today(), el.dataset.k);
ACT['bl-place'] = el => openBlock(el.dataset.d || today(), el.dataset.k);
ACT['bl-cockpit'] = () => { closeSheet(); later('Cockpit', () => openCockpit(), 220); };
ACT['bl-cockpit-start'] = () => {
  const c = cur(); if (!c) return;
  if (c.x.t.kind === 'repeat' && (c.x.t.it.steps?.length || c.x.t.it.items?.length)) startRoutine(c.key, true);
  else startRun(c.key, { quiet: true });
  closeSheet(); later('Cockpit', () => openCockpit(), 220);
};
ACT['bl-pause'] = () => { stopTask(false); haptic(); commit(); refreshSheet(); };
ACT['bl-pl-pause'] = () => pauseRoutine();
ACT['bl-finish'] = () => {
  const c = cur(); if (!c) return;
  if (routineOwns(c.key)) { advanceRoutine('done'); return; }
  stopTask(true); haptic(2); commit(); refreshSheet();
};
ACT['bl-step-tog'] = el => { const c = cur(); if (!c) return; toggleRoutineStep(c.d, c.key, el.dataset.sid); haptic(); commit(); refreshSheet(); };
ACT['bl-step-go'] = el => { const c = cur(); if (!c) return; closeSheet(); startRoutineStep(c.key, el.dataset.sid); };
ACT['bl-step-skip'] = el => { const c = cur(); if (!c) return; toggleRoutineStepSkip(c.d, c.key, el.dataset.sid); haptic(); commit(); refreshSheet(); };
ACT['bl-skip-rem'] = () => {
  const c = cur(); if (!c) return;
  const { d, x } = c, prog = routineProgress(d, x.t); if (!prog) return;
  const r = day(d), added = [];
  for (const st of prog.steps) {
    if (st.done || st.skipped) continue;
    const sk = stepSkipKey(c.key, st.s);
    r.c[sk] = 1; added.push(sk);
  }
  if (!added.length) return;
  stampDay(d); haptic(2); commit(); refreshSheet();
  toast(`${x.t.name} settled (${prog.done}/${prog.total} done)`, () => {
    const R = day(d); for (const sk of added) delete R.c[sk];
    stampDay(d); commit(); refreshSheet();
  });
};
ACT['bl-restore-skip'] = () => {
  const c = cur(); if (!c) return;
  const r = day(c.d);
  for (const key of Object.keys(r.c || {})) if (key.startsWith(`rx:${c.key}:`)) delete r.c[key];
  stampDay(c.d); haptic(); commit(); refreshSheet();
};
ACT['bl-gap-rem'] = () => {
  const c = cur(); if (!c) return;
  const { d, x } = c, prog = routineProgress(d, x.t); if (!prog) return;
  const rem = prog.steps.filter(st => !st.done && !st.skipped); if (!rem.length) return;
  const remMins = Math.max(5, rem.reduce((a, st) => a + (+st.s.min || 5), 0));
  const gaps = freeGaps(d, remMins); const alt = gaps.length ? gaps : freeGaps(d, 5);
  if (!alt.length) { toast('No free gap left before lights out'); return; }
  const atMin = alt[0][0], at = toHM(atMin), mId = timerOf(x.t.it)?.id || null;
  let nt;
  if (rem.length === 1) {
    const s0 = rem[0].s;
    nt = addTask(d, s0.n, s0.min || remMins, mId, { at, icon: s0.icon });
  } else {
    nt = addTask(d, `${x.t.name} (rest)`, remMins, mId, { at, icon: taskIcon(x.t), sub: rem.map(st => ({ id: uid(), n: st.s.n, done: false })) });
  }
  const r = day(d), added = [];
  for (const st of rem) { const sk = stepSkipKey(c.key, st.s); r.c[sk] = 1; added.push(sk); }
  stampDay(d); haptic(2); commit(); closeSheet();
  toast(`Moved remaining to ${hm(atMin)}`, () => {
    dropTask(d, nt.id);
    const R = day(d); for (const sk of added) delete R.c[sk];
    stampDay(d); commit();
  });
};
ACT['bl-sub'] = el => {
  const c = cur(); if (!c || c.x.t.kind !== 'plan') return;
  const r = day(c.d), it = (r.tasks || []).find(y => y.id === c.x.t.it.id), y = it?.sub?.[+el.dataset.i];
  if (!y) return;
  if (y.done) delete y.done; else y.done = 1;
  stampDay(c.d); haptic(y.done ? 2 : 1); commit(); refreshSheet();
};
ACT['bl-override'] = () => { if (!K) return; K.overrideOpen = true; haptic(); refreshSheet(); };
ACT['bl-override-cancel'] = () => { if (!K) return; K.overrideOpen = false; K.lateOpen = false; haptic(); refreshSheet(); };
ACT['bl-v'] = el => {
  const v = el.dataset.v; if (!K) return;
  if (v === 'late') { K.lateOpen = true; refreshSheet(); return; }
  const c = cur(); if (!c) return;
  const chain = !!c.asking;
  if (v === 'skip') {
    const r = day(c.d); r.c[`x:${c.key}`] = 1;
    stampDay(c.d); haptic(); commit(); closeSheet();
    toast(`Skipped today · ${c.x.t.name}`, () => { delete day(c.d).c[`x:${c.key}`]; stampDay(c.d); commit(); });
    if (chain && K == null) setTimeout(nextAsk, 380, c.d);
    return;
  }
  K.overrideOpen = false; K.lateOpen = false;
  mark(v); closeSheet();
  if (v === 'ok') toast(`Done · ${c.x.t.name}`);
  else toast(`Missed · ${c.x.t.name}. No drama: what got in the way?`);
  if (chain && K == null) setTimeout(nextAsk, 380, c.d);
};
ACT['bl-late'] = el => { const c = cur(); if (!c) return; const chain = !!c.asking; K.overrideOpen = false; K.lateOpen = false; mark('late', +el.dataset.v); closeSheet(); toast(`${dur(+el.dataset.v)} late · ${c.x.t.name}`); if (chain && K == null) setTimeout(nextAsk, 380, c.d); };
CHANGE['bl-st'] = el => {
  const c = cur(); if (!c || !el.value || c.x.at == null) return;
  const L = slot(hhmm(el.value)) - c.x.at, chain = !!c.asking;
  K.overrideOpen = false; K.lateOpen = false;
  if (L > 10) { mark('late', L); toast(`${dur(L)} late · ${c.x.t.name}`); }
  else if (L >= -10) { mark('ok', null); toast(`On time · ${c.x.t.name}`); }
  else { mark('done', null); toast(`Done (${dur(-L)} early) · ${c.x.t.name}`); }
  closeSheet(); if (chain && K == null) setTimeout(nextAsk, 380, c.d);
};
ACT['bl-clear'] = () => {
  const c = cur(); if (!c) return;
  const { d, x } = c, r = day(d), k = x.t.key;
  const wasVa = !!r.c[`va:${k}`], wasVt = !!r.c[`vt:${k}`];
  delete r.c[`v:${k}`]; delete r.c[`vm:${k}`]; delete r.c[`vo:${k}`]; delete r.c[`va:${k}`]; delete r.c[`vt:${k}`];
  if (wasVa && isDone(d, k)) setDone(d, k, false);
  if (wasVt) {
    const real = recalcTaskMins(d, k);
    if (real > 0) (r.tm ||= {})[k] = real; else if (r.tm) delete r.tm[k];
  }
  K.lateOpen = false; K.overrideOpen = false;
  stampDay(d); haptic(); commit(); refreshSheet();
};
ACT['bl-del-blk'] = el => {
  const c = cur(), id = el.dataset.id, dd = el.dataset.d;
  const b = S.blocks.find(y => y.id === id); if (!b) return;
  const copy = { ...b }, k = c?.key || b.task, prevTm = k ? peekDay(dd)?.tm?.[k] : undefined;
  removeBlock(id);
  if (k) {
    const m = recalcTaskMins(dd, k), r = day(dd);
    if (m > 0) (r.tm ||= {})[k] = m; else if (r.tm) delete r.tm[k];
    stampDay(dd);
  }
  haptic(); commit(); refreshSheet();
  toast('Session deleted', () => {
    delete S.gone[copy.id]; S.blocks.push(copy); S.blocks.sort((p, q) => p.a - q.a);
    if (k) { const r = day(dd); if (prevTm === undefined) { if (r.tm) delete r.tm[k]; } else (r.tm ||= {})[k] = prevTm; stampDay(dd); }
    commit(); if (K) refreshSheet();
  });
};
ACT['bl-man-tog'] = () => {
  const c = cur(); if (!c) return;
  K.manOpen = !K.manOpen;
  if (K.manOpen && !K.manAt) {
    const m = c.x.at != null ? c.x.at : Math.max(0, minOfDay(Date.now()) - K.manMins);
    K.manAt = toHM(m % 1440);
  }
  haptic(); refreshSheet();
};
ACT['bl-man-m'] = el => { if (!K) return; K.manMins = +el.dataset.v; haptic(); refreshSheet(); };
INPUT['bl-man-at'] = el => { if (K && el.value) K.manAt = el.value; };
ACT['bl-man-save'] = () => {
  const c = cur(); if (!c) return;
  const { d, x } = c, k = x.t.key, val = document.querySelector('[data-in="bl-man-at"]')?.value || K.manAt;
  const fromMin = hhmm(val || '09:00'), mins = Math.max(1, K.manMins || 15);
  let a = dayStart(d) + fromMin * 6e4;
  if (fromMin < 240 && new Date().getHours() < 4 && d < iso(new Date())) a += 864e5;
  const b = a + mins * 6e4, m = timerOf(x.t.it)?.id || 'routine';
  S.blocks.push({ id: uid(), c: m, a, b, task: k, src: 'tick', u: Date.now() });
  const r = day(d); (r.tm ||= {})[k] = recalcTaskMins(d, k);
  K.manOpen = false;
  stampDay(d); haptic(2); commit(); refreshSheet();
  toast(`Logged ${dur(mins)}`);
};
function movePlannedTime(c, to) {
  const { d, x } = c, r = day(d), k = x.t.key;
  const it = x.t.kind === 'plan' ? (r.tasks || []).find(y => y.id === x.t.it.id) : null;
  const was = { at: it?.at, when: it?.when, l: r.c[`l:${k}`], ib: r.c[`ib:${k}`], v: r.c[`v:${k}`], vm: r.c[`vm:${k}`] };
  delete r.c[`ib:${k}`];
  if (it) { it.at = to; delete it.when; delete r.c[`l:${k}`]; } else r.c[`l:${k}`] = to;
  // Preserve real logged progress and verdicts; only clear a stale 'miss' when moved ahead today.
  if (r.c[`v:${k}`] === 'miss' && d === today() && slot(hhmm(to)) > nowMin()) {
    delete r.c[`v:${k}`]; delete r.c[`vm:${k}`];
  }
  stampDay(d);
  return () => {
    const R = day(d), I = it && (R.tasks || []).find(y => y.id === x.t.it.id);
    const put = (o, f, val) => { if (val === undefined) delete o[f]; else o[f] = val; };
    if (I) { put(I, 'at', was.at); put(I, 'when', was.when); }
    put(R.c, `l:${k}`, was.l); put(R.c, `ib:${k}`, was.ib); put(R.c, `v:${k}`, was.v); put(R.c, `vm:${k}`, was.vm);
    stampDay(d); commit(); if (K) refreshSheet();
  };
}
CHANGE['bl-at'] = el => {
  const c = cur(); if (!c || !el.value) return;
  const undo = movePlannedTime(c, el.value);
  haptic(); commit(); refreshSheet();
  toast(`${c.x.t.name} · ${hm(hhmm(el.value))}`, undo);
};
// −15m / +15m: the block slides while keeping real logged sessions & step ticks intact.
ACT['bl-nudge'] = el => {
  const c = cur(); if (!c || c.x.at == null) return;
  const to = toHM(((c.x.at + +el.dataset.v) % 1440 + 1440) % 1440);
  const undo = movePlannedTime(c, to);
  playSfx('tick'); haptic(); commit(); refreshSheet();
  toast(`${c.x.t.name} · ${hm(hhmm(to))}`, undo);
};
ACT['bl-slot'] = el => {
  const c = cur(); if (!c || !el.dataset.v) return;
  const undo = movePlannedTime(c, el.dataset.v);
  playSfx('tick'); haptic(2); commit(); refreshSheet();
  toast(`${c.x.t.name} · ${hm(hhmm(el.dataset.v))}`, undo);
};
ACT['bl-shift'] = el => {
  const c = cur(); if (!c || c.x.at == null) return;
  const dir = +el.dataset.v, len = Math.max(10, c.x.est || 30);
  import('../groups.js').then(m => {
    const toM = m.shiftTimeRelative(c.d, c.key, dir, c.x.at, len);
    const to = toHM(toM % 1440);
    const undo = movePlannedTime(c, to);
    playSfx('tick'); haptic(); commit(); refreshSheet();
    toast(`${c.x.t.name} · ${hm(toM % 1440)}`, undo);
  });
};
ACT['bl-inbox'] = () => {
  const c = cur(); if (!c) return;
  const { d, x, key } = c, r = day(d);
  const it = x.t.kind === 'plan' ? (r.tasks || []).find(y => y.id === x.t.it.id) : null;
  const was = { at: it?.at, when: it?.when, l: r.c[`l:${key}`], ib: r.c[`ib:${key}`] };
  if (it) { delete it.at; delete it.when; }
  delete r.c[`l:${key}`];
  r.c[`ib:${key}`] = 1;
  stampDay(d); haptic(); commit(); closeSheet();
  toast(`Moved to Inbox · ${x.t.name}`, () => {
    const R = day(d), I = it && (R.tasks || []).find(y => y.id === x.t.it.id);
    const put = (o, f, val) => { if (val === undefined) delete o[f]; else o[f] = val; };
    if (I) { put(I, 'at', was.at); put(I, 'when', was.when); }
    put(R.c, `l:${key}`, was.l); put(R.c, `ib:${key}`, was.ib);
    stampDay(d); commit();
  });
};
ACT['bl-nextgap'] = () => {
  const c = cur(); if (!c) return;
  const { d, x } = c;
  const len = Math.max(10, x.est || 15);
  const gaps = freeGaps(d, len); const alt = gaps.length ? gaps : freeGaps(d, 5);
  if (!alt.length) { toast('No free gap left before lights out'); return; }
  const atMin = alt[0][0], to = toHM(atMin);
  const undo = movePlannedTime(c, to);
  haptic(2); commit(); refreshSheet();
  toast(`${x.t.name} → ${hm(atMin)}`, undo);
};
ACT['bl-skip-today'] = () => {
  const c = cur(); if (!c) return;
  const { d, x, key } = c;
  day(d).c[`x:${key}`] = 1;
  stampDay(d); haptic(); commit(); closeSheet();
  toast(`Skipped today · ${x.t.name}`, () => { delete day(d).c[`x:${key}`]; stampDay(d); commit(); });
};
ACT['bl-start'] = () => { const c = cur(); if (!c) return; closeSheet(); runner.run?.(c.key); };
ACT['bl-focus'] = () => { const c = cur(); if (!c) return; closeSheet(); later('Focus', () => openFocus(c.key), 300); };
ACT['bl-edit-blk'] = el => { const id = el.dataset.id, dd = el.dataset.d; closeSheet(); later('Edit block', () => openBlockEdit(id, dd), 300); };
ACT['bl-tmr'] = () => { const c = cur(); if (!c) return; closeSheet(); laterTo(c.key, 'tmr'); commit(); };
ACT['bl-menu'] = () => { const c = cur(); if (!c) return; closeSheet(); setTimeout(() => import('../menu.js').then(m => m.openMenu(c.d, c.key)), 300); };
// One after another: every passed block without an answer, oldest first.
function nextAsk(d) { const x = blocksOf(d).timed.find(y => y.v.s === 'ask'); if (x && !K) openBlock(d, x.t.key, true); }
ACT['bl-next'] = el => nextAsk(el.dataset.d || today());
ACT['bl-day'] = el => { haptic(); jump = true; rerender(el.dataset.d); };
ACT['bl-now'] = () => { haptic(); document.querySelector('#view .bl-now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
ACT['bl-add'] = el => import('../tasks.js').then(m => m.openAdd(el.dataset.d || today(), { keep: 1, d: el.dataset.d || today(), when: 'at' }));
