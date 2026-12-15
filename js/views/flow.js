// Flow: the day as it moves. Your timed tasks top to bottom, each a coloured pill as tall as it is
// long, joined by one line; free time between them says how much; a red "now" moves down the day.
// What's on now opens up: Start (or Start, then the next ones), and Done · next, which ticks it and
// starts what's next. Things with no time wait in a tray at the top: tap one to place it.
import { S, h, today, addDays, fmtDay, parseD, peekDay, dur, hm, minOfDay, DOW, plural } from '../core.js';
import { CHECK, haptic, toast } from '../ui.js';
import { SCREENS, replace } from '../nav.js';
import { ACT, commit } from '../act.js';
import { note, related } from './kit.js';
import { isDone, taskIcon, liveTask, timerOf, startTask, stopTask, setDone, tookOf, taskBy, stepsOf } from '../tasks.js';
import { blocksOf } from './blocks.js';
import { pgDay } from '../pg27.js';
import { chainFrom, playing, markStart } from '../player.js';
import { bedMin } from './today.js';

const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayWord = d => d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d === addDays(today(), -1) ? 'Yesterday' : `${DOW[parseD(d).getDay()]} ${fmtDay(d).replace(/^\w+ /, '')}`;
const pillH = len => Math.round(Math.max(44, Math.min(150, 26 + len * 1.1)));
const colorOf = t => timerOf(t.it)?.color || 'var(--accent)';
const VLAB = { ok: '✓ on time', late: 'late', miss: '✗ missed', done: '✓ done', ask: 'how did it go?' };
const isRoutine = t => t.kind === 'repeat' && (t.it.steps?.length || t.it.items?.length);

let jump = true;
SCREENS.flow = {
  title: () => 'Flow',
  action: p => `<button class="link" data-act="bl-add" data-d="${(p && p.d) || today()}">Add</button>`,
  render(p = {}) {
    const d = p.d || today(), T = today(), isT = d === T, M = isT ? minOfDay(Date.now()) : d < T ? 1e5 : -1, B = blocksOf(d), lt = liveTask(), P = isT ? playing() : null;
    const wake = B.open.filter(x => x.t.wake), tray = B.open.filter(x => !x.t.wake);
    const duty = (pgDay(d)?.planned?.segs || []).map(([a, b]) => ({ duty: 1, at: a, len: b - a }));
    const L = [...B.timed, ...duty].sort((a, b) => a.at - b.at);
    // What's on now: the running one, else the first not done whose time covers now.
    // Nothing timed on now: the first open first-thing one, in the morning.
    const cur = isT ? (L.find(x => x.t && lt?.key === x.t.key) || wake.find(x => lt?.key === x.t.key) || L.find(x => x.t && !x.done && x.at <= M && M < x.at + x.len) || (new Date().getHours() < 14 ? wake.find(x => !x.done) : null)) : null;
    const out = []; let end = null, nowPut = !isT || (!!cur && cur.at != null);
    const nowRow = gap => `<div class="fl-now" data-key="fl-now"><span class="fl-tm num">${hm(M)}</span><i></i><span class="fl-nt">Now${gap ? ` · ${gap}` : ''}</span></div>`;
    if (wake.length) out.push(`<div class="fl-sec" data-key="fl-wk">When you're up</div>${wake.map(x => item(d, x, M, cur, lt, P)).join('')}`);
    for (const x of L) {
      if (end != null && x.at - end >= 20) {
        const free = x.at - end, inside = !nowPut && M >= end && M < x.at;
        if (inside) { nowPut = true; out.push(nowRow(`${dur(x.at - M)} free till ${hm(x.at)}`)); }
        else out.push(gapRow(d, end, free));
      }
      if (!nowPut && M < x.at) { nowPut = true; out.push(nowRow(x.t ? `next: ${h(x.t.name)} in ${dur(x.at - M)}` : '')); }
      out.push(x.duty ? dutyRow(x) : item(d, x, M, cur, lt, P));
      end = Math.max(end ?? 0, x.at + x.len);
    }
    if (!nowPut) out.push(nowRow(L.length ? 'the plan is behind you' : ''));
    const bed = bedMin();
    const bedM = bed < 240 ? bed + 1440 : bed;
    if (isT && end != null && bedM > end + 20 && bedM - end <= 8 * 60) out.push(gapRow(d, end, bedM - end));
    if (L.length || wake.length) out.push(`<div class="fl-end" data-key="fl-end"><span class="fl-tm num">${hm(bed)}</span><i>🌙</i><span class="faint small">Bed</span></div>`);
    if ((jump || !document.querySelector('#view .fl-list')) && isT) setTimeout(() => document.querySelector('#view .fl-cur, #view .fl-now')?.scrollIntoView({ block: 'center', behavior: 'instant' }), 90);
    jump = false;
    const nav = (x, lab) => `<button class="btn sm" data-act="fl-day" data-d="${x}">${lab}</button>`;
    const left = B.timed.filter(x => !x.done && x.at + x.len > M).length + wake.filter(x => !x.done).length, done = B.timed.filter(x => x.done).length + wake.filter(x => x.done).length;
    return `<div class="bl-nav" data-key="fl-nav">${nav(addDays(d, -1), '‹')}<b>${dayWord(d)}</b>${nav(addDays(d, 1), '›')}${isT ? '<button class="btn sm" data-act="fl-nowgo">Now</button>' : nav(T, 'Today')}</div>
      <p class="fl-sum muted" data-key="fl-sum">${L.length + wake.length ? `${done} done · ${plural(left, 'thing')} ahead${B.ask && isT ? ` · <button class="link small" data-act="bl-next" data-d="${d}">mark ${B.ask} that passed</button>` : ''}` : ''}</p>
      ${tray.length ? `<div class="fl-tray" data-key="fl-tray"><div class="lbl">No time yet · tap to place</div><div class="chips flat">${tray.map(x => `<button class="chip${x.done ? ' on' : ''}" data-act="bl-place" data-k="${h(x.t.key)}" data-d="${d}">${h(taskIcon(x.t))} ${h(x.t.name)}${x.est ? ` · ${dur(x.est)}` : ''}</button>`).join('')}</div></div>` : ''}
      <div class="fl-list" data-key="fl-list">${out.join('') || ''}</div>
      ${!L.length && !wake.length ? `<div class="card fl-empty" data-key="fl-empty"><p>Nothing on the clock ${isT ? 'today' : 'that day'} yet.</p><button class="btn primary sm" data-act="bl-add" data-d="${d}">Add a block</button></div>` : ''}
      ${note('Tap a block to start it, move it, or say how it went. Done · next ticks it and starts what comes next, so the day keeps rolling.')}
      ${related([['blocks', { d }, '🗓', 'Time blocks: on time, late, missed'], ['plan', null, '⏱', 'How long things really take']])}`;
  },
};
function gapRow(d, a, free) {
  return `<button class="fl-gap" data-key="fl-g-${a}" data-act="fl-add" data-d="${d}" data-at="${toHM(a % 1440)}"><span class="fl-tm num"></span><i></i><span class="fl-gt">${dur(free)} free <b>＋</b></span></button>`;
}
function dutyRow(x) {
  return `<div class="fl-i fl-duty" data-key="fl-duty-${x.at}"><div class="fl-tm num">${hm(x.at)}<small>${hm((x.at + x.len) % 1440)}</small></div><div class="fl-p" style="--c:#38bdf8;height:${pillH(Math.min(x.len, 120))}px"><span>🩺</span></div><div class="fl-b"><div class="fl-n"><b>Duty</b><small>${hm(x.at)}–${hm((x.at + x.len) % 1440)} · from PG27</small></div></div></div>`;
}
function item(d, x, M, cur, lt, P) {
  const { t } = x, k = t.key, done = isDone(d, k), at = x.at, len = x.len || Math.max(10, x.est || 30), isCur = cur && cur.t?.key === k, live = lt?.key === k && lt.d === d;
  const v = x.v?.s, vl = v === 'late' && x.v.late ? `${dur(x.v.late)} late` : VLAB[v] || '';
  const when = at != null ? `${hm(at)}–${hm((at + len) % 1440)} · ${dur(len)}` : `${dur(len)}`;
  const st = done ? 's-done' : v ? `s-${v}` : '';
  return `<div class="fl-i ${st}${isCur ? ' fl-cur' : ''}${live ? ' live' : ''}" data-key="fl-${h(k)}">
    <div class="fl-tm num">${at != null ? `${hm(at)}<small>${hm((at + len) % 1440)}</small>` : '☀️'}</div>
    <div class="fl-p" style="--c:${colorOf(t)};height:${pillH(len)}px"><span>${h(taskIcon(t))}</span>${live ? '<i class="fl-pulse"></i>' : ''}</div>
    <div class="fl-b"><button class="fl-n" data-act="bl-open" data-k="${h(k)}" data-d="${d}"><b>${t.it.star ? '★ ' : ''}${h(t.name)}</b><small>${when}${vl ? ` · <span class="v-${v}">${vl}</span>` : ''}${isRoutine(t) ? ` · ${stepsOf(t.it, d).length} steps` : ''}</small></button>
      ${isCur && d === today() && !done ? curBox(d, x, M, lt, P, len) : ''}</div>
    <button class="fl-ck${done ? ' on' : ''}" data-act="tk-tick" data-k="${h(k)}"${d !== today() ? ` data-d="${d}"` : ''} aria-label="${done ? 'Not done' : 'Done'}: ${h(t.name)}">${CHECK}</button>
  </div>`;
}
// The open block: how far in, time left, and the one button that keeps the day moving.
function curBox(d, x, M, lt, P, len) {
  const k = x.t.key, live = lt?.key === k;
  if (P && P.steps.some(s => (s.g || s.k) === k)) { const s = P.steps[P.i]; return `<div class="fl-c"><button class="btn sm primary block" data-act="pl-open">▶︎ ${h(s.n)} · step ${P.i + 1} of ${P.steps.length}</button></div>`; }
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
  const nx = chainFrom(d)[0], M = minOfDay(Date.now()), at = nx ? (peekDay(d)?.c?.[`l:${nx.key}`] || nx.at) : null, atM = at ? +at.slice(0, 2) * 60 + +at.slice(3) : null;
  haptic(2);
  if (nx && (atM == null || atM - M <= 30)) { startTask(nx.key); markStart(d, nx.key); commit(); toast(`✓ ${t?.name || 'Done'} · next: ${nx.name}, timer on`); return; }
  commit(); toast(nx ? `✓ ${t?.name || 'Done'}. Next: ${nx.name} at ${hm(atM)}` : `✓ ${t?.name || 'Done'}. Nothing else on the clock.`);
};
ACT['fl-add'] = el => import('../tasks.js').then(m => m.openAdd(el.dataset.d || today(), { keep: 1, d: el.dataset.d || today(), when: 'at', at: el.dataset.at }));
ACT['fl-day'] = el => { haptic(); jump = true; replace('flow', { d: el.dataset.d }); };
ACT['fl-nowgo'] = () => { haptic(); document.querySelector('#view .fl-cur, #view .fl-now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
