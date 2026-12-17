// Swipe a Today row: right past the detent ticks it (green; a done one comes undone), left pushes a
// to-do to the next free gap or tomorrow (amber) with one Undo. Vertical scrolling is left alone: the
// row only follows a mostly-sideways drag (|dx| > 1.5·|dy|), and the left screen edge stays the
// swipe back. Other screens keep menu.js's task swipe.
import { haptic, toast } from './ui.js';
import { playSfx } from './sfx.js';
import { snoozeItem } from './replan.js';
import { today } from './core.js';

const TH = 68, MAX = 120;
let G = null, swallow = 0;
const bound = new WeakSet();
// The tick button in a row (a to-do or a Floor habit).
const tickOf = row => row.querySelector(':scope > [data-act="tk-tick"], :scope > [data-act="floor"]');
const isDoneRow = btn => btn.classList.contains('done');

function release(row) {
  row.classList.remove('sw-on', 'sw-arm'); row.classList.add('sw-back'); row.style.setProperty('--sx', '0px');
  setTimeout(() => { row.classList.remove('sw-back'); delete row.dataset.sw; }, 260);
}
function finish(row, btn, dx) {
  if (dx > 0) {
    const was = isDoneRow(btn);
    // Through the circle: a tap anywhere else on a row opens it rather than ticking (main.js).
    (btn.querySelector(':scope > .chk') || btn).click();
    if (!was) playSfx('tick');
    return;
  }
  const r = snoozeItem(today(), btn.dataset.k);
  if (!r) { toast('This one stays put'); return; }
  haptic(1);
  toast(`${r.name} → ${r.to}`, r.undo);
}

export function bindSwipes(root = document) {
  if (bound.has(root)) return; bound.add(root);
  root.addEventListener('pointerdown', e => {
    G = null;
    const row = e.target.closest?.('[data-swipe-row]'), btn = row && tickOf(row);
    if (!btn || e.clientX <= 24 || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.fx, .tk-more, a, input') || row.closest('.sheet')) return;
    G = { row, btn, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, arm: false };
  }, { passive: true });
  root.addEventListener('pointermove', e => {
    if (!G || e.pointerId !== G.id) return;
    const dx = e.clientX - G.x, dy = e.clientY - G.y;
    if (!G.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) <= 1.5 * Math.abs(dy)) { G = null; return; }
      G.on = true; G.row.classList.add('sw-on');
      try { G.row.setPointerCapture(e.pointerId); } catch {}
    }
    if (e.cancelable) e.preventDefault();
    const done = isDoneRow(G.btn), task = G.btn.dataset.act === 'tk-tick';
    // Left only moves an open to-do; a Floor habit belongs to today, so the row just resists.
    const can = dx > 0 || (task && !done), a = Math.abs(dx);
    G.dx = can ? Math.sign(dx) * (a <= MAX ? a : MAX + (a - MAX) * 0.3) : dx * 0.15;
    G.row.style.setProperty('--sx', `${G.dx.toFixed(1)}px`);
    G.row.dataset.sw = G.dx > 0 ? (done ? 'undo' : 'done') : task ? 'later' : 'stay';
    const arm = can && Math.abs(G.dx) >= TH;
    if (arm !== G.arm) { G.arm = arm; G.row.classList.toggle('sw-arm', arm); if (arm) haptic('swipeDetent'); }
  }, { passive: false });
  const end = e => {
    if (!G || e.pointerId !== G.id) return;
    const g = G; G = null;
    if (!g.on) return;
    swallow = Date.now() + 450;
    release(g.row);
    if (e.type === 'pointerup' && g.arm) finish(g.row, g.btn, g.dx);
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  // The tap that ends a swipe isn't a tap (the tick it triggers is ours, and untrusted).
  root.addEventListener('click', e => { if (e.isTrusted && Date.now() < swallow) { swallow = 0; e.stopPropagation(); e.preventDefault(); } }, true);
}
