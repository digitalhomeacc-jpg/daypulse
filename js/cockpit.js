// The Focus Cockpit: what's live (a to-do's timer, a routine step, a PG27 study block) full screen on
// black. A giant clock, the live bat emblem inside a progress ring, the background sound, and a dock
// for the right thumb: Urge Shield, +5m, Pause/Resume, Done. Urge Shield breathes you through 90
// seconds with rings and a slow haptic swell. Private names never show: titles come from the same
// places the Live Pill uses, and nothing from the vault is ever live here.
import { S, h, today, day, peekDay, stampDay, dur, addEvent } from './core.js';
import { haptic, toast, ICON, closeSheet, sheetOpen } from './ui.js';
import { ACT, commit } from './act.js';
import { playBarState, playing } from './player.js';
import { liveTask, taskBy, dayParts, notNowFlow } from './tasks.js';
import { pgLive } from './pg27.js';
import { PG27_PATH } from './config.js';
import * as audio from './audio.js';
import { playSfx } from './sfx.js';
import { openShield } from './views/flows.js';
import { VW, VH } from './batcanvas.js';

const clock = s => { s = Math.max(0, Math.round(s)); const H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, X = s % 60; return `${H ? `${H}:` : ''}${String(M).padStart(H ? 2 : 1, '0')}:${String(X).padStart(2, '0')}`; };
let el = null, iv = 0, key = '', paused = null, ext = {}, urge = null, ckNoise = false;

// What's live now, in the Cockpit's terms (null: nothing, unless a to-do was just paused here).
function live() {
  const pl = playBarState();
  if (pl) {
    const { P, x, s, goal } = pl;
    return { kind: 'play', key: `play:${P.id}:${P.i}`, title: x.n, sub: `${P.name} · step ${P.i + 1} of ${P.steps.length}`, paused: !!P.p, s, goal, details: 'pl-open', canAdd: 1, canDone: 1 };
  }
  const lt = liveTask();
  if (lt) {
    const t = taskBy(lt.d, lt.key), s = (Date.now() - lt.a) / 1000, goal = ((+t?.est || 0) + (ext[lt.key] || 0)) * 60;
    return { kind: 'task', key: `task:${lt.key}`, k: lt.key, title: t ? t.name : 'To-do', sub: goal ? `planned ${dur(goal / 60)}` : 'Running', s, goal, details: 'tk-focus', canAdd: 1, canDone: 1 };
  }
  if (paused) return { ...paused, paused: true };
  const lv = pgLive();
  if (lv) { const s = (Date.now() - lv.from) / 1000; return { kind: 'pg', key: `pg:${lv.from}`, title: `PG27 · ${lv.label}`, sub: 'Studying live · 50-minute sprint', s, goal: 0, sprint: 1 }; }
  return null;
}
const ringOf = L => L.goal ? Math.min(1, L.s / L.goal) : L.sprint ? (L.s % 3000) / 3000 : 0;
const clockOf = L => L.goal ? (L.s > L.goal ? `+${clock(L.s - L.goal)}` : clock(L.goal - L.s)) : clock(L.s);
const NZ = [['', 'Off'], ['brown', 'Brown'], ['rain', 'Rain'], ['gotham', 'Gotham']];

function html(L) {
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1))), W = 300, H = Math.round(300 * VH / VW);
  const nz = audio.playing() || '', nzL = NZ.find(x => x[0] === nz)?.[1] || 'Off';
  return `<div class="ck-top"><button class="ck-x" data-act="ck-close" aria-label="Close the Cockpit">${ICON.chev}</button><span class="ck-kind">${L.kind === 'play' ? 'Routine' : L.kind === 'pg' ? 'PG27 study' : 'Focus'}</span><span class="ck-tr">${L.kind === 'pg' ? '' : `<button class="ck-det ck-nn" data-act="ck-notnow">Not now</button>`}${L.details ? `<button class="ck-det" data-act="ck-details">Details</button>` : L.kind === 'pg' ? `<a class="ck-det" href="${h(PG27_PATH)}">Open PG27</a>` : ''}</span></div>
    <div class="ck-mid">
      <canvas class="bat-cv ck-cv" data-w="${W}" data-h="${H}" data-pct="${dayParts(today()).pct}" data-ring="${ringOf(L).toFixed(3)}" width="${W * dpr}" height="${H * dpr}" aria-hidden="true"></canvas>
      <h2 class="ck-t">${h(L.title)}</h2>
      <div class="ck-clock num" data-ck-clock>${clockOf(L)}</div>
      <p class="ck-sub" data-ck-sub>${L.paused ? 'Paused' : h(L.sub)}</p>
      <button class="ck-nz" data-act="ck-nz" aria-label="Background sound: ${nzL}. Tap for the next">${ICON.wave || ''}<span>${NZ.map(([k, l]) => `<i class="${k === nz ? 'on' : ''}">${l}</i>`).join('<b>·</b>')}</span></button>
    </div>
    <div class="ck-dock">
      <button class="ck-b ck-urge" data-act="ck-urge">${ICON.shield}<span>Urge Shield</span></button>
      ${L.canAdd ? `<button class="ck-b" data-act="ck-add">+5m</button>` : ''}
      ${L.kind === 'pg' ? '' : `<button class="ck-b" data-act="ck-pause">${L.paused ? 'Resume' : 'Pause'}</button>`}
      ${L.canDone ? `<button class="ck-b ck-done" data-act="ck-done">${ICON.check}<span>Done</span></button>` : ''}
    </div>
    ${urge ? urgeHtml() : ''}`;
}
function urgeHtml() {
  return `<div class="ck-urge-l" data-key="ck-urge"><div class="ck-uc"><div class="ck-rings" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="ck-ut" aria-live="polite"><b data-ck-breath>Breathe in</b><span class="num" data-ck-ul>1:30</span></div></div>
    <div class="ck-ub"><button class="ck-b" data-act="ck-urge-end">Close</button><button class="ck-b" data-act="ck-urge-full">Full Urge Shield</button><button class="ck-b ck-done" data-act="ck-urge-won" hidden>${ICON.check}<span>Urge beaten</span></button></div></div>`;
}
function paint(force) {
  if (!el) return;
  const L = live();
  if (!L) { closeCockpit(); return; }
  if (force || L.key !== key || el.dataset.p !== String(!!L.paused)) { key = L.key; el.dataset.p = String(!!L.paused); el.innerHTML = html(L); return; }
  const c = el.querySelector('[data-ck-clock]'), t = clockOf(L); if (c && c.textContent !== t) c.textContent = t;
  c?.classList.toggle('over', !!L.goal && L.s > L.goal);
  const cv = el.querySelector('canvas.ck-cv'), r = ringOf(L).toFixed(3); if (cv && cv.dataset.ring !== r) cv.dataset.ring = r;
  if (urge) tickUrge();
}
export function openCockpit() {
  if (!live()) return false;
  if (!el) { el = document.createElement('div'); el.className = 'cockpit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Focus Cockpit'); document.body.append(el); }
  document.documentElement.classList.add('ck-on');
  requestAnimationFrame(() => el?.classList.add('on'));
  haptic(); paint(true);
  clearInterval(iv); iv = setInterval(() => { if (!document.hidden) paint(); }, 1000); // the clock shows whole seconds
  return true;
}
export function closeCockpit() {
  clearInterval(iv); iv = 0; urge = null; paused = null; key = '';
  if (!el) return;
  const x = el; el = null; x.classList.remove('on'); document.documentElement.classList.remove('ck-on');
  setTimeout(() => x.remove(), 260); // its canvas leaves the page: the emblem's loop lets it go
}
export const cockpitOpen = () => !!el;

ACT['lp-cockpit'] = el0 => { if (!openCockpit()) ACT[el0?.dataset?.fallback]?.(el0); };
ACT['ck-close'] = () => { haptic(); closeCockpit(); };
ACT['ck-details'] = () => { const L = live(); closeCockpit(); if (L?.details) setTimeout(() => ACT[L.details]?.({ dataset: { k: L.k } }), 280); };
ACT['ck-nz'] = () => {
  const cur = audio.playing() || '', i = NZ.findIndex(x => x[0] === cur), nx = NZ[(i + 1) % NZ.length][0];
  if (nx) { audio.play(nx, +S.settings.noiseVol || 0.5); ckNoise = true; } else { audio.stop(); ckNoise = false; }
  haptic(); setTimeout(() => paint(true), 50);
};
ACT['ck-notnow'] = () => {
  const L = live(); haptic();
  if (sheetOpen()) closeSheet();
  document.documentElement.classList.add('ck-sheet');
  notNowFlow(() => { if (ckNoise) { audio.stop(); ckNoise = false; } paused = null; closeCockpit(); }, { key: L?.k || null, name: L?.n || null });
};
ACT['ck-pause'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play') { ACT['pl-pause']?.(); }
  else if (L.kind === 'task' && !L.paused) { paused = { ...L, s: L.s }; ACT['tk-pause']?.(); }
  else if (L.kind === 'task' && L.paused) { const k = paused.k; paused = null; ACT['tk-play']?.({ dataset: { k } }); }
  haptic(); setTimeout(() => paint(true), 60);
};
ACT['ck-add'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play') { const P = playing(); const x = P?.steps?.[P.i]; if (x) { x.min = (+x.min || 0) + 5; stampDay(today()); commit(); } }
  else if (L.kind === 'task') {
    const t = taskBy(today(), L.k);
    if (t?.kind === 'plan') { const r = day(today()), it = (r.tasks || []).find(y => `t:${y.id}` === L.k); if (it) { it.est = (+it.est || 0) + 5; stampDay(today()); commit(); } }
    else ext[L.k] = (ext[L.k] || 0) + 5;
  }
  haptic(); toast('+5 minutes'); paint(true);
};
ACT['ck-done'] = () => {
  const L = live(); if (!L) return;
  if (L.kind === 'play') ACT['pl-next']?.();
  else if (L.kind === 'task' && L.paused) { paused = null; ACT['tk-tick']?.({ dataset: { k: L.k, d: today() } }); }
  else ACT['tk-done']?.();
  playSfx('done'); haptic(2);
  setTimeout(() => paint(true), 80);
};

/* ---------- Urge Shield: 90 seconds of breathing (4 s in, 6 s out), rings and a slow haptic swell ---------- */
function tickUrge() {
  const u = el?.querySelector('.ck-urge-l'); if (!u || !urge) return;
  const s = (Date.now() - urge.at) / 1000, left = Math.max(0, 90 - s), cyc = Math.floor(s / 10), inh = s % 10 < 4;
  if (left > 0 && cyc !== urge.cyc) { urge.cyc = cyc; haptic('urgeBreath'); }
  const b = u.querySelector('[data-ck-breath]'), l = u.querySelector('[data-ck-ul]');
  const word = left <= 0 ? 'It passed' : inh ? 'Breathe in' : 'Breathe out';
  if (b && b.textContent !== word) b.textContent = word;
  if (l) l.textContent = left > 0 ? clock(left) : '0:00';
  if (left <= 0 && !urge.done) { urge.done = 1; u.classList.add('done'); u.querySelector('[data-act="ck-urge-won"]')?.removeAttribute('hidden'); playSfx('done'); haptic(2); }
}
ACT['ck-urge'] = () => { urge = { at: Date.now(), cyc: -1 }; haptic(); paint(true); tickUrge(); };
ACT['ck-urge-end'] = () => { urge = null; haptic(); paint(true); };
ACT['ck-urge-full'] = () => { urge = null; closeCockpit(); setTimeout(() => openShield(), 280); };
ACT['ck-urge-won'] = () => { addEvent('urge_resisted', 1, { sw: 'wave' }); urge = null; haptic(2); commit(); toast('Urge beaten. Logged.'); paint(true); };
document.addEventListener('dp:sheet', () => { if (!sheetOpen()) setTimeout(() => !sheetOpen() && document.documentElement.classList.remove('ck-sheet'), 500); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && el) closeCockpit(); });
