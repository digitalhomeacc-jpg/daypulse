// The bat emblem, live: a high-DPI canvas clipped to the angular bat outline, filled from the bottom
// with molten gold whose surface moves in a few slow waves. A tick sends a ripple and a few rising
// embers; reaching 100% fires a gold beam and a shockwave ring. One shared animation loop for every
// emblem on screen, which stops when none is mounted, when the app is in the background, and never
// runs at all with Reduce Motion on (a clean still frame instead).
import { today, S } from './core.js';
import { dayParts } from './tasks.js';
import { haptic } from './ui.js';
import { playSfx } from './sfx.js';

const BAT = [[2, 11], [12, 6], [22, 5], [29, 10], [31, 3], [33, 8], [35, 8], [37, 3], [39, 10], [46, 5], [56, 6], [66, 11], [61, 21], [56, 19], [52, 29], [46, 25], [40, 37], [34, 41], [28, 37], [22, 25], [16, 29], [12, 19], [7, 21]];
// The canvas is a little bigger than the emblem (96×64 around 68×42), so the glow and ring have room.
export const VW = 96, VH = 64; const OX = 14, OY = 11;
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const live = new Set(); let raf = 0, tmo = 0, last = 0;
// Only emblems that are really on screen are drawn; with none in view the loop sleeps until one scrolls in.
const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { let any = false; for (const e of es) { const st = e.target.__bat; if (st) { st.vis = e.isIntersecting; any ||= e.isIntersecting; } } if (any) start(); }) : null;
const animating = st => Math.abs(st.T - st.L) > 0.004 || st.rip > 0 || st.beam > 0 || st.ring0 > 0 || st.embers.length > 0;

function batPath(c) { c.beginPath(); BAT.forEach(([x, y], i) => (i ? c.lineTo : c.moveTo).call(c, x + OX, y + OY)); c.closePath(); }
function size(cv) {
  // 2x is the most a 96x64 emblem can show: on a 3x screen that is about 55% fewer pixels to fill.
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = +cv.dataset.w || VW, h = +cv.dataset.h || VH, cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch;
  return { dpr, w, h };
}
/** Put the live emblem on a canvas (or into an element, as a new canvas). opts: { ring } (0..1 or null). */
export function mountBatCanvas(el, pct = 0, opts = {}) {
  let cv = el;
  if (!(el instanceof HTMLCanvasElement)) { cv = el.querySelector('canvas.bat-cv'); if (!cv) { cv = document.createElement('canvas'); cv.className = 'bat-cv'; el.append(cv); } }
  let st = cv.__bat;
  if (!st) { st = cv.__bat = { cv, L: Math.max(0, Math.min(1, pct / 100)), T: 0, t: Math.random() * 10, rip: 0, beam: 0, ring0: 0, embers: [], ring: null }; live.add(st); st.vis = io ? false : true; io?.observe(cv); }
  st.T = Math.max(0, Math.min(1, pct / 100));
  if (opts.ring !== undefined) st.ring = opts.ring;
  if (reduced()) { st.L = st.T; draw(st, 0); } else start();
  return st;
}
/** A tick landed: a ripple and embers on every emblem on screen; at 100%, the beam and the ring. */
export function pulseBat(is100) {
  for (const st of live) {
    st.rip = 1;
    for (let i = 0; i < (is100 ? 18 : 7); i++) st.embers.push({ x: OX + 14 + Math.random() * 40, y: OY + 42 * (1 - st.T) + 2, vx: (Math.random() - 0.5) * 6, vy: -(10 + Math.random() * 18), life: 1 });
    if (is100) { st.beam = 1; st.ring0 = 0.001; }
  }
  if (!reduced()) start();
}
function start() {
  if (document.hidden || reduced()) return;
  if (tmo) { clearTimeout(tmo); tmo = 0; }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}
// Full rate while something moves (a fill, a ripple, embers, the ring); the idle waves run at about 20 fps.
function frame(now) {
  raf = 0;
  const vis = [];
  for (const st of [...live]) {
    if (!st.cv.isConnected) { io?.unobserve(st.cv); live.delete(st); delete st.cv.__bat; continue; }
    if (st.vis !== false) vis.push(st);
  }
  if (!vis.length || document.hidden || reduced()) return; // nothing in view: asleep until one is (or the app returns)
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  for (const st of vis) { step(st, dt); draw(st, dt); }
  if (vis.some(animating)) raf = requestAnimationFrame(frame);
  else tmo = setTimeout(() => { tmo = 0; raf = requestAnimationFrame(frame); }, 48);
}
function step(st, dt) {
  st.t += dt; st.L += (st.T - st.L) * Math.min(1, dt * 3.2);
  st.rip = Math.max(0, st.rip - dt * 0.9); st.beam = Math.max(0, st.beam - dt * 0.6);
  if (st.ring0) { st.ring0 += dt * 1.1; if (st.ring0 > 1) st.ring0 = 0; }
  for (const e of st.embers) { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 6 * dt; e.life -= dt * 0.9; }
  st.embers = st.embers.filter(e => e.life > 0);
}
function draw(st, dt) {
  const { cv } = st, { dpr, w, h } = size(cv), c = cv.getContext('2d'); if (!c) return;
  const k = Math.min(w / VW, h / VH);
  c.setTransform(dpr * k, 0, 0, dpr * k, dpr * (w - VW * k) / 2, dpr * (h - VH * k) / 2);
  c.clearRect(-50, -50, VW + 100, VH + 100);
  const cx = OX + 34, cy = OY + 21, full = st.T >= 1;
  // The progress ring (the Cockpit's timer): a faint track and a teal-to-gold arc.
  if (st.ring != null) {
    const R = 30;
    c.lineWidth = 2.2; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    const g = c.createLinearGradient(cx - R, cy, cx + R, cy); g.addColorStop(0, '#4cc9c0'); g.addColorStop(1, '#E5B84B');
    c.strokeStyle = g; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, Math.min(1, st.ring))); c.stroke();
  }
  // The Bat-Signal: a soft gold glow behind the emblem when the day is complete, brighter as it fires.
  if (full || st.beam) {
    const a = 0.22 + st.beam * 0.5, g = c.createRadialGradient(cx, cy, 4, cx, cy, 40);
    g.addColorStop(0, `rgba(246,211,101,${a})`); g.addColorStop(1, 'rgba(229,184,75,0)');
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    if (st.beam) { // a beam up from the emblem
      const b = c.createLinearGradient(0, cy, 0, 0); b.addColorStop(0, `rgba(246,211,101,${st.beam * 0.35})`); b.addColorStop(1, 'rgba(246,211,101,0)');
      c.fillStyle = b; c.beginPath(); c.moveTo(cx - 8, cy); c.lineTo(cx + 8, cy); c.lineTo(cx + 26, 0); c.lineTo(cx - 26, 0); c.closePath(); c.fill();
    }
  }
  if (st.ring0) { c.lineWidth = 1.4; c.strokeStyle = `rgba(246,211,101,${0.8 * (1 - st.ring0)})`; c.beginPath(); c.ellipse(cx, cy, 10 + st.ring0 * 40, 6 + st.ring0 * 26, 0, 0, Math.PI * 2); c.stroke(); }
  // The emblem: matte slate, then the liquid gold inside it.
  c.save(); batPath(c); c.fillStyle = '#141922'; c.fill(); c.clip();
  const L = st.L, top = OY + 42 * (1 - L);
  if (L > 0.001) {
    const amp = L >= 0.999 ? 0 : (0.7 + st.rip * 2.2) * Math.min(1, L * 8, (1 - L) * 8), t = st.t;
    const y = x => top + amp * (0.55 * Math.sin(x * 0.17 + t * 2.1) + 0.3 * Math.sin(x * 0.41 - t * 3.4) + 0.25 * Math.sin(x * 0.07 + t * 1.3) + st.rip * 0.6 * Math.sin(x * 0.6 - t * 11));
    const g = c.createLinearGradient(0, OY + 42, 0, OY); g.addColorStop(0, '#E5B84B'); g.addColorStop(1, '#F6D365');
    c.beginPath(); c.moveTo(0, VH); for (let x = 0; x <= VW; x += 2) c.lineTo(x, y(x)); c.lineTo(VW, VH); c.closePath(); c.fillStyle = g; c.fill();
    if (amp > 0) { // the bright crest
      c.beginPath(); for (let x = 0; x <= VW; x += 2) (x ? c.lineTo : c.moveTo).call(c, x, y(x));
      c.lineWidth = 0.8; c.strokeStyle = 'rgba(255,248,220,0.75)'; c.stroke();
    }
  }
  c.restore();
  batPath(c); c.lineWidth = 0.8; c.lineJoin = 'miter'; c.strokeStyle = full ? 'rgba(246,211,101,0.55)' : 'rgba(255,255,255,0.14)'; c.stroke();
  // Embers rising off the surface.
  if (st.embers.length) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const e of st.embers) { c.fillStyle = `rgba(246,211,101,${Math.max(0, e.life)})`; c.beginPath(); c.arc(e.x, e.y, 0.6 + e.life * 0.7, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
}

// Any canvas.bat-cv the page renders is mounted (and kept in step with its data-pct / data-ring).
function scan() {
  for (const cv of document.querySelectorAll('canvas.bat-cv')) {
    const ring = cv.dataset.ring != null && cv.dataset.ring !== '' ? +cv.dataset.ring : null;
    const st = cv.__bat;
    if (!st || st.T !== (+cv.dataset.pct || 0) / 100 || st.ring !== ring) mountBatCanvas(cv, +cv.dataset.pct || 0, { ring });
  }
}
new MutationObserver(() => scan()).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pct', 'data-ring'] });
// A tick anywhere: the emblem ripples; the first time the day reaches 100%, the chord and the thump.
document.addEventListener('dp:tick', () => setTimeout(() => {
  const d = today(), p = dayParts(d).pct;
  pulseBat(p >= 100);
  if (p >= 100) { S.ui ||= {}; if (S.ui.bat100 !== d) { S.ui.bat100 = d; playSfx('bat100'); haptic('batFill'); } }
}, 30));
