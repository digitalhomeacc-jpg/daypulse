// Settings: Cloud & PG27, Shortcuts Studio, Privacy & PIN, Customize, Goals, Data.
import { S, h, DEFAULT_NORTH_STAR, dur, touch, uid, active, habit, showName, replaceState, mergeState, save, today, addDays, hm, pricesOf, screenModel, plural, minOfDay, moment } from '../core.js';
import { accentRow } from './insights.js';
import { testRuns, ghosts } from '../clean.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, copy, ICON, seg } from '../ui.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import { push, SCREENS } from '../nav.js';
import { ideal, lightsOutFor, wakeFor } from '../ideal.js';
import * as sync from '../sync.js';
import { pgCache, mutedPg } from '../pg27.js';
import { openEditor, LISTS } from './editor.js';
import { openPin } from './flows.js';
import { APP_VERSION } from '../version.js';
import { widgetsSec, dmWidgetsSec, nudgeSec, menuCode, silentCode, get } from './widgets.js';
import { openSetup, setupProgress } from './setup.js';
import { tile } from '../install.js';
import { calib, baselineOf } from '../coach.js';
import { listPlaylists, playStudy, pauseStudy, musicSet } from '../music.js';
import * as audio from '../audio.js';
import { group, row, note, card } from './kit.js';
import { FACTORS, metricOf, splitBy, showVal, strength } from '../analysis.js';
import { addTask } from '../tasks.js';
import { wxSet, wxOn, wxFetch, wxNow, wxIcon, walkWindow, lowLight, wxCity, wxHere, wxStamp } from '../weather.js';
const back = fn => `<button class="navback" data-act="${fn}">${ICON.back}<span>Settings</span></button>`;
// Inside the iPhone app (DoctorMe): its own Settings screen (Places, alarms, Controls). Not in Safari.
const dmApp = () => window.webkit?.messageHandlers?.dm;
const appUrl = () => location.href.split('#')[0].split('?')[0];
const navRow = (act, ic, c, t, s = '') => `<button class="g-row g-nav" data-act="${act}">${tile(ic, c)}<span class="grow"><div class="g-t">${t}</div>${s ? `<div class="g-s">${s}</div>` : ''}</span><span class="g-chev">${ICON.chev}</span></button>`;

/* ---------- main ---------- */
export function openSettings() { openSheet(mainView); }
// Four sections that fold: Daily & Timers, Connected Data, Display & Controls, Backup & Updates.
const SECS = [['daily', '⏱', 'Daily & Timers'], ['data', '🔗', 'Connected Data'], ['display', '🎛', 'Display & Controls'], ['backup', '💾', 'Backup & Updates']];
const secOpen = k => (S.ui.setOpen ?? 'daily') === k;
const fold = (k, ic, title, sub, body) => `<details class="set-sec" data-key="set-${k}"${secOpen(k) ? ' open' : ''}><summary data-act="s-fold" data-v="${k}"><span class="set-ic">${ic}</span><span class="grow"><b>${title}</b><small>${sub}</small></span><span class="set-chev">${ICON.chev}</span></summary><div class="grouped">${body}</div></details>`;
const tg = (k, title, sub, on) => `<label class="g-row toggle"><input type="checkbox" data-ch="s-set" data-k="${k}" ${on ? 'checked' : ''}><span class="grow"><div class="g-t">${title}</div><div class="g-s">${sub}</div></span></label>`;
function mainView() {
  const a = sync.account(), st = sync.status, p = setupProgress();
  const lo = ideal() ? lightsOutFor(today()) : null, wk = ideal() ? wakeFor(addDays(today(), 1)) : null;
  const idealSub = lo != null && wk != null ? `Lights out ${hm(lo % 1440)} · Wake ${hm(wk % 1440)}` : 'Set everyday lights out & wake time';
  const syncSub = a ? `${h(a.email)} · ${st.state === 'ok' ? 'synced' : st.state === 'error' ? h(st.error) : st.state}` : 'Not signed in';
  const nCl = testRuns().length + ghosts().length;
  const daily = [
    tg('autoStart', 'Start timers by themselves', 'Off by default. When on, a task\'s timer starts at its time and asks if you\'re on it.', S.settings.autoStart === true),
    tg('askTime', 'Ask how long it took', 'When you tick something without a timer', S.settings.askTime !== false),
    navRow('s-ideal', ICON.moon, '#5e5ce6', 'Sleep, wake alarms & Ideal Day', idealSub),
    navRow('s-goals', ICON.target, '#ff453a', 'Goals & Baseline', `Water ${S.settings.waterGoal} ml · protein ${S.settings.proteinGoal} g`),
    navRow('s-custom', ICON.sliders, '#8e8e93', 'Customize', 'Floor, habits, groups, foods'),
    navRow('gb', ICON.sparkle, '#30d158', 'Good and bad habits', 'Which timers build you, which are time sinks'),
  ].join('');
  const data = [
    a ? `<button class="g-row g-nav" data-act="s-cloud"><span class="g-av">${h((a.email || '?')[0].toUpperCase())}</span><span class="grow"><div class="g-t">PG27 account & sync</div><div class="g-s">${syncSub}</div></span><span class="g-chev">${ICON.chev}</span></button>` : navRow('s-cloud', ICON.cloud, '#0a84ff', 'Sign In with PG27', 'Sync, and bring in sleep, duty and study'),
    dmApp() ? navRow('s-dm', ICON.sliders, '#30b0c7', 'Apple Health, Watch & Places', 'Geofences, alarms, haptics, setup check') : navRow('s-setup', ICON.sparkle, '#30b0c7', p.complete ? 'Setup Assistant' : 'Finish Setting Up', p.complete ? 'Add Shortcuts again or check what\'s working' : `${p.done} of ${p.total} done`),
    dmApp() ? navRow('s-cal', ICON.cal, '#ff453a', 'Calendar & Reminders', 'Your calendar in Flow · to-dos both ways') : '',
    dmApp() ? navRow('s-siri', ICON.sparkle, '#bf5af2', 'Siri & AI', 'What you can say · on-device AI') : '',
    dmApp() ? navRow('s-music', ICON.wave, '#ff2d55', 'Music & sound', 'Study playlist · noise at lights out') : '',
    dmApp() ? navRow('s-wx', ICON.cloud, '#0a84ff', 'Weather & daylight', 'Walk window · sunset · low-daylight days') : '',
    navRow('s-studio', ICON.bolt, '#ff375f', 'Widgets & Shortcuts', 'Buttons, Back Tap, Action Button, nudges'),
  ].join('');
  const display = [
    `<div class="g-row acc-g"><span class="grow"><div class="g-t">Accent colour</div>${accentRow()}</span></div>`,
    textRow(),
    tg('sfx', 'UI sounds', 'A soft tick, a done chime and a timer bell. Your music keeps playing', S.settings.sfx !== false),
    tg('badge', 'Badge on the app icon', 'How many planned things are left today', S.settings.badge !== false),
    navRow('s-privacy', ICON.lock, '#5e5ce6', 'Privacy & PIN', `Stealth ${S.settings.stealth ? 'on' : 'off'} · PIN ${S.settings.pinHash ? 'set' : 'not set'}`),
    navRow('s-ns', ICON.target, '#e5b84b', 'Personal North Star', (S.settings.northStar ?? DEFAULT_NORTH_STAR).trim() ? 'Set · private on this phone' : 'Optional · quiet anchor'),
  ].join('');
  const backup = [
    navRow('upd-check', ICON.sparkle, '#0a84ff', 'Check for updates', `You have ${APP_VERSION.v}`),
    navRow('s-data', ICON.box, '#30d158', 'Export & import', 'JSON backup, health files'),
    navRow('s-cl', ICON.check || ICON.sparkle, '#30d158', 'Diagnostics · data check', nCl ? `${nCl} to look at: Shortcut tests, 1-minute timers` : 'Finds Shortcut tests and mis-tapped timers'),
    navRow('undo-open', ICON.sparkle, '#64d2ff', 'Change history', 'Every change, with Undo'),
    navRow('s-wn', ICON.sparkle, '#ff9f0a', `What's new in ${APP_VERSION.v}`, 'Everything added in this version'),
  ].join('');
  const subs = { daily: S.settings.autoStart === true ? 'Timers start by themselves' : 'Defaults, alarms, goals', data: a ? (st.state === 'ok' ? 'PG27 synced' : `PG27 · ${h(st.state)}`) : 'PG27, Health, Places', display: 'Text, sounds, privacy', backup: `Version ${APP_VERSION.v}` };
  const bodies = { daily, data, display, backup };
  return `<div class="shead"><h3>Settings</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
  ${SECS.map(([k, ic, t]) => fold(k, ic, t, subs[k], bodies[k])).join('')}
  <p class="g-foot">DayPulse ${APP_VERSION.v} · companion to PG 2027</p>`;
}
// One open at a time; the choice is remembered (the <details> toggles itself, this keeps re-renders in step).
ACT['s-fold'] = (el, e) => { e?.preventDefault?.(); const k = el.dataset.v; S.ui.setOpen = (S.ui.setOpen ?? 'daily') === k ? 'none' : k; haptic(); refreshSheet(); };
ACT['s-setup'] = () => openSetup();
ACT['s-music'] = () => import('./settings.js').then(m => openSheet(m.musicView));
ACT['s-wx'] = () => import('./settings.js').then(m => openSheet(m.wxView));
ACT['s-siri'] = () => import('./coachai.js').then(m => openSheet(m.siriView));
ACT['s-cl'] = () => import('../clean.js').then(m => m.openClean({ back: 'Settings' }));
ACT['s-wn'] = () => import('./insights.js').then(m => m.whatsNew(true, { back: 'Settings' }));
ACT['s-main'] = () => openSheet(mainView);
ACT['s-cloud'] = () => openCloud();
ACT['s-studio'] = () => openStudio();
ACT['s-dm'] = () => { try { dmApp()?.postMessage({ t: 'settings', d: {} }); } catch { /* not in the app */ } };
ACT['s-privacy'] = () => openSheet(privacyView);
ACT['s-custom'] = () => openSheet(customView);
ACT['s-goals'] = () => openSheet(goalsView);
ACT['s-ideal'] = () => { closeSheet(); push('ideal'); };
ACT['s-data'] = () => openSheet(dataView);

/* ---------- Cloud & PG27 ---------- */
let busy = false, form = { email: '', pw: '' };
export function openCloud() { form.email ||= sync.lastEmail(); openSheet(cloudView); }
function cloudView() {
  const a = sync.account(), st = sync.status, pc = pgCache();
  const pgDays = pc?.days ? Object.keys(pc.days).length : 0;
  return `<div class="shead">${back('s-main')}<h3>Cloud & PG27</h3></div>
  ${st.needSql ? `<div class="card alert"><b>One-time setup needed</b><p class="hint">Open Supabase → SQL Editor → paste <b>tools/daypulse_supabase.sql</b> from the DayPulse repo → Run. It adds DayPulse's tables next to PG27's without touching them.</p></div>` : ''}
  ${a ? `<div class="card"><div class="hstack"><span style="font-size:26px">✅</span><div class="grow"><b>${h(a.email)}</b><div class="small muted">${a.own ? 'Signed in to DayPulse' : 'Using PG27\'s sign-in from this browser'}</div></div></div>
      ${!a.own ? '<p class="hint">Sign in here once too, so DayPulse stays connected as a Home Screen app (iOS gives each Home Screen app its own storage).</p>' : ''}
      <div class="kv small"><span class="muted">Last sync</span><span class="num">${st.at ? st.at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—'}</span>
      <span class="muted">Shortcut inbox</span><span class="num">${st.inboxAt ? `checked ${st.inboxAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : '—'}</span>
      <span class="muted">PG27 days linked</span><span class="num">${pgDays || '—'}${pc?.src === 'local' ? ' (this browser)' : ''}</span></div>
      ${st.error ? `<p class="hint warn-t">${h(st.error)}</p>` : ''}${st.pg.error ? `<p class="hint warn-t">PG27: ${h(st.pg.error)}</p>` : ''}
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="s-sync">${ICON.sync} Sync now</button>${a.own ? '<button class="btn danger" data-act="s-signout">Sign out</button>' : ''}</div></div>` : ''}
  ${!a || !a.own ? `<div class="card"><h2>Sign in with your PG27 account</h2>
      <label class="field"><span>Email</span><input class="in" type="email" autocomplete="username" data-in="s-f" data-f="email" value="${h(form.email)}"></label>
      <label class="field"><span>Password</span><input class="in" type="password" autocomplete="current-password" data-in="s-f" data-f="pw"></label>
      <button class="btn primary block" data-act="s-signin" ${busy ? 'disabled' : ''}>${busy ? 'Signing in…' : 'Sign in'}</button>
      <button class="link small" style="margin-top:10px" data-act="s-forgot">Forgot password</button></div>` : ''}
  ${mutedPg().length ? `<div class="card"><h2>Hidden PG27 items</h2><p class="hint">Hidden here until you finish them in PG27.</p>${mutedPg().map(x => `<div class="hstack" style="margin:6px 0"><span class="grow">${h(x.n)}</span><button class="btn sm" data-act="pg-unmute" data-k="${h(x.k)}">Restore</button></div>`).join('')}</div>` : ''}
  <div class="card"><h2>What DayPulse reads from PG27 (never writes)</h2><ol class="steps"><li><b>Sleep</b>: Apple Watch segments (S.health[day].slp) and nightly totals</li><li><b>Duty</b>: your shifts, including night shifts that run past midnight</li><li><b>Study</b>: WoR / CoreBTR first watches and focus sessions, at their real times</li><li><b>HRV & resting HR</b> from your Health Shortcut</li></ol></div>`;
}
INPUT['s-f'] = el => { form[el.dataset.f] = el.value; };
ACT['s-signin'] = async () => {
  if (!form.email || !form.pw) return toast('Email and password');
  busy = true; refreshSheet();
  try { await sync.signIn(form.email.trim(), form.pw); form.pw = ''; haptic(2); toast('Signed in. PG27 is linked.'); }
  catch (e) { toast(/invalid/i.test(e.message) ? 'Wrong email or password' : e.message); }
  busy = false; refreshSheet(); app.render();
};
ACT['s-forgot'] = async () => { if (!form.email) return toast('Type your email first'); try { await sync.resetPassword(form.email.trim()); toast('Reset email sent'); } catch (e) { toast(e.message); } };
ACT['s-sync'] = async () => { haptic(); await sync.syncNow(); refreshSheet(); toast(sync.status.state === 'ok' ? 'Synced' : sync.status.error || 'Not synced'); };
ACT['s-signout'] = () => { sync.signOut(); refreshSheet(); toast('Signed out'); };

/* ---------- Shortcuts Studio ---------- */
let SEC = 'widgets', keyShown = false;
export function openStudio(sec) { if (sec) SEC = sec; keyShown = false; openSheet(studioView, { cls: 'tall' }); if (sync.account() && !sync.status.key) sync.ensureKey().then(refreshSheet).catch(() => {}); }
const KINDS = () => [
  ...active('habits').flatMap(hb => pricesOf(hb).length > 1 ? pricesOf(hb).map(p => [`${hb.id}:${p}`, `${hb.icon} ${showName(hb)} · ₹${p}`]) : [[hb.id, `${hb.icon} ${showName(hb)}`]]),
  ['urge_resisted', '🛡️ Beat an urge (silent)'], ['water', '💧 Water'],
  ...active('moments').filter(m => m.id !== 'screen').map(m => [`toggle:${m.id}`, `${m.icon} Start/Stop ${showName(m)}`]),
  ...active('foods').map(f => [`meal:${f.id}`, `${f.icon} ${f.name}`]),
  ['reset', '🌅 5-Min Get-Up Reset (opens app)'], ['sos', '🆘 Hard moment (opens app)'], ['debrief', '🌙 Night Debrief (opens app)'],
];
const OPENERS = ['reset', 'sos', 'debrief'];
const kindLabel = k => (KINDS().find(x => x[0] === k) || [k, k])[1];
const body = (kind, val = 1, extra = '') => `{"k":"${sync.status.key || '<your key>'}","kind":"${kind}","val":${val}${extra}}`;
function studioView() {
  const c = sync.syncConf(), key = sync.status.key, a = sync.account();
  const U = fn => `${c.url}/rest/v1/rpc/${fn}?apikey=${c.key}`;
  const cp = (v, label = 'Copy') => `<button class="btn sm" data-act="s-copy" data-v="${h(v)}">${ICON.copy} ${label}</button>`;
  const tabs = [['widgets', 'Widgets'], ['tap', 'Back Tap'], ['action', 'Action Button'], ['nudge', 'Nudges'], ['health', 'Health'], ['links', 'Links']];
  const getL = (code, label) => get(code, label);
  const bt2 = S.settings.backTap2 || 'cigs:10';
  let sec = '';
  if (SEC === 'widgets') sec = dmApp() ? dmWidgetsSec() : widgetsSec();
  if (SEC === 'nudge') sec = nudgeSec();
  if (SEC === 'tap') sec = `<div class="card"><h2>Easiest: use a DP button</h2><p class="hint" style="margin:0 0 10px">Got DP Core and the buttons from the Widgets tab? Settings → Accessibility → Touch → <b>Back Tap</b> → <b>Double Tap</b> → pick any DP shortcut, e.g. <b>DP Air Break - C Rs10</b>. For a log with only a vibration (no notification):</p>
      <div class="btns">${getL(silentCode(S.settings.backTap2 || 'cigs:10'), 'Get DP Silent Tap')}</div><p class="hint">Logs whatever is picked below, with a vibration only. Re-get it after changing the pick.</p></div>
    <div class="card"><details><summary style="cursor:pointer;font-weight:700">Manual setup</summary>
      <h2 style="margin-top:10px">Double Tap · instant silent log</h2>
      <label class="field"><span>What a double tap logs</span><select class="in" data-ch="s-bt2">${KINDS().filter(k => !OPENERS.includes(k[0])).map(([k, l]) => `<option value="${k}" ${k === bt2 ? 'selected' : ''}>${h(l)}</option>`).join('')}</select></label>
      <div class="field"><span>URL</span><code>${h(U('daypulse_quick_log'))}</code></div><div class="field"><span>JSON body</span><code>${h(body(bt2))}</code></div>
      <div class="btns">${cp(U('daypulse_quick_log'), 'URL')}${cp(body(bt2), 'Body')}</div>
      <ol class="steps"><li>Shortcuts → <b>+</b> → name it <b>DP Tap</b>.</li><li>Add <b>Get Contents of URL</b>, paste the URL. Show More → Method <b>POST</b>, Request Body <b>JSON</b>: add <b>k</b> (Text) = your key, <b>kind</b> (Text) = <b>${h(bt2)}</b>, <b>val</b> (Number) = 1.</li><li>Add <b>Vibrate Device</b>.</li><li>Settings → Accessibility → Touch → <b>Back Tap</b> → <b>Double Tap</b> → DP Tap.</li></ol>
      <p class="hint">It runs in the background: one vibration, no Safari, stamped to the second on your 24h map the next time DayPulse opens.</p>
      <h2>Triple Tap · beat an urge</h2>${seg('s-bt3', S.settings.backTap3 || 'sos', [['sos', 'Open SOS'], ['urge_resisted', 'Silent log']])}
      ${(S.settings.backTap3 || 'sos') === 'sos' ? `<div class="field" style="margin-top:12px"><span>Open URLs</span><code>${h(appUrl())}#sos</code></div>${cp(`${appUrl()}#sos`)}<ol class="steps"><li>New shortcut <b>DP SOS</b> → <b>Open URLs</b> → paste.</li><li>Back Tap → <b>Triple Tap</b> → DP SOS. Opens straight into the 90-second shield.</li></ol>`
        : `<div class="field" style="margin-top:12px"><span>JSON body (same URL as above)</span><code>${h(body('urge_resisted'))}</code></div>${cp(body('urge_resisted'), 'Body')}`}</details></div>`;
  if (SEC === 'action' && dmApp()) sec = `<div class="card"><h2>Use a DoctorMe Control</h2><p class="hint" style="margin:0 0 10px">Settings → <b>Action Button</b> → <b>Controls</b> → <b>DoctorMe</b> → <b>Quick log</b>, then pick the button (water, a counter, a timer, a Floor item or Shutdown). Or <b>+ Water</b>, <b>Urge beaten</b>, <b>Shutdown</b>, <b>Study timer</b>, <b>PG27 focus</b>. No Shortcut needed.</p></div>`;
  else if (SEC === 'action') sec = `<div class="card"><h2>Get it ready-made</h2><p class="hint" style="margin:0 0 10px">A menu Shortcut built from the list below (needs DP Core from the Widgets tab). Settings → <b>Action Button</b> → Shortcut → <b>DP Menu</b>. Edit the list, then get it again.</p>
      <div class="btns">${getL(menuCode(), 'Get DP Menu')}</div><p class="hint">Items that open DayPulse open it in Safari: iOS doesn't let anything open a Home Screen web app directly.</p></div>
    <div class="card"><h2>Action Button menu</h2><p class="hint" style="margin:0 0 10px">Edit, rename or reorder here. The hand-built version below reads it live; the ready-made one needs a re-get.</p>
      ${S.actionMap.map((x, i) => `<div class="ed" data-key="am-${x.id}"><input class="in sm grow" data-in="s-am" data-i="${i}" data-f="label" value="${h(x.label)}"><select class="in sm" style="width:42%" data-ch="s-amk" data-i="${i}">${KINDS().map(([k, l]) => `<option value="${k}" ${k === x.kind ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>
        <div class="mv"><button data-act="s-am-mv" data-i="${i}" data-v="-1">${ICON.up}</button><button data-act="s-am-mv" data-i="${i}" data-v="1">${ICON.down}</button></div><button class="minus" data-act="s-am-del" data-i="${i}">${ICON.x}</button></div>`).join('')}
      <button class="btn block sm" style="margin-top:10px" data-act="s-am-add">${ICON.plus} Add item</button></div>
    <div class="card"><details><summary style="cursor:pointer;font-weight:700">Manual setup</summary>
      <div class="field" style="margin-top:10px"><span>Menu URL</span><code>${h(U('daypulse_menu'))}</code></div><div class="field"><span>Log URL</span><code>${h(U('daypulse_quick_log'))}</code></div>
      <div class="btns">${cp(U('daypulse_menu'), 'Menu URL')}${cp(U('daypulse_quick_log'), 'Log URL')}</div>
      <ol class="steps"><li>New shortcut <b>DayPulse</b>.</li><li><b>Get Contents of URL</b> → Menu URL, POST, JSON: <b>k</b> = your key.</li><li><b>Choose from List</b> → Contents of URL.</li><li><b>Get Contents of URL</b> → Log URL, POST, JSON: <b>k</b> = key, <b>kind</b> = <b>menu</b>, <b>note</b> = <b>Chosen Item</b>.</li><li><b>If</b> Contents of URL <b>begins with</b> https → <b>Open URLs</b> (Contents of URL). Otherwise → <b>Vibrate Device</b>.</li><li>Settings → <b>Action Button</b> → Shortcut → DayPulse.</li></ol>
      <p class="hint">Items that open the app (Get-Up Reset, SOS, Debrief) come back as a link, so step 5 opens DayPulse right on that screen.</p></details></div>`;
  if (SEC === 'health') {
    const tpl = `{"k":"${key || '<your key>'}","payload":{"move":"<Active Energy>","exercise":"<Exercise Minutes>","stand":"<Stand Hours>","steps":"<Steps>","hrv":"<HRV>","rhr":"<Resting HR>","vo2":"<VO2 Max>","spo2":"<Blood Oxygen>","weight":"<Weight>","workouts":"<Workouts>","wk":"<Workout lines>","ss":"<Sleep starts>","se":"<Sleep ends>","kcal":"<Dietary Energy>","protein":"<Protein>","carbs":"<Carbohydrates>","fat":"<Total Fat>","water":"<Water>"}}`;
    const legacyHealth = `<div class="card"><h2>One silent nightly automation</h2>
      <div class="field"><span>URL</span><code>${h(U('daypulse_health_push'))}</code></div>${cp(U('daypulse_health_push'), 'URL')}
      <div class="field" style="margin-top:12px"><span>JSON body</span><code>${h(tpl)}</code></div>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>Time of Day</b> 11:45 PM, Daily → <b>Run Immediately</b>, Notify off.</li>
        <li>For <b>Steps, Active Energy, Exercise Minutes, Stand Hours</b>, and food from other apps (<b>Dietary Energy, Protein, Carbohydrates, Total Fat, Water</b>): <b>Find Health Samples</b> (Start Date is today, Group by Day) → <b>Calculate Statistics</b> Sum.</li>
        <li>For <b>HRV, Resting Heart Rate, VO₂ Max, Blood Oxygen, Weight</b>: Find Health Samples (last 1 day, sorted latest first, Limit 1).</li>
        <li>For <b>Workouts</b>: Find Health Samples → Workouts today → their names. For <b>wk</b> (each on your Map at its times): Repeat with Each → <b>Text</b> "Name|Start Date|End Date" (dates as ISO 8601) → Combine Text with New Lines. If Workouts isn't in the Type list on your iPhone, the live automation below does it instead.</li>
        <li><b>Sleep</b>: Find Health Samples → Sleep Analysis, last 2 days → <b>Start Date</b> and <b>End Date</b> → Format Date ISO 8601 → into <b>ss</b> and <b>se</b>. (Already have PG27's Health Shortcut? Reuse its ss/se steps.)</li>
        <li><b>Dictionary</b> with the keys above → <b>Get Contents of URL</b>: POST, JSON, <b>k</b> = key, <b>payload</b> = Dictionary.</li></ol>
      <p class="hint">Workouts in <b>wk</b> fill only time no timer covered; a sport gets its own timer the first time (Table tennis, Running…), counted as good time.</p>
      <p class="hint">Sleep, HRV and RHR in this push are also written to PG27's health row in PG27's own format, so this one automation replaces PG27's separate Health Shortcut. Any field can be left out.</p></div>`;
    sec = `${dmApp() ? `<div class="card"><h2>Food from Google Health (and other apps)</h2>
      <p class="hint" style="margin-top:0">Apple only lets DoctorMe read Health itself on an install signed with a paid developer account. On yours (a free Apple ID) a Shortcut reads Health and hands it to DoctorMe on this iPhone, offline:</p>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>App</b> → <b>DoctorMe</b> → <b>Is Opened</b> → <b>Run Immediately</b>, Notify off.</li>
        <li>For each of <b>Dietary Energy, Protein, Carbohydrates, Total Fat, Water, Steps</b>: <b>Find Health Samples</b> where Type is it and Start Date is <b>today</b> → <b>Calculate Statistics</b> → <b>Sum</b>.</li>
        <li>Add DoctorMe's <b>Health data</b> action and put each sum in its field (Calories, Protein, Carbs, Fat, Water in ml, Steps). Leave out any you don't want.</li></ol>
      <p class="hint">What other apps logged shows on Fuel as <b>From Apple Health</b> and counts in calories, protein, water and the day. Meals DayPulse itself sent to Health aren't counted twice. Want it more often than when you open the app? Add the same steps to a Time of Day automation (every few hours).</p></div>
      <div class="card"><details><summary style="cursor:pointer;font-weight:700">Manual setup (legacy cloud Health push)</summary>${legacyHealth}</details></div>` : legacyHealth}
    <div class="card"><h2>Watch workouts, live</h2>
      <p class="hint" style="margin-top:0">Your sport's timer starts when you start a workout on your Apple Watch and stops when you end it, to the minute. Needs DoctorMe 1.0.27 or later.</p>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>Apple Watch Workout</b> → <b>Starts</b>, pick the workout (Table Tennis…, or Any) → <b>Run Immediately</b>.</li>
        <li>Add the DoctorMe action <b>Watch workout</b> → Event <b>started</b>, Workout: the same name (Table Tennis).</li>
        <li>Again for <b>Ends</b> → Watch workout → Event <b>ended</b>, same name.</li></ol>
      <p class="hint">With <b>Any</b>, leave the name empty: it lands as Workout, and Ends stops whichever Watch workout is running. The iPhone's own motion (walks, runs, rides, time in a vehicle) fills untimed time by itself, with Motion &amp; Fitness allowed.</p></div>`;
  }
  if (SEC === 'links') sec = `<div class="card"><h2>Deep links · work offline</h2><p class="hint" style="margin:0 0 10px">For Shortcuts "Open URLs", widgets or the Home Screen. Logged on this phone instantly, synced later.</p>
      ${[['cigs:10', 1], ['cigs:25', 1], ['urge_resisted', 1], ['water', 250], ['toggle:study', 1], ['toggle:gang', 1], ['reset', 1]].map(([k, v]) => { const u = `${appUrl()}#quick?kind=${encodeURIComponent(k)}&val=${v}`; return `<div class="field"><span>${h(kindLabel(k))}</span><div class="hstack"><code class="grow">${h(u)}</code>${cp(u, '')}</div></div>`; }).join('')}
      <p class="hint">Also: <b>#sos</b>, <b>#reset</b>, <b>#debrief</b>, <b>#map</b>, <b>#health</b>.</p></div>`;
  const keyCard = `<div class="card"><h2>Your private Shortcut key</h2>${dmApp() ? '<p class="hint" style="margin:0 0 8px">Only for the Shortcuts you still keep (DP Watch, Nudges, Wake Brief). The widgets and Controls above don\'t need it.</p>' : ''}
      ${!a ? '<p class="hint" style="margin:0">Sign in first (Cloud & PG27). The key comes from your PG27 account.</p>'
        : key ? `<code class="${keyShown ? '' : 'mask'}">${keyShown ? h(key) : '••••••••••••••••••••••••'}</code><div class="btns" style="margin-top:8px"><button class="btn sm" data-act="s-key-show">${keyShown ? 'Hide' : 'Show'}</button>${cp(key, 'Copy key')}<button class="btn sm" data-act="s-test">Test</button></div>
          <p class="hint">Same key as PG27's Health Shortcut: one secret for both apps. <button class="link small" data-act="s-key-rotate">Replace key</button></p>`
        : '<button class="btn primary block" data-act="s-key-make">Get my key</button>'}</div>`;
  const tabRow = `<div class="tabsx" role="tablist">${tabs.map(([v, l]) => `<button class="chip${v === SEC ? ' on' : ''}" data-act="s-sec" data-v="${v}" aria-pressed="${v === SEC}">${l}</button>`).join('')}</div>`;
  // In the iPhone app: no Setup Assistant (that adds Shortcuts), and the key comes last.
  if (dmApp()) return `<div class="shead">${back('s-main')}<h3>Widgets & Shortcuts</h3></div>${tabRow}${sec}${keyCard}`;
  return `<div class="shead">${back('s-main')}<h3>Widgets & Shortcuts</h3></div>
    <div class="grouped">${navRow('s-setup', ICON.sparkle, '#30b0c7', 'Setup Assistant', 'The easy way: adds DP Core and every button, step by step')}</div>
    ${keyCard}
    ${tabRow}${sec}`;
}
ACT['s-sec'] = el => { SEC = el.dataset.v; haptic(); refreshSheet(); };
ACT['s-copy'] = el => copy(el.dataset.v);
ACT['s-key-show'] = () => { keyShown = !keyShown; refreshSheet(); };
ACT['s-key-make'] = async () => { try { await sync.ensureKey(); haptic(); refreshSheet(); } catch (e) { toast(/pg27_health/.test(e.message) ? 'Run PG27\'s tools/supabase.sql first' : e.message); } };
ACT['s-key-rotate'] = async el => { if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again: every Shortcut (PG27\'s too) needs the new key'; return; } try { await sync.rotateKey(); toast('New key. Paste it into your Shortcuts.'); refreshSheet(); } catch (e) { toast(e.message); } };
ACT['s-test'] = async () => { try { const r = await sync.testLog('ping', 1); toast(r === 'ok' ? 'Server accepted it. The pipeline works.' : String(r)); } catch (e) { toast(/daypulse_quick_log/.test(e.message) ? 'Run tools/daypulse_supabase.sql first' : e.message); } };
CHANGE['s-bt2'] = el => { S.settings.backTap2 = el.value; touch('settings'); commit(); };
ACT['s-bt3'] = el => { S.settings.backTap3 = el.dataset.v; touch('settings'); haptic(); commit(); };
INPUT['s-am'] = el => { S.actionMap[+el.dataset.i].label = el.value.slice(0, 40); touch('actionMap'); clearTimeout(INPUT._a); INPUT._a = setTimeout(() => save(), 400); };
CHANGE['s-amk'] = el => { const x = S.actionMap[+el.dataset.i]; x.kind = el.value; x.open = OPENERS.includes(el.value); x.val = el.value === 'water' ? 250 : 1; touch('actionMap'); commit(); };
ACT['s-am-mv'] = el => { const L = S.actionMap, i = +el.dataset.i, j = i + +el.dataset.v; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; touch('actionMap'); haptic(); commit(); };
ACT['s-am-del'] = el => { S.actionMap.splice(+el.dataset.i, 1); touch('actionMap'); haptic(); commit(); };
ACT['s-am-add'] = () => { S.actionMap.push({ id: uid(), label: 'New item', kind: 'urge_resisted', val: 1 }); touch('actionMap'); commit(); };

/* ---------- Privacy ---------- */
function privacyView() {
  return `<div class="shead">${back('s-main')}<h3>Privacy & PIN</h3></div>
  <div class="card"><label class="toggle"><input type="checkbox" data-ch="s-set" data-k="stealth" ${S.settings.stealth ? 'checked' : ''}><span class="grow"><b>Stealth Mode</b><div class="small muted">Habits and moments show their neutral aliases everywhere</div></span></label>
    <label class="toggle"><input type="checkbox" data-ch="s-set" data-k="privLocal" ${S.settings.privLocal ? 'checked' : ''}><span class="grow"><b>Keep private notes on this phone</b><div class="small muted">Notes on habit logs and the SOS draft are never synced</div></span></label>
    ${S.settings.pinHash ? `<label class="toggle"><input type="checkbox" data-ch="s-set" data-k="lockApp" ${S.settings.lockApp ? 'checked' : ''}><span class="grow"><b>Lock DayPulse with the PIN</b><div class="small muted">Asks every time it's opened</div></span></label>` : ''}</div>
  <div class="card"><h2>Vault PIN</h2><p class="hint" style="margin:0 0 12px">The vault habit's real name and every private note stay masked until you enter it. It relocks whenever DayPulse is put away.</p>
    ${S.settings.pinHash ? '<div class="btns"><button class="btn" data-act="s-pin-set">Change PIN</button><button class="btn danger" data-act="s-pin-off">Remove</button></div>' : '<button class="btn primary block" data-act="s-pin-set">Set a 4-digit PIN</button>'}</div>`;
}
CHANGE['s-set'] = el => { S.settings[el.dataset.k] = el.checked; touch('settings'); haptic(); commit(); };
ACT['s-pin-set'] = () => openPin('set', () => openSheet(privacyView));
ACT['s-pin-off'] = () => openPin('remove');

function northStarView() {
  const val = S.settings.northStar ?? DEFAULT_NORTH_STAR;
  return `<div class="shead">${back('s-main')}<h3>Personal North Star</h3></div>
  <div class="card">
    <p class="hint" style="margin-top:0">A quiet private reminder of who you're building toward. Shown subtly on Today, inside the 90s Urge Wave, and in Night Debrief.</p>
    <textarea class="in" rows="3" maxlength="160" data-in="s-ns-in" placeholder="Optional private motto or focus...">${h(val)}</textarea>
    <p class="hint">Stays strictly on this phone. Never sent to AI, Siri, widgets, or exports.</p>
    <div class="btns" style="margin-top:10px"><button type="button" class="btn sm" data-act="s-ns-reset">Reset default</button><button type="button" class="btn sm" data-act="s-ns-clear">Clear</button></div>
  </div>`;
}
ACT['s-ns'] = () => openSheet(northStarView);
INPUT['s-ns-in'] = el => { S.settings.northStar = el.value.slice(0, 160); touch('settings'); clearTimeout(INPUT._ns); INPUT._ns = setTimeout(() => save(), 350); };
ACT['s-ns-reset'] = () => { S.settings.northStar = DEFAULT_NORTH_STAR; touch('settings'); haptic(); commit(); refreshSheet(); toast('Default restored'); };
ACT['s-ns-clear'] = () => { S.settings.northStar = ''; touch('settings'); haptic(); commit(); refreshSheet(); toast('North Star cleared'); };

/* ---------- Customize ---------- */
function customView() {
  return `<div class="shead">${back('s-main')}<h3>Customize</h3></div><div class="grouped">${Object.entries(LISTS).map(([k, [t]]) => `<button class="g-row g-nav" data-act="s-ed-${k}"><span class="grow g-t">${t}</span><span class="g-v">${(S.lists[k] || []).filter(x => !x.archived).length}</span><span class="g-chev">${ICON.chev}</span></button>`).join('')}</div>`;
}
for (const k of Object.keys(LISTS)) ACT[`s-ed-${k}`] = () => openEditor(k);

/* ---------- Goals ---------- */
const NUMS = [['studyWeek', 'NEET PG study target (hours a week; PG27\'s weekly minimum replaces it once synced)'], ['waterGoal', 'Water goal (ml)'], ['glass', 'One glass (ml)'], ['proteinGoal', 'Protein goal (g)'], ['sleepGoal', 'Sleep goal (h)'], ['weightGoal', 'Goal weight (kg)']];
function goalsView() {
  return `<div class="shead">${back('s-main')}<h3>Goals & baseline</h3></div>
  <div class="card"><h2>Default day</h2>${seg('s-mode', S.settings.mode, [['low', '🔋 Low-Battery'], ['full', '⚡ Full-Build']])}
    <label class="toggle" style="margin-top:10px"><input type="checkbox" data-ch="s-set" data-k="checkin" ${S.settings.checkin !== false ? 'checked' : ''}><span>Hourly check-in: ask what any untimed time was</span></label></div>
  <div class="card">${NUMS.map(([k, l]) => `<label class="field"><span>${l}</span><input class="in sm" type="number" step="any" inputmode="decimal" data-in="s-num" data-k="${k}" value="${S.settings[k] ?? ''}"></label>`).join('')}</div>
  <div class="card"><h2>Your baseline (measured)</h2>${(() => { const c = calib(); return c.done ? active('habits').map(hb => `<div class="hstack small" style="padding:5px 0"><span style="width:26px">${h(hb.icon)}</span><span class="grow">${h(showName(hb))}</span><span class="num">${hb.unit === 'min' ? dur(baselineOf(hb, c)) : (Math.round(baselineOf(hb, c) * 10) / 10)} a day</span></div>`).join('') + `<p class="hint">The average of your first 7 tracked days. "Reclaimed" compares every day after it with this.</p>` : `<p class="hint" style="margin:0">Calibration: ${c.days.length} of 7 tracked days. Your baseline is measured from your own logs, never typed in or estimated.</p>`; })()}
    <label class="field"><span>Tracking since</span><input class="in sm" type="date" data-in="s-start" value="${S.settings.start}"></label></div>`;
}
ACT['s-mode'] = el => { S.settings.mode = el.dataset.v; touch('settings'); haptic(); commit(); };
// A goal can't be blanked or zeroed (the app divides by it): an empty box keeps the last value.
INPUT['s-num'] = el => { const v = +el.value; if (el.value === '' || !Number.isFinite(v) || (v <= 0 && el.dataset.k !== 'weightGoal')) return; S.settings[el.dataset.k] = v; touch('settings'); clearTimeout(INPUT._g); INPUT._g = setTimeout(commit, 500); };
INPUT['s-start'] = el => { if (/^\d{4}-\d{2}-\d{2}$/.test(el.value) && el.value <= today()) { S.settings.start = el.value; touch('settings'); clearTimeout(INPUT._g); INPUT._g = setTimeout(commit, 500); } };

/* ---------- Data ---------- */
export function openData() { openSheet(dataView); }
function dataView() {
  return `<div class="shead">${back('s-main')}<h3>Data & backup</h3></div>
  <div class="card"><h2>Share for analysis</h2><p class="hint">One file with your logs, days, Map, health numbers and the PG27 days DayPulse has. Habit names go out as their Stealth names, the private habit only as its alias, and its notes, your private notes, PIN and keys stay on this phone. Save it to Google Drive (or attach it in the chat) and Claude can read it.</p><button class="btn block primary" data-act="s-share-ai">Share for analysis…</button></div>
  <div class="card"><div class="vstack"><button class="btn block primary" data-act="backup-now">Save a backup to Files</button>
    <label class="btn block">Import backup<input type="file" accept="application/json,.json" data-ch="s-import" hidden></label>
    <button class="btn block" data-act="s-health-import">Import Apple Health / CSV / Health Connect</button></div>
    <p class="hint">${backupLine()} · a reminder comes on Now when it's a week old${sync.account() ? ' (a month, with cloud sync on)' : ''}. ${S.events.length} events · ${S.blocks.length} mapped blocks · ${Object.keys(S.days).length} days.</p></div>
  <div class="card"><h2>Danger</h2><button class="btn danger block" data-act="s-wipe">Erase DayPulse on this phone</button><p class="hint">Your cloud copy stays. Sign in again to bring it back.</p></div>`;
}
// One file for a deeper look at your real numbers. Built before share() so the tap still counts as the
// user's gesture; falls back to a plain download where the share sheet can't take files.
ACT['s-share-ai'] = () => {
  const vault = new Set((S.lists.habits || []).filter(x => x.vault).map(x => x.id));
  const habits = (S.lists.habits || []).map(x => ({ ...x, name: x.vault ? (x.alias || 'Rest · Z') : showName(x), note: undefined }));
  // No habit's notes go out, private or not (only the counts and times).
  const hab = new Set((S.lists.habits || []).map(x => x.id));
  const events = S.events.map(e => vault.has(e.k) || hab.has(e.k) || hab.has(e.on) ? { ...e, note: undefined, n: undefined } : e);
  const out = {
    app: 'daypulse', kind: 'analysis', version: APP_VERSION.v, at: new Date().toISOString(), today: today(),
    state: { ...S, ui: undefined, sync: undefined, settings: { ...S.settings, pinHash: undefined, northStar: undefined }, lists: { ...S.lists, habits }, events },
    pg27: pgCache() || null,
  };
  const name = `daypulse-analysis-${today()}.json`;
  const body = JSON.stringify(out);
  const file = typeof File === 'function' ? new File([body], name, { type: 'application/json' }) : null;
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  if (file && navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: name }).then(() => toast('Shared')).catch(e => { if (e?.name !== 'AbortError') download(); });
  else download();
};
CHANGE['s-import'] = async el => {
  const f = el.files?.[0]; el.value = ''; if (!f) return; // cancelled; and the same file can be picked again
  try { const j = JSON.parse(await f.text()); if (j.app !== 'daypulse') throw new Error('Not a DayPulse backup');
    // "Share for analysis" isn't a backup: its names are the Stealth ones and notes are left out.
    if (j.kind === 'analysis') throw new Error('That\'s a "Share for analysis" file, not a backup. Use Settings → Back up for one you can restore.');
    const n = mergeState(j); n.ui = S.ui; n.sync = { lastPulled: null, dirty: true }; replaceState(n); save(); toast('Backup restored'); closeSheet(); app.render(); }
  catch (e) { toast(e.message); }
};
ACT['s-health-import'] = () => { closeSheet(); setTimeout(() => document.querySelector('[data-act="h-import"]') ? ACT['h-import']() : (app.go('health'), setTimeout(() => ACT['h-import']?.(), 50)), 380); };
ACT['upd-check'] = async el => {
  const m = await import('../main.js'), s = el.querySelector('.g-s'); if (s) s.textContent = 'Checking…';
  const r = await m.checkUpdate();
  if (r === 'ready') { if (s) s.textContent = 'A new version is ready'; toast('A new version is ready', () => m.applyUpdate(), 'Update'); }
  else { if (s) s.textContent = r === 'none' ? `Up to date · ${APP_VERSION.v}` : 'Can\'t check right now (offline?)'; toast(r === 'none' ? `You're on the latest version (${APP_VERSION.v})` : 'Couldn\'t check: no connection?'); }
};
ACT['s-wipe'] = el => { if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = 'Tap again to erase'; return; } for (const k of Object.keys(localStorage)) if (k.startsWith('daypulse')) localStorage.removeItem(k); location.reload(); };

// ── Merged from views/musicview.js (9.80) ──
// Settings → Music & sound: the study playlist (from the Music app, or a Spotify link) that plays with
// the Study timer, and the noise that comes on at lights out and fades out while you fall asleep.

let lists = null, why = '', loading = false;
const M = () => (S.settings.music ||= {});
const FADES = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [0, 'All night']];
export function musicView() {
  const m = musicSet(), nz = S.settings.sleepNoise || '', fade = +S.settings.noiseFade || 0;
  const pick = lists ? `<div class="chips flat" style="margin-top:8px">${lists.length ? lists.map(p => `<button class="chip${m.pl === p.id ? ' on' : ''}" data-act="mu-pick" data-id="${h(p.id)}" data-n="${h(p.n)}">${h(p.n)} <span class="faint">${p.c}</span></button>`).join('') : '<span class="faint small">No playlists in the Music app yet.</span>'}</div>` : '';
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Music & sound</h3><span></span></div>
    <div class="lbl">Study playlist</div>
    <div class="card">
      <div class="hstack"><span class="grow">${m.pl ? `🎵 <b>${h(m.pn || 'Playlist')}</b> <span class="faint small">Music app</span>` : m.sp ? '🎵 <b>Spotify playlist</b>' : '<span class="faint">None yet</span>'}</span>
        <button class="btn sm" data-act="mu-list"${loading ? ' disabled' : ''}>${loading ? '…' : lists ? 'Refresh' : 'Choose from Music'}</button></div>
      ${why ? `<p class="hint">${h(why)}</p>` : ''}${pick}
      <input class="in" data-in="mu-sp" value="${h(m.sp || '')}" placeholder="…or paste a Spotify playlist link" autocomplete="off" style="margin-top:10px">
      <label class="toggle"><input type="checkbox" data-ch="mu-set" data-k="on" ${m.on ? 'checked' : ''}><span>Play it when Study starts, pause when it stops</span></label>
      <label class="toggle"><input type="checkbox" data-ch="mu-set" data-k="sh" ${m.sh ? 'checked' : ''}><span>Shuffle</span></label>
      ${m.pl || m.sp ? '<div class="btns"><button class="btn sm" data-act="mu-test">▶ Play now</button><button class="btn sm" data-act="mu-stop">Pause</button></div>' : ''}
      <p class="hint">${m.sp && !m.pl ? 'Spotify opens with the playlist when Study starts (it can\'t be paused from here).' : 'Works from widgets, Siri and the Watch too.'}</p></div>
    <div class="lbl">Lights out</div>
    <div class="card">
      <div class="chips flat">${[['', 'Off'], ['brown', '🟤 Brown noise'], ['rain', '🌧️ Rain'], ['gotham', '🌃 Gotham night']].map(([k, l]) => `<button class="chip${nz === k ? ' on' : ''}" data-act="mu-nz" data-k="${k}">${l}</button>`).join('')}</div>
      ${nz ? `<p class="small" style="margin:10px 0 4px">Fade out after</p><div class="chips flat">${FADES.map(([v, l]) => `<button class="chip${fade === v ? ' on' : ''}" data-act="mu-fade" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
      <p class="hint">Comes on when Sleep starts (Shutdown, the Sleep tile, Siri "Going to bed"), keeps playing with the phone locked, and stops at "I'm up". Pause it from the Lock Screen.</p></div>`;
}
ACT['mu-list'] = async () => {
  loading = true; why = ''; refreshSheet();
  const r = await listPlaylists(); loading = false;
  if (r.ok) lists = r.pl || []; else why = r.why || 'Not allowed';
  refreshSheet();
};
ACT['mu-pick'] = el => { const m = M(); m.pl = el.dataset.id; m.pn = el.dataset.n; if (m.on == null) m.on = true; touch('settings'); haptic(); commit(); };
ACT['mu-test'] = () => { playStudy(); haptic(); };
ACT['mu-stop'] = () => { pauseStudy(); haptic(); };
ACT['mu-nz'] = el => { S.settings.sleepNoise = el.dataset.k; if (S.settings.noiseFade == null) S.settings.noiseFade = 60; touch('settings'); haptic(); commit(); if (!el.dataset.k && audio.playing()) audio.stop(); };
ACT['mu-fade'] = el => { S.settings.noiseFade = +el.dataset.v; touch('settings'); haptic(); commit(); };
CHANGE['mu-set'] = el => { M()[el.dataset.k] = el.checked; touch('settings'); haptic(); commit(); };
INPUT['mu-sp'] = el => {
  const v = el.value.trim(), ok = !v || /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/[A-Za-z0-9]+/i.test(v); // a shared link can carry /intl-xx/
  if (!ok) return;
  const m = M(); m.sp = v; if (v) { delete m.pl; delete m.pn; if (m.on == null) m.on = true; }
  touch('settings'); clearTimeout(INPUT._ms); INPUT._ms = setTimeout(() => { commit(); if (v) toast('Spotify playlist saved'); }, 600);
};

// ── Merged from views/polish.js (9.80) ──
// Polish (9.17):
// • Text size: Standard, Large or Larger, for the whole app (pages and sheets).
// • Backup: a copy of everything to Files, and a reminder when the last one is a week old (a month
//   when cloud sync is on, since the cloud already keeps a copy).

const isSnz = k => S.ui.snooze?.[k] > Date.now();
const snooze = (k, ms) => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; };

/* ---------- text size ---------- */
export const TEXT = [[0, 'Standard'], [1, 'Large'], [2, 'Larger']];
export function applyText() { const v = +S.settings.textSize || 0; if (v) document.documentElement.dataset.ts = String(v); else delete document.documentElement.dataset.ts; }
applyText();
ACT['ts'] = el => { S.settings.textSize = +el.dataset.v || 0; touch('settings'); applyText(); haptic(); commit(); };
export const textRow = () => `<div class="g-row"><span class="grow"><div class="g-t">Text size</div><div class="chips" style="padding:6px 0 0">${TEXT.map(([v, l]) => `<button class="chip${(+S.settings.textSize || 0) === v ? ' on' : ''}" data-act="ts" data-v="${v}">${l}</button>`).join('')}</div></span></div>`;

/* ---------- backup ---------- */
const DAY = 864e5;
export const backupAge = () => { const t = +S.settings.backupAt || 0; return t ? Math.floor((Date.now() - t) / DAY) : null; };
const backupDue = () => { const a = backupAge(), lim = sync.account() ? 30 : 7; if (a != null) return a >= lim; const st = S.settings.start; return !!st && st <= addDays(today(), -lim); };
// Everything, as one file to keep in Files (the share sheet: Save to Files, or send it to yourself).
// Must run inside the tap, so iOS lets the share sheet open.
export function backupNow() {
  const name = `daypulse-${today()}.json`, body = JSON.stringify({ ...S, ui: undefined, sync: undefined, backupOf: APP_VERSION.v }, null, 1);
  const done = how => { S.settings.backupAt = Date.now(); touch('settings'); commit(); toast(how === 'share' ? 'Backup saved. Next reminder in a week.' : `Backup downloaded: ${name}`); };
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); done('file'); };
  const file = typeof File === 'function' ? new File([body], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: name }).then(() => done('share')).catch(e => { if (e?.name !== 'AbortError') download(); });
  else download();
}
ACT['backup-now'] = () => backupNow();
export const backupLine = () => { const a = backupAge(); return a == null ? 'No backup yet' : a === 0 ? 'Last backup today' : `Last backup ${plural(a, 'day')} ago`; };

/* ---------- NOW ---------- */
export function polishMoves(add, d, H) {
  if (H >= 18 && H < 23 && backupDue() && !isSnz('backup')) {
    const a = backupAge();
    add({ k: `backup-${d}`, pri: 22, icon: '💾', tag: '20 seconds', title: 'Save a backup',
      why: `${a == null ? 'No copy of your data yet' : `Last backup ${plural(a, 'day')} ago`}. One file in Files keeps everything if this phone is lost or reset.`,
      go: ['Save backup', () => backupNow()], alt: ['Next week', () => { snooze('backup', 7 * DAY); commit(); }] });
  }
}

// ── Merged from views/wxview.js (9.80) ──
// Weather & daylight on Today (one line: now, the walk window, sunset) and its Settings sheet.

const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function wxStrip(d = today()) {
  if (!wxOn() || d !== today()) return '';
  if (Date.now() - wxStamp() > 50 * 6e4) wxFetch();
  const n = wxNow(d); if (!n) return '';
  const [, ic] = wxIcon(n.c), win = walkWindow(d), lo = lowLight(d), M = minOfDay(Date.now());
  const parts = [`${ic} <b>${Math.round(n.t)}°</b>${n.rain >= 30 ? ` · 🌧 ${Math.round(n.rain)}%` : ''}`];
  if (n.sun) parts.push(M < n.sun.down ? `sunset ${hm(n.sun.down)}` : `sunrise ${hm(n.sun.up)}`);
  const tip = lo && win ? `Little daylight on you today: ${dur(lo.left)} of sun left.` : '';
  return `<div class="card wx-s" data-key="wx-s"><div class="hstack"><span class="grow small">${parts.join(' · ')}</span>
    ${win ? `<button class="btn sm" data-act="wx-walk" data-a="${win.a}" data-b="${win.b}">🚶 Walk ${hm(win.a)}</button>` : ''}</div>
    ${tip ? `<p class="hint" style="margin:6px 0 0">${tip}</p>` : ''}</div>`;
}
ACT['wx-walk'] = el => {
  const a = +el.dataset.a, b = +el.dataset.b;
  addTask(today(), 'Walk', b - a, moment('walk') ? 'walk' : null, { at: hhmm(a) });
  haptic(); commit(); toast(`Walk at ${hm(a)}: on today's list`);
};

let found = null, wxWhy = '';
export function wxView() {
  const s = wxSet();
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Weather & daylight</h3><span></span></div>
    <div class="card">
      <label class="toggle"><input type="checkbox" data-ch="s-wx" ${s.on ? 'checked' : ''}><span><b>Weather on Today</b><br><small class="faint">Now, sunset, and the best dry window for a walk or TT that fits around your day. Flags a day with little daylight on you.</small></span></label>
      <p class="small" style="margin:10px 0 6px">Place: <b>${s.lat != null ? h(s.name || `${s.lat}, ${s.lon}`) : 'not set'}</b></p>
      <div class="btns"><button class="btn sm" data-act="wx-here">📍 Where I am</button></div>
      <input class="in" data-in="wx-q" placeholder="…or type a city" autocomplete="off" enterkeyhint="search" style="margin-top:10px">
      ${found ? `<div class="chips flat" style="margin-top:8px">${found.map((x, i) => `<button class="chip" data-act="wx-pick" data-i="${i}">${h(x.n)}</button>`).join('') || '<span class="faint small">Nothing found</span>'}</div>` : ''}
      ${wxWhy ? `<p class="hint">${h(wxWhy)}</p>` : ''}
      <p class="hint">From Open-Meteo (free, no account). Only a rounded location (about 1 km) is sent; "Where I am" uses the hospital you set in Places if there is one.</p></div>`;
}
const setPlace = (lat, lon, name) => { S.settings.wx = { ...wxSet(), lat, lon, name, on: true }; touch('settings'); commit(); wxFetch(true); };
ACT['wx-here'] = async () => {
  haptic(); wxWhy = 'Finding where you are…'; refreshSheet();
  const l = await wxHere();
  if (!l) wxWhy = 'Open DayPulse in the DoctorMe app for this, or type a city.';
  else if (l.err) wxWhy = l.err === 'denied' ? 'Location is off for DoctorMe: turn it on in iPhone Settings, or type a city.' : 'Couldn\'t find where you are. Type a city instead.';
  else { wxWhy = ''; setPlace(l.lat, l.lon, l.src === 'hospital' ? 'Your hospital (Places)' : 'Where you were'); }
  refreshSheet();
};
let qt = null;
INPUT['wx-q'] = el => { clearTimeout(qt); const v = el.value.trim(); if (v.length < 3) { if (found || wxWhy) { found = null; wxWhy = ''; refreshSheet(); } return; } /* cleared: old results go */ qt = setTimeout(async () => { try { found = await wxCity(v); wxWhy = ''; } catch { wxWhy = 'No connection'; } refreshSheet(); }, 500); };
ACT['wx-pick'] = el => { const x = found?.[+el.dataset.i]; if (!x) return; found = null; haptic(); setPlace(x.lat, x.lon, x.n); refreshSheet(); };
CHANGE['s-wx'] = el => { S.settings.wx = { ...wxSet(), on: el.checked }; touch('settings'); haptic(); commit(); if (el.checked) wxFetch(true); };
