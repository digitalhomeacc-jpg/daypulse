// Time blocks: the day as a timeline, full screen. Every planned task with a time is a block where
// it's meant to happen (its length = its height), PG27 duty is a band behind them, a thin rail on the
// right shows when the timers really ran, and a red line is now. Tap a block to say how it went:
// on time, late (by how much) or missed. A timer that ran answers for you; you can always change it.
import { slot, S, h, today, addDays, dayOf, fmtDay, parseD, peekDay, day, stampDay, dur, hm, minOfDay, plural, DOW, nowMin } from '../core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, ICON } from '../ui.js';
import { playSfx } from '../sfx.js';
import { SCREENS, replace } from '../nav.js';
import { ACT, CHANGE, commit, app, later } from '../act.js';
import { card, sec, stats, note, related, bars, days, pct } from './kit.js';
import { tasksOn, isDone, taskIcon, autoOf, setDone, tookOf, startTask, laterTo, liveTask, taskBy, runner } from '../tasks.js';
// A timer that started by itself at the block's time isn't proof you started: it counts once you
// confirm it (or tick the task).
import { dayPlan } from '../pva.js';
import { pgDay, dutyAttend } from '../pg27.js';
import { openFocus } from '../focus.js';
import { openBlockEdit } from './map.js';
import { routineOwns, routineProgress } from '../player.js';

const PX = 1.15; // pixels a minute: an hour is 69 px
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayWord = d => d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d === addDays(today(), -1) ? 'Yesterday' : `${DOW[parseD(d).getDay()]} ${fmtDay(d).replace(/^\w+ /, '')}`;
const isPlan = t => (t.kind === 'plan' || t.kind === 'repeat') && !['steps', 'protein', 'water', 'sleep', 'duty'].includes(autoOf(t.it)?.k);

// How a block went: your answer first, then what its timer says, then whether it's done, coming, now
// or past without an answer.
export function verdict(d, x) {
  const c = peekDay(d)?.c || {}, k = x.t.key, v = c[`v:${k}`];
  /* A 'missed' saved for a block whose time is still ahead today is stale (an end-of-day routine read as last night's): ignore it. */
  const stale = v === 'miss' && d === today() && x.at != null && nowMin() < x.at;
  if (v && !stale) return { s: v, late: v === 'late' ? +c[`vm:${k}`] || null : null, by: 'you' };
  const lt = liveTask(), auto = lt?.auto && lt.key === k && lt.d === d, live = lt?.key === k && lt.d === d;
  // Started, part-done or playing counts as happening: a routine with 1 of 2 steps ticked, one open
  // in the player, or a timer that ran is never "How did it go?".
  const active = live || (d === today() && routineOwns(k)), prog = routineProgress(d, x.t);
  const partial = !!(prog && prog.done > 0 && prog.done < prog.total), ran = x.st != null || tookOf(d, k) > 0;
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
// A part-done routine with a known start says so, not a bare "On time".
export const labOf = v => v.partial && v.s !== 'part' ? (v.s === 'late' ? '◐ Started late' : '◐ Started') : LAB[v.s];
const LAB = { part: '◐ In progress', ok: '✓ On time', late: '⏰ Late', miss: '✗ Missed', done: '✓ Done', now: 'Now', ask: 'How did it go?', next: '' };

// The day's blocks (timed) and the rest (no time yet), with their verdicts.
export function blocksOf(d) {
  const dp = dayPlan(d), r = peekDay(d);
  const L = dp.items.filter(x => isPlan(x.t) && !r?.c?.[`x:${x.t.key}`]);
  const timed = L.filter(x => x.at != null).map(x => ({ ...x, v: verdict(d, x), len: Math.max(10, x.est || 30) })).sort((a, b) => a.at - b.at);
  const open = L.filter(x => x.at == null);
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
      const sub = `${hm(x.at)}–${hm(end % 1440)}${v.s === 'late' && v.late ? ` · ${dur(v.late)} late` : ''}${v.by === 'timer' ? ' · timer' : ''}`;
      return `<button class="bl-b s-${v.s}${v.partial && v.s !== 'part' ? ' s-part' : ''}${x.cols > 1 ? ' nar' : ''}" data-key="bl-${k}" data-act="bl-open" data-k="${h(k)}" data-d="${d}" style="top:${y(x.at)}px;height:${Math.max(30, x.len * PX - 3).toFixed(1)}px;left:calc(${(x.col / x.cols * 100).toFixed(2)}% + 2px);width:calc(${(100 / x.cols).toFixed(2)}% - 4px)" aria-label="${h(t.name)}, ${hm(x.at)}, ${labOf(v) || 'coming up'}">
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

/* ---------- marking a block ---------- */
let K = null; // { d, key }
const cur = () => { if (!K) return null; const B = blocksOf(K.d), x = B.timed.find(y => y.t.key === K.key) || B.open.find(y => y.t.key === K.key); return x ? { ...K, x } : null; };
function sheet() {
  const c = cur(); if (!c) return ''; const { d, x } = c, { t } = x, v = x.at != null ? verdict(d, x) : null, T = today();
  const end = x.at != null ? x.at + Math.max(10, x.est || 30) : null, took = tookOf(d, t.key), lt = liveTask(), prog = routineProgress(d, t);
  const late = K.lateOpen || v?.s === 'late';
  const blks = S.blocks.filter(b => b.task === t.key && dayOf(b.a) === d);
  return `<div class="tm-h"><span class="tm-ic">${h(taskIcon(t))}</span><div class="grow"><h3>${h(t.name)}</h3><p class="sh-sub">${x.at != null ? `${dayWord(d)} · planned ${hm(x.at)}–${hm(end % 1440)}${x.est ? ` (${dur(x.est)})` : ''}` : 'No time yet'}${x.st != null ? ` · started ${hm(x.st)}` : ''}${took ? ` · ${lt?.key === t.key && lt.d === d ? `${dur(took)} so far` : `took ${dur(took)}`}` : ''}${prog?.done ? ` · ${prog.done}/${prog.total} steps` : ''}</p></div></div>
    ${x.at != null && d <= T ? `<div class="bl-q" data-key="bl-q">
      <button class="ok${v?.s === 'ok' ? ' on' : ''}" data-act="bl-v" data-v="ok"><b>✓</b>On time</button>
      <button class="late${v?.s === 'late' ? ' on' : ''}" data-act="bl-v" data-v="late"><b>⏰</b>Late</button>
      <button class="miss${v?.s === 'miss' ? ' on' : ''}" data-act="bl-v" data-v="miss"><b>✗</b>Missed</button></div>
    ${late ? `<div class="lbl">How late did it start?</div><div class="chips flat" data-key="bl-lm">${[5, 10, 15, 20, 30, 45, 60, 90, 120].map(n => `<button class="chip${v?.s === 'late' && v.late === n ? ' on' : ''}" data-act="bl-late" data-v="${n}">${dur(n)}</button>`).join('')}<label class="chip tpick">Started at…<input type="time" data-ch="bl-st" aria-label="Started at"></label></div>` : ''}
    ${v?.by === 'timer' ? `<p class="hint">Its timer started at ${hm(x.st)}: ${v.s === 'ok' ? 'on time' : `${dur(v.late)} late`}. Tap another answer if that's not how it went.</p>` : v?.by === 'you' ? '<p class="hint">Marked by you. <button class="link small" data-act="bl-clear">Clear it</button></p>' : ''}` : ''}
    <div class="card flush tm-list" data-key="bl-acts">
      ${d === T && !isDone(d, t.key) && lt?.key !== t.key && v?.s !== 'miss' ? `<button class="row" data-act="bl-start"><span class="em">▶︎</span><span class="grow"><div class="t">Start it now</div><div class="s">Its timer runs; the start time is the real one</div></span></button><button class="row" data-act="bl-focus"><span class="em">🎯</span><span class="grow"><div class="t">Start in Focus mode</div><div class="s">Full screen: the timer and nothing else</div></span></button>` : ''}
      ${blks.length ? `<button class="row" data-act="bl-edit-blk" data-id="${blks[0].id}" data-d="${d}"><span class="em">⏱</span><span class="grow"><div class="t">Edit or delete logged time</div><div class="s">${blks.map(b => `${hm(minOfDay(b.a))}–${b.b == null ? 'now' : hm(minOfDay(b.b))}`).join(', ')}</div></span><span class="faint">›</span></button>` : ''}
      ${x.at != null && d >= T ? `<div class="row bl-nudge" data-key="bl-nudge"><span class="em">${ICON.clock}</span><span class="grow"><div class="t">Nudge</div><div class="s num">Starts ${hm(x.at)}</div></span><button class="btn sm" data-act="bl-nudge" data-v="-15" aria-label="15 minutes earlier">−15m</button><button class="btn sm" data-act="bl-nudge" data-v="15" aria-label="15 minutes later">+15m</button></div>` : ''}
      <label class="row tpick bl-time"><span class="em">🕐</span><span class="grow"><div class="t">${x.at != null ? 'Move to another time' : 'Give it a time'}</div><div class="s">${t.kind === 'repeat' ? 'For this day only; the repeat keeps its time' : 'Its block moves on the timeline'}</div></span><input type="time" data-ch="bl-at" value="${x.at != null ? toHM(x.at) : ''}" aria-label="Time"></label>
      ${v?.s === 'miss' || (v?.s === 'ask' && d === T) ? `<button class="row" data-act="bl-tmr"><span class="em">☀️</span><span class="grow"><div class="t">Do it tomorrow, first thing</div><div class="s">Off today; waiting when you wake</div></span></button>` : ''}
      <button class="row" data-act="bl-menu"><span class="em">⋯</span><span class="grow"><div class="t">Everything else</div><div class="s">Edit, length, note, checklist, history</div></span><span class="faint">›</span></button>
    </div>`;
}
const openBlock = (d, key) => { K = { d, key }; haptic(); openSheet(sheet, { cls: 'tm', onClose: () => { K = null; } }); };
function mark(v, late = null) {
  const c = cur(); if (!c) return; const { d, x } = c, r = day(d), k = x.t.key;
  r.c[`v:${k}`] = v; if (late) r.c[`vm:${k}`] = late; else delete r.c[`vm:${k}`];
  if (v !== 'miss' && !isDone(d, k)) { setDone(d, k, true); if (!tookOf(d, k) && x.est) (r.tm ||= {})[k] = x.est; }
  if (v === 'miss' && isDone(d, k)) setDone(d, k, false);
  stampDay(d); haptic(v === 'ok' ? 2 : 1); commit();
}
ACT['bl-open'] = el => openBlock(el.dataset.d || today(), el.dataset.k);
ACT['bl-place'] = el => openBlock(el.dataset.d || today(), el.dataset.k);
ACT['bl-v'] = el => {
  const v = el.dataset.v; if (!K) return;
  if (v === 'late') { K.lateOpen = true; refreshSheet(); return; }
  const c = cur(); mark(v); closeSheet();
  if (v === 'ok') toast(`On time · ${c.x.t.name}`);
  else toast(`Missed · ${c.x.t.name}. No drama: what got in the way?`);
  if (K == null) setTimeout(nextAsk, 380, c.d);
};
ACT['bl-late'] = el => { const c = cur(); if (!c) return; mark('late', +el.dataset.v); closeSheet(); toast(`${dur(+el.dataset.v)} late · ${c.x.t.name}`); setTimeout(nextAsk, 380, c.d); };
CHANGE['bl-st'] = el => {
  const c = cur(); if (!c || !el.value || c.x.at == null) return;
  const L = slot(hhmm(el.value)) - c.x.at;
  if (L > 10) { mark('late', L); toast(`${dur(L)} late · ${c.x.t.name}`); }
  else if (L >= -10) { mark('ok', null); toast(`On time · ${c.x.t.name}`); }
  else { mark('done', null); toast(`Done (${dur(-L)} early) · ${c.x.t.name}`); }
  closeSheet(); setTimeout(nextAsk, 380, c.d);
};
ACT['bl-clear'] = () => { const c = cur(); if (!c) return; const r = day(c.d); delete r.c[`v:${c.key}`]; delete r.c[`vm:${c.key}`]; stampDay(c.d); commit(); refreshSheet(); };
CHANGE['bl-at'] = el => {
  const c = cur(); if (!c || !el.value) return; const { d, x } = c, r = day(d);
  if (x.t.kind === 'plan') { const it = (r.tasks || []).find(y => y.id === x.t.it.id); if (it) { it.at = el.value; delete it.when; delete r.c[`l:${x.t.key}`]; } }
  else r.c[`l:${x.t.key}`] = el.value;
  delete r.c[`v:${x.t.key}`]; delete r.c[`vm:${x.t.key}`];
  stampDay(d); haptic(); commit(); closeSheet(); toast(`${x.t.name} · ${hm(hhmm(el.value))}`);
};
// −15m / +15m: the block slides; the sheet stays open for another nudge; Undo puts the time back.
ACT['bl-nudge'] = el => {
  const c = cur(); if (!c || c.x.at == null) return; const { d, x } = c, r = day(d), k = x.t.key;
  const to = toHM(((x.at + +el.dataset.v) % 1440 + 1440) % 1440);
  const it = x.t.kind === 'plan' ? (r.tasks || []).find(y => y.id === x.t.it.id) : null;
  const was = { at: it?.at, when: it?.when, l: r.c[`l:${k}`], v: r.c[`v:${k}`], vm: r.c[`vm:${k}`] };
  if (it) { it.at = to; delete it.when; delete r.c[`l:${k}`]; } else r.c[`l:${k}`] = to;
  delete r.c[`v:${k}`]; delete r.c[`vm:${k}`];
  stampDay(d); playSfx('tick'); haptic(); commit(); refreshSheet();
  const put = (o, f, v) => { if (v === undefined) delete o[f]; else o[f] = v; };
  toast(`${x.t.name} · ${hm(hhmm(to))}`, () => {
    const R = day(d), I = it && (R.tasks || []).find(y => y.id === x.t.it.id);
    if (I) { put(I, 'at', was.at); put(I, 'when', was.when); }
    put(R.c, `l:${k}`, was.l); put(R.c, `v:${k}`, was.v); put(R.c, `vm:${k}`, was.vm);
    stampDay(d); commit(); refreshSheet();
  });
};
ACT['bl-start'] = () => { const c = cur(); if (!c) return; closeSheet(); runner.run?.(c.key); };
ACT['bl-focus'] = () => { const c = cur(); if (!c) return; closeSheet(); later('Focus', () => openFocus(c.key), 300); };
ACT['bl-edit-blk'] = el => { const id = el.dataset.id, dd = el.dataset.d; closeSheet(); later('Edit block', () => openBlockEdit(id, dd), 300); };
ACT['bl-tmr'] = () => { const c = cur(); if (!c) return; closeSheet(); laterTo(c.key, 'tmr'); commit(); };
ACT['bl-menu'] = () => { const c = cur(); if (!c) return; closeSheet(); setTimeout(() => import('../menu.js').then(m => m.openMenu(c.d, c.key)), 300); };
// One after another: every passed block without an answer, oldest first.
function nextAsk(d) { const x = blocksOf(d).timed.find(y => y.v.s === 'ask'); if (x && !K) openBlock(d, x.t.key); }
ACT['bl-next'] = el => nextAsk(el.dataset.d || today());
ACT['bl-day'] = el => { haptic(); jump = true; rerender(el.dataset.d); };
ACT['bl-now'] = () => { haptic(); document.querySelector('#view .bl-now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
ACT['bl-add'] = el => import('../tasks.js').then(m => m.openAdd(el.dataset.d || today(), { keep: 1, d: el.dataset.d || today(), when: 'at' }));
