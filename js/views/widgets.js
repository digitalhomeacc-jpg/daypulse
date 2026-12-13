// Widgets: two Home Screens of one-tap buttons (Shortcuts widgets run them in the background, no
// app opens), plus a live "Today" widget through the free Scriptable app. Every Shortcut has a
// "Get" link that opens the Cherri Playground with its code filled in; it signs it so iOS imports it.
import { S, h, active, showName, dur, hm, touch } from '../core.js';
import { copy, toast, haptic } from '../ui.js';
import { ACT, CHANGE, commit } from '../act.js';
import * as sync from '../sync.js';
import { dpCore, button, actionMenu, layout, extras, getLink, signedFile, safeName, shutdownCode } from '../shortcuts.js';
import { windows, winLabel, shutdownMin, shutdownStats } from '../coach.js';

const appUrl = () => location.href.split('#')[0].split('?')[0];
const conf = () => { const c = sync.syncConf(); return { url: c.url, apikey: c.key }; };
const ROUTE = { reset: 'reset', sos: 'sos', debrief: 'debrief' };
export const groups = () => layout({ habits: active('habits'), moments: active('moments'), floor: active('floor'), foods: active('foods'), swaps: S.lists.swaps || [], glass: +S.settings.glass || 250 });
// A Shortcut signed ahead of time opens get.html, which downloads it the way the Playground does
// (a link with the download attribute; the bare file only shows a blank page in the in-app browser).
// Anything else opens the Playground, which compiles and signs it on the spot.
const getPage = (f, code) => `get.html?f=${encodeURIComponent(decodeURIComponent(f.replace(/^shortcuts\//, '').replace(/\.shortcut$/, '')))}&code=${encodeURIComponent(code)}`;
export const get = (code, label = 'Get') => { const f = signedFile(code); return `<a class="btn sm primary" href="${h(f ? getPage(f, code) : getLink(code))}" target="_blank" rel="noopener"${f ? ` data-signed="1"` : ''}>${label}</a>`; };
export const coreLink = () => getLink(dpCore(conf()));
export const menuCode = () => actionMenu(S.actionMap.map(a => ({ ...a, route: ROUTE[a.kind] || 'today' })), appUrl());
export const silentCode = kind => button({ name: 'DP Silent Tap', kind: `${kind}~`, color: 'gray', glyph: 'handTap' });
export const buttonCode = b => b.code || button(b);

// A picture of the two screens, so you know exactly what you're building.
function phone(n, blocks) {
  return `<div class="phone"><div class="ph-h">Screen ${n}</div><div class="ph-g">${blocks.map(b => `<div class="wg ${b.size === 'Large' ? 'lg' : 'md'}"><div class="wg-t">${h(b.title)}</div><div class="wg-i">${b.items.map(x => `<span>${h(x)}</span>`).join('')}</div></div>`).join('')}</div></div>`;
}
const short = n => n.replace(/^DP\s*/, '');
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
  <div class="card"><h2>6 · Live "Today" widget (Scriptable)</h2>
    <p class="hint" style="margin:0 0 10px">Shows your counts vs caps, water, Screen Time, the Floor and the NOW move, refreshed by iOS every few minutes. Stealth names only, so it's safe on the Lock Screen. The private habit is never shown.</p>
    <div class="btns"><button class="btn sm primary" data-act="w-copy-script">Copy widget script</button><a class="btn sm" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Get Scriptable</a></div>
    <ol class="steps"><li>Scriptable → <b>+</b> → paste → name it <b>DayPulse</b>.${key ? ' Your key is already inside the copied script.' : ' Run it once: it asks for your key.'}</li><li>Home Screen → Add Widget → <b>Scriptable</b> medium → tap it → Script <b>DayPulse</b>.</li><li>Lock Screen: Scriptable's rectangular widget with the same script.</li></ol></div>
  <div class="card"><h2>If the Playground ever fails</h2><ol class="steps">
    <li><b>DP Core by hand:</b> New shortcut → <b>Get Contents of URL</b> → URL from the Back Tap tab, Method <b>POST</b>, Body <b>JSON</b>: <b>k</b> = your key, <b>kind</b> = <b>Shortcut Input</b>, <b>val</b> (Number) = 1 → <b>Show Notification</b>: Contents of URL.</li>
    <li><b>Each button:</b> New shortcut → <b>Text</b> (e.g. <code>cigs:25</code>) → <b>Run Shortcut</b> DP Core, Input = Text. Then long-press → <b>Duplicate</b> and change the text: about 15 seconds each.</li></ol></div>`;
}

export function nudgeSec() {
  const ws = windows(), T = shutdownMin(), ss = shutdownStats(7), pre = T == null ? null : (T - 10 + 1440) % 1440;
  const at12 = m => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
  return `<div class="card" data-key="shut"><h2>🌙 Shutdown</h2>
    <p class="hint" style="margin:0 0 10px">One fixed time the phone goes on the charger, across the room. Most of your evening slips happen with the phone in reach: this cuts that off at the source.${ss.nights ? ` Last 7 nights: ${ss.ok} of ${ss.nights} on time.` : ''}</p>
    <label class="field" style="margin:0"><span>Shutdown time</span><input class="in" type="time" data-ch="w-shut" value="${h(S.settings.shutdown || '')}"></label>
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
      <li>Wake brief: <b>Automation → + → Alarm → Is Stopped</b> → Run Immediately → <b>DP Wake Brief</b>. When you stop your alarm it shows the first move you pinned last night and PG27's duty for the day.</li></ol></div>`;
}
export const extraGet = i => get(button(extras[i]), `Get ${extras[i].name}`);

/* ---------- the Scriptable script ---------- */
export function scriptableScript(key) {
  const c = conf();
  return `// DayPulse · Today widget for Scriptable. Stealth names only; the private habit is never shown.
const URL = "${c.url}/rest/v1/rpc/daypulse_widget?apikey=${c.apikey}";
let KEY = "${key || ''}";
if (!KEY) KEY = Keychain.contains("daypulse_key") ? Keychain.get("daypulse_key") : "";
if (!KEY && !config.runsInWidget) {
  const a = new Alert(); a.title = "DayPulse key"; a.message = "DayPulse → Settings → Widgets & Shortcuts → Copy key";
  a.addTextField("key"); a.addAction("Save"); await a.present();
  KEY = a.textFieldValue(0).trim(); if (KEY) Keychain.set("daypulse_key", KEY);
}
const dur = m => { m = Math.max(0, Math.round(m)); const H = Math.floor(m / 60), M = m % 60; return H ? H + "h " + String(M).padStart(2, "0") + "m" : M + "m"; };
const C = { bg: new Color("#090c10"), card: new Color("#121820"), text: new Color("#eef3f7"), muted: new Color("#9aa7b3"), accent: new Color("#4cc9c0"), bad: new Color("#f07373"), warn: new Color("#f0b04a") };
let d = null, err = "";
try {
  const r = new Request(URL); r.method = "POST"; r.headers = { "Content-Type": "application/json" }; r.body = JSON.stringify({ k: KEY });
  d = await r.loadJSON(); if (d.error) { err = d.error; d = null; }
} catch (e) { err = "offline"; }
const fam = config.widgetFamily || "medium";
const w = new ListWidget(); w.backgroundColor = C.bg; w.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
const txt = (s, t, size, color, bold) => { const x = s.addText(t); x.font = bold ? Font.boldRoundedSystemFont(size) : Font.systemFont(size); x.textColor = color; x.lineLimit = 1; x.minimumScaleFactor = 0.7; return x; };
if (!d) {
  txt(w, "DayPulse", 13, C.accent, true); txt(w, err || "No data", 12, C.muted);
} else {
  const hs = d.habits.filter(x => !x.vault);
  const val = x => x.unit === "min" ? dur(x.n) : String(x.n);
  const over = x => Number(x.n) > Number(x.cap || 0);
  if (fam.startsWith("accessory")) {
    const c = hs.find(x => x.unit !== "min");
    txt(w, (c ? c.icon + " " + val(c) + "/" + c.cap : "") + "  💧" + (d.water / 1000).toFixed(1) + "L", 13, Color.white(), true);
    if (fam === "accessoryRectangular") { txt(w, "Floor " + d.floor.done + "/" + d.floor.total + " · 📱" + dur(d.screen), 12, Color.white()); if (d.next) txt(w, d.next, 11, Color.white()); }
  } else {
    w.setPadding(12, 14, 12, 14);
    const top = w.addStack(); top.centerAlignContent();
    txt(top, "DayPulse", 13, C.accent, true); top.addSpacer();
    txt(top, "Floor " + d.floor.done + "/" + d.floor.total, 12, d.floor.done >= d.floor.total ? C.accent : C.muted, true);
    w.addSpacer(8);
    const row = w.addStack(); row.spacing = 6;
    for (const x of hs.slice(0, fam === "small" ? 2 : 4)) {
      const s = row.addStack(); s.layoutVertically(); s.backgroundColor = C.card; s.cornerRadius = 10; s.setPadding(6, 8, 6, 8);
      txt(s, x.icon + " " + val(x), 15, over(x) ? C.bad : C.text, true);
      txt(s, x.name + " · cap " + (x.unit === "min" ? dur(x.cap) : x.cap), 9, C.muted);
    }
    w.addSpacer(8);
    txt(w, "💧 " + (d.water / 1000).toFixed(2) + "/" + (d.waterGoal / 1000).toFixed(1) + " L   📱 " + dur(d.screen) + "/" + dur(d.screenCap) + "   🛡 " + d.urges, 11, d.screen > d.screenCap ? C.warn : C.muted);
    if (d.next && fam !== "small") { w.addSpacer(4); txt(w, "NOW · " + d.next, 11, C.text, true); }
  }
}
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
`;
}
CHANGE['w-shut'] = el => { S.settings.shutdown = /^\d{2}:\d{2}$/.test(el.value) ? el.value : ''; touch('settings'); haptic(); commit(); toast(S.settings.shutdown ? `Shutdown at ${hm(shutdownMin())}` : 'Shutdown off'); };
ACT['w-copy-script'] = () => { copy(scriptableScript(sync.status.key)); haptic(); };
export const _w = { dur, toast, safeName };
