// In-app screens, like an iPhone app: every tab keeps its own stack. A tile pushes a screen (slides in
// from the right), ‹ Back or a swipe from the left edge pops it, and tapping the current tab again
// goes back to its first page. Any screen can be pushed from anywhere, so screens link to each other.
import { S } from './core.js';
import { ACT, app } from './act.js';
import { ICON, haptic, sheetOpen } from './ui.js';

export const SCREENS = {}; // id → { title(p), render(p), action?(p) }
export const TAB_TITLE = { today: 'Today', map: 'Map', health: 'Health', control: 'Control', insights: 'Insights' };
const KEY = 'dp.nav';
let stacks = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(stacks)); } catch { /* private mode */ } };
export const stack = (tab = S.ui.tab) => stacks[tab] || (stacks[tab] = []);
export const current = (tab = S.ui.tab) => { const s = stack(tab).filter(x => SCREENS[x.id]); return s[s.length - 1] || null; };

// How the next render should arrive (push / pop), and where to scroll once it has.
let motion = '', scrollTo = null;
const saved = {};
const where = () => `${S.ui.tab}:${stack().length}`;
export const takeMotion = () => { const m = motion; motion = ''; return m; };
export const takeScroll = () => { const y = scrollTo; scrollTo = null; return y; };

export function push(id, p = {}) {
  if (!SCREENS[id]) return;
  const cur = current();
  if (cur && cur.id === id && JSON.stringify(cur.p) === JSON.stringify(p)) return;
  saved[where()] = window.scrollY;
  stack().push({ id, p }); persist();
  motion = 'push'; scrollTo = 0; haptic(); app.render();
}
// Swap the top screen for another (the next day, the next month) without a push.
export function replace(id, p = {}) {
  if (!SCREENS[id]) return;
  const s = stack(); if (!s.length) return push(id, p);
  s[s.length - 1] = { id, p }; persist(); haptic(); app.render();
}
export function pop(n = 1) {
  const s = stack(); if (!s.length) return;
  s.splice(Math.max(0, s.length - n)); persist();
  motion = 'pop'; scrollTo = saved[where()] ?? 0; app.render();
}
export function popToRoot(tab = S.ui.tab) { if (!stack(tab).length) return false; stack(tab).length = 0; persist(); motion = 'pop'; scrollTo = saved[`${tab}:0`] ?? 0; app.render(); return true; }
// Open a screen on another tab (e.g. a Map day from a Health screen).
export function goTo(tab, id, p) { app.go(tab); if (id) push(id, p); }

const keyOf = (id, p) => `scr-${id}-${JSON.stringify(p || {}).replace(/[^A-Za-z0-9]+/g, '')}`;
export function frame(cur) {
  const sc = SCREENS[cur.id], s = stack().filter(x => SCREENS[x.id]), parent = s.length > 1 ? s[s.length - 2] : null;
  const prev = parent ? SCREENS[parent.id].title(parent.p) : TAB_TITLE[S.ui.tab];
  const back = prev.replace(/<[^>]+>|&[a-z#0-9]+;/g, 'x').length > 11 ? 'Back' : prev; // long titles read as "Back", like iOS
  const title = sc.title(cur.p);
  return `<div class="screen" data-key="${keyOf(cur.id, cur.p)}">
    <header class="navbar"><button class="nb-back" data-act="nav-back" aria-label="Back to ${prev}">${ICON.back}<span>${back}</span></button><b class="nb-title">${title}</b><span class="nb-act">${sc.action ? sc.action(cur.p) : ''}</span></header>
    <h1 class="lt">${title}</h1>
    ${sc.render(cur.p)}</div>`;
}
export const rootFrame = (tab, html) => `<div class="screen" data-key="root-${tab}">${html}</div>`;

ACT.s = el => push(el.dataset.s, el.dataset.p ? JSON.parse(el.dataset.p) : {});
ACT['s-rep'] = el => replace(el.dataset.s, el.dataset.p ? JSON.parse(el.dataset.p) : {});
ACT['nav-back'] = () => { haptic(); pop(); };

// The small title shows in the bar once the large one has scrolled away.
addEventListener('scroll', () => document.documentElement.classList.toggle('nb-s', scrollY > 46), { passive: true });

// Swipe from the left edge to go back, following the finger.
let sx = 0, sy = 0, dx = 0, on = false, el = null;
addEventListener('touchstart', e => {
  if (!current() || sheetOpen() || e.touches.length !== 1) return;
  const t = e.touches[0]; if (t.clientX > 24) return;
  on = true; sx = t.clientX; sy = t.clientY; dx = 0; el = document.querySelector('#view > .screen');
}, { passive: true });
addEventListener('touchmove', e => {
  if (!on || !el) return;
  const t = e.touches[0]; dx = t.clientX - sx;
  if (dx < 12 && Math.abs(t.clientY - sy) > 14) { on = false; el.style.transform = ''; return; }
  if (dx > 0) { el.style.transition = 'none'; el.style.transform = `translate3d(${dx}px,0,0)`; }
}, { passive: true });
const end = () => {
  if (!on || !el) return; on = false;
  const target = el; target.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)';
  if (dx > 90) { target.style.transform = 'translate3d(100%,0,0)'; setTimeout(() => { target.style.cssText = ''; haptic(); motion = ''; pop(); motion = ''; }, 200); }
  else { target.style.transform = ''; setTimeout(() => { target.style.cssText = ''; }, 230); }
};
addEventListener('touchend', end); addEventListener('touchcancel', end);
