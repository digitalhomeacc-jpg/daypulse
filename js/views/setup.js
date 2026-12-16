// Setup Assistant: one thing per screen, like setting up an iPhone. Back, Continue, a progress bar,
// and every step can be skipped and finished later. Progress lives on this device (install.js).
import { S, h } from '../core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, copy, ICON } from '../ui.js';
import { ACT, INPUT, app } from '../act.js';
import * as sync from '../sync.js';
import { button, extras, handsFree, handsFreeCode } from '../shortcuts.js';
import { setup, persist, addBtn, isAdded, isWorking, tile, needsCoreUpdate } from '../install.js';
import { groups, buttonCode, coreCode, silentCode, menuCode, scriptableScript, phone, sqlBtn, serverState, sqlLink } from './widgets.js';
import { windows, shutdownMin } from '../coach.js';

const at12 = m => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
const BLUE = '#0a84ff', TEAL = '#30b0c7', GREEN = '#30d158', ORANGE = '#ff9f0a', PURPLE = '#bf5af2', INDIGO = '#5e5ce6', PINK = '#ff375f', GRAY = '#8e8e93';

const allButtons = () => groups().flatMap(g => g.items.map(buttonCode));
const counts = () => { const b = allButtons(); return { n: b.length, added: b.filter(c => isAdded(c) || isWorking(c)).length, working: b.filter(isWorking).length }; };

let busy = false, form = { email: '', pw: '' }, test = '';
const STEPS = [
  { id: 'hello', icon: ICON.sparkle, c: TEAL, render: hello },
  { id: 'account', icon: ICON.person, c: BLUE, render: account },
  { id: 'key', icon: ICON.key, c: ORANGE, render: key },
  { id: 'core', icon: ICON.bolt, c: PINK, render: core },
  { id: 'buttons', icon: ICON.grid, c: INDIGO, render: buttons },
  { id: 'home', icon: ICON.phone, c: BLUE, render: home },
  { id: 'live', icon: ICON.insights, c: GREEN, render: live, optional: true },
  { id: 'auto', icon: ICON.bell, c: ORANGE, render: auto },
  { id: 'free', icon: ICON.map, c: GREEN, render: free, optional: true },
  { id: 'taps', icon: ICON.hand, c: PURPLE, render: taps, optional: true },
  { id: 'done', icon: ICON.check, c: GREEN, render: done },
];
const real = STEPS.filter(s => s.id !== 'hello' && s.id !== 'done');
export const setupProgress = () => ({ done: real.filter(s => setup.done[s.id]).length, total: real.length, complete: !!setup.complete });
const idx = () => Math.max(0, Math.min(STEPS.length - 1, setup.step || 0));

function frame() {
  const i = idx(), s = STEPS[i], body = s.render(), n = real.length, pos = Math.max(0, Math.min(n, i));
  return `<div class="sa" data-key="sa-${s.id}">
    <div class="sa-nav">${i ? `<button class="sa-back" data-act="sa-back" aria-label="Back">${ICON.back}<span>Back</span></button>` : '<span></span>'}
      <div class="sa-prog" aria-label="Step ${pos} of ${n}">${bar(pos / n)}</div>
      ${s.id === 'done' ? '<span></span>' : '<button class="sa-x" data-act="sa-close">Later</button>'}</div>
    <div class="sa-hero">${tile(s.icon, s.c, 'xl')}</div>
    ${body}</div>`;
}
const bar = f => `<i style="transform:scaleX(${Math.max(0.02, Math.min(1, f)).toFixed(3)})"></i>`;
const foot = (label = 'Continue', extra = '') => `<div class="sa-foot"><button class="btn primary block lg" data-act="sa-next">${label}</button>${extra}</div>`;
const skip = (label = 'Set up later') => `<button class="link sa-skip" data-act="sa-skip">${label}</button>`;
const status = (ok, text) => `<div class="sa-status${ok ? ' ok' : ''}">${ok ? ICON.check : '<i class="spin"></i>'}<span>${text}</span></div>`;

function hello() {
  return `<h1 class="sa-t">Set up DayPulse</h1>
    <p class="sa-p">About 15 minutes, once. After that, logging is one tap from your Home Screen.</p>
    <div class="grouped">
      ${feat(ICON.grid, INDIGO, 'One-tap buttons', 'Log from widgets, Back Tap or the Action Button, without opening the app.')}
      ${feat(ICON.bell, ORANGE, 'Nudges that know you', 'Before your danger hours and before bed, from your own logs.')}
      ${feat(ICON.insights, GREEN, 'A live Today widget', 'Counts, water and your next move on the Home Screen.')}
    </div>${foot('Get Started')}`;
}
const feat = (ic, c, t, s) => `<div class="g-row">${tile(ic, c)}<div class="grow"><div class="g-t">${t}</div><div class="g-s">${s}</div></div></div>`;

function account() {
  const a = sync.account();
  if (a?.own) return `<h1 class="sa-t">Your account</h1><p class="sa-p">DayPulse uses your PG27 account, so sleep, duty and study come in by themselves.</p>
    ${status(true, `Signed in as ${h(a.email)}`)}${foot()}`;
  form.email ||= sync.lastEmail();
  return `<h1 class="sa-t">Sign in with PG27</h1><p class="sa-p">Same email and password as the PG27 app. Your sleep, duty and study then fill in by themselves.</p>
    <div class="grouped form">
      <label class="g-row"><span class="g-l">Email</span><input class="g-in" type="email" autocomplete="username" data-in="sa-f" data-f="email" value="${h(form.email)}" placeholder="you@example.com"></label>
      <label class="g-row"><span class="g-l">Password</span><input class="g-in" type="password" autocomplete="current-password" data-in="sa-f" data-f="pw" placeholder="Required"></label>
    </div>
    <div class="sa-foot"><button class="btn primary block lg" data-act="sa-signin" ${busy ? 'disabled' : ''}>${busy ? 'Signing In…' : 'Sign In'}</button>${skip('Skip for now')}</div>`;
}
INPUT['sa-f'] = el => { form[el.dataset.f] = el.value; };
ACT['sa-signin'] = async () => {
  if (!form.email || !form.pw) return toast('Enter your email and password');
  busy = true; refreshSheet();
  try { await sync.signIn(form.email.trim(), form.pw); form.pw = ''; haptic(2); setup.done.account = 1; persist(); busy = false; go(+1); app.render(); }
  catch (e) { busy = false; refreshSheet(); toast(/invalid/i.test(e.message) ? 'Wrong email or password' : e.message); }
};

function key() {
  const k = sync.status.key, a = sync.account();
  if (!a) return `<h1 class="sa-t">Your private key</h1><p class="sa-p">Sign in first: the key comes from your account.</p>${foot('Back to Sign In').replace('sa-next', 'sa-back')}`;
  return `<h1 class="sa-t">Your private key</h1>
    <p class="sa-p">One secret that lets your Shortcuts log to your account. It goes into DP Core once, and nowhere else.</p>
    ${k ? `<div class="grouped"><div class="g-row"><span class="g-l">Key</span><span class="grow g-v mono">${'•'.repeat(18)}${h(k.slice(-4))}</span></div>
      <button class="g-row g-btn" data-act="sa-copy">${ICON.copy}<span>Copy Key</span></button>
      <button class="g-row g-btn" data-act="sa-test">${ICON.sync}<span>Test Connection</span></button></div>
      ${test ? status(test === 'ok', test === 'ok' ? 'Connected. The server accepted a test log.' : h(test)) : ''}`
    : `<div class="sa-foot" style="margin-top:0"><button class="btn primary block lg" data-act="sa-makekey">Create My Key</button></div>`}
    ${k ? foot() : ''}`;
}
ACT['sa-copy'] = () => { if (sync.status.key) copy(sync.status.key, 'Key copied'); };
ACT['sa-makekey'] = async () => { try { await sync.ensureKey(); haptic(); refreshSheet(); } catch (e) { toast(e.message); } };
ACT['sa-test'] = async () => { test = ''; refreshSheet(); try { const r = await sync.testLog('ping', 1); test = r === 'ok' ? 'ok' : String(r); } catch (e) { test = e.message; } haptic(); refreshSheet(); };

function core() {
  const c = coreCode(), k = sync.status.key;
  return `<h1 class="sa-t">Add DP Core</h1>
    <p class="sa-p">The engine every button runs, and the only Shortcut that holds your key.</p>
    <ol class="sa-steps">
      <li><span>Copy your key.</span>${k ? `<button class="btn sm" data-act="sa-copy">${ICON.copy}<span>Copy</span></button>` : ''}</li>
      <li><span>Tap <b>${needsCoreUpdate() ? 'Update' : 'Add'}</b>. In the share sheet, tap <b>Shortcuts</b>. Not in the row of apps? Swipe it to the end and tap <b>More</b>.</span>${addBtn(c)}</li>
      <li><span>Tap <b>Add Shortcut</b>. Paste your key when it asks.${needsCoreUpdate() ? ' Then tap <b>Replace</b>.' : ''}</span></li>
      <li><span>Tap <b>◀</b> at the top left to come back here.</span></li>
    </ol>
    ${needsCoreUpdate() ? '<p class="sa-note"><b>Updating?</b> Add it again and tap <b>Replace</b> when Shortcuts asks. The new one stays silent when you open or close an app. Your buttons and automations keep working.</p>'
      : isWorking(c) ? status(true, 'Working: a button has already logged through it.') : '<p class="sa-note">Already added DP Core earlier today? Keep it. You don\'t need it twice.</p>'}
    ${foot()}`;
}

function buttons() {
  const G = groups(), C = counts();
  return `<h1 class="sa-t">Add your buttons</h1>
    <p class="sa-p">${C.added} of ${C.n} added${C.working ? ` · ${C.working} working` : ''}. Each one logs with a single tap from a Home Screen widget.</p>
    ${G.map(g => `<div class="g-h">${h(g.folder)}<span>${g.size} widget · Screen ${g.screen}</span></div>
      <div class="grouped">${g.items.map(b => { const code = buttonCode(b); return `<div class="g-row" data-key="sb-${h(b.kind)}"><span class="g-dot" style="--c:${dot(b.color)}"></span><div class="grow"><div class="g-t">${h(b.name.replace(/^DP /, ''))}</div><div class="g-s">${what(b)}</div></div>${addBtn(code)}</div>`; }).join('')}</div>`).join('')}
    <p class="sa-note">Every <b>Add</b> works like DP Core's: share sheet → <b>Shortcuts</b> → <b>Add Shortcut</b> → <b>◀</b>. No key this time. Tap each new button once from the Shortcuts app or your Home Screen: when its log arrives, it turns to <b>Working</b>.</p>
    ${foot(C.added >= C.n ? 'Continue' : 'Continue Anyway')}`;
}
const DOT = { red: '#ff453a', darkorange: '#ff9f0a', orange: '#ff9f0a', yellow: '#ffd60a', green: GREEN, teal: TEAL, lightblue: '#64d2ff', blue: BLUE, darkblue: INDIGO, violet: PURPLE, purple: PURPLE, pink: PINK, gray: GRAY, darkgray: GRAY };
const dot = c => DOT[c] || TEAL;
function what(b) {
  if (b.id === 'shutdown') return 'Logs bedtime, starts Sleep, turns on Sleep Focus';
  if (b.id === 'nrt') return 'Gum instead of a cigarette: an urge beaten';
  if (b.kind.startsWith('toggle:')) return 'Start, then tap again to stop';
  if (b.kind.startsWith('floor:')) return 'Ticks it on The Floor';
  if (b.kind.startsWith('meal:')) return 'Logs the meal and its protein';
  if (b.kind.startsWith('water')) return `Adds ${b.kind.split(':')[1] || 250} ml`;
  if (b.kind === 'urge_resisted') return 'An urge you rode out';
  return 'Logs one, with today\'s count';
}

function home() {
  const G = groups();
  const s1 = G.filter(g => g.screen === 1).map(g => ({ size: g.size, title: g.folder, items: g.items.map(b => b.name.replace(/^DP /, '')) }));
  const s2 = [{ size: 'Medium', title: 'DayPulse Today', items: ['Counts', 'Water', 'Screens', 'NOW'] }, ...G.filter(g => g.screen === 2).map(g => ({ size: g.size, title: g.folder, items: g.items.map(b => b.name.replace(/^DP /, '')) }))];
  return `<h1 class="sa-t">Put them on your Home Screen</h1>
    <p class="sa-p">Two screens. The first logs, the second shows your day.</p>
    <div class="phones">${phone(1, s1)}${phone(2, s2)}</div>
    <ol class="sa-steps plain">
      <li>In Shortcuts, tap <b>Shortcuts</b> at the top left, then the folder icon. Make <b>DP Log</b>, <b>DP Moments</b> and <b>DP Floor &amp; Fuel</b>.</li>
      <li>Touch and hold each DP Shortcut → <b>Move</b> → its folder.</li>
      <li>On the Home Screen, touch and hold → <b>Edit</b> → <b>Add Widget</b> → <b>Shortcuts</b>. Pick the size above, tap the widget, choose its folder.</li>
    </ol>${foot('Done')}`;
}

function live() {
  const srvOk = serverState() === 'ok';
  return `<h1 class="sa-t">Live widgets</h1>
    <p class="sa-p">A full Home Screen page of today: two Large widgets, <b>Now</b> on top and <b>Your day</b> below. Counts update from your taps, with a 24-hour bar and a live shutdown countdown.</p>
    <div class="grouped">
      <a class="g-row g-btn" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">${ICON.download}<span>Get Scriptable</span></a>
      <button class="g-row g-btn" data-act="sa-script">${ICON.copy}<span>Copy Widget Script</span></button></div>
    <div class="g-h">Once: update the server</div>
    <div class="grouped">${srvOk ? `<div class="g-row"><span class="g-ok">${ICON.check}</span><span class="grow g-t">Server is up to date</span></div>`
      : `${sqlBtn('Copy Server Update', 'g-row g-btn')}<a class="g-row g-btn" href="${sqlLink()}" target="_blank" rel="noopener">${ICON.cloud}<span>Open Supabase SQL Editor</span></a>`}</div>
    ${srvOk ? '' : '<p class="sa-note">In the SQL Editor: paste, then tap <b>Run</b>. It only updates the widget\'s reply; nothing else changes.</p>'}
    <ol class="sa-steps plain">
      <li>Scriptable → <b>+</b> → paste → name it <b>DayPulse</b>. Already have it? Open it, select all, paste over.</li>
      <li>On an empty Home Screen page: touch and hold → <b>Edit</b> → <b>Add Widget</b> → <b>Scriptable</b> → <b>Large</b>. Add it twice.</li>
      <li>Touch and hold each → <b>Edit Widget</b> → Script <b>DayPulse</b>. On the bottom one, Parameter: <b>day</b>.</li>
    </ol>${foot('Done', skip())}`;
}
ACT['sa-script'] = () => { copy(scriptableScript(sync.status.key), 'Script copied'); };

function auto() {
  const T = shutdownMin(), pre = T == null ? null : (T - 10 + 1440) % 1440, ws = windows();
  const danger = ws.length ? ws.map(w => `${((w.from + 23) % 24) % 12 || 12}:15 ${(w.from + 23) % 24 < 12 ? 'am' : 'pm'}`) : ['9:15 pm'];
  const row = (t, s, trig) => `<div class="g-row"><div class="grow"><div class="g-t">${t}</div><div class="g-s">${s}</div></div><span class="g-v">${trig}</span></div>`;
  return `<h1 class="sa-t">Let DayPulse come to you</h1>
    <p class="sa-p">Three automations bring it up at the moments that decide your day. Add the two Shortcuts, then make each automation.</p>
    <div class="grouped"><div class="g-row"><div class="grow"><div class="g-t">DP Nudge</div><div class="g-s">Bedtime and danger-hour messages</div></div>${addBtn(button(extras[2]))}</div>
      <div class="g-row"><div class="grow"><div class="g-t">DP Wake Brief</div><div class="g-s">Your first move when the alarm stops</div></div>${addBtn(button(extras[3]))}</div></div>
    <div class="g-h">Automations</div>
    <div class="grouped">${pre != null ? row('Shutdown reminder', 'Runs DP Nudge', `Daily · ${at12(pre)}`) : ''}
      ${danger.map(t => row('Danger hour', 'Runs DP Nudge', `Daily · ${t}`)).join('')}
      ${row('Wake brief', 'Runs DP Wake Brief', 'Alarm stops')}</div>
    <ol class="sa-steps plain">
      <li>Shortcuts → <b>Automation</b> → <b>+</b> → <b>Time of Day</b> (or <b>Alarm</b> → <b>Is Stopped</b>).</li>
      <li>Set the time, <b>Daily</b>, then <b>Run Immediately</b>. Turn <b>Notify When Run</b> off.</li>
      <li><b>Next</b> → <b>Run Shortcut</b> → choose it → <b>Done</b>.</li>
    </ol>${foot('Done', skip())}`;
}

// Hands-free: the iPhone logs the routine parts by itself (a place, the charger at night).
function free() {
  const row = (t, s, trig) => `<div class="g-row"><div class="grow"><div class="g-t">${t}</div><div class="g-s">${s}</div></div><span class="g-v">${trig}</span></div>`;
  return `<h1 class="sa-t">Hands-free logging</h1>
    <p class="sa-p">Let your iPhone log the routine parts. Arriving at the hospital starts Duty and leaving ends it; the same for the gym. The charger at night is your Shutdown.</p>
    <div class="grouped">${handsFree.map(x => `<div class="g-row"><div class="grow"><div class="g-t">${h(x.name)}</div><div class="g-s">${h(x.does)}</div></div>${addBtn(handsFreeCode(x))}</div>`).join('')}</div>
    <div class="g-h">Automations</div>
    <div class="grouped">${row('Arrive at your hospital', 'Runs DP At Hospital', 'Arrive')}${row('Leave your hospital', 'Runs DP Left Hospital', 'Leave')}
      ${row('Arrive at your gym', 'Runs DP At Gym', 'Arrive')}${row('Leave your gym', 'Runs DP Left Gym', 'Leave')}
      ${row('Charger connected', 'Runs DP Night Charger', 'Charger')}</div>
    <ol class="sa-steps plain">
      <li>Shortcuts → <b>Automation</b> → <b>+</b> → <b>Arrive</b> (or <b>Leave</b>) → <b>Location</b> → pick the place, keep the circle tight → <b>Done</b>.</li>
      <li><b>Run Immediately</b>, <b>Notify When Run</b> off → <b>Next</b> → <b>Run Shortcut</b> → choose it → <b>Done</b>.</li>
      <li>Charger: <b>+</b> → <b>Charger</b> → <b>Is Connected</b> → Run Immediately → <b>DP Night Charger</b>. Outside 10:30 pm to 4 am it does nothing.</li>
    </ol>
    <p class="sa-note">PG27 already maps your duty shifts, so the hospital pair is a backup for the days PG27 doesn't know about. DayPulse never counts the same minutes twice.</p>${foot('Done', skip())}`;
}

function taps() {
  const am = menuCode();
  return `<h1 class="sa-t">Back Tap and Action Button</h1>
    <p class="sa-p">Log without looking: tap the back of your iPhone, or press the Action Button.</p>
    <div class="grouped">
      <div class="g-row"><div class="grow"><div class="g-t">DP Silent Tap</div><div class="g-s">Logs one Air Break with a vibration only</div></div>${addBtn(silentCode(S.settings.backTap2 || 'cigs:10'))}</div>
      <div class="g-row"><div class="grow"><div class="g-t">DP Menu</div><div class="g-s">Your Action Button menu</div></div>${addBtn(am)}</div></div>
    <ol class="sa-steps plain">
      <li><b>Back Tap:</b> Settings → Accessibility → Touch → Back Tap → <b>Double Tap</b> → DP Silent Tap.</li>
      <li><b>Action Button:</b> Settings → Action Button → <b>Shortcut</b> → DP Menu.</li>
    </ol>${foot('Done', skip())}`;
}

function done() {
  const C = counts(), list = real.map(s => `<div class="g-row">${setup.done[s.id] ? `<span class="g-ok">${ICON.check}</span>` : '<span class="g-todo"></span>'}<span class="grow g-t">${TITLE[s.id]}</span>${setup.done[s.id] ? '' : `<button class="link" data-act="sa-jump" data-v="${s.id}">Set Up</button>`}</div>`).join('');
  return `<h1 class="sa-t">You're all set</h1>
    <p class="sa-p">${C.added} button${C.added === 1 ? '' : 's'} added. Tap a few from your Home Screen today: every log teaches DayPulse your patterns.</p>
    <div class="grouped">${list}</div>${foot('Done')}`;
}
const TITLE = { account: 'Account', key: 'Private key', core: 'DP Core', buttons: 'Buttons', home: 'Home Screen', live: 'Live widget', auto: 'Automations', free: 'Hands-free logging', taps: 'Back Tap and Action Button' };

/* ---------- navigation ---------- */
function go(d) { setup.step = Math.max(0, Math.min(STEPS.length - 1, idx() + d)); persist(); haptic(); refreshSheet(); scrollTop(); }
const scrollTop = () => document.querySelector('.sheet-body')?.scrollTo({ top: 0, behavior: 'instant' });
ACT['sa-next'] = () => {
  const s = STEPS[idx()];
  if (s.id === 'done') { setup.complete = 1; persist(); closeSheet(); app.render(); toast('DayPulse is set up'); return; }
  if (s.id !== 'hello') setup.done[s.id] = 1;
  persist(); go(+1); app.render();
};
ACT['sa-skip'] = () => go(+1);
ACT['sa-back'] = () => go(-1);
ACT['sa-close'] = () => { closeSheet(); app.render(); };
ACT['sa-jump'] = el => { setup.step = STEPS.findIndex(s => s.id === el.dataset.v); persist(); haptic(); refreshSheet(); scrollTop(); };
export function openSetup(at) {
  if (at) setup.step = Math.max(0, STEPS.findIndex(s => s.id === at));
  else if (setup.complete) setup.step = STEPS.length - 1;
  persist(); test = '';
  openSheet(frame, { cls: 'tall setup' });
}
ACT['setup'] = () => openSetup();
ACT['setup-hide'] = () => { setup.hidden = 1; persist(); haptic(); app.render(); toast('Find it any time in Settings'); };

// "Finish Setting Up DayPulse", like the iPhone's own card, until it's done or dismissed.
export function setupCard() {
  // In the iPhone app its own widgets and Controls do this without Shortcuts (Settings → DoctorMe settings).
  if (setup.complete || setup.hidden || window.webkit?.messageHandlers?.dm) return '';
  const p = setupProgress();
  return `<button class="card setupcard" data-key="setupcard" data-act="setup">${tile(ICON.sparkle, TEAL, 'lg')}
    <span class="grow"><b>Finish Setting Up DayPulse</b><small>${p.done ? `${p.done} of ${p.total} done · ` : ''}One-tap logging from your Home Screen</small></span>
    <span class="faint">${ICON.chev}</span></button>`;
}
