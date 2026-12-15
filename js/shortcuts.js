// Shortcut sources in Cherri (an open-source language that compiles to real Shortcuts). The
// Cherri Playground opens with this code filled in and signs the Shortcut so iOS will import it.
// Only "DP Core" holds your key (asked once, on import); every button just runs DP Core.
// Pure functions, no DOM: the build test compiles every one of these with the Cherri compiler.

const q = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
import { SIGNED } from './signed.js';

export const PLAYGROUND = 'https://playground.cherrilang.org/?code=';
export const playLink = code => PLAYGROUND + encodeURIComponent(code);
// FNV-1a over the exact code: names a Shortcut that was signed ahead of time.
// Short Floor names, for buttons and widgets.
const SHORT = { up: 'Out of bed', brush: 'Brushed', shower: 'Showered', room: 'Room reset', am: 'AM skincare', pm: 'PM skincare', fuel: 'Water + meal' };
export const floorShort = f => SHORT[f.id] || String(f.name).slice(0, 18);
export const codeHash = code => { let x = 0x811c9dc5; for (const ch of String(code)) { x ^= ch.codePointAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16).padStart(8, '0'); };
// A ready-signed file from this app when the code matches one, otherwise the Playground link.
export const signedFile = code => SIGNED[codeHash(code)] || null;
export const getLink = code => playLink(code);

// DP Core: input "cigs:10" (log), "cigs:10~" (log, vibrate only), "nudge" / "nudge:wake".
// "app_open" / "app_close" log without any banner (an automation runs them on every app switch).
// The wake brief also ends the Sleep moment (only Sleep: nothing else is stopped).
export function dpCore({ url, apikey }) {
  const rpc = fn => `${url}/rest/v1/rpc/${fn}?apikey=${apikey}`;
  return `#define name DP Core
#define color teal
#define glyph heart
#include 'actions/web'
#include 'actions/device'
#include 'actions/text'

// Your private key, asked once when you add this Shortcut.
#question key "Paste your DayPulse key (DayPulse → Settings → Widgets & Shortcuts → Copy key)" ""
const keyText = text(key)

@kind = "{ShortcutInput}"
@quiet = "no"
if @kind contains "~" {
    @quiet = "yes"
    const plain = replaceText("~", "", @kind)
    @kind = "{plain}"
}

if @kind contains "nudge" {
    @slot = ""
    if @kind contains "wake" {
        @slot = "wake"
    }
    const nudge = jsonRequest("${q(rpc('daypulse_nudge'))}", "POST", {"k": "{keyText}", "slot": "{@slot}"})
    const nudgeText = text("{nudge}")
    // "Has any value" is true even for an empty reply, so count its words instead.
    const nudgeWords = count(nudgeText, "Words")
    if nudgeWords > 0 {
        showNotification(nudgeText, "DayPulse", true)
    }
    if @slot == "wake" {
        const woke = jsonRequest("${q(rpc('daypulse_quick_log'))}", "POST", {"k": "{keyText}", "kind": "stop:sleep", "val": 1, "note": ""})
    }
} else {
    // iPad Screen Time counts separately, then both devices are added together.
    const modelItem = getDeviceDetail("Device Model")
    const model = text("{modelItem}")
    if model contains "iPad" {
        if @kind contains "app_" {
            @kind = "{@kind}:2"
        }
    }
    const reply = jsonRequest("${q(rpc('daypulse_quick_log'))}", "POST", {"k": "{keyText}", "kind": "{@kind}", "val": 1, "note": ""})
    const msg = text("{reply}")
    if msg contains "https://" {
        openURL(msg)
    } else {
        if @quiet == "yes" {
            vibrate()
        } else {
            // Opening or closing an app is logged without a banner. An empty reply shows nothing.
            if @kind !contains "app_" {
                const msgWords = count(msg, "Words")
                if msgWords > 0 {
                    showNotification(msg, "DayPulse", false)
                }
            }
        }
    }
}
`;
}

// DP Watch: for the Apple Watch (Shortcuts → this Shortcut → Show on Apple Watch; add it to a watch face).
// One tap: today's list as DayPulse last synced it. Pick one: its timer starts in DayPulse (from the time of
// the tap, wherever the iPhone is) and an Apple countdown for its planned minutes starts on the Watch.
// Done / Stop act on whatever is running when the iPhone gets them.
export function dpWatch({ url, apikey }) {
  const rpc = fn => `${url}/rest/v1/rpc/${fn}?apikey=${apikey}`;
  return `#define name DP Watch
#define color orange
#define glyph clock
#include 'actions/web'
#include 'actions/text'
#include 'actions/calendar'
#include 'actions/device'

#question key "Paste your DayPulse key (DayPulse → Settings → Widgets & Shortcuts → Copy key)" ""
const keyText = text(key)

const reply = jsonRequest("${q(rpc('daypulse_widget'))}", "POST", {"k": "{keyText}"})
const replyD = getDictionary(reply)
const snapV = getValue(replyD, "snap")
const snap = getDictionary(snapV)
const labels = getValue(snap, "wl")
const many = count(labels)
if many == 0 {
    showNotification("Open DayPulse on your iPhone once today, then try again.", "DayPulse", false)
} else {
    const head = getValue(snap, "wh")
    const pick = chooseFromList(labels, "{head}")
    const mapV = getValue(snap, "wm")
    const map = getDictionary(mapV)
    const what = getValue(map, "{pick}")
    const parts = splitText("{what}", "|")
    const kindItem = getListItem(parts, 1)
    const kind = text("{kindItem}")
    const tkey = getListItem(parts, 2)
    const mins = getListItem(parts, 3)
    const sent = jsonRequest("${q(rpc('daypulse_quick_log'))}", "POST", {"k": "{keyText}", "kind": "{kind}", "val": 1, "note": "{tkey}"})
    if kind == "task" {
        const n = number(mins)
        startTimer(qty(n, "min"))
    }
    showNotification("{pick}", "DayPulse", false)
}
`;
}

// One widget button: runs DP Core with its kind.
// Shortcut names become file names, kept short enough for a widget. Only letters, digits, spaces,
// "-" and "_": the Cherri Playground drops every action from a Shortcut whose name has anything
// else (·, ₹, ⏯, ✓, +, &, ', (, ., an emoji…), so those are spelled out or left out.
const ASCII = { '·': '-', '•': '-', '₹': 'Rs', '–': '-', '—': '-', '/': '-', '\\': '-', ':': '-', '&': ' and ', '+': ' ', '×': 'x' };
export const safeName = n => String(n).replace(/[·•₹–—\/\\:&+×]/g, c => ASCII[c]).normalize('NFKD').replace(/[^A-Za-z0-9 _-]/g, '')
  .replace(/\s+/g, ' ').replace(/(\s*-\s*){2,}/g, ' - ').trim().slice(0, 40).trim() || 'DP Button';
export function button({ name, kind, color = 'teal', glyph = 'heart' }) {
  return `#define name ${safeName(name)}
#define color ${color}
#define glyph ${glyph}
#include 'actions/shortcuts'

@kind = "${q(kind)}"
run("DP Core", @kind)
`;
}

// Shutdown: logs the time (silently) and starts Sleep through DP Core, then turns on Sleep Focus.
// The log goes first, so a Focus that can't be set never costs the log. Focus is toggled only when
// Sleep isn't already on, so a second tap never turns it off.
export function shutdownCode() {
  return `#define name DP Shutdown
#define color darkblue
#define glyph moon
#include 'actions/settings'
#include 'actions/text'
#include 'actions/shortcuts'

@kind = "shutdown~"
run("DP Core", @kind)
const focusNow = getFocusMode()
const focusName = text("{focusNow}")
if focusName !contains "Sleep" {
    toggleFocusMode("Sleep")
}
showNotification("Phone on the charger, across the room. Sleep Focus is on. Good night.", "Shutdown", false)
`;
}

// Siri: a shortcut's name is the phrase ("Hey Siri, start morning routine"). It opens DayPulse on
// the player (#play), which starts the routine.
export function siriCode(name, url, color = 'orange', glyph = 'sun') {
  return `#define name ${safeName(name)}
#define color ${color}
#define glyph ${glyph}
#include 'actions/web'

openURL("${q(url)}")
`;
}

// The Action Button: a menu built from your Action Button list in DayPulse.
export function actionMenu(items, appUrl) {
  const body = items.map(it => `    item "${q(it.label)}":
${it.open ? `        openURL("${q(`${appUrl}#${it.route}`)}")` : `        @k = "${q(it.kind)}"
        run("DP Core", @k)`}`).join('\n');
  return `#define name DP Menu
#define color teal
#define glyph checklist
#include 'actions/web'
#include 'actions/shortcuts'

menu "DayPulse" {
${body}
}
`;
}

// The widget layout: two Home Screens. Each group becomes a Shortcuts folder; a large Shortcuts
// widget shows 8 buttons, a medium one 4.
const GLYPH = { cigs: 'fire', joints: 'cloud', restz: 'shield', drift: 'hourglass', urge_resisted: 'handSlash', water: 'waterDrop', study: 'bookshelf', gym: 'personLifting', gang: 'chatBubble', sleep: 'bed', craft: 'musicNote', routine: 'shower', poker: 'sparkles', duty: 'bandage', up: 'sun', brush: 'sparkles', shower: 'shower', room: 'trashcan', am: 'eyedropper', pm: 'moon', fuel: 'utensils' };
const COLOR = { cigs: 'red', joints: 'darkorange', restz: 'purple', drift: 'yellow', urge_resisted: 'teal', water: 'lightblue' };
export function layout({ habits, moments, floor, foods, swaps = [], glass = 250 }) {
  const log = [];
  for (const hb of habits) {
    if (hb.unit === 'min') continue;
    const prices = (Array.isArray(hb.prices) ? hb.prices : []).map(Number).filter(x => x > 0);
    if (prices.length > 1) for (const p of prices) log.push({ name: `DP ${hb.alias || hb.name} ₹${p}`, kind: `${hb.id}:${p}`, id: hb.id });
    else log.push({ name: `DP ${hb.alias || hb.name}`, kind: hb.id, id: hb.id });
  }
  log.push({ name: 'DP Beat an urge', kind: 'urge_resisted', id: 'urge_resisted' });
  const drift = habits.find(hb => hb.unit === 'min');
  if (drift) log.push({ name: `DP ${drift.alias || drift.name} +${+drift.step || 15}m`, kind: `${drift.id}:${+drift.step || 15}`, id: drift.id });
  log.push({ name: `DP Water ${glass}`, kind: `water:${glass}`, id: 'water' });
  // Nicotine gum in place of a cigarette (when it's on your swap list), else a second water size.
  const gum = swaps.find(x => x.id === 'nrt' && !x.archived);
  log.push(gum ? { name: 'DP Gum instead', kind: 'urge_resisted:nrt', id: 'nrt', glyph: 'pill', color: 'green' } : { name: `DP Water ${glass * 2}`, kind: `water:${glass * 2}`, id: 'water', glyph: 'waterBottle' });
  const pref = ['study', 'gym', 'gang', 'craft', 'routine'];
  const mom = pref.map(id => moments.find(m => m.id === id)).filter(Boolean).slice(0, 3)
    .map(m => ({ name: `DP ${m.alias || m.name}`, kind: `toggle:${m.id}`, id: m.id, color: 'blue' }));
  mom.push({ name: 'DP Shutdown', kind: 'shutdown', id: 'shutdown', glyph: 'moon', color: 'darkblue', code: shutdownCode() });
  const fl = floor.filter(f => f.auto !== 'fuel').slice(0, 6).map(f => ({ name: `DP ${floorShort(f)}`, kind: `floor:${f.id}`, id: f.id, color: 'green' }));
  const meal = foods.find(f => f.meal) || foods[0], snack = foods.find(f => f !== meal && (+f.p || 0) >= 20);
  const food = [meal, snack].filter(Boolean).map(f => ({ name: `DP ${f.name}`, kind: `meal:${f.id}`, id: 'fuel', color: 'orange' }));
  const fix = b => ({ ...b, name: safeName(b.name), glyph: b.glyph || GLYPH[b.id] || 'heart', color: b.color || COLOR[b.id] || 'teal' });
  return [
    { screen: 1, folder: 'DP Log', size: 'Large', items: log.slice(0, 8).map(fix) },
    { screen: 1, folder: 'DP Moments', size: 'Medium', items: mom.map(fix) },
    { screen: 2, folder: 'DP Floor & Fuel', size: 'Large', items: [...fl, ...food].slice(0, 8).map(fix) },
  ];
}
// The charger at night is the shutdown: plugged in between 10:30 pm and 4 am, it runs DP Shutdown
// (logs the time, starts Sleep, Sleep Focus on). Any other time it does nothing.
export function nightChargerCode() {
  return `#define name DP Night Charger
#define color darkblue
#define glyph moon
#include 'actions/calendar'
#include 'actions/shortcuts'

const now = currentDate()
const hhmm = formatDate(now, "Custom", "HHmm")
const t = number(hhmm)
@night = "no"
if t >= 2230 {
    @night = "yes"
}
if t < 400 {
    @night = "yes"
}
if @night == "yes" {
    @from = "charger"
    run("DP Shutdown", @from)
}
`;
}
// Hands-free: iOS automations that log for you. Arrive / Leave a place, the charger at night.
// "~" = quiet (a vibration, no banner).
export const handsFree = [
  { id: 'duty-in', name: 'DP At Hospital', kind: 'start:duty~', glyph: 'bandage', color: 'blue', when: 'Arrive', where: 'your hospital', does: 'Starts Duty' },
  { id: 'duty-out', name: 'DP Left Hospital', kind: 'stop:duty~', glyph: 'bandage', color: 'gray', when: 'Leave', where: 'your hospital', does: 'Ends Duty' },
  { id: 'gym-in', name: 'DP At Gym', kind: 'start:gym~', glyph: 'personLifting', color: 'green', when: 'Arrive', where: 'your gym', does: 'Starts Strength' },
  { id: 'gym-out', name: 'DP Left Gym', kind: 'stop:gym~', glyph: 'personLifting', color: 'gray', when: 'Leave', where: 'your gym', does: 'Ends Strength' },
  { id: 'charger', name: 'DP Night Charger', glyph: 'moon', color: 'darkblue', when: 'Charger', where: 'Is Connected', does: '10:30 pm to 4 am: runs DP Shutdown', code: true },
];
export const handsFreeCode = x => x.code ? nightChargerCode() : button(x);

// Helpers that aren't widget buttons: Screen Time automations and the timed nudges.
export const extras = [
  { name: 'DP App Opened', kind: 'app_open', glyph: 'phone', color: 'pink', why: 'Automation → App → Is Opened → this' },
  { name: 'DP App Closed', kind: 'app_close', glyph: 'phone', color: 'gray', why: 'Automation → App → Is Closed → this' },
  { name: 'DP Nudge', kind: 'nudge', glyph: 'bell', color: 'yellow', why: 'Automation → Time of Day (your danger hour) → this' },
  { name: 'DP Wake Brief', kind: 'nudge:wake', glyph: 'alarmClock', color: 'orange', why: 'Automation → Alarm → Is Stopped → this' },
];

// Food to Apple Health: DayPulse runs it with "kcal|protein|carbs|fat" (what you logged since the
// last send) and it writes Dietary Energy, Protein, Carbohydrates and Total Fat to the Health app.
export const FOOD_HEALTH = 'DP Food to Health';
export const foodHealthCode = () => `#define name DP Food to Health
#define color orange
#define glyph utensils
#include 'actions/text'
#include 'actions/device'

// From DayPulse: "kcal|protein|carbs|fat" for the food logged since the last send.
@parts = splitText("{ShortcutInput}", "|")
@a = getListItem(@parts, 1)
@kc = number(@a)
@b = getListItem(@parts, 2)
@pr = number(@b)
@c = getListItem(@parts, 3)
@cb = number(@c)
@d = getListItem(@parts, 4)
@ft = number(@d)
if @kc > 0 {
    logHealthSample("Dietary Energy", qty(@kc, "kcal"))
}
if @pr > 0 {
    logHealthSample("Protein", qty(@pr, "g"))
}
if @cb > 0 {
    logHealthSample("Carbohydrates", qty(@cb, "g"))
}
if @ft > 0 {
    logHealthSample("Total Fat", qty(@ft, "g"))
}
vibrate()

// Apple Health's Log Health Sample (Cherri has no built-in for it yet).
enum hkUnit { 'kcal', 'g' }
action 'health.quantity.log' logHealthSample(text type: 'WFQuantitySampleType', #hkUnit amount: 'WFQuantitySampleQuantity')
`;

// DP Alarms: real Clock alarms before your timed tasks (they ring through silent mode). DayPulse
// sends up to 6 at a time from the ⏰ button: "2026-12-15 06:20|Sudarshan Kriya in 10 min|…".
// Unrolled, not a loop: the Playground's compiler drops every action of a Shortcut with a loop.
export const ALARMS = 'DP Alarms';
export const ALARM_MAX = 6;
export const alarmsCode = () => `#define name DP Alarms
#define color orange
#define glyph alarmClock
#include 'actions/text'
#include 'actions/calendar'
#include 'actions/device'

// From DayPulse: up to 6 alarms, "2026-12-15 06:20|Sudarshan Kriya in 10 min|2026-12-15 18:20|Gym in 10 min".
@parts = splitText("{ShortcutInput}", "|")
@n = count(@parts)
if @n > 0 {
    @w1 = getListItem(@parts, 1)
    @l1 = getListItem(@parts, 2)
    @d1 = getDates(@w1)
    createAlarm("{@l1}", "{@d1}")
}
if @n > 2 {
    @w2 = getListItem(@parts, 3)
    @l2 = getListItem(@parts, 4)
    @d2 = getDates(@w2)
    createAlarm("{@l2}", "{@d2}")
}
if @n > 4 {
    @w3 = getListItem(@parts, 5)
    @l3 = getListItem(@parts, 6)
    @d3 = getDates(@w3)
    createAlarm("{@l3}", "{@d3}")
}
if @n > 6 {
    @w4 = getListItem(@parts, 7)
    @l4 = getListItem(@parts, 8)
    @d4 = getDates(@w4)
    createAlarm("{@l4}", "{@d4}")
}
if @n > 8 {
    @w5 = getListItem(@parts, 9)
    @l5 = getListItem(@parts, 10)
    @d5 = getDates(@w5)
    createAlarm("{@l5}", "{@d5}")
}
if @n > 10 {
    @w6 = getListItem(@parts, 11)
    @l6 = getListItem(@parts, 12)
    @d6 = getDates(@w6)
    createAlarm("{@l6}", "{@d6}")
}
vibrate()
`;
