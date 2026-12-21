// DayPulse: boot, tabs, deep links, the 1-second ticker, and event routing.
import './clean.js';
import './recap.js';
import { sheetBack } from './ui.js';
import { checkTap } from './views/rules.js';
import { paintBar, startRoutine, startRun, playing, open as openPlayer } from './player.js';
import { windDown } from './views/life.js';
import { tasksOn, isDone as taskDone } from './tasks.js';
import { S, save, flushSave, today, vault, dur, markSeen, screenSeen, running, ended, undoBegin, undoEnd, undoStack, undoLast, changeSrc, linkUndo } from './core.js';
import { serverExtras } from './coach.js';
import { topMoves } from './views/now.js';
import { hideBar } from './views/tag.js';
import { morph, ICON, toast, haptic, refreshSheet, closeSheet, sheetOpen, toastLog, toastHooks } from './ui.js';
import './views/undo.js';
import { autoCarry } from './entity.js';
import './views/goodbad.js';
import './views/duty.js';
import './views/life.js';
import './views/polish.js';
import { ACT, INPUT, CHANGE, app, later } from './act.js';
import { SCREENS, goTo } from './nav.js';
import * as sync from './sync.js';
import { ingestLocal, ingestNewer, pgCache, pgLive } from './pg27.js';
import { applyQuick, applyHealthPayload } from './quick.js';
import * as todayV from './views/today.js';
import './views/map.js';
import * as healthV from './views/health.js';
import * as controlV from './views/control.js';
import './views/insights.js';
import './views/day.js';
import { autoStart, autoTicks, applyPgTicks, backfillRoutineSteps } from './tasks.js';
import { ckBlocks } from './checkin.js';
import './views/plan.js';
import './views/ideal.js';
import './views/playbooks.js';
import './menu.js';
import './focus.js';
import './templates.js';
import './views/blocks.js';
import * as flowV from './views/flow.js';
import { paintChrome, openQuickSheet } from './livepill.js';
import { bindSwipes } from './gestures.js';
bindSwipes(document);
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
import { mountCharts } from './charts.js';
import { openCmdK, closeCmdK, cmdkOpen, bindPullSpotlight } from './cmdk.js';

const TABS = [['today', 'Today', ICON.today], ['flow', 'Flow', ICON.map], ['control', 'Control', ICON.control], ['health', 'Body', ICON.health]];
const VIEWS = { today: todayV.render, flow: flowV.renderRoot, control: controlV.render, health: healthV.render };
const view = document.getElementById('view'), tabsEl = document.getElementById('tabs');
S.ui.tab = nav.canonTab(S.ui.tab);
if (!VIEWS[S.ui.tab]) S.ui.tab = 'today';
nav.setRoots(VIEWS);
extra.applyAccent();
motion.bindStickyTop();
bindPullSpotlight();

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
  paintTabs(); refreshSheet(); tick(); paintBar(); paintChrome();
  extra.badge(); extra.checkAch(); motion.countUp(view); motion.syncOdometer(view); motion.syncStickyTop();
  mountCharts(view);
}
app.render = () => { if (!raf) raf = requestAnimationFrame(render); };
try { window.matchMedia?.('(min-width: 760px)')?.addEventListener?.('change', () => app.render()); } catch { /* older Safari */ }
const scrolls = {};
app.go = tab => {
  tab = nav.canonTab(tab);
  if (!VIEWS[tab]) return;
  // The current tab again: back to its first page, then to the top.
  if (tab === S.ui.tab) { if (!nav.popToRoot()) window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  scrolls[S.ui.tab] = window.scrollY; S.ui.tab = tab; save({ quiet: true });
  cancelAnimationFrame(raf); render(); window.scrollTo(0, scrolls[tab] || 0); motion.syncStickyTop(); motion.tab(view.firstElementChild);
};
tabsEl.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { haptic(); app.go(b.dataset.tab); } });

/* ---------- event routing ---------- */
// Every tap that changes something can be undone. Its toast gets an Undo button; a change made
// without a toast (outside a sheet) gets one of its own. Ticks that a second tap reverses don't.
// What the tap was about, in a few words: its label, else its title line, else its first line of text.
const labelOf = el => (el.getAttribute('aria-label') || el.querySelector('.t, b')?.innerText || (el.innerText || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 2).join(' ') || el.dataset.act || '').replace(/\s*\(undo last\)/i, '').replace(/\s+/g, ' ').trim().slice(0, 48);
const SELF = /^(tk-tick|floor|sub|rep|fd-tick|sp-tick|sh-have|sh-pick|edge-done|pin-done|built-all|why-reveal|pc-tog|nav-back|go|s-rep)$/;
export function undoNow(e) {
  const l = undoLast(e); app.render(); if (sheetOpen()) refreshSheet(); haptic(1, 'undo');
  toast(l ? `Undone: ${l}` : l === false ? 'That had already changed since: nothing undone.' : 'Nothing to undo.', null, { label: '', ms: 2600 });
}
function withUndo(act, el, fn) {
  const seq = toastLog.n, ctx = undoBegin(labelOf(el) || act), n0 = S.events.length, b0 = S.blocks.length;
  try { fn(); } finally {
    setTimeout(() => {
      undoEnd();
      const u = ctx.e; if (!u) return;
      // A log that breaks today's rule (Rules for tomorrow) asks once, with an Undo for this tap.
      try { checkTap(n0, b0, () => undoNow(u)); } catch (err) { console.warn(err); }
      // Undo takes back exactly this tap, even if you've tapped other things since.
      const offer = () => undoNow(u);
      if (toastLog.n !== seq) { if (!toastLog.btn) toast(toastLog.msg, offer, 4500); else toastLog.entry = u; }
      else if (!sheetOpen() && !SELF.test(act)) toast(`Saved · ${u.label}`, offer, 4500);
    }, 0);
  }
}
// A toast's own Undo (an action's): recorded as the undo of that action's change.
toastHooks.run = (fn, e) => {
  if (!e) return fn();
  const c = undoBegin(`Undid: ${e.label}`, 'undo');
  try { fn(); } finally { undoEnd(); }
  if (c.e) linkUndo(e, c.e);
};
later.wrap = (label, fn) => withUndo('later', { getAttribute: () => label || null, querySelector: () => null, innerText: label || '', dataset: {} }, fn);
// Only the circle ticks: a tap anywhere else on a to-do, PG27 lecture, Floor item, habit rep or
// checklist step never marks it done. It opens the item instead (its menu), or says where to tap.
const TICKS = /^(tk-tick|floor|rep|tm-sub|fo-sub|sh-have|rt-step)$/;
let tickHint = 0;
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (TICKS.test(el.dataset.act) && el.querySelector(':scope > .chk') && !e.target.closest('.chk')) {
    e.preventDefault();
    const m = el.closest('[data-menu]');
    if (m && ACT['tm-open']) ACT['tm-open']({ dataset: { k: m.dataset.menu, d: m.dataset.d || '' } });
    else if (Date.now() - tickHint > 8000) { tickHint = Date.now(); toast('Tap the circle to tick it'); }
    return;
  }
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); withUndo(el.dataset.act, el, () => fn(el, e));
  // A tick lands with a little spring.
  if (/^(tk-tick|floor|sub|rep|edge-done|pin-done|fd-tick|built-all)$/.test(el.dataset.act) || el.classList.contains('chip')) motion.pop(el);
});
// Date and time pickers. On the iPhone a date or time wheel sends a change at every turn; taking
// each one in redraws the sheet under the open picker, which then lets go of it, so the next turn
// goes nowhere ("sometimes the date doesn't take"). A picker's value is taken in once: when it
// closes, or at once when it isn't open (a value set without the picker).
const PICK = 'input[type="date"],input[type="time"],input[type="datetime-local"],input[type="month"]';
const isPick = el => !!el?.matches?.(PICK);
// The value each open picker started with (kept off the element: a redraw resets its attributes).
const TOOK = new WeakMap();
function takePick(el, e) {
  if (!el.isConnected || TOOK.get(el) === el.value) return; TOOK.set(el, el.value);
  if (el.dataset.ch && CHANGE[el.dataset.ch]) withUndo(el.dataset.ch, el, () => CHANGE[el.dataset.ch](el, e));
  else if (el.dataset.in && INPUT[el.dataset.in]) INPUT[el.dataset.in](el, e);
}
document.addEventListener('focusin', e => { if (isPick(e.target)) TOOK.set(e.target, e.target.value); });
document.addEventListener('focusout', e => { if (isPick(e.target) && TOOK.has(e.target)) takePick(e.target, e); });
document.addEventListener('input', e => { if (isPick(e.target)) return; const el = e.target.closest('[data-in]'); if (el && INPUT[el.dataset.in]) INPUT[el.dataset.in](el, e); });
document.addEventListener('change', e => {
  if (isPick(e.target)) { if (document.activeElement !== e.target) takePick(e.target, e); return; }
  const el = e.target.closest('[data-ch]'); if (el && CHANGE[el.dataset.ch]) withUndo(el.dataset.ch, el, () => CHANGE[el.dataset.ch](el, e));
});
ACT['sheet-close'] = () => closeSheet();
ACT['sheet-back'] = () => sheetBack();
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (cmdkOpen()) closeCmdK(); else openCmdK();
    return;
  }
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const t = e.target;
    if (!t?.matches?.('input,textarea,select,[contenteditable="true"]') && !t?.isContentEditable && !sheetOpen() && !cmdkOpen() && !document.documentElement.classList.contains('ck-on') && !document.documentElement.classList.contains('rt-on')) {
      e.preventDefault();
      openCmdK();
      return;
    }
  }
  if (e.key === 'Escape') {
    if (cmdkOpen()) { closeCmdK(); return; }
    if (sheetOpen()) closeSheet();
  }
});
ACT.go = el => app.go(el.dataset.v);

/* ---------- live numbers: only the text of [data-since] changes each second ---------- */
const clockText = ms => { const s = Math.max(0, Math.floor(ms / 1000)), H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, X = s % 60; return `${H ? `${H}:` : ''}${String(M).padStart(H ? 2 : 1, '0')}:${String(X).padStart(2, '0')}`; };
function tick() {
  const now = Date.now();
  for (const el of document.querySelectorAll('[data-since]')) { const t = clockText(now - +el.dataset.since); if (el.textContent !== t) el.textContent = t; }
  // A clean clock: "14h 22m clean" since the last log. A pace countdown: "in 42m", then its done word.
  for (const el of document.querySelectorAll('[data-clean]')) { const m = Math.floor((now - +el.dataset.clean) / 6e4), t = m < 1 ? 'just now' : m < 60 ? `${m}m clean` : m < 2880 ? `${Math.floor(m / 60)}h ${m % 60}m clean` : `${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h clean`; if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-until]')) { const m = Math.ceil((+el.dataset.until - now) / 6e4), t = m > 0 ? `in ${dur(m)}` : el.dataset.done || 'now'; if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-ago]')) { const m = (now - +el.dataset.ago) / 6e4, t = m < 1 ? 'just now' : m >= 2880 ? `${Math.floor(m / 1440)}d ago` : `${dur(m)} ago`; if (el.textContent !== t) el.textContent = t; }
}
let lastMinute = new Date().getMinutes(), lastDay = today();
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  tick();
  const m = new Date().getMinutes();
  if (m !== lastMinute) { lastMinute = m; if (today() !== lastDay) { lastDay = today(); if (markSeen() | builtBack() | autoCarry()) save(); } autoGo(); app.render(); }
}, 1000);

// A task's time (or you getting up, for first-thing ones): its timer starts by itself and asks.
function autoGo() {
  // Check-in answers from before 9.49 (Idle / Drift minutes) become blocks on Flow, once.
  try { const n = ckBlocks(); if (n) { changeSrc(`Check-in answers onto Flow (${n})`, 'auto'); save(); } } catch (e) { console.warn(e); }
  // A goal that ticks itself (8k steps, 3 L water, Study 3h…) gets its tick time the moment it's reached.
  try { const L = autoTicks(); if (L.length) { changeSrc(`Ticked itself: ${L.map(t => t.name).join(' · ')}`, 'auto'); save(); haptic(2); toast(`✓ ${L.map(t => t.name).join(' · ')} · ticked itself`); } } catch (e) { console.warn(e); }
  try { const x = autoStart(); if (x) { changeSrc(`Timer started by itself: ${x.t.name}`, 'auto'); save(); haptic(2); setTimeout(() => toast(`${x.t.name} is playing. On it? Tap Yes or Not now.`, null, 5000), 400); } } catch (e) { console.warn(e); }
}
/* ---------- deep links: #today #map #sos #reset #debrief #shutdown #review #quick?kind=cigs&val=1 ---------- */
const HEALTH_KEYS = ['move', 'exercise', 'stand', 'steps', 'sleep', 'hrv', 'rhr', 'vo2', 'spo2', 'weight', 'workouts', 'ss', 'se', 'kcal', 'protein', 'carbs', 'fat', 'water'];
// #play?r=morning|wind (Siri): the routine playing already, else the morning routine or the
// wind-down if it's on today's list and open, else today's next things back to back.
function playFrom(r) {
  if (playing()) { openPlayer(); return; }
  const d = today(), open = tasksOn(d).filter(t => t.kind === 'repeat' && !taskDone(d, t.key) && (t.it.steps?.length || t.it.items?.length));
  let t = null;
  if (r === 'wind') { const w = windDown(); t = w && open.find(x => x.it.id === w.id); if (!t) { toast(w ? 'The wind-down is done for today' : 'No wind-down yet: Insights → Room, laundry & nights'); return; } }
  else if (r === 'morning') t = open.find(x => x.wake) || open.find(x => /morning|wake|am\b/i.test(x.name)) || open.find(x => x.at && x.at < '12:00' && !x.it.wd) || null;
  if (t) startRoutine(t.key); else startRun();
}
function route() {
  const q0 = new URLSearchParams(location.search);
  // The query is Health data; the hash (read after) still says where to go.
  if (q0.has('health_sync') || q0.has('health')) { const p = Object.fromEntries(q0); const hm = applyHealthPayload(p); changeSrc(hm || 'Health data', 'health'); toast(hm); save(); history.replaceState(null, '', location.pathname + location.hash); }
  // Split before decoding, so an encoded value can't break it; a stray % never throws.
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } }, h0 = location.hash.slice(1); if (!h0) return;
  const raw = h0.includes('?') ? h0 : dec(h0), i = raw.indexOf('?');
  const name = dec(i < 0 ? raw : raw.slice(0, i)), q = new URLSearchParams(i < 0 ? '' : raw.slice(i + 1));
  history.replaceState(null, '', location.pathname);
  if (name === 'quick') {
    const kind = q.get('kind') || '';
    const msg = applyQuick({ kind, val: q.get('val'), note: q.get('note') || '', src: 'link' }); changeSrc(msg || 'Logged from a link', 'link');
    save(); app.render(); haptic(); toast(msg || 'Logged');
    if (kind === 'reset') flows.openReset(); else if (kind === 'sos') flows.openSOS();
    return;
  }
  if (name === 'health' && HEALTH_KEYS.some(k => q.has(k))) { const hm = applyHealthPayload(Object.fromEntries(q)); changeSrc(hm || 'Health data', 'health'); toast(hm); save(); app.go('health'); return; }
  // The Routine widget: the routine playing, else Flow, where the routines sit with their steps.
  if (name === 'rt') { closeSheet(); if (playing()) { app.go('today'); setTimeout(openPlayer, 250); } else { S.ui.flowDay = null; app.go('flow'); } return; }
  if (name === 'flow') { closeSheet(); if (q.get('d')) goTo('flow', 'flow', Object.fromEntries(q)); else { S.ui.flowDay = null; app.go('flow'); } return; }
  if (name === 'play') { closeSheet(); app.go('today'); setTimeout(() => playFrom(q.get('r') || ''), 350); return; }
  const canon = nav.canonTab(name);
  if (VIEWS[canon]) {
    closeSheet();
    if (name === 'map' && q.get('view') === 'day') { goTo('flow', 'map24', {}); return; }
    app.go(canon); return;
  }
  // Any in-app screen, from a widget: doctorme://dp#s/gym, #s/fuel, #s/habit?id=cigs.
  if (name.startsWith('s/')) {
    const id = name.slice(2);
    if (id === 'flow' && !q.has('d')) { closeSheet(); S.ui.flowDay = null; app.go('flow'); return; }
    if (SCREENS[id]) { closeSheet(); goTo(nav.canonTab(S.ui.tab) || 'today', id, Object.fromEntries(q)); }
    return;
  }
  const open = { cmdk: openCmdK, quick: openQuickSheet, sos: flows.openSOS, shield: flows.openShield, reset: flows.openReset, debrief: flows.openDebrief, shutdown: flows.openShutdown, review: () => openReview(), setup: () => openSetup(), settings: settings.openSettings, shortcuts: settings.openStudio, sync: settings.openCloud };
  if (open[name]) open[name]();
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => flushSave());

/* ---------- privacy: the vault relocks whenever the app is put away ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flushSave();
    if (vault.open) { vault.open = false; }
    if (S.settings.lockApp && S.settings.pinHash) flows.lockApp();
    hideBar();
  } else { if (markSeen() | autoTag() | screenSeen() | autoCarry()) save(); autoGo(); app.render(); }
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
try { backfillRoutineSteps(); } catch { /* ignore */ }
{ const seen = markSeen() | screenSeen() | autoCarry(), tagged = autoTag(), back = builtBack(); if (seen || tagged || back) save({ quiet: !(tagged || back) }); }
if (S.settings.lockApp && S.settings.pinHash) flows.lockApp();
autoGo();
render();
route();
// Started: the start screen fades out over the first page, and the repair flag clears.
window.__dpBooted = true;
try { sessionStorage.removeItem('dp.repair'); } catch { /* ignore */ }
if (/[?&]r=\d/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
{ const sp = document.getElementById('splash'); if (sp) { view.classList.add('boot'); requestAnimationFrame(() => requestAnimationFrame(() => sp.classList.add('out'))); setTimeout(() => { sp.remove(); view.classList.remove('boot'); }, 700); } }
sync.startSync();
if (!sync.account()) ingestLocal().then(ok => ok && app.render());
// PG27's plan, the moment it changes there: back in DayPulse (the app's switch, the page shown
// again) or PG27 saving in another tab.
{
  let busy = false;
  const pgFresh = () => { if (busy) return; busy = true; ingestNewer().then(ok => { if (ok) { try { applyPgTicks(pgCache()?.today?.dpTicks); } catch (e) { console.warn(e); } app.render(); } }).catch(e => console.warn(e)).finally(() => { busy = false; }); };
  window.addEventListener('storage', e => { if (e.key === 'pg27.v1') pgFresh(); });
  for (const ev of ['dm-shown', 'dm-foreground', 'focus', 'pageshow']) window.addEventListener(ev, pgFresh);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pgFresh(); });
}
window.__dp = { version: APP_VERSION.v };

// Updates: a new version downloads in the background and waits (sw.js), so the app never runs half
// old, half new. It takes over when you tap Update (the pill at the top, or Settings), or by itself
// while DayPulse is in the background, and you come back to the new version where you were.
const upd = { reg: null, waiting: null, checking: false };
const quietNow = () => !sheetOpen() && !document.querySelector('input:focus, textarea:focus') && !document.querySelector('.tagbar.on');
function updPill() {
  let el = document.getElementById('upd');
  if (!upd.waiting) { el?.remove(); return; }
  if (el) return;
  el = document.createElement('button'); el.id = 'upd'; el.type = 'button'; el.className = 'upd-pill';
  el.innerHTML = '<span>New version ready</span><b>Update</b>';
  el.onclick = () => applyUpdate(); document.body.append(el);
}
export function applyUpdate() {
  if (!upd.waiting) return false;
  try { sessionStorage.setItem('dp.updated', String(APP_VERSION.v)); } catch { /* ignore */ }
  document.getElementById('upd')?.classList.add('busy');
  upd.waiting.postMessage('skip'); setTimeout(() => location.reload(), 2500); // in case controllerchange never comes
  return true;
}
// Settings → Check for updates: { state: 'ready' | 'none' | 'off' }
export async function checkUpdate() {
  if (!upd.reg) return 'off';
  if (upd.waiting) return 'ready';
  try { await upd.reg.update(); } catch { return 'off'; }
  await new Promise(r => setTimeout(r, 1500));
  const w = upd.reg.waiting || upd.reg.installing; if (w) { await waitInstalled(w); }
  return upd.waiting ? 'ready' : 'none';
}
const waitInstalled = w => new Promise(r => { if (w.state !== 'installing') return r(); const t = setTimeout(r, 15000); w.addEventListener('statechange', () => { if (w.state !== 'installing') { clearTimeout(t); r(); } }); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  let lastCheck = 0, reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloading) return; reloading = true; location.reload(); });
  const found = reg => { const w = reg.waiting; if (w && navigator.serviceWorker.controller) { upd.waiting = w; updPill(); } };
  navigator.serviceWorker.register('sw.js').then(reg => {
    upd.reg = reg; found(reg);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') found(reg); }); });
    let hidAt = 0;
    document.addEventListener('visibilitychange', () => {
      // In the background with an update waiting: take it now, so the next look is the new version.
      // Not in DoctorMe: there a page is "hidden" behind the other app or while widget taps come in,
      // and a reload then loses them. It updates as you come back after a while instead.
      const inApp = !!window.DoctorMe;
      if (document.visibilityState === 'hidden') { hidAt = Date.now(); if (upd.waiting && !inApp) { applyUpdate(); return; } }
      if (inApp && document.visibilityState === 'visible' && upd.waiting && hidAt && Date.now() - hidAt > 10 * 60000 && !nav.current()) { applyUpdate(); return; }
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60000) { lastCheck = Date.now(); reg.update?.().catch(() => {}); }
    });
  }).catch(() => {});
  // A quiet minute with an update waiting (nothing open, not typing) also applies it.
  let quietFor = 0; setInterval(() => { if (!upd.waiting) return; quietFor = quietNow() ? quietFor + 5 : 0; if (quietFor >= 60 && !nav.current()) applyUpdate(); }, 5000);
}
try { const was = sessionStorage.getItem('dp.updated'); if (was) { sessionStorage.removeItem('dp.updated'); if (String(APP_VERSION.v) !== was) setTimeout(() => toast(`Updated to DayPulse ${APP_VERSION.v}`), 600); } } catch { /* ignore */ }
import './native.js';
