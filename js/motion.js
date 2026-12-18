// Motion that feels like the iPhone: a new page slides in over the old one (which drifts left and
// dims), going back reverses it, and a swipe from the left edge drags the real page underneath
// into view with your finger. Both pages are drawn as layers above the app for the length of the
// move, so nothing peeks through and nothing jumps. Plus a little confetti for real wins.
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const view = () => document.getElementById('view');
const EASE = 'cubic-bezier(.2,.9,.25,1)';
export const D = 430;

// A full-screen layer holding a copy of a page, scrolled to where that page was.
export function layer(content, y, z) {
  const w = document.createElement('div'); w.className = 'mo-wrap'; w.style.zIndex = z; w.setAttribute('aria-hidden', 'true'); w.inert = true;
  const sc = document.createElement('div'); sc.className = 'mo-scroll';
  const a = document.createElement('div'); a.className = 'mo-app';
  if (typeof content === 'string') a.innerHTML = content; else if (content) a.append(content);
  const dim = document.createElement('i'); dim.className = 'mo-dim';
  sc.append(a); w.append(sc, dim); document.body.append(w); sc.scrollTop = y || 0;
  return w;
}
// The page on screen right now, as a copy.
export function ghost() {
  const s = view()?.firstElementChild; if (!s) return null;
  const c = s.cloneNode(true); c.classList.remove('in-push', 'in-pop', 'in-tab'); c.removeAttribute('data-key');
  for (const x of c.querySelectorAll('[id]')) x.removeAttribute('id');
  return c;
}

let live = null; // the move in progress: finish it at once if another starts
function settle() { if (live) { const l = live; live = null; l.done(); } }
const hide = on => { const v = view(); if (v) v.style.visibility = on ? 'hidden' : ''; };

// After a push or pop has rendered: animate from the old page (a copy taken before) to the new one.
export function page(kind, old, oldY) {
  settle();
  if (!old || reduce()) return;
  const nu = ghost(); if (!nu) return;
  const W = innerWidth, push = kind === 'push';
  const A = layer(old, oldY, push ? 31 : 32), B = layer(nu, scrollY, push ? 32 : 31);
  (push ? B : A).classList.add('mo-edge');
  hide(true);
  const dur = push ? D : D - 50, o = { duration: dur, easing: EASE, fill: 'both' };
  const an = push
    ? [B.animate([{ transform: `translate3d(${W}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], o),
      A.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-W * 0.3}px,0,0)` }], o),
      A.lastChild.animate([{ opacity: 0 }, { opacity: 1 }], o)]
    : [A.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${W}px,0,0)` }], o),
      B.animate([{ transform: `translate3d(${-W * 0.3}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], o),
      B.lastChild.animate([{ opacity: 1 }, { opacity: 0 }], o)];
  const me = { done: () => { hide(false); A.remove(); B.remove(); } };
  live = me;
  Promise.all(an.map(a => a.finished)).catch(() => {}).then(() => { if (live === me) settle(); });
}

/* ---------- swipe back: the page underneath follows your finger ---------- */
// begin(under html, its scroll) → move(dx) → end(commit?) ; pop() runs when the move completes.
export function swipe(underHtml, underY) {
  settle();
  if (reduce()) return null;
  const top = ghost(); if (!top) return null;
  const W = innerWidth, A = layer(top, scrollY, 32), B = layer(underHtml, underY, 31);
  A.classList.add('mo-edge'); hide(true);
  // Registered at once: anything that moves the page mid-swipe clears these layers (settle()).
  const me = { done: () => { hide(false); A.remove(); B.remove(); } };
  live = me;
  const set = dx => { const p = Math.max(0, Math.min(1, dx / W)); A.style.transform = `translate3d(${dx}px,0,0)`; B.style.transform = `translate3d(${-W * 0.3 * (1 - p)}px,0,0)`; B.lastChild.style.opacity = String(1 - p); };
  set(0);
  return {
    move: dx => set(Math.max(0, dx)),
    end(go, dx, after) {
      const p = Math.max(0, Math.min(1, dx / W)), t = Math.max(120, Math.round((go ? 1 - p : p) * 380)), o = { duration: t, easing: 'cubic-bezier(.25,1,.4,1)', fill: 'forwards' };
      const an = go
        ? [A.animate([{ transform: `translate3d(${dx}px,0,0)` }, { transform: `translate3d(${W}px,0,0)` }], o), B.animate([{ transform: B.style.transform }, { transform: 'translate3d(0,0,0)' }], o), B.lastChild.animate([{ opacity: 1 - p }, { opacity: 0 }], o)]
        : [A.animate([{ transform: `translate3d(${dx}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], o), B.animate([{ transform: B.style.transform }, { transform: `translate3d(${-W * 0.3}px,0,0)` }], o), B.lastChild.animate([{ opacity: 1 - p }, { opacity: 1 }], o)];
      if (live !== me) { if (go) after?.(); return; } // already cleared by a page move
      Promise.all(an.map(a => a.finished)).catch(() => {}).then(() => {
        if (go) after?.();
        // Two frames: the real page underneath has rendered before the layers go.
        requestAnimationFrame(() => requestAnimationFrame(() => { if (live === me) settle(); }));
      });
    },
  };
}

/* ---------- a tab arrives ---------- */
export function tab(el) { if (!el || reduce()) return; el.classList.remove('in-tab'); void el.offsetWidth; el.classList.add('in-tab'); }

/* ---------- a tick lands ---------- */
export function pop(el) { if (!el || reduce()) return; setTimeout(() => { el.classList.remove('mo-pop'); void el.offsetWidth; el.classList.add('mo-pop'); setTimeout(() => el.classList.remove('mo-pop'), 520); }, 30); }

/* ---------- confetti, for wins that matter ---------- */
const COLORS = ['#4cc9c0', '#30d158', '#ffd60a', '#ff9f0a', '#bf5af2', '#64d2ff', '#ff375f'];
export function confetti(n = 36) {
  if (reduce()) return;
  const box = document.createElement('div'); box.className = 'mo-confetti'; document.body.append(box);
  const W = innerWidth, H = innerHeight, an = [];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), x0 = W / 2 + (Math.random() - 0.5) * 80, y0 = H * 0.32;
    p.style.cssText = `left:${x0}px;top:${y0}px;background:${COLORS[i % COLORS.length]};width:${6 + Math.random() * 5}px;height:${9 + Math.random() * 7}px;border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`;
    box.append(p);
    const ang = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 220, dx = Math.cos(ang) * sp, up = -Math.abs(Math.sin(ang) * sp) - 80, fall = H * 0.55 + Math.random() * H * 0.2, rot = (Math.random() - 0.5) * 1080;
    an.push(p.animate([
      { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 },
      { transform: `translate3d(${dx * 0.8}px,${up}px,0) rotate(${rot * 0.4}deg)`, opacity: 1, offset: 0.3 },
      { transform: `translate3d(${dx}px,${fall}px,0) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.35,1)', fill: 'forwards' }));
  }
  Promise.all(an.map(a => a.finished)).catch(() => {}).then(() => box.remove());
}

// Big numbers count up the first time they appear (stats, rings, the journal streak): 0 → value in
// half a second, easing out. A number already on screen that changes just changes.
const seenNum = new WeakSet();
export function countUp(root) {
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const el of root.querySelectorAll('.stats4 b.num, .jh-n b.num, .ib-n b.num')) {
    if (seenNum.has(el)) continue; seenNum.add(el);
    const txt = el.textContent, m = txt.match(/^(\D*)(\d[\d,]*)(\D*)$/); if (!m) continue;
    const goal = +m[2].replace(/,/g, ''); if (!(goal >= 3) || goal > 1e6) continue;
    const t0 = performance.now(), D = 520, comma = m[2].includes(',');
    const step = now => { if (!el.isConnected) return; const f = Math.min(1, (now - t0) / D), v = Math.round(goal * (1 - (1 - f) ** 3)); if (el.textContent !== txt && !el.dataset.cu) return; el.dataset.cu = 1; el.textContent = m[1] + (comma ? v.toLocaleString('en-IN') : v) + m[3]; if (f < 1) requestAnimationFrame(step); else { el.textContent = txt; delete el.dataset.cu; } };
    el.dataset.cu = 1; el.textContent = m[1] + '0' + m[3]; requestAnimationFrame(step);
  }
}

/* ---------- odometer numbers (9.63): roll smoothly between live changes ---------- */
const activeOdo = new WeakMap();
const prevOdo = new Map();
const fmtDur = m => { m = Math.max(0, Math.round(m)); const H = Math.floor(m / 60), M = m % 60; return H ? `${H}h ${String(M).padStart(2, '0')}m` : `${M}m`; };

function parseDurText(txt) {
  const s = String(txt || '').trim();
  if (!/\d/.test(s)) return null;
  const hMatch = /(\d+)\s*h/i.exec(s), mMatch = /(\d+)\s*m/i.exec(s);
  if (!hMatch && !mMatch) return null;
  return (hMatch ? +hMatch[1] * 60 : 0) + (mMatch ? +mMatch[1] : 0);
}

export function animateCount(el, from, to, opts = {}) {
  if (!el) return;
  const prevAnim = activeOdo.get(el);
  if (prevAnim?.raf) cancelAnimationFrame(prevAnim.raf);
  const { duration = 320, prefix = '', suffix = '', format = null, dec = 0, comma = false } = opts;
  const out = v => format ? format(v) : `${prefix}${dec ? v.toFixed(dec) : (comma ? Math.round(v).toLocaleString('en-IN') : Math.round(v))}${suffix}`;
  if (reduce() || !Number.isFinite(from) || !Number.isFinite(to) || from === to) {
    el.textContent = out(to);
    activeOdo.delete(el);
    return;
  }
  const t0 = performance.now(), state = { raf: 0, target: to, current: from };
  activeOdo.set(el, state);
  const step = now => {
    if (!el.isConnected) { activeOdo.delete(el); return; }
    const f = Math.min(1, (now - t0) / duration), eased = 1 - (1 - f) ** 3;
    const v = from + (to - from) * eased;
    state.current = v;
    el.textContent = f >= 1 ? out(to) : out(v);
    if (f < 1) state.raf = requestAnimationFrame(step);
    else activeOdo.delete(el);
  };
  el.textContent = out(from);
  state.raf = requestAnimationFrame(step);
}

export function syncOdometer(root) {
  if (!root) return;
  for (const el of root.querySelectorAll('[data-odo]')) {
    const key = el.dataset.odo; if (!key) continue;
    const raw = (el.textContent || '').trim();
    if (el.dataset.odoFmt === 'dur') {
      const val = parseDurText(raw);
      if (val == null) continue;
      if (!prevOdo.has(key)) { prevOdo.set(key, val); continue; }
      const was = prevOdo.get(key);
      if (was !== val) {
        const start = activeOdo.get(el)?.current ?? was;
        prevOdo.set(key, val);
        animateCount(el, start, val, { duration: 320, format: fmtDur });
      }
      continue;
    }
    const m = /^(\D*?)(-?\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(raw);
    if (!m) { prevOdo.delete(key); continue; }
    const to = parseFloat(m[2].replace(/,/g, ''));
    if (!Number.isFinite(to)) continue;
    if (!prevOdo.has(key)) { prevOdo.set(key, to); continue; }
    const was = prevOdo.get(key);
    if (was !== to) {
      const start = activeOdo.get(el)?.current ?? was;
      prevOdo.set(key, to);
      const dec = (m[2].split('.')[1] || '').length;
      animateCount(el, start, to, { duration: 320, prefix: m[1], suffix: m[3], dec, comma: m[2].includes(',') });
    }
  }
}

/* ---------- sticky glass header (9.63) ---------- */
let stickyBound = false, stickyRaf = 0, stickyScrolled = false;
export function syncStickyTop() {
  const scrolled = window.scrollY > 24;
  stickyScrolled = scrolled;
  for (const el of document.querySelectorAll('#view .top, #view .topbar')) {
    el.classList.toggle('scrolled', scrolled);
  }
}
export function bindStickyTop() {
  if (stickyBound) return;
  stickyBound = true;
  const appEl = document.getElementById('app');
  if (appEl && 'IntersectionObserver' in window && !document.getElementById('sticky-sentinel')) {
    const sentinel = document.createElement('i');
    sentinel.id = 'sticky-sentinel';
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none;opacity:0;';
    appEl.style.position ||= 'relative';
    appEl.prepend(sentinel);
    const io = new IntersectionObserver(entries => {
      const e = entries[0];
      if (!e) return;
      stickyScrolled = !e.isIntersecting && window.scrollY > 20;
      syncStickyTop();
    }, { threshold: 0 });
    io.observe(sentinel);
  }
  window.addEventListener('scroll', () => {
    stickyScrolled = window.scrollY > 24;
    if (stickyRaf) return;
    stickyRaf = requestAnimationFrame(() => { stickyRaf = 0; syncStickyTop(); });
  }, { passive: true });
  syncStickyTop();
}

