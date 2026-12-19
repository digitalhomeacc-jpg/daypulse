// Widgets: two Home Screens of one-tap buttons (Shortcuts widgets run them in the background, no
// app opens), plus a live "Today" widget through the free Scriptable app. Every Shortcut has a
// "Get" link that opens the Cherri Playground with its code filled in; it signs it so iOS imports it.
import { ideal, wakeFor } from '../ideal.js';
import { S, h, active, showName, dur, hm, touch, today, addDays } from '../core.js';
import { copy, toast, haptic, refreshSheet, ICON } from '../ui.js';
import { ACT, CHANGE, commit, app } from '../act.js';
import * as sync from '../sync.js';
import { dpCore, button, actionMenu, layout, extras, safeName, shutdownCode, handsFree, handsFreeCode, siriCode, dpWatch } from '../shortcuts.js';
import { watchMenu } from '../tasks.js';
import { addBtn } from '../install.js';
import { windows, winLabel, shutdownMin, shutdownStats } from '../coach.js';

const appUrl = () => location.href.split('#')[0].split('?')[0];
const conf = () => { const c = sync.syncConf(); return { url: c.url, apikey: c.key }; };
const ROUTE = { reset: 'reset', sos: 'sos', debrief: 'debrief' };
export const groups = () => layout({ habits: active('habits'), moments: active('moments'), floor: active('floor'), foods: active('foods'), swaps: S.lists.swaps || [], glass: +S.settings.glass || 250 });
// Every Get goes through install.js: straight into the Shortcuts app's Add screen, the download page
// if that doesn't work on this iPhone, or the Playground for anything not signed ahead of time.
export const get = (code, label = 'Get') => addBtn(code, label);
export const coreCode = () => dpCore(conf());
export const menuCode = () => actionMenu(S.actionMap.map(a => ({ ...a, route: ROUTE[a.kind] || 'today' })), appUrl());
export const silentCode = kind => button({ name: 'DP Silent Tap', kind: `${kind}~`, color: 'gray', glyph: 'handTap' });
export const buttonCode = b => b.code || button(b);

// A picture of the two screens, so you know exactly what you're building.
export function phone(n, blocks) {
  return `<div class="phone"><div class="ph-h">Screen ${n}</div><div class="ph-g">${blocks.map(b => `<div class="wg ${b.size === 'Large' ? 'lg' : 'md'}"><div class="wg-t">${h(b.title)}</div><div class="wg-i">${b.items.map(x => `<span>${h(x)}</span>`).join('')}</div></div>`).join('')}</div></div>`;
}
const short = n => n.replace(/^DP\s*/, '');
// Apple Watch: DP Watch on the watch face. One tap → today's list → its timer starts in DayPulse and an
// Apple countdown starts on the Watch. The preview is exactly what the Watch shows right now.
function watchCard(key) {
  const W = watchMenu();
  return `<div class="card" data-key="watch"><h2>⌚ Apple Watch: one-tap timers</h2>
    <p class="hint" style="margin:0 0 10px">Tap <b>DP Watch</b> on your watch face and pick from today's list. Its timer starts here in DayPulse, counted from the moment you tapped, and an <b>Apple countdown</b> for its planned minutes starts on the Watch, so you can see it on your watch face. <b>Done</b> and <b>Stop</b> on the Watch stop it here too.</p>
    <div class="wpre" data-key="wpre"><div class="wpre-h">${h(W.wh)}</div>${W.wl.slice(0, 6).map(l => `<div class="wpre-r">${h(l)}</div>`).join('')}${W.wl.length > 6 ? `<div class="wpre-r muted">+${W.wl.length - 6} more</div>` : ''}</div>
    <div class="btns">${key ? `<button class="btn sm" data-act="s-copy" data-v="${h(key)}">Copy key</button>` : ''}${get(dpWatch(conf()), 'Get DP Watch')}</div>
    <ol class="steps"><li><b>Get DP Watch</b> → <b>Add Shortcut</b> → paste your key (copy it first).</li>
      <li>Shortcuts app → touch and hold <b>DP Watch</b> → <b>Details</b> → turn on <b>Show on Apple Watch</b>.</li>
      <li>On the Watch: touch and hold the watch face → <b>Edit</b> → Complications → <b>Shortcuts → DP Watch</b>. Put the <b>Timer</b> complication next to it: that's your countdown, always on the face.</li></ol>
    <p class="hint">The list is today as DayPulse last synced it (it syncs whenever you change something, and every few minutes while it's open). The Watch needs your iPhone nearby or Wi-Fi. If you finish on the iPhone, dismiss the Watch countdown yourself: DayPulse can't reach Apple's timer.</p></div>`;
}
// Inside the iPhone app (DoctorMe): its own widgets and Controls, no Shortcuts needed. The names are
// exactly as the phone shows them. Safari keeps the Shortcuts guide below.
export function dmWidgetsSec() {
  const li = (t, s) => `<li><b>${t}</b>${s ? ` · ${s}` : ''}</li>`;
  return `<div class="card"><details open><summary style="cursor:pointer;font-weight:700">Home Screen</summary>
    <p class="hint" style="margin:8px 0 10px">Long-press the Home Screen → <b>Edit</b> → <b>Add Widget</b> → <b>DoctorMe</b>. Each one is a different job, not a different size of the same thing.</p>
    <ol class="steps">${li('Today', 'medium or large: your to-dos and PG27\'s list for the day. Tap one: <b>Starting now</b> runs its timer, <b>Already done</b> ticks it. Each shows what you planned against what it took')}${li('Now', 'small: the one running, its clock against its plan, and Done. Nothing running: the next one, with Start and Done. <b>Medium or large: your ideal day as it happens</b>. The part you\'re in (Morning, Duty, Block 1, Gym, Close the day…) with how far along it is, what\'s next, one tap for it (Start sprint 1, + Set, Phone on the charger), and the Today strip: study against goal, your counted habit against its cap, the basics, last night\'s sleep. It turns to the next part by itself. Turn on Ideal day below')}${li('Log', 'small or medium: one tap each, with today\'s count. Edit Widget picks the buttons')}${li('Timers', 'small, medium or large: tap to start or stop. Edit Widget: DayPulse or PG27, and which timers')}${li('Day', 'medium or large: your score, planned against what it took today, and how far over plan you usually run')}${li('PG27', 'study today and the focus timer')}${li('Habit', 'small or medium: one habit (Edit Widget picks it). Today against its cap, when the next one fits your pace, its risky hours, money and 7 days. Buttons: <b>+1</b>, <b>Urge beaten</b> for that habit, and <b>Gum instead</b>')}${li('Next move', 'small, medium or large: what matters most right now, worked out from your own patterns, with its one-tap action')}${li('Routine', 'small, medium or large: a routine step by step (Edit Widget picks it; otherwise the next one due). Each step with its minutes and time, the one now counting down, done ones crossed off. <b>Start</b>, <b>Done</b> and <b>Skip</b> right on the widget')}${li('Timeline', 'medium or large: the time left till lights out, running live; the study still planned; how much is free and when (the free time runs down live while you\'re in it). Then today on one rail. To-dos, routines, PG27 lectures and duty at their times, the free time between, a line at now. Start or tick the one now')}${li('Gym', 'small, medium or large: your session set by set. The next set\'s weight and reps, a rest countdown, <b>+ Set</b> in one tap. Before you start: the next plan, with <b>Start</b>')}${li('Fuel', 'small, medium or large: protein and calories against your goals, and water. One tap logs the food that closes the gap, or a glass')}${li('Battery', 'small or medium: how full you are today, 1 to 5, in one tap, and your last 7 days')}${li('PG27 list', 'small, medium or large: today\'s revisions and new lectures. Tick one off on the widget, or tap it to open it in PG27')}${li('Exams', 'small, medium or large: every exam ahead counting down live, days and then the hours, minutes and seconds ticking. The next GT rehearsal, whether your revisions fit, weeks and Sundays left, today\'s study. Exams come from PG27 → Settings')}</ol>
    <p class="hint">Logging, ticking and "starting or done?" happen inside the widget, so it redraws at once. Starting or stopping a timer takes a moment longer: it also starts the Lock Screen timer.</p></details></div>
  <div class="card"><details><summary style="cursor:pointer;font-weight:700">Lock Screen</summary>
    <p class="hint" style="margin:8px 0 10px">Long-press the Lock Screen → <b>Customize</b> → <b>Lock Screen</b> → the widget row → <b>DoctorMe</b>.</p>
    <ol class="steps">${li('Now', 'the running clock, or what\'s next')}${li('At a glance', 'score, water, done, planned against took')}${li('Day', 'your score as a ring')}${li('Habit', 'count against cap and the next pace time')}${li('Next move')}${li('Routine', 'the step now and its countdown')}${li('Timeline', 'now and what\'s next')}${li('Gym', 'the next set and the rest countdown')}${li('Fuel', 'protein against your goal')}${li('Battery', '1 to 5 right on the Lock Screen')}${li('PG27 list', 'what\'s left to revise')}${li('Exams', 'days and the live clock to your exam')}${li('+ Water')}${li('Urge beaten', 'for one habit, named on the widget (Edit Widget picks it)')}${li('Shutdown')}${li('PG27')}</ol>
    <p class="hint">The Lock Screen timer and the Dynamic Island aren't in this list: they appear on their own when a timer runs.</p></details></div>
  <div class="card"><details><summary style="cursor:pointer;font-weight:700">Controls</summary>
    <p class="hint" style="margin:8px 0 10px">Control Center → long-press → <b>Add a Control</b> → <b>DoctorMe</b>. The same Controls go on the Lock Screen's two bottom buttons, and on the Action button: Settings → <b>Action Button</b> → <b>Controls</b> → DoctorMe.</p>
    <ol class="steps">${li('Quick log', 'then pick the button: water, a counter, a timer, a Floor item or Shutdown')}${li('+ Water')}${li('Urge beaten', 'pick the habit when you add it')}${li('Shutdown')}${li('Sleep')}${li('Duty')}${li('Floor: next')}${li('Study timer')}${li('PG27 focus')}${li('Routine: next step', 'on the Action button, one press ticks the step and starts the next')}</ol>
    <p class="hint">An urge is always logged against a habit. If a button doesn't say which (an old one), DayPulse picks the likeliest: the habit whose risky hour it is, else your last one. The toast says which.</p>
    <p class="hint">Not seeing them after installing a new build? Restart the iPhone once: iOS refreshes its list of widgets then.</p>
    <div class="btns"><button class="btn sm" data-act="s-dm">DoctorMe settings</button></div></details></div>`;
}

export function widgetsSec() {
  const G = groups(), key = sync.status.key;
  const s1 = G.filter(g => g.screen === 1).map(g => ({ size: g.size, title: g.folder, items: g.items.map(b => short(b.name)) }));
  const s2 = [{ size: 'Medium', title: 'DayPulse Today (live)', items: ['C 2/3 · ₹35', '💧 1.2/3 L', '📱 40m', 'NOW: next move'] }, ...G.filter(g => g.screen === 2).map(g => ({ size: g.size, title: g.folder, items: g.items.map(b => short(b.name)) }))];
  return `<div class="card"><h2>Two Home Screens of one-tap logging</h2>
    <p class="hint" style="margin:0 0 12px">iOS doesn't let web apps make their own widgets. Shortcuts widgets get around that: each button runs in the background from the Home Screen, logs to DayPulse and shows today's count. No app opens.</p>
    <div class="phones">${phone(1, s1)}${phone(2, s2)}</div></div>
  <div class="card"><h2>1 · DP Core (once)</h2>
    <p class="hint" style="margin:0 0 10px">The only Shortcut that holds your key. Every button runs it. When you add it, iOS asks for the key: ${key ? 'copy it first' : 'get it above first'}.</p>
    <div class="btns">${key ? `<button class="btn sm" data-act="s-copy" data-v="${h(key)}">Copy key</button>` : ''}${get(dpCore(conf()), 'Get DP Core')}</div>
    <ol class="steps"><li><b>Get</b> opens the Cherri Playground (free and open source) with the code already in.</li><li>Tap its <b>Share / Export</b> button: it signs the Shortcut, the one thing iOS requires before adding a Shortcut file.</li><li><b>Add Shortcut</b> → paste your key when asked.</li></ol></div>
  ${G.map(g => `<div class="card"><h2>${g.screen + 1} · ${h(g.folder)} <span class="end small muted">${g.size} widget · screen ${g.screen}</span></h2>
    <div class="card flush" style="margin:0">${g.items.map(b => `<div class="row" data-key="wb-${h(b.kind)}"><span class="grow"><div class="t">${h(b.name)}</div><div class="s">${b.id === 'shutdown' ? 'logs the time, starts Sleep, turns on Sleep Focus' : b.id === 'nrt' ? 'gum instead of a cigarette: counts as a beaten urge' : `logs ${h(b.kind)}`}</div></span>${get(buttonCode(b))}</div>`).join('')}</div></div>`).join('')}
  <div class="card"><h2>5 · Put them on the Home Screens</h2><ol class="steps">
    <li>Shortcuts app → <b>Shortcuts</b> → <b>New Folder</b>: <b>DP Log</b>, <b>DP Moments</b>, <b>DP Floor & Fuel</b>. Long-press each DP shortcut → <b>Move</b> into its folder.</li>
    <li>Home Screen → long-press empty space → <b>Edit → Add Widget → Shortcuts</b> → the <b>large</b> size → tap the new widget → Folder <b>DP Log</b>.</li>
    <li>Below it, a <b>medium</b> Shortcuts widget → Folder <b>DP Moments</b>. Screen 1 is full.</li>
    <li>Swipe to a new screen: <b>Scriptable</b> medium widget (step 6), then a <b>large</b> Shortcuts widget → <b>DP Floor & Fuel</b>.</li>
    <li>Optional: Control Center and Lock Screen → <b>Add a Control → Shortcuts</b> → DP Air Break or DP Beat an urge, for one-tap logging without unlocking.</li></ol></div>
  <div class="card" data-key="siri"><h2>🎙️ Siri: start a routine</h2>
    <p class="hint" style="margin:0 0 10px">Say <b>"Hey Siri, start morning routine"</b> and DayPulse opens with the player running: first step, its timer, Next. <b>"Hey Siri, start wind-down"</b> does the same at night. The live widget shows the step you're on and its countdown.</p>
    <div class="btns">${get(siriCode('Start morning routine', `${appUrl()}#play?r=morning`), 'Get "Start morning routine"')}${get(siriCode('Start wind-down', `${appUrl()}#play?r=wind`, 'darkblue', 'moon'), 'Get "Start wind-down"')}</div>
    <p class="hint">No routine saved yet? It starts the next things on today's list, back to back.</p></div>
  ${watchCard(key)}
  <div class="card"><h2>6 · Live widgets (Scriptable)</h2>
    <p class="hint" style="margin:0 0 10px"><b>It updates itself:</b> copy it once more if your widget doesn't show "You vs your usual" yet; after that, new versions arrive on their own. The large widget leads with what matters: you against your own usual by this time of day, when the next one fits your pace, screens and study today, and the last 7 days with the money. One script, every size, and you can <b>tap it</b>: a habit tile logs one (each tile shows a live stopwatch since your last one, and asks first if that was under 10 minutes ago), 💧 adds a glass, 🛡 counts an urge you beat, a Floor item ticks, <b>▶ Start</b> runs your next to-do's timer (or "I started 10 min ago") and <b>✓</b> finishes it. <b>Large</b> makes a full Home Screen page: <b>Now</b> on top (next move, next to-do with a countdown, one-tap logs, six rings for the week) and <b>Your week</b> below (duty, gym, fuel, sleep, study and clean as a dot a day, today's 24-hour bar, the Floor). A tap opens Scriptable for a moment; DayPulse picks it up next time you open it. Stealth names only; the private habit is never shown or logged from it.</p>
    <div class="btns"><button class="btn sm primary" data-act="w-copy-script">Copy widget script</button><a class="btn sm" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Get Scriptable</a></div>
    <ol class="steps"><li>Scriptable → <b>+</b> → paste → name it <b>DayPulse</b>. Allow notifications when it asks: that's how a tap tells you what it logged.${key ? ' Your key is already inside the copied script.' : ' Run it once: it asks for your key.'} Already have it? Open it, select all, paste over.</li>
      <li>Full page: on an empty Home Screen page, add the <b>Scriptable</b> widget in <b>Large</b> size twice. Touch and hold each → <b>Edit Widget</b> → Script <b>DayPulse</b>. On the bottom one, Parameter: <b>week</b>.</li>
      <li>Or a <b>medium</b> Scriptable widget for the compact view, and the rectangular one on the Lock Screen.</li></ol>
    <p class="hint"><b>Once, after this update</b> (so taps from the widget show up in its counts and stopwatches straight away): ${serverState() === 'ok' ? 'your server is up to date ✓' : `<span>${sqlBtn('Copy server update', 'link small')}</span> → <a class="link small" href="${sqlLink()}" target="_blank" rel="noopener">Supabase SQL Editor</a> → paste → <b>Run</b>.`}</p></div>
  <div class="card"><h2>If the Playground ever fails</h2><ol class="steps">
    <li><b>DP Core by hand:</b> New shortcut → <b>Get Contents of URL</b> → URL from the Back Tap tab, Method <b>POST</b>, Body <b>JSON</b>: <b>k</b> = your key, <b>kind</b> = <b>Shortcut Input</b>, <b>val</b> (Number) = 1 → <b>Show Notification</b>: Contents of URL.</li>
    <li><b>Each button:</b> New shortcut → <b>Text</b> (e.g. <code>cigs:25</code>) → <b>Run Shortcut</b> DP Core, Input = Text. Then long-press → <b>Duplicate</b> and change the text: about 15 seconds each.</li></ol></div>`;
}

export function nudgeSec() {
  const ws = windows(), T = shutdownMin(), ss = shutdownStats(7), pre = T == null ? null : (T - 10 + 1440) % 1440;
  const at12 = m => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
  return `<div class="card" data-key="shut"><h2>🌙 Shutdown</h2>
    <p class="hint" style="margin:0 0 10px">One fixed time the phone goes on the charger, across the room. Most of your evening slips happen with the phone in reach: this cuts that off at the source.${ss.nights ? ` Last 7 nights: ${ss.ok} of ${ss.nights} on time.` : ''}</p>
    ${ideal() ? `<button class="row lrow" data-act="s" data-s="ideal" data-key="shut-ideal"><span class="em">🌅</span><span class="grow"><div class="t">Shutdown ${hm(T)} tonight, from your ideal day</div><div class="s">Up at ${hm(wakeFor(addDays(today(), 1)))} tomorrow. Change both in Ideal day.</div></span></button>`
      : `<label class="field" style="margin:0"><span>Shutdown time</span><input class="in" type="time" data-ch="w-shut" value="${h(S.settings.shutdown || '')}"></label><button class="link" data-act="s" data-s="ideal" style="margin-top:6px">Or follow an ideal day →</button>`}
    <div class="btns" style="margin-top:10px">${get(shutdownCode(), 'Get DP Shutdown')}</div>
    <ol class="steps"><li>It's already in the <b>DP Moments</b> widget. Tap it: logs the time, starts Sleep, turns on <b>Sleep Focus</b>.</li>
      ${pre != null ? `<li>Reminder: <b>Automation → + → Time of Day</b> → <b>${at12(pre)}</b>, Daily → Run Immediately → <b>DP Nudge</b>. Ten minutes before, it reminds you, with how many of the last 7 nights you made it.</li>` : ''}
      <li>In the morning, <b>DP Wake Brief</b> (below) ends Sleep and tells you how last night's shutdown went.</li></ol></div>
  <div class="card"><h2>Nudges at your danger hours</h2>
    <p class="hint" style="margin:0 0 10px">DayPulse finds the 2-hour windows your own logs cluster in. A Time of Day automation asks for the nudge text; outside a window the reply is empty and nothing shows.</p>
    ${ws.length ? ws.map(w => `<div class="hstack small" style="padding:6px 0"><span>${h(w.hb.icon)}</span><span class="grow"><b>${h(showName(w.hb))}</b> · ${winLabel(w)} <span class="muted">(${w.n} of ${w.total} logs)</span></span><span class="pill warn">set ${h(`${((w.from + 23) % 24) % 12 || 12}:15${(w.from + 23) % 24 < 12 ? ' am' : ' pm'}`)}</span></div>`).join('')
      : `<p class="small muted" style="margin:0 0 6px">No danger window yet: that needs 5+ logs in 3 weeks with 30% inside one 2-hour window. Make the automation anyway at 9:15 pm; it stays silent until the data says something real.</p>`}
    <div class="btns" style="margin-top:8px">${get(button(extras[2]), 'Get DP Nudge')}${get(button(extras[3]), 'Get DP Wake Brief')}</div>
    <ol class="steps"><li>Shortcuts → <b>Automation → + → Time of Day</b> → the time above, Daily → <b>Run Immediately</b> → Run Shortcut <b>DP Nudge</b>.</li>
      <li>Wake brief: <b>Automation → + → Alarm → Is Stopped</b> → Run Immediately → <b>DP Wake Brief</b>. When you stop your alarm it shows the first move you pinned last night and PG27's duty for the day.</li></ol></div>
  ${handsFreeCard()}`;
}
// Hands-free: a place or the charger logs for you.
export const handsFreeCard = () => `<div class="card" data-key="free"><h2>📍 Hands-free logging</h2>
    <p class="hint" style="margin:0 0 10px">Arrive at the hospital → Duty starts; leave → it ends. The same for the gym. The charger between 10:30 pm and 4 am runs your Shutdown.</p>
    <div class="btns" style="margin-top:8px;flex-wrap:wrap">${handsFree.map(x => get(handsFreeCode(x), x.name.replace(/^DP /, ''))).join('')}</div>
    <ol class="steps"><li>Shortcuts → <b>Automation → + → Arrive</b> (or <b>Leave</b>) → Location → the place → <b>Run Immediately</b> → Run Shortcut <b>DP At Hospital</b> (and the others).</li>
      <li><b>+ → Charger → Is Connected</b> → Run Immediately → <b>DP Night Charger</b>.</li></ol></div>`;

/* ---------- the Scriptable script ---------- */
/* ---------- the one-time server update for the full-page widget ---------- */
// Copied from tools/daypulse_supabase.sql itself, so there is one source. Loaded ahead of time:
// iOS only lets a tap copy text straight away.
let SQLW = null, sqlBusy = false, srv = '';
function warmSql() {
  if (SQLW || sqlBusy) return; sqlBusy = true;
  fetch('tools/daypulse_supabase.sql', { cache: 'no-cache' }).then(r => r.ok ? r.text() : Promise.reject(new Error(r.status))).then(t => {
    const g = 'grant execute on function public.daypulse_widget(text) to anon, authenticated;', a = t.indexOf('create or replace function public.daypulse_widget'), b = t.indexOf(g);
    if (a >= 0 && b > a) SQLW = `-- DayPulse: update for the full-page widget. Safe to run again.\n${t.slice(a, b)}${g}\n`;
  }).catch(() => {}).finally(() => { sqlBusy = false; });
}
// Is the server already updated? The new widget reply carries "snap" (null until DayPulse syncs today).
export function serverState() {
  const key = sync.status.key;
  if (!srv && key) {
    srv = 'checking'; const c = conf();
    fetch(`${c.url}/rest/v1/rpc/daypulse_widget?apikey=${c.apikey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: key }) })
      .then(r => r.json()).then(j => { srv = j && 'snap' in j && j.wv >= 4 ? 'ok' : j?.error ? 'err' : 'old'; }, () => { srv = 'err'; }).finally(() => refreshSheet());
  }
  return srv;
}
// Back from the Supabase SQL Editor: check again.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && srv === 'old') { srv = ''; refreshSheet(); } });
export const sqlLink = () => { const ref = (conf().url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1]; return ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : 'https://supabase.com/dashboard'; };
export function sqlBtn(label = 'Copy Server Update', cls = 'btn sm') { warmSql(); return `<button class="${cls}" data-act="w-copy-sql">${ICON.copy}<span>${label}</span></button>`; }
ACT['w-copy-sql'] = () => { if (!SQLW) { warmSql(); return toast('Getting it. Tap again in a moment.'); } copy(SQLW, 'Server update copied'); haptic(); srv = ''; };

// The widget itself (everything after the key). It is served from this site as
// widget/daypulse-widget.js: the script you copy into Scriptable fetches the newest one (at most every
// 3 hours) and keeps a copy, so the widget improves without copying the script again.
export const WIDGET_V = 4;
export const widgetUrl = () => `${appUrl()}widget/daypulse-widget.js`;
export const widgetFile = () => `// DAYPULSE_WIDGET ${WIDGET_V}: DayPulse's Home Screen widget. The DayPulse script in Scriptable runs this.
` + widgetBody();
export function scriptableScript(key) {
  const c = conf();
  return `// DayPulse · live widgets for Scriptable. Stealth names only; the private habit is never shown.
// Tap the widget: a habit row logs one (it asks first if you logged one under 10 min ago), 💧 adds
// a glass, 🛡 counts an urge you beat, a Floor item ticks, ▶ / ✓ start or finish your next to-do.
// Small, Medium, Large (Parameter empty = Now, "week" = Your week) and the Lock Screen.
// It keeps itself up to date: the newest widget comes from DayPulse's site, the copy below is used offline.
const API = "${c.url}/rest/v1/rpc/", AK = "?apikey=${c.apikey}";
let KEY = "${key || ''}";
if (!KEY) KEY = Keychain.contains("daypulse_key") ? Keychain.get("daypulse_key") : "";
if (!KEY && !config.runsInWidget) {
  const a = new Alert(); a.title = "DayPulse key"; a.message = "DayPulse → Settings → Widgets & Shortcuts → Copy key";
  a.addTextField("key"); a.addAction("Save"); await a.present();
  KEY = a.textFieldValue(0).trim(); if (KEY) Keychain.set("daypulse_key", KEY);
}
const SRC = "${widgetUrl()}", BUILT = ${WIDGET_V};
const LFM = FileManager.local(), CODE = LFM.joinPath(LFM.documentsDirectory(), "daypulse-widget-code.js");
const verOf = s => { const m = /^\\/\\/ DAYPULSE_WIDGET (\\d+)/.exec(s || ""); return m ? Number(m[1]) : 0; };
let code = null; try { if (LFM.fileExists(CODE)) code = LFM.readString(CODE); } catch (e) {}
let age = 1e12; try { age = Date.now() - LFM.modificationDate(CODE).getTime(); } catch (e) {}
if (!verOf(code) || (config.runsInWidget && age > 3 * 3600 * 1000)) {
  try {
    const r = new Request(SRC + "?h=" + Math.floor(Date.now() / 3600000)); r.timeoutInterval = 6;
    const s = await r.loadString();
    if (verOf(s) && s.indexOf("async function draw") > 0) { code = s; try { LFM.writeString(CODE, s); } catch (e) {} }
  } catch (e) {}
}
// A newer widget from the site runs; if it can't, or nothing newer is there, the copy built in below does.
let ran = false;
if (verOf(code) > BUILT) { try { await new (Object.getPrototypeOf(async function () {}).constructor)("KEY", "API", "AK", code)(KEY, API, AK); ran = true; } catch (e) { console.error(e); } }
if (!ran) await builtin();
async function builtin() {
${widgetBody()}
}
`;
}
export function widgetBody() {
  return `const Q = args.queryParameters || {};
const SELF = URLScheme.forRunningScript();
const go = (a, o) => { let u = SELF + "?a=" + a; for (const k in (o || {})) if (o[k] != null) u += "&" + k + "=" + encodeURIComponent(o[k]); return u; };
// What this phone tapped since DayPulse last synced: shown straight away, then DayPulse takes over.
const FM = FileManager.local(), MEM = FM.joinPath(FM.documentsDirectory(), "daypulse-widget.json");
let mem = {}; try { if (FM.fileExists(MEM)) mem = JSON.parse(FM.readString(MEM)) || {}; } catch (e) { mem = {}; }
mem.taps = mem.taps || {}; mem.done = mem.done || {};
const keep = () => { try { FM.writeString(MEM, JSON.stringify(mem)); } catch (e) {} };
const dayKey = () => { const n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0"); };
const rpc = async (fn, body) => { const r = new Request(API + fn + AK); r.method = "POST"; r.headers = { "Content-Type": "application/json" }; r.body = JSON.stringify(body); r.timeoutInterval = 15; return r; };
const load = async () => { const r = await rpc("daypulse_widget", { k: KEY }); return await r.loadJSON(); };
const log = async (kind, val, note) => { const r = await rpc("daypulse_quick_log", { k: KEY, kind: kind, val: val == null ? 1 : val, note: note || "" }); let s = await r.loadString(); try { s = JSON.parse(s); } catch (e) {} return String(s || "ok"); };
const dur = m => { m = Math.max(0, Math.round(m)); const H = Math.floor(m / 60), M = m % 60; return H ? H + "h " + String(M).padStart(2, "0") + "m" : M + "m"; };
const at12 = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; const H = Math.floor(m / 60); return ((H % 12) || 12) + ":" + String(m % 60).padStart(2, "0") + (H < 12 ? " am" : " pm"); };
const clock = ms => { const t = new Date(ms); return at12(t.getHours() * 60 + t.getMinutes()); };
const ago = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : dur(m) + " ago"; };
const minNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const atToday = m => { const t = new Date(); t.setHours(0, 0, 0, 0); return new Date(t.getTime() + m * 60000); };
// Shares of a shared one show as fractions: ½, 1⅓.
const FR = [[1 / 2, "½"], [1 / 3, "⅓"], [2 / 3, "⅔"], [1 / 4, "¼"], [3 / 4, "¾"], [1 / 5, "⅕"], [2 / 5, "⅖"], [3 / 5, "⅗"], [4 / 5, "⅘"], [1 / 6, "⅙"], [5 / 6, "⅚"]];
const qty = n => { n = Number(n) || 0; const w = Math.floor(n + 1e-6), f = n - w; if (f < 0.006) return String(w); const g = FR.find(p => Math.abs(p[0] - f) < 0.006); return g ? (w || "") + g[1] : String(Math.round(n * 100) / 100); };
const val = x => x.unit === "min" ? dur(x.n) : qty(x.n);
const capOf = x => x.unit === "min" ? dur(x.cap) : String(x.cap);
const over = x => Number(x.cap) > 0 && Number(x.n) > Number(x.cap);
const lastOf = (x, snap) => Math.max(Number(x.last) || 0, Number(snap && snap.last && snap.last[x.id]) || 0, Number(mem.taps[x.id]) || 0) || null;
const banner = async (title, body) => { try { const n = new Notification(); n.title = title; n.body = body || ""; n.threadIdentifier = "daypulse"; await n.schedule(); } catch (e) {} };
const sorry = async e => { const a = new Alert(); a.title = "Not logged"; a.message = "No connection right now. Nothing was saved: tap it again in a moment."; a.addAction("OK"); await a.present(); };

/* ---------- a tap on the widget opens this script with ?a=… ---------- */
async function act(a) {
  let d = null; try { d = await load(); if (d && d.error) d = null; } catch (e) {}
  const hs = d && d.habits ? d.habits.filter(x => !x.vault && !x.quiet) : [], snap = d && d.snap && d.snap.v >= 3 ? d.snap : null;
  try {
    if (a === "log") {
      const x = hs.find(y => y.id === Q.h); if (!x) return;
      const last = lastOf(x, snap);
      // Sometimes shared (a J): who with? Each one counts once; the group size is mapped with it.
      if (x.unit !== "min" && (x.share || (snap && (snap.sh || []).indexOf(x.id) >= 0))) {
        const al = new Alert(); al.title = x.icon + " " + x.name + " · " + val(x) + " today";
        al.message = "Who with?" + (last && Date.now() - last < 15 * 60000 ? "\\nYou logged one " + ago(last) + " (" + clock(last) + ")." : "");
        const N = [1, 2, 3, 4, 5];
        for (const k of N) al.addAction(k === 1 ? "🧍 Alone" : "👥 " + (k === 5 ? "5 or more of us" : k + " of us"));
        al.addCancelAction("Cancel");
        const i = await al.presentAlert(); if (i < 0) return;
        const k = N[i], r = await log(x.id + ":w" + k, 1);
        mem.taps[x.id] = Date.now(); keep();
        await banner(x.icon + " " + x.name, r + (last ? " · last one was " + clock(last) : ""));
        return;
      }
      if (last && Date.now() - last < 10 * 60000 && x.unit !== "min") {
        const al = new Alert(); al.title = x.icon + " " + x.name + " · " + val(x) + " today";
        al.message = "You logged one " + ago(last) + " (" + clock(last) + "). Another one?";
        al.addAction("Yes, log another"); al.addCancelAction("No, that was it");
        if (await al.presentAlert() < 0) return;
      }
      const r = await log(x.id); mem.taps[x.id] = Date.now(); keep();
      await banner(x.icon + " " + x.name, r + (last ? " · last one was " + clock(last) : ""));
    } else if (a === "water") {
      const r = await log("water"); await banner("💧 Water", r);
    } else if (a === "urge") {
      const r = await log("urge_resisted"); await banner("🛡 Urge beaten", r);
    } else if (a === "floor") {
      const r = await log("floor:" + Q.f); await banner("✓ " + (Q.n || "Floor"), r);
      mem.done["f:" + Q.f] = dayKey(); keep();
    } else if (a === "task") {
      const al = new Alert(); al.title = (Q.i ? Q.i + " " : "") + Q.n;
      al.message = (Q.e ? Q.e + " min. " : "") + "Its timer runs in DayPulse from the time you pick.";
      al.addAction("▶ Start now"); al.addAction("I started 10 min ago"); al.addAction("I started 30 min ago"); al.addCancelAction("Not now");
      const i = await al.presentAlert(); if (i < 0) return;
      const back = [0, 10, 30][i];
      await log("task", 1, Q.k + (back ? "@" + back : ""));
      mem.run = { k: Q.k, n: Q.n, i: Q.i, e: Q.e ? Number(Q.e) : null, a: Date.now() - back * 60000, t: Date.now(), d: dayKey() }; keep();
      await banner("▶ " + Q.n, "Timer on since " + clock(mem.run.a) + ". Tap ✓ on the widget when you're done.");
    } else if (a === "done") {
      await log("task_done", 1, Q.k);
      mem.done[Q.k] = dayKey(); if (mem.run && mem.run.k === Q.k) mem.run = null; keep();
      await banner("✓ " + (Q.n || "Done"), "Ticked. DayPulse keeps the minutes.");
    } else if (a === "week" && snap && snap.wk) {
      const W = snap.wk, col = (new Date().getDay() + 6) % 7;
      const open = W.p.filter(p => p[2][col] === 3).map(p => p[0] + " " + p[1]);
      const al = new Alert(); al.title = "Doctor mode · " + (W.s == null ? "–" : W.s + "%") + " this week";
      al.message = W.p.map(p => p[0] + " " + p[1] + "  " + fmt(p[3]) + "/" + p[4]).join("\\n") + (open.length ? "\\n\\nStill open today: " + open.join(", ") : "") + (W.ls != null ? "\\n\\nLast week: " + W.ls + "%" : "");
      al.addAction("OK"); await al.present();
    } else {
      // The menu: everything the widget can do, in one list.
      const opts = [], run = runOf(snap);
      const nx = nextOf(snap);
      if (run) opts.push(["✓ Done: " + run.n, () => { Q.k = run.k; Q.n = run.n; return act("done"); }]);
      else if (nx) opts.push(["▶ Start: " + nx.n, () => { Q.k = nx.k; Q.n = nx.n; Q.i = nx.i; Q.e = nx.e; return act("task"); }]);
      for (const x of hs) if (x.unit !== "min") { const l = lastOf(x, snap); opts.push([x.icon + (x.share || (snap && (snap.sh || []).indexOf(x.id) >= 0) ? " + " : " +1 ") + x.name + " · " + val(x) + " today" + (l ? " · last " + ago(l) : ""), () => { Q.h = x.id; return act("log"); }]); }
      opts.push(["💧 +1 glass of water", () => act("water")], ["🛡 I beat an urge", () => act("urge")]);
      const fdone = new Set((d && d.floorIds) || []);
      for (const f of (snap && snap.floor) || []) if (!fdone.has(f.id) && mem.done["f:" + f.id] !== dayKey()) opts.push(["○ " + (f.i ? f.i + " " : "") + f.n, () => { Q.f = f.id; Q.n = f.n; return act("floor"); }]);
      if (snap && snap.wk) opts.push(["Doctor mode · this week", () => act("week")]);
      const al = new Alert(); al.title = "DayPulse"; if (d && d.next) al.message = "Now: " + d.next;
      for (const o of opts) al.addAction(o[0]); al.addCancelAction("Close");
      const i = await al.presentSheet(); if (i >= 0) await opts[i][1]();
    }
  } catch (e) { await sorry(e); }
}
const fmt = n => String(Math.round(n * 10) / 10);
// The timer a to-do is on: DayPulse's last sync, or a ▶ tapped here since.
function runOf(snap) {
  const m = mem.run && mem.run.d === dayKey() ? mem.run : null;
  if (m && snap && Number(snap.at) > (m.t || m.a) + 90000) { mem.run = null; keep(); return snap.task; }
  return m || (snap && snap.task) || null;
}
function todoOf(snap) {
  return ((snap && snap.todo) || []).map(t => Object.assign({}, t, { ok: t.ok || mem.done[t.k] === dayKey() ? 1 : 0 }));
}
function nextOf(snap) {
  const open = todoOf(snap).filter(t => !t.ok), nm = minNow();
  return open.find(t => t.w) || open.filter(t => t.at != null && t.at >= nm - 30).sort((a, b) => a.at - b.at)[0] || open.find(t => t.at == null) || open[0] || null;
}

if (Q.a && !config.runsInWidget) {
  await act(Q.a);
  Script.complete();
} else {
  await draw();
}

async function draw() {
// Colours keep working when the Home Screen is set to Clear or Tinted: iOS then paints everything in
// one colour and keeps only its opacity, so fills are see-through (a solid fill turns into a white block).
const C = { bg: new Color("#1c1c1e"), card: new Color("#ffffff", 0.1), track: new Color("#ffffff", 0.14), text: Color.white(), muted: new Color("#ebebf5", 0.6), faint: new Color("#ebebf5", 0.35), accent: new Color("#4cc9c0"), bad: new Color("#ff453a"), warn: new Color("#ff9f0a"), sky: new Color("#64d2ff"), pill: new Color("#4cc9c0", 0.22) };
const PC = { "Duty": "#64d2ff", "Gym": "#ff9f0a", "Fuel": "#30d158", "Sleep": "#bf5af2", "Study": "#4cc9c0", "Clean": "#ffd60a" };
let d = null, err = "";
try { d = await load(); if (d.error) { err = d.error; d = null; } } catch (e) { err = "offline"; }
const fam = config.widgetFamily || (args.widgetParameter ? "large" : "medium");
const pr = String(args.widgetParameter || "").trim().toLowerCase();
const page = pr.startsWith("d") || pr.startsWith("w") || pr === "2" ? "week" : "now";
const w = new ListWidget(); w.backgroundColor = C.bg; w.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
const txt = (s, t, size, color, weight, lines) => { const x = s.addText(String(t)); x.font = weight === "bold" ? Font.boldRoundedSystemFont(size) : weight === "semi" ? Font.semiboldSystemFont(size) : weight === "heavy" ? Font.heavySystemFont(size) : Font.systemFont(size); x.textColor = color; x.lineLimit = lines || 1; x.minimumScaleFactor = 0.7; return x; };
const hstack = (s, sp) => { const x = s.addStack(); x.layoutHorizontally(); x.centerAlignContent(); if (sp != null) x.spacing = sp; return x; };
const vstack = (s, sp) => { const x = s.addStack(); x.layoutVertically(); if (sp != null) x.spacing = sp; return x; };
const timer = (s, date, size, color) => { const t = s.addDate(date); t.applyTimerStyle(); t.font = Font.semiboldSystemFont(size); t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t; };
const pill = (s, label, url, color) => { const p = hstack(s); p.backgroundColor = color || C.pill; p.cornerRadius = 11; p.setPadding(5, 10, 5, 10); txt(p, label, 12, C.text, "semi"); if (url) p.url = url; return p; };
// A rounded progress bar, drawn as an image.
const bar = (s, frac, color, width, h) => {
  const g = new DrawContext(); g.size = new Size(width, h); g.opaque = false; g.respectScreenScale = true;
  const t = new Path(); t.addRoundedRect(new Rect(0, 0, width, h), h / 2, h / 2); g.addPath(t); g.setFillColor(C.track); g.fillPath();
  const f = Math.max(0, Math.min(1, frac || 0));
  if (f > 0) { const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(h, width * f), h), h / 2, h / 2); g.addPath(p); g.setFillColor(color); g.fillPath(); }
  const img = s.addImage(g.getImage()); img.imageSize = new Size(width, h); return img;
};
// A progress ring with a number in it.
const ring = (s, frac, size, color, label, sub) => {
  const g = new DrawContext(); g.size = new Size(size, size); g.opaque = false; g.respectScreenScale = true;
  const lw = Math.max(4, Math.round(size / 9)), c = size / 2, r = c - lw / 2 - 1;
  const pt = f => { const t = -Math.PI / 2 + 2 * Math.PI * f; return new Point(c + r * Math.cos(t), c + r * Math.sin(t)); };
  const arc = (f, col) => {
    if (f <= 0) return; const p = new Path(), n = Math.max(2, Math.ceil(90 * f));
    for (let i = 0; i <= n; i++) { if (i) p.addLine(pt(f * i / n)); else p.move(pt(0)); }
    g.addPath(p); g.setStrokeColor(col); g.setLineWidth(lw); g.strokePath();
    if (f < 1) { g.setFillColor(col); for (const e of [pt(0), pt(f)]) g.fillEllipse(new Rect(e.x - lw / 2, e.y - lw / 2, lw, lw)); }
  };
  arc(1, C.track); arc(Math.max(0, Math.min(1, frac || 0)), color);
  g.setTextAlignedCenter(); g.setTextColor(C.text); g.setFont(Font.boldRoundedSystemFont(Math.round(size * (sub ? 0.27 : 0.3))));
  g.drawTextInRect(label, new Rect(0, c - size * (sub ? 0.24 : 0.18), size, size * 0.34));
  if (sub) { g.setTextColor(C.muted); g.setFont(Font.semiboldSystemFont(Math.round(size * 0.14))); g.drawTextInRect(sub, new Rect(0, c + size * 0.07, size, size * 0.2)); }
  const img = s.addImage(g.getImage()); img.imageSize = new Size(size, size); return img;
};
// The doctor week: six rows (duty, gym, fuel, sleep, study, clean), a dot per day.
const weekGrid = (s, wk, width, rowH) => {
  const head = 13, lw = 62, cw = 34, cell = (width - lw - cw) / 7, H = head + wk.p.length * rowH, col = (new Date().getDay() + 6) % 7;
  const g = new DrawContext(); g.size = new Size(width, H); g.opaque = false; g.respectScreenScale = true;
  g.setFont(Font.semiboldSystemFont(9)); g.setTextAlignedCenter();
  "MTWTFSS".split("").forEach((l, i) => { g.setTextColor(i === col ? C.accent : C.faint); g.drawTextInRect(l, new Rect(lw + cell * i, 0, cell, 12)); });
  wk.p.forEach((p, r) => {
    const y = head + r * rowH, cy = y + rowH / 2, dot = Math.min(10, rowH - 5), pc = new Color(PC[p[1]] || "#4cc9c0");
    g.setTextAlignedLeft(); g.setTextColor(C.muted); g.setFont(Font.semiboldSystemFont(11)); g.drawTextInRect(p[0] + " " + p[1], new Rect(0, cy - 7, lw, 14));
    p[2].forEach((v, i) => {
      const cx = lw + cell * i + cell / 2, R = new Rect(cx - dot / 2, cy - dot / 2, dot, dot);
      if (v === 1) { g.setFillColor(pc); g.fillEllipse(R); }
      else if (v === 2) { g.setFillColor(new Color(PC[p[1]] || "#4cc9c0", 0.45)); g.fillEllipse(R); }
      else if (v === 0) { g.setStrokeColor(new Color("#ff453a", 0.85)); g.setLineWidth(1.5); g.strokeEllipse(R); }
      else if (v === 3) { g.setStrokeColor(pc); g.setLineWidth(1.5); g.strokeEllipse(R); }
      else if (v === 5) { g.setStrokeColor(C.warn); g.setLineWidth(1.5); g.strokeEllipse(R); }
      else if (v === 4) { g.setFillColor(C.faint); g.fillRect(new Rect(cx - 3, cy - 0.75, 6, 1.5)); }
      else { g.setFillColor(C.track); g.fillEllipse(new Rect(cx - 1.5, cy - 1.5, 3, 3)); }
    });
    g.setTextAlignedRight(); g.setFont(Font.semiboldSystemFont(10)); g.setTextColor(p[3] >= p[4] && p[4] > 0 ? C.accent : C.muted);
    g.drawTextInRect(fmt(p[3]) + "/" + p[4], new Rect(width - cw, cy - 6, cw, 12));
  });
  const img = s.addImage(g.getImage()); img.imageSize = new Size(width, H); return img;
};
// The week as six small rings (duty, gym, fuel, sleep, study, clean): how far to this week's goal.
const pillarRings = (s, wk, width) => {
  const n = wk.p.length, cell = width / n, R = 30, H = R + 14, g = new DrawContext(); g.size = new Size(width, H); g.opaque = false; g.respectScreenScale = true;
  wk.p.forEach((p, i) => {
    const cx = cell * i + cell / 2, cy = R / 2, lw = 3.5, r = R / 2 - lw / 2, f = p[4] ? Math.min(1, p[3] / p[4]) : 0, col = new Color(PC[p[1]] || "#4cc9c0");
    const pt = t => { const a = -Math.PI / 2 + 2 * Math.PI * t; return new Point(cx + r * Math.cos(a), cy + r * Math.sin(a)); };
    const arc = (t, c) => { if (t <= 0) return; const P = new Path(), k = Math.max(2, Math.ceil(60 * t)); for (let j = 0; j <= k; j++) { if (j) P.addLine(pt(t * j / k)); else P.move(pt(0)); } g.addPath(P); g.setStrokeColor(c); g.setLineWidth(lw); g.strokePath(); };
    arc(1, C.track); arc(f, col);
    g.setTextAlignedCenter(); g.setFont(Font.systemFont(13)); g.setTextColor(C.text); g.drawTextInRect(p[0], new Rect(cx - R / 2, cy - 9, R, 18));
    g.setFont(Font.semiboldSystemFont(10)); g.setTextColor(f >= 1 ? C.accent : C.muted); g.drawTextInRect(fmt(p[3]) + "/" + p[4], new Rect(cx - cell / 2, R + 2, cell, 12));
  });
  const img = s.addImage(g.getImage()); img.imageSize = new Size(width, H); return img;
};
// Content width: the widget's width on this iPhone (Medium and Large share it), minus padding.
let SW = 390; try { SW = Math.min(Device.screenSize().width, Device.screenSize().height); } catch (e) {}
const WW = SW >= 428 ? 364 : SW >= 414 ? 360 : SW >= 390 ? 338 : SW >= 375 ? 329 : 292, W = WW - 28;

if (!d) {
  txt(w, "DayPulse", 13, C.accent, "bold"); txt(w, err || "No data", 12, C.muted);
  if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium(); Script.complete(); return;
}
w.url = go("menu");
const hs = d.habits.filter(x => !x.vault && !x.quiet);
const snap = d.snap && d.snap.v >= 2 ? d.snap : null, s3 = snap && snap.v >= 3 ? snap : null;
const fresh = snap && Number(snap.at) > Date.now() - 3 * 3600 * 1000;
const run = s3 ? runOf(s3) : null, nx = s3 ? nextOf(s3) : null, wk = s3 && s3.wk;
const fl = d.floor, flFrac = fl.total ? fl.done / fl.total : 0;
const score = wk && wk.s != null ? wk.s + "%" : null;
const delta = wk && wk.s != null && wk.ls != null ? wk.s - wk.ls : null;
const nowText = d.next || (fresh && snap.next) || "";
// The to-do line: a timer that's on, or the next one with a countdown.
const taskLine = (s, big, cw) => {
  // Fixed widths: a live timer on iOS takes all the room it's given, so it gets a set width.
  const card = hstack(s, 8); card.backgroundColor = C.card; card.cornerRadius = 14; card.setPadding(7, 10, 7, 8); card.size = new Size(cw, 0);
  const vw = cw - 18 - (big ? 26 : 22) - 16 - (big ? 74 : 34);
  const btn = (label, url) => { if (big) pill(card, label, url); else { const b = hstack(card); b.backgroundColor = C.pill; b.cornerRadius = 15; b.size = new Size(34, 30); txt(b, label.split(" ")[0], 14, C.text, "bold"); b.url = url; } };
  const pl = s3 && s3.play && s3.play.d === dayKey() ? s3.play : null;
  if (pl) {
    // A routine playing: its step, n of N, and the step's countdown.
    txt(card, pl.si || pl.i || "▶", big ? 18 : 15, C.text);
    const v = vstack(card, 1); v.size = new Size(vw, 0); txt(v, pl.s, big ? 14 : 13, C.text, "semi");
    const r2 = hstack(v, 3); r2.size = new Size(vw, 0); txt(r2, pl.n + " · " + pl.k + "/" + pl.of + (pl.end && pl.end > Date.now() ? " ·" : ""), 11, C.accent, "semi");
    if (pl.end && pl.end > Date.now()) timer(r2, new Date(pl.end), 11, C.accent);
    card.addSpacer();
  } else if (run) {
    txt(card, run.i || "▶", big ? 18 : 15, C.text);
    const v = vstack(card, 1); v.size = new Size(vw, 0); txt(v, run.n, big ? 14 : 13, C.text, "semi");
    const r2 = hstack(v, 3); r2.size = new Size(vw, 0); txt(r2, "▶ on" + (run.e ? " · " + dur(run.e) + " plan ·" : ""), 11, C.accent, "semi"); timer(r2, new Date(run.a), 11, C.accent);
    btn("✓ Done", go("done", { k: run.k, n: run.n }));
    card.url = go("done", { k: run.k, n: run.n });
  } else if (nx) {
    txt(card, nx.i || "•", big ? 18 : 15, C.text);
    const v = vstack(card, 1); v.size = new Size(vw, 0); txt(v, nx.n, big ? 14 : 13, C.text, "semi");
    const r2 = hstack(v, 3), nm = minNow(); r2.size = new Size(vw, 0);
    if (nx.w) txt(r2, "☀️ First thing" + (nx.e ? " · " + dur(nx.e) : ""), 11, C.muted, "semi");
    else if (nx.at != null && nx.at > nm) { txt(r2, at12(nx.at) + " · in", 11, C.muted, "semi"); timer(r2, atToday(nx.at), 11, C.text); }
    else if (nx.at != null) txt(r2, "Was " + at12(nx.at) + " · still on?", 11, C.warn, "semi");
    else { const todo = todoOf(s3); txt(r2, "To do · " + todo.filter(t => t.ok).length + " of " + todo.length + " done" + (nx.e ? " · " + dur(nx.e) : ""), 11, C.muted, "semi"); }
    btn("▶ Start", go("task", { k: nx.k, n: nx.n, i: nx.i, e: nx.e }));
    card.url = go("task", { k: nx.k, n: nx.n, i: nx.i, e: nx.e });
  } else {
    const todo = todoOf(s3);
    txt(card, todo.length ? "✓" : "＋", 15, C.accent, "bold");
    txt(card, todo.length ? "All " + todo.length + " to-dos done today" : "Nothing planned. Plan tomorrow tonight in DayPulse.", 12, C.muted, "semi", 2);
    card.addSpacer();
  }
  return card;
};
// A habit tile: today's count, the cap, and a stopwatch since the last one. Tap = log one.
const tile = (row, x, tw, small) => {
  const o = row.addStack(); o.size = new Size(tw, 0); o.backgroundColor = C.card; o.cornerRadius = 12; o.url = go("log", { h: x.id });
  const s = vstack(o, 2); s.setPadding(7, 8, 7, 6); o.addSpacer();
  const top = hstack(s, 3); txt(top, x.icon, small ? 13 : 14, C.text); txt(top, val(x), small ? 15 : 17, over(x) ? C.bad : C.text, "bold");
  txt(s, x.name, 9, C.muted);
  bar(s, Number(x.cap) ? Number(x.n) / Number(x.cap) : 0, over(x) ? C.bad : C.accent, tw - 14, 3);
  const l = x.unit === "min" ? null : lastOf(x, snap);
  const b = hstack(s, 2); b.size = new Size(tw - 14, 0);
  if (l && Date.now() - l < 864e5) { txt(b, "⏱", 9, C.faint); timer(b, new Date(l), 9, Date.now() - l < 10 * 60000 ? C.warn : C.faint); }
  else txt(b, x.unit === "min" ? "cap " + capOf(x) : "none today · +1", 9, C.faint);
};
const actTile = (row, tw, icon, big, label, url, frac, color) => {
  const o = row.addStack(); o.size = new Size(tw, 0); o.backgroundColor = C.card; o.cornerRadius = 12; o.url = url;
  const s = vstack(o, 2); s.setPadding(7, 8, 7, 6); o.addSpacer();
  const top = hstack(s, 3); txt(top, icon, 14, C.text); txt(top, big, 15, C.text, "bold");
  txt(s, label, 9, C.muted);
  if (frac != null) bar(s, frac, color, tw - 14, 3);
  txt(s, "tap +1", 9, C.faint);
};
const header = (s, title) => {
  const top = hstack(s, 6); top.url = go("menu");
  txt(top, title, 14, C.accent, "bold"); if (snap && snap.lvl) txt(top, snap.lvl, 11, C.faint, "semi"); top.addSpacer();
  if (score) { const p = hstack(top, 3); p.url = go("week"); txt(p, "🩺 " + score, 12, C.text, "semi"); if (delta) txt(p, (delta > 0 ? "↑" : "↓") + Math.abs(delta), 11, delta > 0 ? C.accent : C.warn, "semi"); }
  return top;
};

// Insight: your usual running total at this half hour (28 tracked days), and pace worked out live.
const ins = (s3 && s3.ins) || [];
const insOf = id => ins.find(i => i.id === id) || null;
const dayStart0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t.getTime(); };
const usualNow = I => I && I.days >= 2 ? I.u[Math.min(47, Math.floor(minNow() / 30))] : null;
const paceW = (x, I) => {
  if (!I || !I.pe || !(I.cap > 0)) return null;
  const now = Date.now(), n = Number(x.n) || 0, left = Math.max(0, Math.floor(I.cap - n));
  let last = lastOf(x, snap); if (last && last < dayStart0()) last = null;
  const from = last != null ? last : Math.min(I.pu || now, now);
  const even = left ? (I.pe - from) / 60000 / (left + 1) : 0;
  const gap = left ? Math.max(20, Math.round(Math.max(even, Math.min(I.pm || 0, 180)) / 5) * 5) : 0;
  const next = left && from + gap * 60000 < I.pe ? from + gap * 60000 : null;
  return { left, gap, next, early: !!next && now < next, over: n >= I.cap, late: now >= I.pe };
};
// One counted habit: today, your usual by now (▲ more / ▼ fewer), and when the next one fits the pace. Tap = +1.
const vsRow = (s, x) => {
  const I = insOf(x.id), u = usualNow(I), p = paceW(x, I), n = Number(x.n) || 0, cap = Number(x.cap) || 0;
  const r = hstack(s, 8); r.url = go("log", { h: x.id }); r.backgroundColor = C.card; r.cornerRadius = 12; r.setPadding(5, 9, 5, 9); r.size = new Size(W, 0);
  txt(r, x.icon, 16, C.text);
  const a = vstack(r, 0); a.size = new Size(58, 0);
  const top = hstack(a, 1); txt(top, qty(n), 17, over(x) ? C.bad : C.text, "bold"); if (cap) txt(top, "/" + qty(cap), 10, C.muted, "semi");
  txt(a, x.name, 8, C.muted);
  const RW = 98, b = vstack(r, 0); b.size = new Size(W - 18 - 18 - 58 - 24 - RW, 0);
  if (u != null) {
    const half = v => Math.round(v * 2) / 2, dd = half(n - u);
    txt(b, "usual " + qty(half(u)) + " by now", 10, C.muted, "semi");
    txt(b, dd >= 0.5 ? "▲ " + qty(dd) + " more" : dd <= -0.5 ? "▼ " + qty(-dd) + " fewer" : "right on usual", 11, dd >= 0.5 ? C.bad : dd <= -0.5 ? C.accent : C.text, "semi");
  } else txt(b, "usual shows after 2 days", 10, C.faint);
  const c = vstack(r, 0); c.size = new Size(RW, 0);
  if (p && p.late) txt(c, "day's done", 10, C.muted, "semi");
  else if (p && p.over) { txt(c, "cap reached", 11, C.bad, "semi"); txt(c, "the next skip counts most", 8, C.muted); }
  else if (p && p.early) { txt(c, "next after " + clock(p.next), 10, C.text, "semi"); const tt = hstack(c, 2); txt(tt, "wait", 8, C.muted); timer(tt, new Date(p.next), 10, C.warn); }
  else if (p) { txt(c, "one now is on pace", 10, C.accent, "semi"); txt(c, p.left + " left · " + dur(p.gap) + " apart", 8, C.muted); }
  else if (cap && n >= cap) { txt(c, n > cap ? qty(n - cap) + " over the cap" : "cap reached", 10, C.bad, "semi"); txt(c, "the next skip counts most", 8, C.muted); }
  else { const l = lastOf(x, snap); if (l && Date.now() - l < 3 * 3600000) { txt(c, "since the last", 8, C.muted); timer(c, new Date(l), 10, C.faint); } else if (l && l >= dayStart0()) txt(c, "last one " + clock(l), 10, C.muted, "semi"); else txt(c, "none today · tap +1", 10, C.faint); }
};
// The last 7 days as bars, today's live count last, the cap as a line.
const week7 = (s, I, todayN, width, h) => {
  const V = I.d7.map(v => v == null ? 0 : v).concat([todayN]), mx = Math.max(I.cap || 0, ...V, 1), bw = width / V.length, g = new DrawContext(); g.size = new Size(width, h); g.opaque = false; g.respectScreenScale = true;
  V.forEach((v, i) => { const bh = Math.max(1.5, (v / mx) * (h - 2)), over = I.cap && v > I.cap; g.setFillColor(i === V.length - 1 ? (over ? C.bad : C.accent) : over ? new Color("#ff453a", 0.55) : C.track); const p = new Path(); p.addRoundedRect(new Rect(i * bw + 2, h - bh, bw - 4, bh), 2, 2); g.addPath(p); g.fillPath(); });
  if (I.cap) { const y = h - (I.cap / mx) * (h - 2); g.setFillColor(C.faint); g.fillRect(new Rect(0, y, width, 1)); }
  const img = s.addImage(g.getImage()); img.imageSize = new Size(width, h); return img;
};

if (fam.startsWith("accessory")) {
  if (fam === "accessoryCircular") {
    const s = vstack(w); s.centerAlignContent(); txt(s, fl.done + "/" + fl.total, 14, Color.white(), "bold"); txt(s, "Floor", 9, Color.white());
  } else if (fam === "accessoryRectangular") {
    if (run) { txt(w, (run.i || "▶") + " " + run.n, 13, Color.white(), "bold"); const r = hstack(w, 3); txt(r, "on for", 12, Color.white()); timer(r, new Date(run.a), 12, Color.white()); }
    else if (nx) { txt(w, (nx.i || "•") + " " + nx.n, 13, Color.white(), "bold"); const r = hstack(w, 3); if (nx.at != null && nx.at > minNow()) { txt(r, at12(nx.at) + " · in", 12, Color.white()); timer(r, atToday(nx.at), 12, Color.white()); } else txt(r, nx.w ? "First thing" : "Next to-do", 12, Color.white()); }
    else txt(w, "DayPulse", 13, Color.white(), "bold");
    txt(w, "Floor " + fl.done + "/" + fl.total + (score ? " · 🩺 " + score : ""), 11, Color.white());
  } else {
    const c = hs.find(x => x.unit !== "min");
    txt(w, (c ? c.icon + " " + val(c) + "/" + c.cap : "") + "  💧" + (d.water / 1000).toFixed(1) + "L", 13, Color.white(), "bold");
  }
} else if (fam === "small") {
  w.setPadding(12, 12, 12, 12);
  const top = hstack(w, 8); ring(top, flFrac, 46, flFrac >= 1 ? C.accent : C.sky, fl.done + "/" + fl.total, "floor");
  const v = vstack(top, 2); txt(v, "DayPulse", 12, C.accent, "bold"); if (score) txt(v, "🩺 " + score, 12, C.text, "semi"); if (delta) txt(v, (delta > 0 ? "↑ " : "↓ ") + Math.abs(delta) + " vs last wk", 9, C.muted);
  w.addSpacer();
  if (run) { txt(w, (run.i || "▶") + " " + run.n, 13, C.text, "semi", 2); const r = hstack(w, 3); txt(r, "▶", 11, C.accent); timer(r, new Date(run.a), 12, C.accent); }
  else if (nx) { txt(w, (nx.i || "•") + " " + nx.n, 13, C.text, "semi", 2); const r = hstack(w, 3); if (nx.at != null && nx.at > minNow()) { txt(r, "in", 11, C.muted); timer(r, atToday(nx.at), 12, C.text); } else txt(r, nx.w ? "☀️ first thing" : "tap to start", 11, C.muted); }
  else txt(w, nowText || "Tap for the menu", 12, C.muted, "semi", 3);
} else if (fam === "medium") {
  w.setPadding(12, 13, 12, 13);
  const top = hstack(w, 10);
  const rs = top.addStack(); rs.url = go("menu"); ring(rs, flFrac, 50, flFrac >= 1 ? C.accent : C.sky, fl.done + "/" + fl.total, "floor");
  const rt = vstack(top, 0); rt.size = new Size(W + 2 - 60, 0);
  if (s3) taskLine(rt, false, W + 2 - 60); else txt(rt, nowText || "DayPulse", 13, C.text, "semi", 2);
  w.addSpacer(8);
  const tiles = hs.filter(x => x.unit !== "min").slice(0, 2), n = tiles.length + 2, tw = Math.floor((W + 2 - 6 * (n - 1)) / n);
  const row = hstack(w, 6);
  for (const x of tiles) tile(row, x, tw, true);
  actTile(row, tw, "💧", (d.water / 1000).toFixed(1), "of " + (d.waterGoal / 1000).toFixed(1) + " L", go("water"), d.water / d.waterGoal, C.sky);
  actTile(row, tw, "🛡", String(d.urges), "urges beaten", go("urge"), null);
} else if (page === "now") {
  // ---------- Large · Now: the one move, you against your own usual by this hour, pace, the week ----------
  w.setPadding(12, 14, 11, 14);
  header(w, "DayPulse"); w.addSpacer(6);
  const hero = vstack(w, 1); hero.backgroundColor = C.card; hero.cornerRadius = 14; hero.setPadding(7, 10, 7, 10); hero.size = new Size(W, 0); hero.url = go("menu");
  if (nowText) {
    txt(hero, ((fresh && snap.tag) ? "NOW · " + snap.tag : "NOW").toUpperCase(), 9, C.accent, "semi");
    txt(hero, nowText, 14, C.text, "bold", 2);
    if (fresh && snap.why && !(s3 && (run || nx))) txt(hero, snap.why, 10, C.muted, null, 1);
  } else txt(hero, fl.done >= fl.total && fl.total ? "Floor done. The day is yours." : "Open DayPulse to plan the next move", 13, C.text, "semi", 2);
  w.addSpacer(5);
  if (s3 && (run || nx)) { taskLine(w, true, W); w.addSpacer(5); }
  const counted = hs.filter(x => x.unit !== "min").slice(0, 3);
  if (ins.length) {
    const nd = Math.min(...ins.map(i => i.days)), sh = hstack(w, 4); sh.size = new Size(W, 0);
    txt(sh, ("You vs your usual by " + at12(Math.floor(minNow() / 30) * 30)).toUpperCase(), 9, C.muted, "semi"); sh.addSpacer();
    if (nd < 28) txt(sh, nd + " DAYS OF DATA", 8, C.faint, "semi");
    w.addSpacer(3);
  }
  for (const x of counted) { vsRow(w, x); w.addSpacer(4); }
  // Screen and study: today against the cap and the week.
  const ss = hstack(w, 6); ss.size = new Size(W, 0); const half = Math.floor((W - 12 - 64) / 2);
  const sc = hstack(ss, 4); sc.size = new Size(half, 0); sc.backgroundColor = C.card; sc.cornerRadius = 10; sc.setPadding(5, 8, 5, 8);
  txt(sc, "📱", 12, C.text); const scv = vstack(sc, 0); const sOver = d.screenCap && d.screen > d.screenCap;
  txt(scv, dur(d.screen) + " screens", 11, sOver ? C.bad : C.text, "semi");
  txt(scv, d.screenCap ? (sOver ? dur(d.screen - d.screenCap) + " over cap" : dur(d.screenCap - d.screen) + " to the cap") : "today", 9, sOver ? C.bad : C.muted); sc.addSpacer();
  const st = hstack(ss, 4); st.size = new Size(half, 0); st.backgroundColor = C.card; st.cornerRadius = 10; st.setPadding(5, 8, 5, 8); st.url = go("week");
  const sp = wk && wk.p.find(p => p[1] === "Study");
  txt(st, "📚", 12, C.text); const stv = vstack(st, 0); txt(stv, (snap ? dur(snap.study || 0) : "–") + " study", 11, snap && snap.study ? C.text : C.warn, "semi");
  txt(stv, sp ? "today · wk " + fmt(sp[3]) + "/" + sp[4] + (sp[3] >= sp[4] ? " ✓" : "") : "today", 9, C.muted); st.addSpacer();
  // One tap: a glass of water, an urge beaten.
  const qb = (label, url, col) => { const b = hstack(ss); b.backgroundColor = col; b.cornerRadius = 10; b.size = new Size(29, 34); txt(b, label, 13, C.text, "bold"); b.url = url; };
  qb("💧", go("water"), new Color("#64d2ff", 0.22)); qb("🛡", go("urge"), C.pill);
  w.addSpacer();
  // The main habit's last 7 days against its cap, with today live; money; quick water / urge.
  const bot = hstack(w, 10); bot.size = new Size(W, 0);
  const main = counted[0], MI = main ? insOf(main.id) : null;
  if (MI) { const bs = bot.addStack(); bs.size = new Size(96, 30); bs.url = go("log", { h: main.id }); week7(bs, MI, Number(main.n) || 0, 96, 30); }
  const mv = vstack(bot, 2); mv.size = new Size(W - (MI ? 106 : 0), 0);
  if (MI) { const D = MI.d7.filter(v => v != null); if (D.length) { const uc = D.filter(v => MI.cap && v <= MI.cap).length, avg = D.reduce((a, v) => a + v, 0) / D.length; txt(mv, main.icon + " " + qty(Math.round(avg * 10) / 10) + " a day · under cap " + uc + " of " + D.length + " days", 10, C.text, "semi"); } }
  if (snap) txt(mv, "₹" + snap.spent + " today" + (snap.mon != null ? " · ₹" + snap.mon.toLocaleString("en-IN") + " this month" : ""), 10, C.muted);
} else {
  // ---------- Large · Your week: the doctor you're building, today's 24h bar, the Floor ----------
  w.setPadding(13, 14, 12, 14);
  header(w, "Your week"); w.addSpacer(8);
  if (!s3) {
    txt(w, snap ? "Open DayPulse once: this page fills in when it syncs." : "One step left for this page: DayPulse → Settings → Widgets & Shortcuts → Widgets → Copy server update, then paste it in Supabase → SQL Editor → Run.", 13, C.muted, null, 6);
  } else {
    const gs = w.addStack(); gs.url = go("week"); weekGrid(gs, wk, W, 16);
    w.addSpacer(10);
    // 24h bar: past in full colour, planned duty faded, a line at now.
    const H = 18, g = new DrawContext(); g.size = new Size(W, H + 13); g.opaque = false; g.respectScreenScale = true;
    const X = m => Math.round(m / 1440 * W), nm = minNow();
    const tr = new Path(); tr.addRoundedRect(new Rect(0, 0, W, H), 5, 5); g.addPath(tr); g.setFillColor(C.card); g.fillPath();
    const paint = (a, b, col, alpha) => { if (b <= a) return; g.setFillColor(new Color(col, alpha)); g.fillRect(new Rect(X(a), 0, Math.max(1, X(b) - X(a)), H)); };
    for (const r of snap.runs || []) paint(r[0], r[3] ? r[1] : Math.min(r[1], nm), r[2], r[3] ? 0.35 : 1);
    if (snap.run) { const s0 = new Date(); s0.setHours(0, 0, 0, 0); paint(Math.max(0, (snap.run.since - s0.getTime()) / 60000), nm, snap.run.c, 1); }
    g.setFillColor(Color.white()); g.fillRect(new Rect(Math.min(W - 2, X(nm)), 0, 2, H));
    g.setFont(Font.systemFont(9)); g.setTextColor(C.muted); g.setTextAlignedCenter();
    [[0, "12a"], [360, "6a"], [720, "12p"], [1080, "6p"], [1440, "12a"]].forEach(([m, l]) => g.drawTextInRect(l, new Rect(Math.max(0, Math.min(W - 24, X(m) - 12)), H + 1, 24, 12)));
    const im = w.addImage(g.getImage()); im.imageSize = new Size(W, H + 13);
    const T3 = (snap.tot || []).slice(0, 3);
    if (T3.length) { w.addSpacer(2); const lg = hstack(w, 10); for (const t of T3) { const it = hstack(lg, 4); txt(it, "●", 8, new Color(t[3])); txt(it, t[1] + " " + dur(t[2]), 10, C.muted, "semi"); } lg.addSpacer(); }
    w.addSpacer(9);
    txt(w, "THE FLOOR · TAP TO TICK", 10, C.muted, "semi"); w.addSpacer(4);
    const done = new Set(d.floorIds || snap.floorDone || []), F = snap.floor || [], half = Math.ceil(F.length / 2);
    for (let i = 0; i < half; i++) {
      const r = hstack(w, 8);
      for (const f of [F[i], F[i + half]]) {
        const cell = hstack(r, 6); cell.size = new Size(Math.floor((W - 8) / 2), 0);
        if (!f) continue;
        const ok = done.has(f.id) || mem.done["f:" + f.id] === dayKey();
        if (!ok) cell.url = go("floor", { f: f.id, n: f.n });
        txt(cell, ok ? "✓" : "○", 13, ok ? C.accent : C.faint, "bold");
        txt(cell, (f.i ? f.i + " " : "") + f.n, 12, ok ? C.text : C.muted, ok ? "semi" : null);
        cell.addSpacer();
      }
      if (i < half - 1) w.addSpacer(3);
    }
    w.addSpacer();
    const st = hstack(w, 12);
    if (snap.sleep != null) txt(st, "😴 " + snap.sleep + " h", 12, C.muted, "semi");
    txt(st, "📚 " + dur(snap.study), 12, C.muted, "semi");
    if (snap.shut != null) {
      if (snap.shutDone) txt(st, "🌙 Shutdown done", 12, C.accent, "semi");
      else {
        const n = new Date(), t = new Date(n); t.setHours(Math.floor(snap.shut / 60), snap.shut % 60, 0, 0); if (snap.shut < 360 && n.getHours() >= 12) t.setDate(t.getDate() + 1);
        txt(st, "🌙 Shutdown " + at12(snap.shut), 12, C.text, "semi");
        if (t > n && t - n < 4 * 3600 * 1000) { const sd = hstack(w, 3); sd.size = new Size(W, 0); txt(sd, "Phone across the room in", 11, C.muted); timer(sd, t, 11, C.text); }
      }
    }
    st.addSpacer();
  }
}
if (config.runsInWidget) Script.setWidget(w);
else if (fam === "small") await w.presentSmall(); else if (args.widgetParameter || page === "week") await w.presentLarge(); else await w.presentMedium();
Script.complete();
}
`;
}
CHANGE['w-shut'] = el => { S.settings.shutdown = /^\d{2}:\d{2}$/.test(el.value) ? el.value : ''; touch('settings'); haptic(); commit(); toast(S.settings.shutdown ? `Shutdown at ${hm(shutdownMin())}` : 'Shutdown off'); };
ACT['w-copy-script'] = () => { copy(scriptableScript(sync.status.key)); haptic(); };
