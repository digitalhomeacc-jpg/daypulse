// DayPulse: boot, tabs, deep links, the 1-second ticker, and event routing.
import './clean.js';
import './recap.js';
import { paintBar } from './player.js';
import { S, save, today, vault, dur, markSeen, screenSeen, running, ended, undoBegin, undoEnd, undoStack, undoLast } from './core.js';
import { serverExtras } from './coach.js';
import { topMoves } from './views/now.js';
import { hideBar } from './views/tag.js';
import { morph, ICON, toast, haptic, refreshSheet, closeSheet, sheetOpen, toastLog } from './ui.js';
import './views/undo.js';
import './views/duty.js';
import './views/life.js';
import { ACT, INPUT, CHANGE, app } from './act.js';
import * as sync from './sync.js';
import { ingestLocal, pgLive } from './pg27.js';
import { applyQuick, applyHealthPayload } from './quick.js';
import * as todayV from './views/today.js';
import * as mapV from './views/map.js';
import * as healthV from './views/health.js';
import * as controlV from './views/control.js';
import * as insightsV from './views/insights.js';
import './views/day.js';
import { autoStart } from './tasks.js';
import './views/plan.js';
import './menu.js';
import './focus.js';
import './templates.js';
import './views/blocks.js';
import './views/flow.js';
import * as extra from './views/extra.js';
import './views/body.js';
import './views/build.js';
import './views/deep.js';
import './views/self.js';
import './views/journal.js';
import * as flows from './views/flows.js';
import * as settings from './views/settings.js';
import { openReview } from './views/review.js';
import { openSetup } from './views/setup.js';
import { autoTag, reviewBuilt } from './guess.js';
import { APP_VERSION } from './version.js';
import * as motion from './motion.js';
import * as nav from './nav.js';

const TABS = [['today', 'Today', ICON.today], ['map', 'Map', ICON.map], ['health', 'Health', ICON.health], ['control', 'Control', ICON.control], ['insights', 'Insights', ICON.insights]];
const VIEWS = { today: todayV.render, map: mapV.render, health: healthV.render, control: controlV.render, insights: insightsV.render };
const view = document.getElementById('view'), tabsEl = document.getElementById('tabs');
if (!VIEWS[S.ui.tab]) S.ui.tab = 'today';
nav.setRoots(VIEWS);
extra.applyAccent();

tabsEl.innerHTML = TABS.map(([id, label, ic]) => `<button type="button" data-tab="${id}" aria-label="${label}">${ic}<span>${label}</span></button>`).join('');
function paintTabs() { for (const b of tabsEl.children) { if (b.dataset.tab === S.ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }

let raf = 0;
function render() {
  raf = 0;
  const cur = nav.current(), pm = nav.peekMotion(), old = pm ? motion.ghost() : null, oldY = scrollY;
  try { morph(view, cur ? nav.frame(cur) : nav.rootFrame(S.ui.tab, VIEWS[S.ui.tab]())); }
  catch (e) { console.error(e); view.innerHTML = `<div class="screen">${cur ? '<header class="navbar"><button class="nb-back" data-act="nav-back">‹ Back</button></header>' : ''}<div class="card alert"><b>Something broke on this screen.</b><p class="hint">${String(e.message)}</p></div></div>`; }
  // A pushed screen slides in from the right; going back slides the page underneath in from the left.
  const m = nav.takeMotion();
  const y = nav.takeScroll(); if (y != null) window.scrollTo(0, y);
  if (m && old) motion.page(m, old, oldY);
  paintTabs(); refreshSheet(); tick(); paintBar();
  extra.badge(); extra.checkAch(); motion.countUp(view);
}
app.render = () => { if (!raf) raf = requestAnimationFrame(render); };
const scrolls = {};
app.go = tab => {
  if (!VIEWS[tab]) return;
  // The current tab again: back to its first page, then to the top.
  if (tab === S.ui.tab) { if (!nav.popToRoot()) window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  scrolls[S.ui.tab] = window.scrollY; S.ui.tab = tab; save({ quiet: true });
  cancelAnimationFrame(raf); render(); window.scrollTo(0, scrolls[tab] || 0); motion.tab(view.firstElementChild);
};
tabsEl.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { haptic(); app.go(b.dataset.tab); } });

/* ---------- event routing ---------- */
// Every tap that changes something can be undone. Its toast gets an Undo button; a change made
// without a toast (outside a sheet) gets one of its own. Ticks that a second tap reverses don't.
// What the tap was about, in a few words: its label, else its title line, else its first line of text.
const labelOf = el => (el.getAttribute('aria-label') || el.querySelector('.t, b')?.innerText || (el.innerText || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 2).join(' ') || el.dataset.act || '').replace(/\s+/g, ' ').trim().slice(0, 48);
const SELF = /^(tk-tick|floor|sub|rep|fd-tick|sp-tick|sh-have|sh-pick|edge-done|pin-done|built-all|why-reveal|pc-tog|nav-back|go|s-rep)$/;
export function undoNow() {
  const l = undoLast(); app.render(); if (sheetOpen()) refreshSheet(); haptic();
  toast(l ? `Undone: ${l}` : l === false ? 'That had already changed since: nothing undone.' : 'Nothing to undo.');
}
function withUndo(act, el, fn) {
  const seq = toastLog.n, ctx = undoBegin(labelOf(el) || act);
  try { fn(); } finally {
    setTimeout(() => {
      undoEnd();
      const u = undoStack[undoStack.length - 1]; if (!u || u.ctx !== ctx) return;
      const offer = () => undoStack[undoStack.length - 1] === u ? undoNow() : toast('Something else changed since: Settings → Undo history.');
      if (toastLog.n !== seq) { if (!toastLog.btn) toast(toastLog.msg, offer, 4500); }
      else if (!sheetOpen() && !SELF.test(act)) toast(`Saved · ${u.label}`, offer, 4500);
    }, 0);
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); withUndo(el.dataset.act, el, () => fn(el, e));
  // A tick lands with a little spring.
  if (/^(tk-tick|floor|sub|rep|edge-done|pin-done|fd-tick|built-all)$/.test(el.dataset.act) || el.classList.contains('chip')) motion.pop(el);
});
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && INPUT[el.dataset.in]) INPUT[el.dataset.in](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && CHANGE[el.dataset.ch]) withUndo(el.dataset.ch, el, () => CHANGE[el.dataset.ch](el, e)); });
ACT['sheet-close'] = () => closeSheet();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
ACT.go = el => app.go(el.dataset.v);

/* ---------- live numbers: only the text of [data-since] changes each second ---------- */
const clockText = ms => { const s = Math.max(0, Math.floor(ms / 1000)), H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, X = s % 60; return `${H ? `${H}:` : ''}${String(M).padStart(H ? 2 : 1, '0')}:${String(X).padStart(2, '0')}`; };
function tick() {
  const now = Date.now();
  for (const el of document.querySelectorAll('[data-since]')) { const t = clockText(now - +el.dataset.since); if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-ago]')) { const m = (now - +el.dataset.ago) / 6e4, t = m < 1 ? 'just now' : m >= 2880 ? `${Math.floor(m / 1440)}d ago` : `${dur(m)} ago`; if (el.textContent !== t) el.textContent = t; }
}
let lastMinute = new Date().getMinutes(), lastDay = today();
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  tick();
  const m = new Date().getMinutes();
  if (m !== lastMinute) { lastMinute = m; if (today() !== lastDay) { lastDay = today(); if (markSeen() | builtBack()) save(); } autoGo(); app.render(); }
}, 1000);

// A task's time (or you getting up, for first-thing ones): its timer starts by itself and asks.
function autoGo() {
  try { const x = autoStart(); if (x) { save(); haptic(2); setTimeout(() => toast(`${x.t.name}: timer on. On it? Tap Yes or Not now.`, null, 5000), 400); } } catch (e) { console.warn(e); }
}
/* ---------- deep links: #today #map #sos #reset #debrief #shutdown #review #quick?kind=cigs&val=1 ---------- */
const HEALTH_KEYS = ['move', 'exercise', 'stand', 'steps', 'sleep', 'hrv', 'rhr', 'vo2', 'spo2', 'weight', 'workouts', 'ss', 'se'];
function route() {
  const q0 = new URLSearchParams(location.search);
  if (q0.has('health_sync') || q0.has('health')) { const p = Object.fromEntries(q0); toast(applyHealthPayload(p)); save(); history.replaceState(null, '', location.pathname); }
  const raw = decodeURIComponent(location.hash.slice(1)); if (!raw) return;
  const [name, qs] = raw.split('?'), q = new URLSearchParams(qs || '');
  history.replaceState(null, '', location.pathname);
  if (name === 'quick') {
    const kind = q.get('kind') || '';
    const msg = applyQuick({ kind, val: q.get('val'), note: q.get('note') || '', src: 'link' });
    save(); app.render(); haptic(); toast(msg || 'Logged');
    if (kind === 'reset') flows.openReset(); else if (kind === 'sos') flows.openSOS();
    return;
  }
  if (name === 'health' && HEALTH_KEYS.some(k => q.has(k))) { toast(applyHealthPayload(Object.fromEntries(q))); save(); app.go('health'); return; }
  if (VIEWS[name]) { closeSheet(); app.go(name); if (name === 'map' && q.get('view')) { S.ui.map = q.get('view'); app.render(); } return; }
  const open = { sos: flows.openSOS, shield: flows.openShield, reset: flows.openReset, debrief: flows.openDebrief, shutdown: flows.openShutdown, review: () => openReview(), setup: () => openSetup(), settings: settings.openSettings, shortcuts: settings.openStudio, sync: settings.openCloud };
  if (open[name]) open[name]();
}
window.addEventListener('hashchange', route);

/* ---------- privacy: the vault relocks whenever the app is put away ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (vault.open) { vault.open = false; }
    if (S.settings.lockApp && S.settings.pinHash) flows.lockApp();
    hideBar();
  } else { if (markSeen() | autoTag() | screenSeen()) save(); autoGo(); app.render(); }
});

/* ---------- sync events ---------- */
// PG27 took over: a DayPulse Study block still running ends where the PG27 session began.
function handoff() {
  const lv = pgLive(), r = running();
  if (!lv || r?.c !== 'study') return false;
  r.b = Math.max(r.a + 6e4, Math.min(lv.from, Date.now())); r.u = Date.now(); ended(r); return true;
}
document.addEventListener('dp:render', () => { if (handoff()) save(); app.render(); });
document.addEventListener('dp:sync', () => app.render());
document.addEventListener('dp:inbox', e => { const { n, msgs } = e.detail; if (n) { if (autoTag()) save(); haptic(); toast(msgs.length === 1 ? msgs[0] : `${n} Shortcut ${n === 1 ? 'event' : 'events'} merged`); } });

/* ---------- boot ---------- */
// What the server hands to widgets and nudges shows on the Home and Lock Screens: Stealth names
// always, whatever the in-app setting.
sync.setExtras(() => { const st = S.settings.stealth; S.settings.stealth = true; try { return serverExtras(topMoves(4)); } finally { S.settings.stealth = st; } });
// A built habit missed 3 times in a week goes back on the Floor, with a word about it.
function builtBack() { const back = reviewBuilt(); if (back.length) setTimeout(() => toast(`${back.map(f => f.name).join(', ')}: missed 3 times this week, so ${back.length === 1 ? "it's" : "they're"} back on the Floor.`, null, 6000), 900); return back.length; }
{ const seen = markSeen() | screenSeen(), tagged = autoTag(), back = builtBack(); if (seen || tagged || back) save({ quiet: !(tagged || back) }); }
if (S.settings.lockApp && S.settings.pinHash) flows.lockApp();
autoGo();
render();
route();
sync.startSync();
if (!sync.account()) ingestLocal().then(ok => ok && app.render());
window.__dp = { version: APP_VERSION.v };

// Updates install themselves: DayPulse checks each time it comes to the front, and a new version
// takes over at the first quiet moment (no sheet open, not typing), right where you were.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  let pending = false, lastCheck = 0;
  const quietNow = () => !sheetOpen() && !document.querySelector('input:focus, textarea:focus') && !document.querySelector('.tagbar.on');
  const apply = () => { if (!pending) return; if (document.visibilityState === 'visible' && !quietNow()) return; pending = false; try { sessionStorage.setItem('dp.updated', String(APP_VERSION.v)); } catch { /* ignore */ } location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController) return; pending = true; apply(); });
  setInterval(apply, 3000);
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60000) { lastCheck = Date.now(); reg?.update?.().catch(() => {}); } });
  }).catch(() => {});
}
try { const was = sessionStorage.getItem('dp.updated'); if (was) { sessionStorage.removeItem('dp.updated'); if (String(APP_VERSION.v) !== was) setTimeout(() => toast(`Updated to DayPulse ${APP_VERSION.v}`), 600); } } catch { /* ignore */ }
