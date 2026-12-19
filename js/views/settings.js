// Settings: Cloud & PG27, Shortcuts Studio, Privacy & PIN, Customize, Goals, Data.
import { S, h, DEFAULT_NORTH_STAR, dur, touch, uid, active, habit, showName, replaceState, mergeState, save, today, addDays, hm, pricesOf , screenModel } from '../core.js';
import { accentRow } from './extra.js';
import { textRow, backupLine, backupNow } from './polish.js';
import { testRuns, ghosts } from '../clean.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, copy, ICON, seg } from '../ui.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import { push } from '../nav.js';
import { ideal, lightsOutFor, wakeFor } from '../ideal.js';
import * as sync from '../sync.js';
import { pgCache } from '../pg27.js';
import { openEditor, LISTS } from './editor.js';
import { openPin } from './flows.js';
import { APP_VERSION } from '../version.js';
import { widgetsSec, dmWidgetsSec, nudgeSec, menuCode, silentCode, extraGet, get } from './widgets.js';
import { openSetup, setupProgress } from './setup.js';
import { tile } from '../install.js';
import { calib, baselineOf } from '../coach.js';

const back = fn => `<button class="navback" data-act="${fn}">${ICON.back}<span>Settings</span></button>`;
// Inside the iPhone app (DoctorMe): its own Settings screen (Places, alarms, Controls). Not in Safari.
const dmApp = () => window.webkit?.messageHandlers?.dm;
const appUrl = () => location.href.split('#')[0].split('?')[0];
const navRow = (act, ic, c, t, s = '') => `<button class="g-row g-nav" data-act="${act}">${tile(ic, c)}<span class="grow"><div class="g-t">${t}</div>${s ? `<div class="g-s">${s}</div>` : ''}</span><span class="g-chev">${ICON.chev}</span></button>`;

/* ---------- main ---------- */
export function openSettings() { openSheet(mainView); }
function mainView() {
  const a = sync.account(), st = sync.status, p = setupProgress();
  const lo = ideal() ? lightsOutFor(today()) : null, wk = ideal() ? wakeFor(addDays(today(), 1)) : null;
  const idealSub = lo != null && wk != null ? `Lights out ${hm(lo % 1440)} · Wake ${hm(wk % 1440)}` : 'Set everyday lights out & wake time';
  return `<div class="shead"><h3>Settings</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
  ${a ? `<button class="grouped g-acct" data-act="s-cloud"><span class="g-av">${h((a.email || '?')[0].toUpperCase())}</span><span class="grow"><div class="g-t">${h(a.email)}</div><div class="g-s">PG27 account · ${st.state === 'ok' ? 'synced' : st.state === 'error' ? h(st.error) : st.state}</div></span><span class="g-chev">${ICON.chev}</span></button>` : ''}
  <div class="grouped">
    ${navRow('s-setup', ICON.sparkle, '#30b0c7', p.complete ? 'Setup Assistant' : 'Finish Setting Up', p.complete ? 'Add Shortcuts again or check what\'s working' : `${p.done} of ${p.total} done`)}
    ${a ? '' : navRow('s-cloud', ICON.cloud, '#0a84ff', 'Sign In with PG27', 'Sync, and bring in sleep, duty and study')}
  </div>
  ${dmApp() ? `<div class="grouped">${navRow('s-dm', ICON.sliders, '#30b0c7', 'DoctorMe settings', 'Places, alarms, haptics, Apple Health, setup check')}${navRow('s-siri', ICON.sparkle, '#bf5af2', 'Siri & AI', 'What you can say · on-device AI')}${navRow('s-cal', ICON.cal, '#ff453a', 'Calendar & Reminders', 'Your calendar in Flow · your plan on the calendar · to-dos both ways')}${navRow('s-music', ICON.wave, '#ff2d55', 'Music & sound', 'Study playlist with Study · noise at lights out')}${navRow('s-wx', ICON.cloud, '#0a84ff', 'Weather & daylight', 'Walk window · sunset · low-daylight days')}</div>` : ''}
  <div class="grouped">
    ${navRow('s-studio', ICON.bolt, '#ff375f', 'Widgets & Shortcuts', 'Buttons, Back Tap, Action Button, nudges')}
    ${navRow('s-privacy', ICON.lock, '#5e5ce6', 'Privacy & PIN', `Stealth ${S.settings.stealth ? 'on' : 'off'} · PIN ${S.settings.pinHash ? 'set' : 'not set'}`)}
    ${navRow('s-ns', ICON.target, '#e5b84b', 'Personal North Star', (S.settings.northStar ?? DEFAULT_NORTH_STAR).trim() ? 'Set · private on this phone' : 'Optional · quiet anchor')}
  </div>
  <div class="grouped">
    ${navRow('s-custom', ICON.sliders, '#8e8e93', 'Customize', 'Floor, habits, groups, foods')}
    ${navRow('s-goals', ICON.target, '#ff453a', 'Goals & Baseline', `Water ${S.settings.waterGoal} ml · protein ${S.settings.proteinGoal} g`)}
    ${navRow('s-ideal', ICON.moon, '#5e5ce6', 'Sleep & Ideal Day', idealSub)}
    ${navRow('s-data', ICON.box, '#30d158', 'Data & Backup', 'Export, import, health files')}
  </div>
  <div class="grouped">
    <div class="g-row acc-g"><span class="grow"><div class="g-t">Accent colour</div>${accentRow()}</span></div>
    ${textRow()}
    <label class="g-row toggle"><input type="checkbox" data-ch="s-set" data-k="sfx" ${S.settings.sfx === false ? '' : 'checked'}><span class="grow"><div class="g-t">UI sounds</div><div class="g-s">A soft tick, a done chime, the full-day chord and a timer bell. Mixed in: your music keeps playing</div></span></label>
    <label class="g-row toggle"><input type="checkbox" data-ch="s-set" data-k="badge" ${S.settings.badge === false ? '' : 'checked'}><span class="grow"><div class="g-t">Badge on the app icon</div><div class="g-s">How many planned things are left today</div></span></label>
    ${navRow('s-cl', ICON.check || ICON.sparkle, '#30d158', 'Data check', (n => n ? `${n} to look at: Shortcut tests, 1-minute timers` : 'Finds Shortcut tests and mis-tapped timers')(testRuns().length + ghosts().length))}
    ${navRow('gb', ICON.sparkle, '#30d158', 'Good and bad habits', 'Which timers build you, which are time sinks, and how much a day is fine')}
    ${navRow('undo-open', ICON.sparkle, '#64d2ff', 'Change history', 'Every change, when and what it changed, with Undo')}
    ${navRow('s-wn', ICON.sparkle, '#ff9f0a', `What's new in ${APP_VERSION.v}`, 'Everything added in this version')}
    ${navRow('upd-check', ICON.sparkle, '#0a84ff', 'Check for updates', `You have ${APP_VERSION.v}`)}
  </div>
  <p class="g-foot">DayPulse ${APP_VERSION.v} · companion to PG 2027</p>`;
}
ACT['s-setup'] = () => openSetup();
ACT['s-music'] = () => import('./musicview.js').then(m => openSheet(m.musicView));
ACT['s-wx'] = () => import('./wxview.js').then(m => openSheet(m.wxView));
ACT['s-siri'] = () => import('./coachai.js').then(m => openSheet(m.siriView));
ACT['s-cl'] = () => import('../clean.js').then(m => m.openClean({ back: 'Settings' }));
ACT['s-wn'] = () => import('./extra.js').then(m => m.whatsNew(true, { back: 'Settings' }));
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
    <div class="card"><h2>Double Tap · instant silent log</h2>
      <label class="field"><span>What a double tap logs</span><select class="in" data-ch="s-bt2">${KINDS().filter(k => !OPENERS.includes(k[0])).map(([k, l]) => `<option value="${k}" ${k === bt2 ? 'selected' : ''}>${h(l)}</option>`).join('')}</select></label>
      <div class="field"><span>URL</span><code>${h(U('daypulse_quick_log'))}</code></div><div class="field"><span>JSON body</span><code>${h(body(bt2))}</code></div>
      <div class="btns">${cp(U('daypulse_quick_log'), 'URL')}${cp(body(bt2), 'Body')}</div>
      <ol class="steps"><li>Shortcuts → <b>+</b> → name it <b>DP Tap</b>.</li><li>Add <b>Get Contents of URL</b>, paste the URL. Show More → Method <b>POST</b>, Request Body <b>JSON</b>: add <b>k</b> (Text) = your key, <b>kind</b> (Text) = <b>${h(bt2)}</b>, <b>val</b> (Number) = 1.</li><li>Add <b>Vibrate Device</b>.</li><li>Settings → Accessibility → Touch → <b>Back Tap</b> → <b>Double Tap</b> → DP Tap.</li></ol>
      <p class="hint">It runs in the background: one vibration, no Safari, stamped to the second on your 24h map the next time DayPulse opens.</p></div>
    <div class="card"><h2>Triple Tap · beat an urge</h2>${seg('s-bt3', S.settings.backTap3 || 'sos', [['sos', 'Open SOS'], ['urge_resisted', 'Silent log']])}
      ${(S.settings.backTap3 || 'sos') === 'sos' ? `<div class="field" style="margin-top:12px"><span>Open URLs</span><code>${h(appUrl())}#sos</code></div>${cp(`${appUrl()}#sos`)}<ol class="steps"><li>New shortcut <b>DP SOS</b> → <b>Open URLs</b> → paste.</li><li>Back Tap → <b>Triple Tap</b> → DP SOS. Opens straight into the 90-second shield.</li></ol>`
        : `<div class="field" style="margin-top:12px"><span>JSON body (same URL as above)</span><code>${h(body('urge_resisted'))}</code></div>${cp(body('urge_resisted'), 'Body')}`}</div>`;
  if (SEC === 'action' && dmApp()) sec = `<div class="card"><h2>Use a DoctorMe Control</h2><p class="hint" style="margin:0 0 10px">Settings → <b>Action Button</b> → <b>Controls</b> → <b>DoctorMe</b> → <b>Quick log</b>, then pick the button (water, a counter, a timer, a Floor item or Shutdown). Or <b>+ Water</b>, <b>Urge beaten</b>, <b>Shutdown</b>, <b>Study timer</b>, <b>PG27 focus</b>. No Shortcut needed.</p></div>`;
  else if (SEC === 'action') sec = `<div class="card"><h2>Get it ready-made</h2><p class="hint" style="margin:0 0 10px">A menu Shortcut built from the list below (needs DP Core from the Widgets tab). Settings → <b>Action Button</b> → Shortcut → <b>DP Menu</b>. Edit the list, then get it again.</p>
      <div class="btns">${getL(menuCode(), 'Get DP Menu')}</div><p class="hint">Items that open DayPulse open it in Safari: iOS doesn't let anything open a Home Screen web app directly.</p></div>
    <div class="card"><h2>Action Button menu</h2><p class="hint" style="margin:0 0 10px">Edit, rename or reorder here. The hand-built version below reads it live; the ready-made one needs a re-get.</p>
      ${S.actionMap.map((x, i) => `<div class="ed" data-key="am-${x.id}"><input class="in sm grow" data-in="s-am" data-i="${i}" data-f="label" value="${h(x.label)}"><select class="in sm" style="width:42%" data-ch="s-amk" data-i="${i}">${KINDS().map(([k, l]) => `<option value="${k}" ${k === x.kind ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>
        <div class="mv"><button data-act="s-am-mv" data-i="${i}" data-v="-1">${ICON.up}</button><button data-act="s-am-mv" data-i="${i}" data-v="1">${ICON.down}</button></div><button class="minus" data-act="s-am-del" data-i="${i}">${ICON.x}</button></div>`).join('')}
      <button class="btn block sm" style="margin-top:10px" data-act="s-am-add">${ICON.plus} Add item</button></div>
    <div class="card"><h2>Build it once</h2>
      <div class="field"><span>Menu URL</span><code>${h(U('daypulse_menu'))}</code></div><div class="field"><span>Log URL</span><code>${h(U('daypulse_quick_log'))}</code></div>
      <div class="btns">${cp(U('daypulse_menu'), 'Menu URL')}${cp(U('daypulse_quick_log'), 'Log URL')}</div>
      <ol class="steps"><li>New shortcut <b>DayPulse</b>.</li><li><b>Get Contents of URL</b> → Menu URL, POST, JSON: <b>k</b> = your key.</li><li><b>Choose from List</b> → Contents of URL.</li><li><b>Get Contents of URL</b> → Log URL, POST, JSON: <b>k</b> = key, <b>kind</b> = <b>menu</b>, <b>note</b> = <b>Chosen Item</b>.</li><li><b>If</b> Contents of URL <b>begins with</b> https → <b>Open URLs</b> (Contents of URL). Otherwise → <b>Vibrate Device</b>.</li><li>Settings → <b>Action Button</b> → Shortcut → DayPulse.</li></ol>
      <p class="hint">Items that open the app (Get-Up Reset, SOS, Debrief) come back as a link, so step 5 opens DayPulse right on that screen.</p></div>`;
  if (SEC === 'health') {
    const tpl = `{"k":"${key || '<your key>'}","payload":{"move":"<Active Energy>","exercise":"<Exercise Minutes>","stand":"<Stand Hours>","steps":"<Steps>","hrv":"<HRV>","rhr":"<Resting HR>","vo2":"<VO2 Max>","spo2":"<Blood Oxygen>","weight":"<Weight>","workouts":"<Workouts>","wk":"<Workout lines>","ss":"<Sleep starts>","se":"<Sleep ends>","kcal":"<Dietary Energy>","protein":"<Protein>","carbs":"<Carbohydrates>","fat":"<Total Fat>","water":"<Water>"}}`;
    sec = `${dmApp() ? `<div class="card"><h2>Food from Google Health (and other apps)</h2>
      <p class="hint" style="margin-top:0">Apple only lets DoctorMe read Health itself on an install signed with a paid developer account. On yours (a free Apple ID) a Shortcut reads Health and hands it to DoctorMe on this iPhone, offline:</p>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>App</b> → <b>DoctorMe</b> → <b>Is Opened</b> → <b>Run Immediately</b>, Notify off.</li>
        <li>For each of <b>Dietary Energy, Protein, Carbohydrates, Total Fat, Water, Steps</b>: <b>Find Health Samples</b> where Type is it and Start Date is <b>today</b> → <b>Calculate Statistics</b> → <b>Sum</b>.</li>
        <li>Add DoctorMe's <b>Health data</b> action and put each sum in its field (Calories, Protein, Carbs, Fat, Water in ml, Steps). Leave out any you don't want.</li></ol>
      <p class="hint">What other apps logged shows on Fuel as <b>From Apple Health</b> and counts in calories, protein, water and the day. Meals DayPulse itself sent to Health aren't counted twice. Want it more often than when you open the app? Add the same steps to a Time of Day automation (every few hours).</p></div>` : ''}<div class="card"><h2>One silent nightly automation</h2>
      <div class="field"><span>URL</span><code>${h(U('daypulse_health_push'))}</code></div>${cp(U('daypulse_health_push'), 'URL')}
      <div class="field" style="margin-top:12px"><span>JSON body</span><code>${h(tpl)}</code></div>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>Time of Day</b> 11:45 PM, Daily → <b>Run Immediately</b>, Notify off.</li>
        <li>For <b>Steps, Active Energy, Exercise Minutes, Stand Hours</b>, and food from other apps (<b>Dietary Energy, Protein, Carbohydrates, Total Fat, Water</b>): <b>Find Health Samples</b> (Start Date is today, Group by Day) → <b>Calculate Statistics</b> Sum.</li>
        <li>For <b>HRV, Resting Heart Rate, VO₂ Max, Blood Oxygen, Weight</b>: Find Health Samples (last 1 day, sorted latest first, Limit 1).</li>
        <li>For <b>Workouts</b>: Find Health Samples → Workouts today → their names. For <b>wk</b> (each on your Map at its times): Repeat with Each → <b>Text</b> "Name|Start Date|End Date" (dates as ISO 8601) → Combine Text with New Lines. If Workouts isn't in the Type list on your iPhone, the live automation below does it instead.</li>
        <li><b>Sleep</b>: Find Health Samples → Sleep Analysis, last 2 days → <b>Start Date</b> and <b>End Date</b> → Format Date ISO 8601 → into <b>ss</b> and <b>se</b>. (Already have PG27's Health Shortcut? Reuse its ss/se steps.)</li>
        <li><b>Dictionary</b> with the keys above → <b>Get Contents of URL</b>: POST, JSON, <b>k</b> = key, <b>payload</b> = Dictionary.</li></ol>
      <p class="hint">Workouts in <b>wk</b> fill only time no timer covered; a sport gets its own timer the first time (Table tennis, Running…), counted as good time.</p>
      <p class="hint">Sleep, HRV and RHR in this push are also written to PG27's health row in PG27's own format, so this one automation replaces PG27's separate Health Shortcut. Any field can be left out.</p></div>
    <div class="card"><h2>Watch workouts, live</h2>
      <p class="hint" style="margin-top:0">Your sport's timer starts when you start a workout on your Apple Watch and stops when you end it, to the minute. Needs DoctorMe 1.0.27 or later.</p>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>Apple Watch Workout</b> → <b>Starts</b>, pick the workout (Table Tennis…, or Any) → <b>Run Immediately</b>.</li>
        <li>Add the DoctorMe action <b>Watch workout</b> → Event <b>started</b>, Workout: the same name (Table Tennis).</li>
        <li>Again for <b>Ends</b> → Watch workout → Event <b>ended</b>, same name.</li></ol>
      <p class="hint">With <b>Any</b>, leave the name empty: it lands as Workout, and Ends stops whichever Watch workout is running. The iPhone's own motion (walks, runs, rides, time in a vehicle) fills untimed time by itself, with Motion &amp; Fitness allowed.</p></div>`;
  }
  if (SEC === 'screen') sec = `<div class="card"><h2>Ready-made</h2><p class="hint" style="margin:0 0 10px">Needs DP Core. On the iPad too: DP Core notices it's an iPad, and both devices are added together.</p>
      <div class="btns">${extraGet(0)}${extraGet(1)}</div>
      <ol class="steps"><li>Shortcuts → <b>Automation → + → App</b> → pick Instagram, YouTube, X, Reddit… → <b>Is Opened</b> → <b>Run Immediately</b>, <b>Notify When Run</b> off → Run Shortcut <b>DP App Opened</b>.</li><li>Again with <b>Is Closed</b> → <b>DP App Closed</b>.</li><li>Both log in the background with no banner. Your total shows on Control and the 24h map.</li></ol></div>
    <div class="card"><h2>Screen Time → time wasted</h2>
      <p class="hint" style="margin:0 0 10px">iOS never shares Screen Time with web apps or Shortcuts. What works automatically: an automation that fires when a time-sink app opens and closes. DayPulse times every session, adds them up for iPhone and iPad, paints them on the 24h map and counts them as Idle / Drift.</p>
      <div class="field"><span>URL (both automations)</span><code>${h(U('daypulse_quick_log'))}</code></div>${cp(U('daypulse_quick_log'), 'URL')}
      <div class="field" style="margin-top:12px"><span>Opened · body (iPhone)</span><code>${h(body('app_open', 1, ',"note":"Social"'))}</code></div>
      <div class="field"><span>Closed · body (iPhone)</span><code>${h(body('app_close', 1))}</code></div>
      <div class="btns">${cp(body('app_open', 1, ',"note":"Social"'), 'Opened')}${cp(body('app_close', 1), 'Closed')}</div>
      <ol class="steps"><li>Shortcuts → Automation → <b>+</b> → <b>App</b> → choose Instagram, YouTube, X, Snapchat, Reddit, Netflix… → <b>Is Opened</b> → <b>Run Immediately</b>, Notify off.</li>
        <li>Action: <b>Get Contents of URL</b>, POST, JSON body <b>Opened</b>.</li><li>Same again with <b>Is Closed</b> and body <b>Closed</b>.</li>
        <li><b>iPad:</b> the same two automations on the iPad with <b>"val": 2</b>.</li>
        <li>Want per-app totals? Make one pair per app and put the app's name in <b>note</b>.</li></ol>
      <p class="hint"><b>No need to swipe apps closed.</b> Going to the Home Screen or another app counts as closing. Locking the phone inside an app sends nothing, so a session with no close counts as your usual session (${screenModel().U} min now), and any session at most ${screenModel().L} min. Typing Apple's number in the Night Debrief fits both to your real use.</p>
      <label class="toggle"><input type="checkbox" data-ch="s-set" data-k="screenAsDrift" ${S.settings.screenAsDrift ? 'checked' : ''}><span>Count Screen Time as time wasted (Idle / Drift)</span></label>
      <label class="toggle"><input type="checkbox" data-ch="s-set" data-k="checkin" ${S.settings.checkin !== false ? 'checked' : ''}><span>Hourly check-in: ask what any untimed time was (fills a timer, or a kind of Idle / Drift)</span></label>
      <label class="field"><span>Daily Screen Time limit (minutes)</span><input class="in sm" type="number" data-in="s-num" data-k="screenCap" value="${S.settings.screenCap}"></label>
      <p class="hint">PG27 sees it too: DayPulse saves each day's Screen Time in your synced data, and PG27 can show it under Wasted.</p></div>`;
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
const NUMS = [['studyWeek', 'NEET PG study target (hours a week)'], ['waterGoal', 'Water goal (ml)'], ['glass', 'One glass (ml)'], ['proteinGoal', 'Protein goal (g)'], ['sleepGoal', 'Sleep goal (h)'], ['weightGoal', 'Goal weight (kg)']];
function goalsView() {
  return `<div class="shead">${back('s-main')}<h3>Goals & baseline</h3></div>
  <div class="card"><h2>Default day</h2>${seg('s-mode', S.settings.mode, [['low', '🔋 Low-Battery'], ['full', '⚡ Full-Build']])}</div>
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
ACT['s-export'] = () => backupNow();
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
export const _s = { dur, habit };
