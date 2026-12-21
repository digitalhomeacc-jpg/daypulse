// In-app screens, like an iPhone app: every tab keeps its own stack. A tile pushes a screen (slides in
// from the right), ‹ Back or a swipe from the left edge pops it, and tapping the current tab again
// goes back to its first page. Any screen can be pushed from anywhere, so screens link to each other.
import { S } from './core.js';
import { ACT, app } from './act.js';
import { ICON, haptic, sheetOpen, currentSheet, closeSheet, openSheet } from './ui.js';
import { swipe } from './motion.js';

export const SCREENS = {}; // the 24 routes (js/hubs.js): id → { title(p), render(p), action?(p) }
export const SECTIONS = {}; // what each hub can show, by its old screen id (views register these)
// Every retired screen id → its hub (and the section it opens), so widgets, notifications, Swift
// deep links (doctorme://dp#s/ready), saved back stacks and history never land nowhere.
// [hub, defaults] opens that hub; { tab, dd } opens a collapsible section on a tab's first page.
export const SCREEN_ALIAS = {
  pday: ['day', { sec: 'pday' }], blocks: ['day', { sec: 'blocks' }],
  plan: ['flow', { sec: 'plan' }],
  ptimer: ['task', { sec: 'ptimer' }],
  ready: ['sleep', { sec: 'ready' }], nights: ['sleep', { sec: 'nights' }], ideal: ['sleep', { sec: 'ideal' }],
  metric: ['metrics', { sec: 'metric' }],
  water: ['fuel', { sec: 'water' }], shop: ['fuel', { sec: 'shop' }],
  lift: ['gym', { sec: 'lift' }],
  hday: ['watch', { sec: 'hday' }], hwhen: ['watch', { sec: 'hwhen' }], htrig: ['watch', { sec: 'htrig' }], heff: ['watch', { sec: 'heff' }],
  hgaps: ['watch', { sec: 'hgaps' }], hprog: ['watch', { sec: 'hprog' }], hreduce: ['watch', { sec: 'hreduce' }], hcal: ['watch', { sec: 'hcal' }],
  logs: ['watch', { sec: 'logs' }], quitplan: ['watch', { sec: 'quitplan' }], quitinfo: ['watch', { sec: 'quitinfo' }], habit: ['watch', {}],
  rot: ['sa-duty', { sec: 'rot' }],
  ifs: ['rules', { sec: 'ifs' }], playbooks: ['rules', { sec: 'playbooks' }],
  self: ['insights', { sec: 'self' }], 'sa-day': ['insights', { sec: 'sa-day' }], 'sa-score': ['insights', { sec: 'sa-score' }],
  'sa-best': ['insights', { sec: 'sa-best' }], 'sa-why': ['insights', { sec: 'sa-why' }], 'sa-reason': ['insights', { sec: 'sa-reason' }],
  'sa-trend': ['insights', { sec: 'sa-trend' }], consistency: ['insights', { sec: 'consistency' }], hours: ['insights', { sec: 'hours' }],
  year: ['insights', { sec: 'year' }], pattern: ['insights', { sec: 'pattern' }], moment: ['insights', { sec: 'moment' }],
  calendar: ['insights', { sec: 'calendar' }], week: ['insights', { sec: 'week' }], ach: ['insights', { sec: 'ach' }], fscore: ['insights', { sec: 'fscore' }],
  danger: ['patterns', { sec: 'danger' }], triggers: ['patterns', { sec: 'triggers' }], hour: ['patterns', { sec: 'hour' }],
  trigger: ['patterns', { sec: 'trigger' }], factor: ['patterns', { sec: 'factor' }], fday: ['patterns', { sec: 'fday' }],
  jstats: ['journal', { sec: 'jstats' }], jtheme: ['journal', { sec: 'jtheme' }],
  'sa-q': ['jday', { sec: 'sa-q' }],
  people: ['life', { sec: 'people' }], home: ['life', { sec: 'home' }],
  floor: { tab: 'control', ui: { ctlSeg: 'build' }, dd: 'ctl:floor' }, reps: { tab: 'control', ui: { ctlSeg: 'build' }, dd: 'ctl:reps' },
  gb: { tab: 'control', ui: { ctlSeg: 'balance' }, dd: 'ctl:gb' }, money: { tab: 'control', ui: { ctlSeg: 'break' }, dd: 'ctl:money' },
};
// Where an id really goes: { id, p } for a route, { tab, dd } for a tab section, or { id } unchanged.
// The alias's section wins over a stale `sec` in p (a link built from another section's params).
export function resolve(id, p = {}) {
  let r = { id, p: { ...(p || {}) } };
  for (let i = 0; i < 3 && !SCREENS[r.id] && SCREEN_ALIAS[r.id]; i++) {
    const a = SCREEN_ALIAS[r.id];
    if (!Array.isArray(a)) return { ...a, p: r.p };
    const { sec, ...q } = r.p; r = { id: a[0], p: { ...q, ...a[1] } };
  }
  return r;
}
export const routeOk = id => !!(SCREENS[id] || SCREEN_ALIAS[id]);
export const TAB_TITLE = { today: 'Today', flow: 'Flow', control: 'Control', health: 'Body', map: 'Flow', insights: 'Body' };
export const TAB_ALIAS = { map: 'flow', insights: 'health' };
export const canonTab = t => TAB_ALIAS[t] || t;
const KEY = 'dp.nav';
let stacks = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } })();
// A back stack saved before 9.80 still holds old ids: each becomes its hub section, so no page drops out.
for (const k in stacks) if (Array.isArray(stacks[k])) stacks[k] = stacks[k].map(e => { const r = e && resolve(e.id, e.p); return r && !r.tab ? { id: r.id, p: r.p } : null; }).filter(Boolean);
const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(stacks)); } catch { /* private mode */ } };
export const stack = (tab = S.ui.tab) => { const k = canonTab(tab); return stacks[k] || (stacks[k] = []); };
export const current = (tab = S.ui.tab) => { const s = stack(canonTab(tab)).filter(x => SCREENS[x.id]); return s[s.length - 1] || null; };

// How the next render should arrive (push / pop), and where to scroll once it has.
let motion = '', scrollTo = null;
const saved = {};
const where = () => `${canonTab(S.ui.tab)}:${stack().length}`;
export const takeMotion = () => { const m = motion; motion = ''; return m; };
export const peekMotion = () => motion;
export const takeScroll = () => { const y = scrollTo; scrollTo = null; return y; };

// A screen opened from inside a sheet (Settings → Change history) comes up on top of everything:
// the sheet closes, and going back (‹ or a swipe) brings that same sheet back, as it was.
const under = new WeakMap(); // stack entry → the sheet it was opened from
function reopen(e) {
  const sh = e && under.get(e); if (!sh) return;
  setTimeout(() => { if (!sheetOpen()) openSheet(sh.render, sh.opts); }, 60);
}
// A { tab, dd } alias: that tab's first page, with the section open and in view.
let openDD = () => {};
export const setOpenDD = f => { openDD = f; };
function toSection(r) {
  const k = canonTab(r.tab); closeSheet(); if (stack(k).length) { stack(k).length = 0; persist(); }
  if (r.ui) Object.assign(S.ui, r.ui);
  openDD(r.dd); if (canonTab(S.ui.tab) !== k) app.go(k); else app.render();
  setTimeout(() => document.querySelector(`[data-dd-k="${r.dd}"]`)?.scrollIntoView({ block: 'start' }), 160); // after the tab change has drawn
}
export function push(id, p = {}) {
  const r = resolve(id, p); if (r.tab) return toSection(r);
  id = r.id; p = r.p;
  if (!SCREENS[id]) return;
  const cur = current(), sh = currentSheet();
  if (cur && cur.id === id && JSON.stringify(cur.p) === JSON.stringify(p)) { if (sh) closeSheet(); return; }
  saved[where()] = window.scrollY;
  const e = { id, p };
  if (sh) { under.set(e, sh); closeSheet(); }
  stack().push(e); persist();
  motion = 'push'; scrollTo = 0; haptic(); app.render();
}
// Swap the top screen for another (the next day, the next month) without a push.
export function replace(id, p = {}) {
  const r = resolve(id, p); if (r.tab) return toSection(r);
  id = r.id; p = r.p;
  if (!SCREENS[id]) return;
  const s = stack(); if (!s.length) return push(id, p);
  const e = { id, p }, was = s[s.length - 1]; if (under.has(was)) under.set(e, under.get(was));
  s[s.length - 1] = e; persist(); haptic(); app.render();
}
export function pop(n = 1) {
  const s = stack(); if (!s.length) return;
  const gone = s.splice(Math.max(0, s.length - n)); persist();
  motion = 'pop'; scrollTo = saved[where()] ?? 0; app.render();
  reopen(gone[0]);
}
export function popToRoot(tab = S.ui.tab) { const k = canonTab(tab); if (!stack(k).length) return false; stack(k).length = 0; persist(); motion = 'pop'; scrollTo = saved[`${k}:0`] ?? 0; app.render(); return true; }
// Open a screen on another tab (e.g. a Flow day from a Body screen).
export function goTo(tab, id, p) { app.go(canonTab(tab)); if (id) push(id, p); }

const keyOf = (id, p) => `scr-${id}-${JSON.stringify(p || {}).replace(/[^A-Za-z0-9]+/g, '')}`;
export function frame(cur) {
  const tab = canonTab(S.ui.tab);
  const sc = SCREENS[cur.id], s = stack(tab).filter(x => SCREENS[x.id]), parent = s.length > 1 ? s[s.length - 2] : null;
  const prev = parent ? SCREENS[parent.id].title(parent.p) : TAB_TITLE[tab];
  const back = prev.replace(/<[^>]+>|&[a-z#0-9]+;/g, 'x').length > 11 ? 'Back' : prev; // long titles read as "Back", like iOS
  const title = sc.title(cur.p);
  return `<div class="screen" data-key="${keyOf(cur.id, cur.p)}">
    <header class="navbar"><button class="nb-back" data-act="nav-back" aria-label="Back to ${prev}">${ICON.back}<span>${back}</span></button><b class="nb-title">${title}</b><span class="nb-act">${sc.action ? sc.action(cur.p) : ''}</span></header>
    <h1 class="lt">${title}</h1>${frame.warn()}
    ${sc.render(cur.p)}</div>`;
}
frame.warn = () => ''; // today.js: "Signed out / not syncing" (Shortcut taps can't arrive)
export const rootFrame = (tab, html) => `<div class="screen" data-key="root-${tab}">${html}</div>`;
// The page underneath the one on top (for the swipe back): its parent screen, or the tab's first page.
let roots = {};
export const setRoots = r => { roots = r; };
function frameAt(s, i) {
  const tab = canonTab(S.ui.tab);
  const cur = s[i], sc = SCREENS[cur.id], parent = i > 0 ? s[i - 1] : null;
  const prev = parent ? SCREENS[parent.id].title(parent.p) : TAB_TITLE[tab];
  const back = prev.replace(/<[^>]+>|&[a-z#0-9]+;/g, 'x').length > 11 ? 'Back' : prev, title = sc.title(cur.p);
  return `<div class="screen"><header class="navbar"><button class="nb-back">${ICON.back}<span>${back}</span></button><b class="nb-title">${title}</b><span class="nb-act">${sc.action ? sc.action(cur.p) : ''}</span></header><h1 class="lt">${title}</h1>${sc.render(cur.p)}</div>`;
}
function underHtml() {
  const tab = canonTab(S.ui.tab), s = stack(tab).filter(x => SCREENS[x.id]);
  try { return s.length >= 2 ? frameAt(s, s.length - 2) : rootFrame(tab, roots[tab]?.() || ''); } catch { return ''; }
}

ACT.s = el => push(el.dataset.s, el.dataset.p ? JSON.parse(el.dataset.p) : {});
ACT['s-rep'] = el => replace(el.dataset.s, el.dataset.p ? JSON.parse(el.dataset.p) : {});
ACT['nav-back'] = () => { haptic(); pop(); };

// The small title shows in the bar once the large one has scrolled away.
addEventListener('scroll', () => document.documentElement.classList.toggle('nb-s', scrollY > 46), { passive: true });

// Swipe from the left edge to go back: the page follows your finger and the real page underneath
// comes into view (drifting in from the left, brightening), like any iPhone app.
let sw = null;
addEventListener('touchstart', e => {
  if (!current() || sheetOpen() || e.touches.length !== 1) return;
  const t = e.touches[0]; if (t.clientX > 24) return;
  sw = { x: t.clientX, y: t.clientY, dx: 0, v: 0, at: performance.now(), m: null };
}, { passive: true });
addEventListener('touchmove', e => {
  if (!sw) return;
  const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y, now = performance.now();
  if (!sw.m) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > dx) { sw = null; return; }
    if (dx < 10) return;
    const tab = canonTab(S.ui.tab), n = stack(tab).filter(x => SCREENS[x.id]).length;
    // With Reduce Motion there's no moving page, but the swipe still goes back.
    sw.m = swipe(underHtml(), saved[`${tab}:${n - 1}`] ?? 0) || { move() {}, end(go, dx, after) { if (go) after(); } };
  }
  sw.v = (dx - sw.dx) / Math.max(1, now - sw.at); sw.dx = dx; sw.at = now;
  sw.m.move(dx);
}, { passive: true });
const end = () => {
  if (!sw) return; const x = sw; sw = null; if (!x.m) return;
  const go = x.dx > innerWidth * 0.35 || (x.v > 0.4 && x.dx > 24);
  x.m.end(go, x.dx, () => { haptic(); const s = stack(); let gone = []; if (s.length) { gone = s.splice(s.length - 1); persist(); } motion = ''; scrollTo = saved[where()] ?? 0; app.render(); reopen(gone[0]); });
};
addEventListener('touchend', end); addEventListener('touchcancel', end);
