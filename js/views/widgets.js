// Widgets: two Home Screens of one-tap buttons (Shortcuts widgets run them in the background, no
// app opens), plus a live "Today" widget through the free Scriptable app. Every Shortcut has a
// "Get" link that opens the Cherri Playground with its code filled in; it signs it so iOS imports it.
import { S, h, active, showName, dur, hm, touch } from '../core.js';
import { copy, toast, haptic, refreshSheet, ICON } from '../ui.js';
import { ACT, CHANGE, commit, app } from '../act.js';
import * as sync from '../sync.js';
import { dpCore, button, actionMenu, layout, extras, safeName, shutdownCode, handsFree, handsFreeCode } from '../shortcuts.js';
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
  <div class="card"><h2>6 · Live widgets (Scriptable)</h2>
    <p class="hint" style="margin:0 0 10px">One script, three sizes. <b>Large</b>: a full Home Screen page as two widgets, <b>Now</b> on top (next move, counts, water, screens) and <b>Your day</b> below (24-hour bar, the Floor, sleep, study, a live shutdown countdown). <b>Medium</b>: today at a glance. Stealth names only; the private habit is never shown.</p>
    <div class="btns"><button class="btn sm primary" data-act="w-copy-script">Copy widget script</button><a class="btn sm" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Get Scriptable</a></div>
    <ol class="steps"><li>Scriptable → <b>+</b> → paste → name it <b>DayPulse</b>.${key ? ' Your key is already inside the copied script.' : ' Run it once: it asks for your key.'} Already have it? Open it, select all, paste over.</li>
      <li>Full page: on an empty Home Screen page, add the <b>Scriptable</b> widget in <b>Large</b> size twice. Touch and hold each → <b>Edit Widget</b> → Script <b>DayPulse</b>. On the bottom one, Parameter: <b>day</b>.</li>
      <li>Or a <b>medium</b> Scriptable widget for the compact view, and the rectangular one on the Lock Screen.</li></ol>
    <p class="hint"><b>Once, for the Large pages:</b> ${serverState() === 'ok' ? 'your server is up to date ✓' : `<span>${sqlBtn('Copy server update', 'link small')}</span> → <a class="link small" href="${sqlLink()}" target="_blank" rel="noopener">Supabase SQL Editor</a> → paste → <b>Run</b>.`}</p></div>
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
      <li>Wake brief: <b>Automation → + → Alarm → Is Stopped</b> → Run Immediately → <b>DP Wake Brief</b>. When you stop your alarm it shows the first move you pinned last night and PG27's duty for the day.</li></ol></div>
  ${handsFreeCard()}`;
}
export const extraGet = i => get(button(extras[i]), `Get ${extras[i].name}`);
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
      .then(r => r.json()).then(j => { srv = j && 'snap' in j ? 'ok' : j?.error ? 'err' : 'old'; }, () => { srv = 'err'; }).finally(() => refreshSheet());
  }
  return srv;
}
// Back from the Supabase SQL Editor: check again.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && srv === 'old') { srv = ''; refreshSheet(); } });
export const sqlLink = () => { const ref = (conf().url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1]; return ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : 'https://supabase.com/dashboard'; };
export function sqlBtn(label = 'Copy Server Update', cls = 'btn sm') { warmSql(); return `<button class="${cls}" data-act="w-copy-sql">${ICON.copy}<span>${label}</span></button>`; }
ACT['w-copy-sql'] = () => { if (!SQLW) { warmSql(); return toast('Getting it. Tap again in a moment.'); } copy(SQLW, 'Server update copied'); haptic(); srv = ''; };

export function scriptableScript(key) {
  const c = conf();
  return `// DayPulse · live widgets for Scriptable. Stealth names only; the private habit is never shown.
// Medium: today at a glance. Large: a full page as two widgets: Parameter empty = Now, "day" = Your day.
const URL = "${c.url}/rest/v1/rpc/daypulse_widget?apikey=${c.apikey}";
let KEY = "${key || ''}";
if (!KEY) KEY = Keychain.contains("daypulse_key") ? Keychain.get("daypulse_key") : "";
if (!KEY && !config.runsInWidget) {
  const a = new Alert(); a.title = "DayPulse key"; a.message = "DayPulse → Settings → Widgets & Shortcuts → Copy key";
  a.addTextField("key"); a.addAction("Save"); await a.present();
  KEY = a.textFieldValue(0).trim(); if (KEY) Keychain.set("daypulse_key", KEY);
}
const dur = m => { m = Math.max(0, Math.round(m)); const H = Math.floor(m / 60), M = m % 60; return H ? H + "h " + String(M).padStart(2, "0") + "m" : M + "m"; };
const at12 = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; const H = Math.floor(m / 60); return ((H % 12) || 12) + ":" + String(m % 60).padStart(2, "0") + (H < 12 ? " am" : " pm"); };
// Colours keep working when the Home Screen is set to Clear or Tinted: iOS then paints everything in
// one colour and keeps only its opacity, so fills are see-through (a solid fill turns into a white block).
const C = { bg: new Color("#1c1c1e"), card: new Color("#ffffff", 0.1), track: new Color("#ffffff", 0.14), text: Color.white(), muted: new Color("#ebebf5", 0.6), faint: new Color("#ebebf5", 0.35), accent: new Color("#4cc9c0"), bad: new Color("#ff453a"), warn: new Color("#ff9f0a"), sky: new Color("#64d2ff") };
let d = null, err = "";
try {
  const r = new Request(URL); r.method = "POST"; r.headers = { "Content-Type": "application/json" }; r.body = JSON.stringify({ k: KEY });
  d = await r.loadJSON(); if (d.error) { err = d.error; d = null; }
} catch (e) { err = "offline"; }
const fam = config.widgetFamily || (args.widgetParameter ? "large" : "medium");
const page = String(args.widgetParameter || "").trim().toLowerCase().startsWith("d") || String(args.widgetParameter || "").trim() === "2" ? "day" : "now";
const w = new ListWidget(); w.backgroundColor = C.bg; w.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
const txt = (s, t, size, color, weight, lines) => { const x = s.addText(String(t)); x.font = weight === "bold" ? Font.boldRoundedSystemFont(size) : weight === "semi" ? Font.semiboldSystemFont(size) : weight === "heavy" ? Font.heavySystemFont(size) : Font.systemFont(size); x.textColor = color; x.lineLimit = lines || 1; x.minimumScaleFactor = 0.7; return x; };
const hstack = (s, sp) => { const x = s.addStack(); x.layoutHorizontally(); x.centerAlignContent(); if (sp != null) x.spacing = sp; return x; };
const vstack = (s, sp) => { const x = s.addStack(); x.layoutVertically(); if (sp != null) x.spacing = sp; return x; };
// A rounded progress bar, drawn as an image.
const bar = (s, frac, color, width, h) => {
  const g = new DrawContext(); g.size = new Size(width, h); g.opaque = false; g.respectScreenScale = true;
  const t = new Path(); t.addRoundedRect(new Rect(0, 0, width, h), h / 2, h / 2); g.addPath(t); g.setFillColor(C.track); g.fillPath();
  const f = Math.max(0, Math.min(1, frac || 0));
  if (f > 0) { const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(h, width * f), h), h / 2, h / 2); g.addPath(p); g.setFillColor(color); g.fillPath(); }
  const img = s.addImage(g.getImage()); img.imageSize = new Size(width, h); return img;
};
const W = 300; // content width: a Large widget is 329 pt wide on the smallest iPhones, minus padding
const minNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const nextShutdown = m => { const n = new Date(), t = new Date(n); t.setHours(Math.floor(m / 60), m % 60, 0, 0); if (m < 360 && n.getHours() >= 12) t.setDate(t.getDate() + 1); return t; };

if (!d) {
  txt(w, "DayPulse", 13, C.accent, "bold"); txt(w, err || "No data", 12, C.muted);
} else {
  const hs = d.habits.filter(x => !x.vault);
  const val = x => x.unit === "min" ? dur(x.n) : String(x.n);
  const capOf = x => x.unit === "min" ? dur(x.cap) : String(x.cap);
  const over = x => Number(x.n) > Number(x.cap || 0);
  const snap = d.snap && d.snap.v >= 2 ? d.snap : null;
  const fresh = snap && Number(snap.at) > Date.now() - 3 * 3600 * 1000;
  if (fam.startsWith("accessory")) {
    const c = hs.find(x => x.unit !== "min");
    txt(w, (c ? c.icon + " " + val(c) + "/" + c.cap : "") + "  💧" + (d.water / 1000).toFixed(1) + "L", 13, Color.white(), "bold");
    if (fam === "accessoryRectangular") { txt(w, "Floor " + d.floor.done + "/" + d.floor.total + " · 📱" + dur(d.screen), 12, Color.white()); if (d.next) txt(w, d.next, 11, Color.white()); }
  } else if ((fam === "large" || fam === "extraLarge") && page === "now") {
    // ---------- Large · Now: the next move, what's after it, today's counts ----------
    w.setPadding(14, 14, 12, 14);
    const top = hstack(w); txt(top, "DayPulse", 14, C.accent, "bold"); top.addSpacer();
    txt(top, (snap ? snap.lvl + " · " : "") + "Floor " + d.floor.done + "/" + d.floor.total, 12, C.muted, "semi");
    w.addSpacer(10);
    const next = d.next || (fresh && snap.next) || "";
    if (next) {
      txt(w, ((fresh && snap.tag) ? "NOW · " + snap.tag : "NOW").toUpperCase(), 11, C.accent, "semi");
      w.addSpacer(2); txt(w, next, 20, C.text, "bold", 2);
      if (fresh && snap.why) { w.addSpacer(3); txt(w, snap.why, 12, C.muted, null, 2); }
      if (fresh && snap.then && snap.then.length) { w.addSpacer(6); for (const t of snap.then.slice(0, 2)) txt(w, "→  " + t, 13, C.text, null); }
    } else txt(w, "Open DayPulse to plan the next move", 15, C.muted, "semi", 2);
    w.addSpacer();
    const n = Math.min(4, hs.length);
    if (n) {
      const row = hstack(w, 6), tw = Math.floor((W - 6 * (n - 1)) / n);
      for (const x of hs.slice(0, n)) {
        // The tile's size and its padding go on separate stacks, so the content always fits inside.
        const o = row.addStack(); o.size = new Size(tw, 0); o.backgroundColor = C.card; o.cornerRadius = 12;
        const s = vstack(o, 3); s.setPadding(8, 8, 8, 8); o.addSpacer();
        txt(s, x.icon + " " + val(x), 17, over(x) ? C.bad : C.text, "bold");
        txt(s, x.name, 10, C.muted);
        bar(s, Number(x.cap) ? Number(x.n) / Number(x.cap) : 0, over(x) ? C.bad : C.accent, tw - 16, 4);
        txt(s, "cap " + capOf(x), 9, C.faint);
      }
    }
    w.addSpacer(10);
    const line = (icon, label, frac, color) => { const r = hstack(w, 8); txt(r, icon, 13, C.text); const l = txt(r, label, 12, C.muted, "semi"); r.addSpacer(); bar(r, frac, color, 120, 6); };
    line("💧", (d.water / 1000).toFixed(2) + " / " + (d.waterGoal / 1000).toFixed(1) + " L", d.water / d.waterGoal, C.sky);
    w.addSpacer(5);
    line("📱", dur(d.screen) + " / " + dur(d.screenCap) + " screens", d.screen / d.screenCap, d.screen > d.screenCap ? C.warn : C.accent);
    w.addSpacer(6);
    const b = hstack(w, 6);
    txt(b, "🛡 " + d.urges + " beaten" + (snap ? "  ·  ₹" + snap.spent + " today" : ""), 12, C.muted, "semi");
    b.addSpacer();
    if (snap && snap.run) { txt(b, "▶ " + snap.run.n + " ", 12, C.accent, "semi"); const t = b.addDate(new Date(snap.run.since)); t.applyTimerStyle(); t.font = Font.semiboldSystemFont(12); t.textColor = C.accent; t.lineLimit = 1; }
  } else if (fam === "large" || fam === "extraLarge") {
    // ---------- Large · Your day: the 24h bar, the Floor, sleep, study, shutdown ----------
    w.setPadding(14, 14, 12, 14);
    const top = hstack(w); txt(top, "Your day", 14, C.text, "bold"); top.addSpacer();
    txt(top, "Floor " + d.floor.done + "/" + d.floor.total, 12, d.floor.done >= d.floor.total ? C.accent : C.muted, "semi");
    w.addSpacer(10);
    if (!snap) {
      txt(w, "One step left for this page: DayPulse → Settings → Widgets & Shortcuts → Widgets → Copy server update, then paste it in Supabase → SQL Editor → Run.", 13, C.muted, null, 5);
    } else {
      // 24h bar: past in full colour, planned duty faded, a line at now.
      const H = 24, g = new DrawContext(); g.size = new Size(W, H + 14); g.opaque = false; g.respectScreenScale = true;
      const X = m => Math.round(m / 1440 * W), nm = minNow();
      const tr = new Path(); tr.addRoundedRect(new Rect(0, 0, W, H), 6, 6); g.addPath(tr); g.setFillColor(C.card); g.fillPath();
      const paint = (a, b, col, alpha) => { if (b <= a) return; g.setFillColor(new Color(col, alpha)); g.fillRect(new Rect(X(a), 0, Math.max(1, X(b) - X(a)), H)); };
      for (const r of snap.runs || []) paint(r[0], r[3] ? r[1] : Math.min(r[1], nm), r[2], r[3] ? 0.35 : 1);
      if (snap.run) { const s0 = new Date(); s0.setHours(0, 0, 0, 0); paint(Math.max(0, (snap.run.since - s0.getTime()) / 60000), nm, snap.run.c, 1); }
      g.setFillColor(Color.white()); g.fillRect(new Rect(Math.min(W - 2, X(nm)), 0, 2, H));
      g.setFont(Font.systemFont(9)); g.setTextColor(C.muted); g.setTextAlignedCenter();
      [[0, "12a"], [360, "6a"], [720, "12p"], [1080, "6p"], [1440, "12a"]].forEach(([m, l]) => g.drawTextInRect(l, new Rect(Math.max(0, Math.min(W - 24, X(m) - 12)), H + 2, 24, 12)));
      const im = w.addImage(g.getImage()); im.imageSize = new Size(W, H + 14);
      const T4 = (snap.tot || []).slice(0, 4);
      for (let i = 0; i < T4.length; i += 2) {
        w.addSpacer(i ? 2 : 4); const lg = hstack(w, 8);
        for (const t of T4.slice(i, i + 2)) { const it = hstack(lg, 5); it.size = new Size(Math.floor((W - 8) / 2), 0); txt(it, "●", 9, new Color(t[3])); txt(it, t[1] + "  " + dur(t[2]), 11, C.muted, "semi"); it.addSpacer(); }
      }
      w.addSpacer(12);
      txt(w, "THE FLOOR", 11, C.muted, "semi"); w.addSpacer(5);
      const done = new Set(d.floorIds || snap.floorDone || []), F = snap.floor || [], half = Math.ceil(F.length / 2);
      for (let i = 0; i < half; i++) {
        const r = hstack(w, 8);
        for (const f of [F[i], F[i + half]]) {
          const cell = hstack(r, 6); cell.size = new Size(Math.floor((W - 8) / 2), 0);
          if (!f) continue;
          const ok = done.has(f.id);
          txt(cell, ok ? "✓" : "○", 13, ok ? C.accent : C.faint, "bold");
          txt(cell, (f.i ? f.i + " " : "") + f.n, 13, ok ? C.text : C.muted, ok ? "semi" : null);
          cell.addSpacer();
        }
        if (i < half - 1) w.addSpacer(4);
      }
      w.addSpacer();
      const st = hstack(w, 14);
      if (snap.sleep != null) txt(st, "😴 " + snap.sleep + " h sleep", 12, C.muted, "semi");
      txt(st, "📚 " + dur(snap.study) + " study", 12, C.muted, "semi");
      st.addSpacer();
      w.addSpacer(6);
      const sd = hstack(w, 4);
      if (snap.shut != null) {
        if (snap.shutDone) txt(sd, "🌙 Shutdown done", 12, C.accent, "semi");
        else {
          const t = nextShutdown(snap.shut);
          txt(sd, "🌙 Shutdown " + at12(snap.shut), 12, C.text, "semi");
          if (t > new Date()) { txt(sd, " · in ", 12, C.muted); const x = sd.addDate(t); x.applyRelativeStyle(); x.font = Font.semiboldSystemFont(12); x.textColor = C.text; x.lineLimit = 1; }
        }
      }
      sd.addSpacer();
      if (snap.run) { w.addSpacer(6); const rr = hstack(w, 4); txt(rr, "▶ " + snap.run.i + " " + snap.run.n + " · ", 12, C.accent, "semi"); const t = rr.addDate(new Date(snap.run.since)); t.applyTimerStyle(); t.font = Font.semiboldSystemFont(12); t.textColor = C.accent; t.lineLimit = 1; rr.addSpacer(); }
    }
  } else {
    w.setPadding(12, 14, 12, 14);
    const top = w.addStack(); top.centerAlignContent();
    txt(top, "DayPulse", 13, C.accent, "bold"); top.addSpacer();
    txt(top, "Floor " + d.floor.done + "/" + d.floor.total, 12, d.floor.done >= d.floor.total ? C.accent : C.muted, "bold");
    w.addSpacer(8);
    const row = w.addStack(); row.spacing = 6;
    for (const x of hs.slice(0, fam === "small" ? 2 : 4)) {
      const s = row.addStack(); s.layoutVertically(); s.backgroundColor = C.card; s.cornerRadius = 12; s.setPadding(6, 8, 6, 8);
      txt(s, x.icon + " " + val(x), 15, over(x) ? C.bad : C.text, "bold");
      txt(s, x.name + " · cap " + capOf(x), 9, C.muted);
    }
    w.addSpacer(8);
    txt(w, "💧 " + (d.water / 1000).toFixed(2) + "/" + (d.waterGoal / 1000).toFixed(1) + " L   📱 " + dur(d.screen) + "/" + dur(d.screenCap) + "   🛡 " + d.urges, 11, d.screen > d.screenCap ? C.warn : C.muted);
    if (d.next && fam !== "small") { w.addSpacer(4); txt(w, "NOW · " + d.next, 11, C.text, "bold"); }
  }
}
if (config.runsInWidget) Script.setWidget(w); else if (page === "day" || args.widgetParameter) await w.presentLarge(); else await w.presentMedium();
Script.complete();
`;
}
CHANGE['w-shut'] = el => { S.settings.shutdown = /^\d{2}:\d{2}$/.test(el.value) ? el.value : ''; touch('settings'); haptic(); commit(); toast(S.settings.shutdown ? `Shutdown at ${hm(shutdownMin())}` : 'Shutdown off'); };
ACT['w-copy-script'] = () => { copy(scriptableScript(sync.status.key)); haptic(); };
export const _w = { dur, toast, safeName };
