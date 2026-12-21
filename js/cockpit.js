// The one timer screen. Whatever is live — a to-do's timer (Focus, the two-minute start), a routine
// or focus set step by step, a PG27 study block — shows here, full screen on black: a giant clock,
// the live bat emblem in a progress ring, the background sound, and a dock for the right thumb
// (Urge Shield, +5m, Pause/Resume, Done). Routines get their steps and Back / Skip / End right here;
// a to-do gets its checklist. One shared 1-second loop (tick.js) drives it. Sheets opened from it
// (the to-do menu, Not now, Urge Shield, "how long did it take?") sit above it.
// Private names never show: titles come from the same places the Live Pill uses.
import { S, h, today, day, peekDay, stampDay, dur } from './core.js';
import { haptic, toast, ICON, CHECK, closeSheet, sheetOpen } from './ui.js';
import { ACT, commit } from './act.js';
import { playBarState, playing, playRows, pauseRoutine, advanceRoutine, backRoutine, endRoutine, routineOwns } from './player.js';
import { liveTask, taskBy, dayParts, notNowFlow, finishTask, runner } from './tasks.js';
import { pgLive } from './pg27.js';
import { PG27_PATH } from './config.js';
import * as audio from './audio.js';
import { playSfx } from './sfx.js';
import { confetti } from './motion.js';
import { openShield } from './views/flows.js';
import { VW, VH } from './batcanvas.js';
import { onTick } from './tick.js';

const clock = s => { s = Math.max(0, Math.round(s)); const H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, X = s % 60; return `${H ? `${H}:` : ''}${String(M).padStart(H ? 2 : 1, '0')}:${String(X).padStart(2, '0')}`; };
// paused: a to-do paused here (liveTask() lets go of it, the Cockpit keeps showing it).
// two: the two-minute start ({ k, at, rang }). steps: the routine's step list is open.
let el = null, key = '', paused = null, ext = {}, ckNoise = false, two = null, steps = false;

// What's live now, in the Cockpit's terms (null: nothing).
function live() {
  const L = base(); if (!L || L.kind === 'pg') return L;
  const tw = two && two.k === L.k ? Math.max(0, 120 - (Date.now() - two.at) / 1000) : null;
  return tw == null ? L : { ...L, two: tw, key: `${L.key}:${tw === 0 ? 'two-done' : 'two'}` };
}
function base() {
  const pl = playBarState(), lt = liveTask();
  // A paused routine with another to-do running now (started from a widget or the list): that to-do.
  if (pl && !(pl.P.p && lt && !routineOwns(lt.key))) {
    const { P, x, s, goal } = pl;
    return { kind: 'play', key: `play:${P.id}:${P.i}:${P.steps.length}`, k: x.k || x.g || null, title: x.n, sub: `${P.name} · step ${P.i + 1} of ${P.steps.length}`, paused: !!P.p, s, goal, canAdd: 1, canDone: 1, hasNext: pl.hasNext, first: P.i === 0 };
  }
  if (lt) {
    const t = taskBy(lt.d, lt.key), s = (Date.now() - lt.a) / 1000, goal = ((+t?.est || 0) + (ext[lt.key] || 0)) * 60;
    return { kind: 'task', key: `task:${lt.key}`, k: lt.key, t, title: t ? t.name : 'To-do', sub: goal ? `planned ${dur(goal / 60)}` : 'Running', s, goal, canAdd: 1, canDone: 1 };
  }
  if (paused) return { ...paused, paused: true };
  const lv = pgLive();
  if (lv) { const s = (Date.now() - lv.from) / 1000; return { kind: 'pg', key: `pg:${lv.from}`, title: `PG27 · ${lv.label}`, sub: 'Studying live · 50-minute sprint', s, goal: 0, sprint: 1 }; }
  return null;
}
const ringOf = L => L.two != null ? 1 - L.two / 120 : L.goal ? Math.min(1, L.s / L.goal) : L.sprint ? (L.s % 3000) / 3000 : 0;
const clockOf = L => L.two != null ? clock(L.two) : L.goal ? (L.s > L.goal ? `+${clock(L.s - L.goal)}` : clock(L.goal - L.s)) : clock(L.s);
const subOf = L => L.paused ? 'Paused' : L.two != null ? (L.two > 0 ? 'Just two minutes. Then decide.' : 'Two minutes done. You started: that was the hard part.') : L.sub;
const NZ = [['', 'Off'], ['brown', 'Brown'], ['rain', 'Rain'], ['gotham', 'Gotham']];

// A to-do's checklist (planned to-dos), tickable here.
function subList(L) {
  const sub = L.kind === 'task' && L.t?.kind === 'plan' ? L.t.it.sub || [] : [];
  if (!sub.length) return '';
  return `<div class="ck-list" data-key="ck-sub">${sub.map((x, i) => `<button class="ck-row${x.done ? ' done' : ''}" data-act="ck-sub" data-i="${i}"><span class="chk">${CHECK}</span><span class="grow">${h(x.n)}</span></button>`).join('')}</div>`;
}
// A routine's steps, and Back / Skip / End.
function playBar(L) {
  const R = playRows(); if (!R) return '';
  return `<div class="ck-pl" data-key="ck-pl">
    <div class="ck-plb"><button class="ck-s" data-act="ck-back"${L.first ? ' disabled' : ''} aria-label="Back a step">‹ Back</button><button class="ck-s" data-act="ck-skip">Skip</button><button class="ck-s" data-act="ck-steps" aria-expanded="${steps}">Steps ${steps ? '▴' : '▾'}</button><button class="ck-s" data-act="ck-end">End</button></div>
    ${steps ? `<div class="ck-list" data-key="ck-steps">${R.rows.map((y, i) => `<button class="ck-row${y.done ? ' done' : ''}${y.skip ? ' sk' : ''}${y.cur ? ' cur' : ''}" data-act="ck-go" data-i="${i}"><span class="chk">${CHECK}</span><span class="em">${h(y.icon || '•')}</span><span class="grow">${h(y.n)}</span><span class="num faint">${y.min}m</span></button>`).join('')}</div>` : ''}
  </div>`;
}
function html(L) {
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1))), W = 300, H = Math.round(300 * VH / VW);
  const nz = audio.playing() || '', nzL = NZ.find(x => x[0] === nz)?.[1] || 'Off', twoDone = L.two === 0;
  const det = L.k && L.kind !== 'pg' ? '<button class="ck-det" data-act="ck-details">Details</button>' : L.kind === 'pg' ? `<a class="ck-det" href="${h(PG27_PATH)}">Open PG27</a>` : '';
  return `<div class="ck-top"><button class="ck-x" data-act="ck-close" aria-label="Close the Cockpit">${ICON.chev}</button><span class="ck-kind">${L.two != null ? 'Two-minute start' : L.kind === 'pg' ? 'PG27 study' : L.kind === 'play' && (playRows()?.rows.length || 0) > 1 ? 'Routine' : 'Focus'}</span><span class="ck-tr">${L.kind === 'pg' ? '' : '<button class="ck-det ck-nn" data-act="ck-notnow">Not now</button>'}${det}</span></div>
    <div class="ck-mid">
      <canvas class="bat-cv ck-cv" data-w="${W}" data-h="${H}" data-pct="${dayParts(today()).pct}" data-ring="${ringOf(L).toFixed(3)}" width="${W * dpr}" height="${H * dpr}" aria-hidden="true"></canvas>
      <h2 class="ck-t">${h(L.title)}</h2>
      <div class="ck-clock num" data-ck-clock>${clockOf(L)}</div>
      <p class="ck-sub" data-ck-sub>${h(subOf(L))}</p>
      ${twoDone ? '<div class="ck-plb"><button class="ck-s on" data-act="ck-keep">Keep going</button><button class="ck-s" data-act="ck-pause">Stop here</button></div>' : ''}
      ${L.kind === 'play' ? playBar(L) : subList(L)}
      <button class="ck-nz" data-act="ck-nz" aria-label="Background sound: ${nzL}. Tap for the next">${ICON.wave || ''}<span>${NZ.map(([k, l]) => `<i class="${k === nz ? 'on' : ''}">${l}</i>`).join('<b>·</b>')}</span></button>
    </div>
    <div class="ck-dock">
      <button class="ck-b ck-urge" data-act="ck-urge">${ICON.shield}<span>Urge Shield</span></button>
      ${L.canAdd ? '<button class="ck-b" data-act="ck-add">+5m</button>' : ''}
      ${L.kind === 'pg' ? '' : `<button class="ck-b" data-act="ck-pause">${L.paused ? 'Resume' : 'Pause'}</button>`}
      ${L.canDone ? `<button class="ck-b ck-done" data-act="ck-done">${ICON.check}<span>${L.kind === 'play' ? (L.hasNext ? 'Next' : 'Finish') : 'Done'}</span></button>` : ''}
    </div>`;
}
function paint(force) {
  if (!el) return;
  const L = live();
  if (!L) { closeCockpit(); return; }
  if (force || L.key !== key || el.dataset.p !== String(!!L.paused)) { key = L.key; el.dataset.p = String(!!L.paused); el.innerHTML = html(L); return; }
  const c = el.querySelector('[data-ck-clock]'), t = clockOf(L); if (c && c.textContent !== t) c.textContent = t;
  c?.classList.toggle('over', L.two == null && !!L.goal && L.s > L.goal);
  const sb = el.querySelector('[data-ck-sub]'), st = subOf(L); if (sb && sb.textContent !== st) sb.textContent = st;
  const cv = el.querySelector('canvas.ck-cv'), r = ringOf(L).toFixed(3); if (cv && cv.dataset.ring !== r) cv.dataset.ring = r;
  if (L.two === 0 && two && !two.rang) { two.rang = 1; haptic(2); }
}
const repaint = () => setTimeout(() => paint(true), 60);
onTick(() => { if (el) paint(); });

// o.two: the two-minute start for the to-do running now.
export function openCockpit(o = {}) {
  if (o.two) { const L = base(); if (L?.k) two = { k: L.k, at: Date.now(), rang: 0 }; }
  if (!live()) return false;
  if (sheetOpen()) closeSheet(); // a sheet left open would sit over it
  if (!el) { el = document.createElement('div'); el.className = 'cockpit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Focus Cockpit'); document.body.append(el); }
  document.documentElement.classList.add('ck-on');
  requestAnimationFrame(() => el?.classList.add('on'));
  haptic(); paint(true);
  return true;
}
export function closeCockpit() {
  paused = null; key = ''; two = null; steps = false;
  if (!el) return;
  const x = el; el = null; x.classList.remove('on'); document.documentElement.classList.remove('ck-on');
  setTimeout(() => x.remove(), 260); // its canvas leaves the page: the emblem's loop lets it go
}
export const cockpitOpen = () => !!el;
// Player and Focus open their timer here; state changes elsewhere repaint it at once.
runner.cockpit = o => openCockpit(o);
runner.ckPaint = () => { if (el) paint(true); };

ACT['lp-cockpit'] = el0 => { if (!openCockpit()) ACT[el0?.dataset?.fallback]?.(el0); };
ACT['ck-close'] = () => { haptic(); closeCockpit(); };
// Details opens the to-do's menu over the Cockpit: nothing restarts, a pause here stays a pause.
ACT['ck-details'] = () => { const L = live(); if (!L?.k) return; import('./menu.js').then(m => m.openMenu(today(), L.k)); };
ACT['ck-nz'] = () => {
  const cur = audio.playing() || '', i = NZ.findIndex(x => x[0] === cur), nx = NZ[(i + 1) % NZ.length][0];
  if (nx) { audio.play(nx, +S.settings.noiseVol || 0.5); ckNoise = true; } else { audio.stop(); ckNoise = false; }
  haptic(); repaint();
};
ACT['ck-notnow'] = () => {
  const L = live(); haptic();
  notNowFlow(() => { if (ckNoise) { audio.stop(); ckNoise = false; } paused = null; closeCockpit(); }, { key: L?.k || null, name: L?.title || null, fromPlayer: L?.kind === 'play' });
};
// Pause / Resume: the routine (its step's timer with it) or the to-do whose timer is running now.
ACT['ck-pause'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play') pauseRoutine();
  else if (L.kind === 'task' && !L.paused) {
    if (liveTask()?.key !== L.k) { repaint(); return; } // it changed under us: show what's really live
    two = null; paused = { ...L, two: null, key: `task:${L.k}` }; ACT['tk-pause']?.();
  } else if (L.kind === 'task' && L.paused) { const k = paused.k; paused = null; ACT['tk-play']?.({ dataset: { k } }); }
  haptic(); repaint();
};
ACT['ck-keep'] = () => { two = null; haptic(2); toast('Keep going. The timer never stopped.'); repaint(); };
ACT['ck-add'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play') { const P = playing(); const x = P?.steps?.[P.i]; if (x) { x.min = (+x.min || 0) + 5; stampDay(today()); commit(); } }
  else if (L.kind === 'task') {
    const t = taskBy(today(), L.k);
    if (t?.kind === 'plan') { const r = day(today()), it = (r.tasks || []).find(y => `t:${y.id}` === L.k); if (it) { it.est = (+it.est || 0) + 5; stampDay(today()); commit(); } }
    else ext[L.k] = (ext[L.k] || 0) + 5;
  }
  haptic(); toast('+5 minutes'); repaint();
};
// Done: a routine step moves the routine on (the routine ends cleanly after its last one); a to-do
// a routine holds does the same, so day.play is never left pointing at a finished step.
ACT['ck-done'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play' || (L.k && playing() && routineOwns(L.k))) advanceRoutine('done');
  else if (L.kind === 'task') {
    const k = L.k, name = L.title, mins = Math.max(1, Math.round(L.s / 60)); paused = null; two = null;
    finishTask(k); commit(); setTimeout(() => { confetti(); toast(`Done · ${name} · ${dur(mins)}`); }, 120);
  }
  playSfx('done'); haptic(2); repaint();
};
ACT['ck-back'] = () => { backRoutine(); repaint(); };
ACT['ck-skip'] = () => { advanceRoutine('skip'); repaint(); };
ACT['ck-end'] = () => { endRoutine(); repaint(); };
ACT['ck-steps'] = () => { steps = !steps; haptic(); paint(true); };
ACT['ck-go'] = el0 => { ACT['pl-go']?.(el0); repaint(); };
ACT['ck-sub'] = el0 => {
  const L = live(); if (!L?.t || L.t.kind !== 'plan') return; const d = today(), it = (peekDay(d)?.tasks || []).find(x => x.id === L.t.it.id), x = it?.sub?.[+el0.dataset.i]; if (!x) return;
  if (x.done) delete x.done; else x.done = 1; stampDay(d); haptic(x.done ? 2 : 1); commit(); paint(true);
  if (x.done && it.sub.every(y => y.done)) toast('Every step done. Tap Done to finish it.');
};
// Urge Shield: the one full Urge Shield, over the Cockpit; the timer keeps going underneath.
ACT['ck-urge'] = () => { haptic(); openShield(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && el && !sheetOpen()) closeCockpit(); });
// Something changed elsewhere (a widget, the Live Pill, a sheet's action): show it now, not in a second.
document.addEventListener('dp:live', () => { if (el) paint(); });
