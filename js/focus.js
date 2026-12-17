// Focus mode: the running task, full screen. A big ring fills toward the planned length, the steps
// sit under it, and Done / Pause are the only buttons. "Just 2 minutes" starts the same screen with
// a two-minute ring: when it's up, stopping is fine, and keeping going is better.
import { h, today, dur, peekDay, stampDay } from './core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, CHECK } from './ui.js';
import { ACT, commit } from './act.js';
import { taskBy, liveTask, startTask, tookOf, taskIcon, isDone, finishTask, runner } from './tasks.js';
import { confetti } from './motion.js';

let F = null, iv = null; // { key, two, a }
const R = 92, C = 2 * Math.PI * R;
const clockOf = s => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), x = s % 60; return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

export function openFocus(key, two = false) {
  const d = today(); if (!taskBy(d, key)) return;
  let lt = liveTask();
  if (lt?.key !== key) { if (isDone(d, key)) return; if (runner.run) runner.run(key, { quiet: true }); else startTask(key); commit(); lt = liveTask(); }
  if (!lt) return;
  F = { key, two: !!two, a: lt.a, twoAt: two ? Date.now() : null, rang: false };
  haptic(2);
  openSheet(view, { cls: 'focus', onClose: () => { F = null; clearInterval(iv); iv = null; } });
  clearInterval(iv); iv = setInterval(tick, 1000); tick();
}
// Seconds so far and the ring's target: the 2-minute start, else the planned length.
function state() {
  if (!F) return null; const d = today(), t = taskBy(d, F.key); if (!t) return null;
  const lt = liveTask(), on = lt?.key === F.key, before = Math.max(0, tookOf(d, F.key) - (on ? Math.round((Date.now() - lt.a) / 6e4) : 0));
  const secs = on ? (Date.now() - lt.a) / 1000 + before * 60 : tookOf(d, F.key) * 60;
  const two = F.two && F.twoAt ? Math.max(0, 120 - (Date.now() - F.twoAt) / 1000) : null;
  const goal = (t.est || 0) * 60;
  return { t, on, secs, two, goal, frac: two != null ? 1 - two / 120 : goal ? Math.min(1, secs / goal) : (secs % 3600) / 3600 };
}
function tick() {
  const s = state(); if (!s) return;
  const el = document.querySelector('.sheet.focus'); if (!el) return;
  const big = el.querySelector('[data-fo-t]'), ring = el.querySelector('[data-fo-r]'), sub = el.querySelector('[data-fo-s]');
  if (big) big.textContent = s.two != null ? clockOf(s.two) : clockOf(s.secs);
  if (ring) ring.style.strokeDashoffset = (C * (1 - s.frac)).toFixed(1);
  if (sub) sub.textContent = subText(s);
  if (F.two && s.two === 0 && !F.rang) { F.rang = true; haptic(2); refreshSheet(); }
  if (!s.two && s.goal && s.secs >= s.goal && !F.over) { F.over = true; haptic(2); el.classList.add('over'); }
}
const subText = s => s.two != null ? (s.two > 0 ? 'Just two minutes. Then decide.' : 'Two minutes done.') : s.goal ? (s.secs >= s.goal ? `Planned ${dur(s.goal / 60)}: past it by ${dur(Math.round((s.secs - s.goal) / 60))}` : `of ${dur(s.goal / 60)} planned`) : 'no length planned';

function view() {
  const s = state(); if (!s) { setTimeout(closeSheet, 0); return ''; }
  const { t } = s, sub = t.kind === 'plan' ? t.it.sub || [] : [], twoDone = F.two && s.two === 0;
  return `<div class="fo" data-key="fo">
    <button class="fo-x" data-act="fo-close" aria-label="Close Focus mode">×</button>
    <p class="fo-k">${F.two ? 'TWO-MINUTE START' : 'FOCUS'}</p>
    <div class="fo-ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="trk" cx="100" cy="100" r="${R}"/><circle class="bar" data-fo-r cx="100" cy="100" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - s.frac)).toFixed(1)}"/></svg>
      <div class="fo-c"><span class="fo-ic">${h(taskIcon(t))}</span><b class="num" data-fo-t>${s.two != null ? clockOf(s.two) : clockOf(s.secs)}</b><small data-fo-s>${subText(s)}</small></div></div>
    <h2 class="fo-n">${h(t.name)}</h2>
    ${t.it.note ? `<p class="fo-note">${h(t.it.note)}</p>` : ''}
    ${sub.length ? `<div class="card flush fo-sub" data-key="fo-sub">${sub.map((x, i) => `<button class="row${x.done ? ' on done' : ''}" data-act="fo-sub" data-i="${i}"><span class="chk">${CHECK}</span><span class="grow"><div class="t">${h(x.n)}</div></span></button>`).join('')}</div>` : ''}
    ${twoDone ? `<p class="fo-q">You started. That was the hard part.</p><div class="fo-b"><button class="btn primary" data-act="fo-keep">Keep going</button><button class="btn" data-act="fo-pause">Stop here</button></div>`
      : `<div class="fo-b"><button class="btn primary" data-act="fo-done">✓ Done</button><button class="btn" data-act="fo-pause">${s.on ? 'Pause' : 'Close'}</button></div>`}
    <p class="fo-tip faint small">Phone face down after this. The timer keeps running when you leave.</p>
  </div>`;
}
ACT['fo-close'] = () => closeSheet();
ACT['fo-keep'] = () => { if (!F) return; F.two = false; F.twoAt = null; haptic(2); refreshSheet(); toast('Keep going. The timer never stopped.'); };
ACT['fo-pause'] = () => { closeSheet(); if (liveTask()) ACT['tk-pause']?.(); };
// Done = this task done (running, paused or never started), never whichever other one is running.
ACT['fo-done'] = () => { const s = state(), key = F?.key; closeSheet(); if (!s || !key) return; finishTask(key); haptic(2); commit(); setTimeout(() => { confetti(); toast(`Done · ${s.t.name} · ${dur(Math.max(1, Math.round(s.secs / 60)))}`); }, 120); };
ACT['fo-sub'] = el => {
  const s = state(); if (!s) return; const d = today(), it = (peekDay(d)?.tasks || []).find(x => x.id === s.t.it.id), x = it?.sub?.[+el.dataset.i]; if (!x) return;
  if (x.done) delete x.done; else x.done = 1; stampDay(d); haptic(x.done ? 2 : 1); commit(); refreshSheet();
  if (x.done && it.sub.every(y => y.done)) toast('Every step done. Tap Done to finish it.');
};
ACT['tk-focus'] = el => openFocus(el.dataset.k || liveTask()?.key);
