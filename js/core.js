// DayPulse core: dates, state, defaults, and the small pieces of math every screen shares.
// One JSON document (S) holds everything; save() writes it locally and tells sync to push.

/* ---------- dates & formatting ---------- */
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
export const dayStart = s => parseD(s).getTime();
export const minOfDay = ms => { const t = new Date(ms); return t.getHours() * 60 + t.getMinutes(); };
// Night shifts: a shift that started before midnight keeps its day until it ends (or you leave), so a
// 1:30 am glass of water or tick counts on the day the shift began. dayHooks.until(d) says until when
// (ms) the hours after midnight still belong to day d; 0 = not past midnight (pg27.js sets it).
export const dayHooks = { until: null, ver: 0 };
export const dayOf = ms => {
  const t = new Date(ms), d = iso(t);
  if (!dayHooks.until || t.getHours() >= 18) return d;
  const y = addDays(d, -1);
  return ms < dayHooks.until(y) ? y : d;
};
export const today = () => dayOf(Date.now());
// A task's clock time inside its day: one before 4 am is that day's night (a 12:30a Night routine is
// tonight's, after midnight, at the end of the waking day), never the small hours that began it.
export const WRAP = 240;
export const slot = m => m == null || Number.isNaN(m) ? null : m < WRAP ? m + 1440 : m;
/** Minutes since the start of today: past 1440 while a night shift carries yesterday on. */
export const nowMin = () => { const n = Date.now(), m = minOfDay(n); return today() === iso(new Date(n)) ? m : m + 1440; };
/** Minutes into day d of the moment ms (past 1440 for a night shift's hours after midnight). */
export const minIn = (d, ms) => Math.round((ms - dayStart(d)) / 6e4);
/** Is it still last night? After midnight before 4 am, unless a shift already keeps yesterday on. */
export const lateNight = () => new Date().getHours() < 4 && today() === iso(new Date());
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtDay = s => { const d = parseD(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 125 → "2h 05m", 40 → "40m"
export const dur = m => { m = Math.max(0, Math.round(m)); const H = Math.floor(m / 60), M = m % 60; return H ? `${H}h ${pad(M)}m` : `${M}m`; };
// minute of day → "6:40a"
export const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; const H = Math.floor(m / 60), M = m % 60; return `${H % 12 || 12}${M ? `:${pad(M)}` : ''}${H < 12 ? 'a' : 'p'}`; };
export const clock = ms => hm(minOfDay(ms));
export const rupee = n => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ---------- defaults: everything here is editable in the app ---------- */
// The private habit's real name is never shown unless Stealth is off AND the vault is unlocked.
const VAULT_NAME = atob('TWFzdHVyYmF0aW9u');
// Nicotine gum or lozenge in place of a cigarette: logged as a beaten urge, not a slip.
const NRT = { id: 'nrt', name: 'Nicotine gum or lozenge (2 mg) instead of the cigarette', on: 'cigs', sub: 'Chew slowly until it tastes peppery, then park it between cheek and gum. Repeat for about 30 minutes.' };
const L = (prefix, rows) => rows.map((r, i) => ({ id: `${prefix}${i + 1}`, ...r }));
function defaultLists() {
  return {
    floor: [
      { id: 'up', name: 'Out of bed, feet on the floor', icon: '🛏️', xp: 20 },
      { id: 'brush', name: 'Brush teeth', icon: '🪥', xp: 15 },
      { id: 'shower', name: 'Shower + fresh clothes', icon: '🚿', xp: 25 },
      { id: 'room', name: '5-Min Room & Desk Reset', icon: '🧹', xp: 25, sub: 'zones' },
      { id: 'am', name: 'AM Skincare', icon: '☀️', xp: 20, sub: 'am' },
      { id: 'pm', name: 'PM Skincare', icon: '🌙', xp: 15, sub: 'pm' },
      { id: 'fuel', name: 'Water + 1 real meal', icon: '🍛', xp: 20, auto: 'fuel' },
    ],
    zones: L('z', [{ name: 'Bed flat' }, { name: 'Desk cleared' }, { name: 'Floor & bin' }, { name: 'Clothes & shoes' }]),
    am: L('a', [{ name: 'Cetaphil cleanse' }, { name: 'Plum Vit C' }, { name: 'DAM' }, { name: 'UV Doux SPF' }]),
    pm: L('p', [{ name: 'Cleanse' }, { name: 'DAM' }]),
    reps: L('r', [
      { name: 'Started one real conversation first', icon: '🗣️', xp: 25 },
      { name: 'Calm voice, zero needy texting', icon: '🧊', xp: 25 },
      { name: '15+ min acoustic guitar', icon: '🎸', xp: 20 },
      { name: '15 min reading / depth, not medicine', icon: '📖', xp: 20 },
      { name: '30 min outside, phone away', icon: '🌤️', xp: 15 },
      { name: 'Said no without over-explaining', icon: '✋', xp: 15 },
    ]),
    moments: [
      { id: 'duty', name: 'Real Duty Hours', alias: 'Clinical Duty', icon: '🩺', color: '#38bdf8', kind: 'good' },
      { id: 'study', name: 'Studying · NEET PG', alias: 'Study Focus', icon: '📚', color: '#818cf8', kind: 'good' },
      { id: 'gym', name: 'Gym / Barbell', alias: 'Strength', icon: '🏋️', color: '#10b981', kind: 'good' },
      { id: 'craft', name: 'Guitar / Building', alias: 'Craft', icon: '🎸', color: '#2dd4bf', kind: 'good' },
      { id: 'gang', name: 'With the Gang', alias: 'Social', icon: '🫂', color: '#f59e0b', kind: 'bad', allow: 60 },
      { id: 'poker', name: 'Playing Poker', alias: 'Game Night', icon: '🃏', color: '#eab308', kind: 'bad', allow: 30 },
      { id: 'sleep', name: 'Sleep & Nap', alias: 'Sleep', icon: '🌙', color: '#64748b', kind: 'neutral' },
      { id: 'routine', name: 'Hygiene / Room / Meals', alias: 'Routine', icon: '🚿', color: '#14b8a6', kind: 'good' },
      { id: 'screen', name: 'Screen Time · scrolling', alias: 'Screen', icon: '📱', color: '#f472b6', kind: 'bad', archived: 1 },
      // The hourly check-in's answers that aren't one of your timers: "Just idle" goes to Idle (it
      // counts in Idle / Drift's cap), anything you name (a movie, YouTube, chatting) to Leisure.
      { id: 'idle', name: 'Idle', alias: 'Idle', icon: '⏳', color: '#a8a29e', kind: 'bad' },
      { id: 'leisure', name: 'Leisure', alias: 'Leisure', icon: '🎬', color: '#e879f9', kind: 'bad', allow: 60 },
    ],
    habits: [
      { id: 'cigs', name: 'Cigarettes', alias: 'Air Break · C', icon: '💨', color: '#f43f5e', cap: 3, xp: 15, cost: 10, prices: [10, 25], mins: 7, unit: 'stick', step: 1, backTap: true, action: true },
      { id: 'joints', name: "Smoking J's", alias: 'Evening Break · J', icon: '🌫️', color: '#fb923c', cap: 1, xp: 20, cost: 100, mins: 60, unit: 'J', step: 1, share: true, backTap: false, action: true },
      { id: 'drift', name: 'Procrastination', alias: 'Idle / Drift', icon: '⏳', color: '#eab308', cap: 45, xp: 15, cost: 0, mins: 1, unit: 'min', step: 15, backTap: false, action: false },
      { id: 'restz', name: VAULT_NAME, alias: 'Rest · Z', icon: '🛡️', color: '#a78bfa', cap: 0, xp: 25, cost: 0, mins: 15, unit: '×', step: 1, vault: true, backTap: false, action: true },
    ],
    foods: [
      { id: 'shake', name: 'Signature Power Shake', icon: '🥤', p: 38, kcal: 720, cb: 80, ft: 24, desc: 'Milk · PB · oats · banana · dry fruits' },
      { id: 'amul', name: 'Amul Protein Shake / Lassi', icon: '🥛', p: 20, kcal: 160, cb: 12, ft: 3 },
      { id: 'tandoori', name: 'Tandoori Chicken (half)', icon: '🍗', p: 52, kcal: 480, cb: 6, ft: 24 },
      { id: 'eggs', name: '4 Boiled Eggs + Toast', icon: '🥚', p: 28, kcal: 420, cb: 26, ft: 24 },
      { id: 'mess', name: 'Hostel Mess Meal', icon: '🍛', p: 16, kcal: 540, cb: 88, ft: 14, meal: true },
      { id: 'paneer', name: 'Paneer Bhurji (150g)', icon: '🧀', p: 26, kcal: 430, cb: 10, ft: 32 },
    ],
    edge: L('e', [
      { name: 'Leave the room for a 15-minute walk or chai, solo, no phone.' },
      { name: 'Talk to one person you usually walk past. Easy eye contact, one real question.' },
      { name: 'Play one song clean, start to finish, without looking at a screen.' },
      { name: 'Fix one neglected corner of the room: a shelf, the cables, or the shoes.' },
      { name: 'Tonight with the gang: relaxed, listening, and back to bed on your own terms.' },
      { name: 'When a heavy thought hits, write two honest lines, do 20 pushups, then decide.' },
      { name: 'Hold one silence a beat longer than comfortable. Let them fill it.' },
    ]),
    reset: L('g', [
      { name: 'Feet on the floor. Lights on. Don\'t negotiate.', sub: 'Throw the blanket off and stand. The first 30 seconds are the whole fight.' },
      { name: 'Sink: brush and splash cold water.', sub: 'Phone stays on the desk. Wake the body before the brain starts arguing.' },
      { name: 'Clear the desk, bin the wrappers.', sub: 'Sixty seconds of clearing lifts most of the fog.' },
      { name: 'Flatten the bed, line up shoes and clothes.', sub: 'Make it look like someone who respects himself lives here.' },
      { name: 'Straight into the shower, then AM skincare.', sub: 'Five minutes from now you are a different person.' },
    ]),
    // What set it off. Each has your if-then plan: it's shown the moment that trigger hits.
    triggers: [
      { id: 'meal', name: 'After a meal / chai', icon: '🍽️', plan: 'Brush teeth straight after eating, then walk to the gate and back.' },
      { id: 'stress', name: 'Stress / pressure', icon: '😤', plan: 'Five slow sighs, cold water on the face, then one tiny task.' },
      { id: 'bored', name: 'Bored / avoiding work', icon: '🥱', plan: 'Start a 25-minute study block. Phone in the other room.' },
      { id: 'friends', name: 'With friends', icon: '👥', plan: 'Hold a chai instead. Say "cutting down" once, no explaining.' },
      { id: 'bed', name: 'In bed with the phone', icon: '🛏️', plan: 'Phone on the charger across the room. Brown noise on.' },
      { id: 'duty', name: 'After duty', icon: '🏥', plan: 'Shower first. Decide after the shower.' },
      { id: 'missing', name: 'Missing someone', icon: '💔', plan: 'Write the unsent message in SOS. Do not send it. Then 20 pushups.' },
      { id: 'tired', name: 'Tired / low battery', icon: '😴', plan: '20-minute nap with an alarm, or 10 minutes outside.' },
      { id: 'night', name: 'Late night, alone', icon: '🌙', plan: 'Leave the room for 3 minutes, then straight to bed.' },
    ],
    swaps: [NRT, ...L('w', [
      { name: 'Ice-cold water on face and wrists, 20 seconds' },
      { name: '20 slow pushups, right now' },
      { name: 'Phone face-down across the room, guitar for 3 minutes' },
      { name: 'Bag 5 stray things off the desk and floor' },
      { name: '3 minutes in the corridor or terrace, no phone' },
      { name: 'One full glass of water, then one honest sentence in the debrief' },
      { name: 'Text the gang "chai?" and walk out' },
    ])],
  };
}
// The Action Button menu. Labels are what the iPhone shows; edit them in Shortcuts Studio.
const defaultActions = () => [
  { id: 'm1', label: 'Air Break · C ₹10', kind: 'cigs:10', val: 1 },
  { id: 'm9', label: 'Air Break · C ₹25', kind: 'cigs:25', val: 1 },
  { id: 'm2', label: 'Evening · J', kind: 'joints', val: 1 },
  { id: 'm3', label: 'Rest · Z', kind: 'restz', val: 1 },
  { id: 'm4', label: 'Beat an Urge', kind: 'urge_resisted', val: 1 },
  { id: 'm5', label: '+250ml Water', kind: 'water', val: 250 },
  { id: 'm6', label: 'Start/Stop Study', kind: 'toggle:study', val: 1 },
  { id: 'm7', label: 'Start/Stop Gang', kind: 'toggle:gang', val: 1 },
  { id: 'm8', label: '5-Min Get-Up Reset', kind: 'reset', val: 1, open: true },
];
export const DEFAULT_NORTH_STAR = 'Be the uncle she looks up to. Disciplined. Sharp. Built.';
function defaults() {
  const now = Date.now();
  return {
    app: 'daypulse', v: 5,
    settings: {
      stealth: true, pinHash: null, mode: 'low', waterGoal: 3000, glass: 250, proteinGoal: 140, sleepGoal: 7.5,
      weightGoal: null, kcalGoal: null, body: {}, studyWeek: 14, privLocal: true, screenAsDrift: false, screenCap: 90, backTap3: 'sos', noiseVol: 0.5, start: today(), shutdown: '00:30', nrtSeeded: true,
      northStar: DEFAULT_NORTH_STAR,
      backTap2: 'cigs:10', tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'; } catch { return 'Asia/Kolkata'; } })(),
    },
    lists: defaultLists(),
    actionMap: defaultActions(),
    t: { settings: now, lists: now, actionMap: now },
    days: {},     // date -> { t, seen, mode, c: {checks}, mood, weight, edge, debrief: { win, hard, first } }
    events: [],   // { id, k: kind, at, v, src, tr?: trigger, cost?, f?, p?, kcal? }  habit logs, urges, water, meals
    exp: null,    // the one running experiment: { id, hb, tr, plan, start }
    exps: [],     // finished experiments and their measured result
    weeks: {},    // Monday's date -> { t, done, focus, kept } from the Sunday review
    blocks: [],   // { id, c: moment id, a: start ms, b: end ms | null, note }
    health: {},   // date -> { move, exercise, stand, steps, sleep, hrv, rhr, vo2, spo2, weight, workouts, at, src }
    gone: {},     // deleted ids -> ms (so a deletion survives the merge with another device)
    ui: { tab: 'today', map: 'now', mapDay: null, flowDay: null, ctlSeg: 'break', dayDoneOpen: false },
    sync: null,
  };
}

/* ---------- state ---------- */
const KEY = 'daypulse.v5', PRIV = 'daypulse.private';
export function mergeState(raw) {
  const base = defaults();
  if (!raw || raw.app !== 'daypulse') return base;
  const lists = { ...base.lists, ...raw.lists };
  // Lists added in later versions appear for existing users too.
  for (const m of base.lists.moments) if (!lists.moments.some(x => x.id === m.id)) lists.moments = [...lists.moments, m];
  if (!Array.isArray(lists.triggers)) lists.triggers = base.lists.triggers;
  const settings = { ...base.settings, ...raw.settings };
  // v5 shipped a made-up baseline (8 a day…) that "reclaimed" was counted against. Drop it:
  // the baseline is now measured from your own first week of logs.
  delete settings.baseline;
  // v7: nicotine gum as a swap, added once (deleting it afterwards keeps it deleted).
  const t = { ...base.t, ...raw.t };
  // A one-off fix-up is stamped just past what it changed, never "now": an old copy opened on
  // another device must not win over newer settings or lists synced since.
  const bump = k => (+t[k] || 0) + 1;
  if (!raw.settings?.nrtSeeded) {
    if (!(lists.swaps || []).some(x => x.id === 'nrt')) lists.swaps = [{ ...NRT }, ...(lists.swaps || [])];
    settings.nrtSeeded = true; t.lists = bump('lists'); t.settings = bump('settings');
  }
  // 9.5: carbs and fat on the starter foods (only where they're missing).
  if (!raw.settings?.macroSeeded) {
    const M = { shake: [80, 24], amul: [12, 3], tandoori: [6, 24], eggs: [26, 24], mess: [88, 14], paneer: [10, 32] };
    if ((lists.foods || []).some(f => M[f.id] && f.cb == null)) { lists.foods = lists.foods.map(f => M[f.id] && f.cb == null ? { ...f, cb: M[f.id][0], ft: M[f.id][1] } : f); t.lists = bump('lists'); }
    settings.macroSeeded = true; t.settings = bump('settings');
  }
  // 9.5: a J is sometimes shared, so + asks who with (alone, or your share of a group's).
  if (!raw.settings?.shareSeeded) {
    if ((lists.habits || []).some(x => x.id === 'joints' && x.share == null)) { lists.habits = lists.habits.map(x => x.id === 'joints' && x.share == null ? { ...x, share: true } : x); t.lists = bump('lists'); }
    settings.shareSeeded = true; t.settings = bump('settings');
  }
  // 9.20: timers are good, neutral or time sinks. Your own timers keep what you chose; the
  // built-in ones get theirs once (the gang and poker as time sinks with an allowance).
  if (!raw.settings?.kindSeeded) {
    const D = Object.fromEntries(base.lists.moments.map(m => [m.id, m]));
    if ((lists.moments || []).some(m => D[m.id] && m.kind == null)) { lists.moments = lists.moments.map(m => D[m.id] && m.kind == null ? { ...m, kind: D[m.id].kind, ...(D[m.id].allow != null && m.allow == null ? { allow: D[m.id].allow } : {}) } : m); t.lists = bump('lists'); }
    settings.kindSeeded = true; t.settings = bump('settings');
  }
  // 9.26.8: Screen Time out of Idle / Drift (the phone's open/close signals miss too much); the
  // hourly check-in asks what the untimed time was instead. Once: you can turn it back on.
  // 9.27.1: the Screen timer is gone from Map (the hourly check-in covers untimed time). Its past
  // blocks keep their name.
  if (!raw.settings?.scrGone) {
    if ((lists.moments || []).some(m => m.id === 'screen' && !m.archived)) { lists.moments = lists.moments.map(m => m.id === 'screen' ? { ...m, archived: 1 } : m); t.lists = bump('lists'); }
    settings.scrGone = true; t.settings = bump('settings');
  }
  // 9.49: the Idle and Leisure groups (check-in answers as blocks): stamped once so the cloud's older
  // lists don't drop them again.
  if (!raw.settings?.ckGroups) { if (!(raw.lists?.moments || []).some(m => m.id === 'idle')) t.lists = bump('lists'); settings.ckGroups = true; t.settings = bump('settings'); }
  if (!raw.settings?.ckSeeded) { settings.screenAsDrift = false; settings.ckSeeded = true; t.settings = bump('settings'); }
  // 9.17.2: "Later · in 30 min" briefly stored display text ("2:30p") as the new time, read as 2 am or
  // not at all. Drop any such value: the task goes back to its own time.
  for (const r of Object.values(raw.days || {})) for (const k of Object.keys(r?.c || {})) if (k.startsWith('l:') && !/^\d{1,2}:\d{2}$/.test(r.c[k])) { delete r.c[k]; r.t = (+r.t || 0) + 1; }
  return { ...base, ...raw, settings, lists, t, weeks: raw.weeks && typeof raw.weeks === 'object' ? raw.weeks : {}, ui: { ...base.ui, ...raw.ui } };
}
// A copy that has never been saved (a new phone, the DoctorMe app's first open) starts from the
// defaults with their settings and lists dated 0, so the cloud's always win the first merge. Dated
// "now", they once beat the real ones and the defaults went up to the cloud (16 Dec 2026).
const fresh = s => { s.t = { ...s.t, settings: 0, lists: 0, actionMap: 0 }; return s; };
function load() { try { const raw = JSON.parse(localStorage.getItem(KEY)); return raw ? mergeState(raw) : fresh(defaults()); } catch { return fresh(defaults()); } }
export let S = load();
// Notes on private habits stay on this phone when "keep private notes local" is on.
export let P = (() => { try { return JSON.parse(localStorage.getItem(PRIV)) || {}; } catch { return {}; } })();
export const savePriv = () => { try { localStorage.setItem(PRIV, JSON.stringify(P)); } catch { /* ignore */ } };

const saveHooks = [];
export const onSave = fn => saveHooks.push(fn);
export function save(opts = {}) {
  const cur = take();
  try { localStorage.setItem(KEY, cur.str); } catch { /* private mode: keep going in memory */ }
  saw(cur);
  if (!opts.quiet) for (const fn of saveHooks) { try { fn(); } catch (e) { console.warn(e); } }
}
// Typing waits a moment before it saves: put away (or killed) in that moment, it's saved now.
export function flushSave() { const cur = take(); if (last && !diffParts(last, cur.parts).length) return false; try { localStorage.setItem(KEY, cur.str); } catch { /* ignore */ } saw(cur); for (const fn of saveHooks) { try { fn(); } catch (e) { console.warn(e); } } return true; }

/* ---------- change history: every change, kept on this phone, each one undoable ---------- */
// save() turns S into JSON once, part by part (each event, each day, each setting), and compares the
// parts with the last save. What differs is the change: only those records, before and after, are
// kept (not copies of everything, which made Undo slow). A tap's changes are one entry; Shortcut
// logs, health data, timers that start themselves and other-device syncs get entries of their own.
// Undo puts back only what that change did, and only where nothing has changed it since.
const LOGK = 'daypulse.log', LOG_MAX = 1500, LOG_CHARS = 600000;
const NODIFF = new Set(['ui', 'sync', 't', 'gone', 'app', 'v']);
const STAMP = { days: 't', weeks: 't', health: 'at', events: 'u', blocks: 'u' };
const plainO = o => !!o && typeof o === 'object' && !Array.isArray(o);
const keyedArr = a => { if (!Array.isArray(a) || !a.length) return false; const s = new Set(); for (const x of a) { if (!plainO(x) || x.id == null || s.has(String(x.id))) return false; s.add(String(x.id)); } return true; };
const J = x => JSON.stringify(x ?? null);
const mask = s => String(s ?? '').replace(new RegExp(VAULT_NAME, 'ig'), '[private]');
export const maskV = mask;
// Each top-level part as JSON, and the JSON of each record inside it. Joined, it is exactly
// JSON.stringify(S): one pass does both the saving and the comparing.
function take() {
  const parts = {}, out = [];
  for (const k of Object.keys(S)) {
    const v = S[k]; if (v === undefined || typeof v === 'function') continue;
    let s, kids = null;
    if (!NODIFF.has(k) && v && typeof v === 'object' && (!Array.isArray(v) || keyedArr(v))) {
      kids = new Map(); const a = [];
      if (Array.isArray(v)) { for (const x of v) { const j = JSON.stringify(x); kids.set(String(x.id), j); a.push(j); } s = `[${a.join(',')}]`; }
      else { for (const kk of Object.keys(v)) { const x = v[kk]; if (x === undefined || typeof x === 'function') continue; const j = JSON.stringify(x); if (j === undefined) continue; kids.set(kk, j); a.push(`${JSON.stringify(kk)}:${j}`); } s = `{${a.join(',')}}`; }
    } else s = JSON.stringify(v);
    if (s === undefined) continue;
    parts[k] = { s, kids, arr: Array.isArray(v) };
    out.push(`${JSON.stringify(k)}:${s}`);
  }
  return { parts, str: `{${out.join(',')}}` };
}
const recJ = (v, p) => p.length === 2 && plainO(v) && STAMP[p[0]] ? J({ ...v, [STAMP[p[0]]]: 0 }) : J(v);
function deep(x, y, p, out, depth) {
  if (recJ(x, p) === recJ(y, p)) return;
  if (depth < 5 && plainO(x) && plainO(y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { if (p.length === 2 && k === STAMP[p[0]]) continue; deep(x[k], y[k], [...p, k], out, depth + 1); }
    return;
  }
  if (depth < 5 && keyedArr(x) && keyedArr(y)) {
    const ox = x.map(e => String(e.id)), oy = y.map(e => String(e.id)), sy = new Set(oy), sx = new Set(ox);
    const same = ox.filter(i => sy.has(i)).join('\u0001') === oy.filter(i => sx.has(i)).join('\u0001');
    if (same) { const mx = new Map(x.map(e => [String(e.id), e])), my = new Map(y.map(e => [String(e.id), e])); for (const id of new Set([...ox, ...oy])) deep(mx.get(id), my.get(id), [...p, `@${id}`], out, depth + 1); return; }
  }
  out.push({ p, b: x, a: y });
}
export function diffParts(A, B) {
  const ch = [];
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (NODIFF.has(k)) continue;
    const a = A[k], b = B[k]; if (a?.s === b?.s) continue;
    if (a?.kids && b?.kids && a.arr === b.arr) {
      for (const id of new Set([...a.kids.keys(), ...b.kids.keys()])) {
        const x = a.kids.get(id), y = b.kids.get(id); if (x === y) continue;
        deep(x === undefined ? undefined : JSON.parse(x), y === undefined ? undefined : JSON.parse(y), [k, a.arr ? `@${id}` : id], ch, 1);
      }
    } else deep(a ? JSON.parse(a.s) : undefined, b ? JSON.parse(b.s) : undefined, [k], ch, 0);
  }
  return ch;
}
// Bookkeeping nobody needs to see: the app noting it was opened today.
const DAYMETA = new Set(['seen']);
const trivial = c => (c.p[0] === 'days' && ((c.p.length === 3 && DAYMETA.has(c.p[2])) || (c.p.length === 2 && plainO(c.a) && c.b === undefined && !Object.keys(c.a).some(k => !DAYMETA.has(k) && k !== 't' && !(k === 'c' && !Object.keys(c.a.c || {}).length)))))
  || (c.p[0] === 'events' && c.p.length === 2 && (c.a || c.b)?.k === 'app_seen');

let log = null, logT = 0;
export function changeLog() {
  if (!log) { try { log = JSON.parse(localStorage.getItem(LOGK)) || []; } catch { log = []; } if (!Array.isArray(log)) log = []; }
  return log;
}
function flushLog() {
  clearTimeout(logT); logT = 0; if (!log) return;
  const L = log; if (L.length > LOG_MAX) L.splice(0, L.length - LOG_MAX);
  let s = JSON.stringify(L);
  while (s.length > LOG_CHARS && L.length > 20) { L.splice(0, Math.ceil(L.length / 10)); s = JSON.stringify(L); }
  try { localStorage.setItem(LOGK, s); } catch { L.splice(0, Math.ceil(L.length / 2)); try { localStorage.setItem(LOGK, JSON.stringify(L)); } catch { /* full: keep in memory */ } }
}
// Written a moment after a change (not inside the tap), and at once if the app goes away.
function persistLog() { clearTimeout(logT); logT = setTimeout(flushLog, 400); }
try { addEventListener('pagehide', () => { if (logT) flushLog(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && logT) flushLog(); }); } catch { /* not in a page */ }
// An action's own Undo (its toast) ran: link it to the change it took back.
export function linkUndo(orig, u) { if (!orig || !u) return; u.of = orig.id; if (!u.label.startsWith('Undid')) u.label = mask(`Undid: ${orig.label}`); orig.undone = u.at; const i = undoStack.indexOf(orig); if (i >= 0) undoStack.splice(i, 1); persistLog(); }
export function clearLog() { changeLog().length = 0; undoStack.length = 0; try { localStorage.removeItem(LOGK); } catch { /* ignore */ } }
// At most 60 changes and ~60 KB an entry; past that it is listed but too big to undo from here.
function fit(e, ch) {
  e.ch = ch.slice(0, 60); e.more = ch.length > 60 ? ch.length - 60 : undefined;
  e.big = e.src === 'sync' || ch.length > 60 ? 1 : undefined;
  if (J(e.ch).length > 60000) { e.ch = e.ch.map(c => ({ p: c.p })); e.big = 1; }
  return e;
}
function record(label, src, ch, at = Date.now()) {
  const e = fit({ id: uid(), at, label: mask(label) || 'A change', src }, ch);
  changeLog().push(e); persistLog();
  return e;
}

let undoCtx = null, amb = null, last = null;
export const undoStack = [];
// A tap starts a change; everything it saves until it ends is one entry.
export function undoBegin(label, src = 'tap') { undoCtx = { label: mask(label), src, at: Date.now(), base: last || (last = take().parts), e: null }; return undoCtx; }
export function undoEnd() { undoCtx = null; }
// Who made the next change when it isn't a tap: a Shortcut, health data, the other device.
export function changeSrc(label, src = 'auto') { amb = { label: mask(label), src }; }
function saw(cur) {
  const prev = last; last = cur.parts;
  const c = undoCtx, a = amb; amb = null;
  if (c) {
    const ch = diffParts(c.base, cur.parts).filter(x => !trivial(x));
    if (c.e) { fit(c.e, ch); persistLog(); }
    else if (ch.length) {
      c.e = record(c.label, c.src, ch, c.at); Object.defineProperty(c.e, 'ctx', { value: c, enumerable: false });
      if (c.src === 'tap') { undoStack.push(c.e); if (undoStack.length > 15) undoStack.shift(); }
    }
    return;
  }
  if (!prev) return;
  const ch = diffParts(prev, cur.parts).filter(x => !trivial(x));
  if (ch.length) record(a?.label || 'Automatic', a?.src || 'auto', ch);
}

const getP = p => { let o = S; for (const s of p) { if (o == null) return undefined; o = Array.isArray(o) && s[0] === '@' ? o.find(e => String(e.id) === s.slice(1)) : o[s]; } return o; };
function setP(p, v) {
  let o = S;
  for (let i = 0; i < p.length - 1; i++) {
    const s = p[i]; let n = Array.isArray(o) && s[0] === '@' ? o.find(e => String(e.id) === s.slice(1)) : o[s];
    if (n == null) { if (v === undefined || (Array.isArray(o) && s[0] === '@')) return false; n = o[s] = {}; }
    o = n;
  }
  const s = p[p.length - 1];
  if (Array.isArray(o) && s[0] === '@') {
    const i = o.findIndex(e => String(e.id) === s.slice(1));
    if (v === undefined) { if (i >= 0) o.splice(i, 1); } else if (i >= 0) o[i] = v; else o.push(v);
  } else if (v === undefined) delete o[s]; else o[s] = v;
  return true;
}
const UNDOABLE = e => e && !e.big && !e.undone && e.ch?.length;
// The newest change you made yourself (a tap, a Shortcut, a link) that can still be undone.
export const lastUndoable = () => { const L = changeLog(); for (let i = L.length - 1; i >= 0; i--) if (UNDOABLE(L[i]) && ['tap', 'shortcut', 'link'].includes(L[i].src)) return L[i]; return null; };
// Undo one entry: { n: put back, skip: changed since } or null.
export function undoEntry(e) {
  if (!UNDOABLE(e)) return null;
  const now = Date.now(); let n = 0, skip = 0; const recs = new Set(), tops = new Set();
  for (const c of e.ch.slice().reverse()) {
    if (recJ(getP(c.p), c.p) !== recJ(c.a, c.p)) { skip++; continue; }
    const k = c.p[0], top = c.p.length === 2 && Array.isArray(S[k]) && c.p[1][0] === '@';
    const b = c.b === undefined ? undefined : JSON.parse(J(c.b));
    if (top && c.a === undefined) {
      // Back with its own id (links to it, its private note, its Undo all still find it), unless its
      // deletion already went up to the sync server: that one would delete it again, so it gets a new id.
      const id0 = b?.id, sent = S.gone[id0] && S.sync?.lastPulled && S.gone[id0] <= Date.parse(S.sync.lastPulled);
      const id = id0 && !sent && !S[k].some(x => x.id === id0) ? id0 : uid();
      if (id === id0) delete S.gone[id0];
      S[k].push({ ...b, id, ...(STAMP[k] === 'u' ? { u: now } : {}) });
    }
    else if (top && b === undefined) { setP(c.p, undefined); S.gone[c.p[1].slice(1)] = now; }
    else if (k === 'days' && c.p.length === 2 && b === undefined) S.days[c.p[1]] = { t: now, mode: S.settings.mode, c: {} };
    else if (c.p.length === 1) {
      // A whole list put back (events are recorded this way): records it brings back keep their id and lose
      // their tombstone, so the next sync doesn't delete them again; one whose deletion already went up gets a new id.
      if (Array.isArray(b) && Array.isArray(S[k])) {
        const have = new Set(S[k].map(x => x?.id)), lp = S.sync?.lastPulled ? Date.parse(S.sync.lastPulled) : null;
        S[k] = b.map(x => { const id0 = x?.id; if (!id0 || have.has(id0) || !S.gone[id0]) return x; if (lp != null && S.gone[id0] <= lp) return { ...x, id: uid() }; delete S.gone[id0]; return x; });
      } else S[k] = b;
    }
    else if (!setP(c.p, b)) { skip++; continue; }
    n++; tops.add(k); if (c.p.length >= 2 && STAMP[k]) recs.add(J(c.p.slice(0, 2)));
  }
  for (const r of recs) { const p = JSON.parse(r), o = getP(p); if (plainO(o)) o[STAMP[p[0]]] = now; }
  for (const k of tops) if (['settings', 'lists', 'actionMap'].includes(k)) S.t[k] = now;
  if (tops.has('events')) S.events.sort((p, q) => p.at - q.at);
  if (tops.has('blocks')) S.blocks.sort((p, q) => p.a - q.a);
  if (n) {
    e.undone = now; evVer++;
    const keep = undoCtx; undoBegin(`Undid: ${e.label}`, 'undo'); save(); const u = undoCtx.e; undoCtx = keep;
    // A tap that ran this undo sees only what it does after it, so the undo isn't recorded twice.
    if (keep) keep.base = last;
    if (u) u.of = e.id;
    // Undoing an undo puts the change back, and it can be undone again.
    if (e.src === 'undo' && e.of) { const o = changeLog().find(x => x.id === e.of); if (o) o.undone = 0; }
    persistLog();
  }
  return { n, skip };
}
// A sync from another device that replaced settings or lists (the caps, foods, the Floor, goals):
// put back what this phone had before it. Only those parts, and only where nothing changed since.
export const syncRestorable = e => e?.src === 'sync' && !e.restored && (e.ch || []).some(c => ['settings', 'lists', 'actionMap'].includes(c.p[0]) && ('a' in c || 'b' in c));
export function restoreSync(e) {
  if (!syncRestorable(e)) return null;
  const ch = e.ch.filter(c => ['settings', 'lists', 'actionMap'].includes(c.p[0]) && ('a' in c || 'b' in c));
  const r = undoEntry({ id: e.id, label: `the other device's change of ${clockOf(e.at)}`, src: 'sync', ch });
  if (r?.n) { e.restored = Date.now(); persistLog(); }
  return r;
}
const clockOf = ms => { const d = new Date(ms); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// The toast's Undo and "Undo last": the newest change you made yourself.
export function undoLast(e = lastUndoable()) {
  if (!e) return null;
  const r = undoEntry(e); if (!r) return null;
  const i = undoStack.indexOf(e); if (i >= 0) undoStack.splice(i, 1);
  return r.n ? e.label : false;
}
export function replaceState(n) { S = n; evVer++; save({ quiet: true }); }
export const touch = k => { S.t[k] = Date.now(); };

/* ---------- day records ---------- */
export const day = (d = today()) => S.days[d] || (S.days[d] = { t: Date.now(), mode: S.settings.mode, c: {} });
export const peekDay = d => S.days[d] || null;
export const stampDay = d => { day(d).t = Date.now(); };
export const modeOf = d => peekDay(d)?.mode || S.settings.mode;
// A tracked day: on or after your start, and DayPulse was opened or something was logged.
// Days with no data are "no data", never "zero".
export const tracked = d => d >= S.settings.start && d <= today() && (!!peekDay(d)?.seen || eventsOn(d).length > 0);
// Only a mark that the app was opened: never newer than what another device did that day (a new
// day made here just for it is dated 0, so a synced copy with real ticks always wins over it).
export function markSeen() { const d = today(); if (peekDay(d)?.seen) return false; if (!peekDay(d)) S.days[d] = { t: 0, mode: S.settings.mode, c: {} }; S.days[d].seen = Date.now(); return true; }
export const active = k => (S.lists[k] || []).filter(x => !x.archived);

/* ---------- names under Stealth ---------- */
export const vault = { open: false };
export const isVault = x => !!x?.vault;
export const showName = x => {
  if (!x) return '';
  if (S.settings.stealth && x.alias) return x.alias;
  // The vault habit needs Stealth off AND an explicit unlock (PIN, or a reveal tap if no PIN).
  if (x.vault && !vault.open) return x.alias || 'Private';
  return x.name;
};
export const habit = id => S.lists.habits.find(x => x.id === id);
// Good or bad (9.20): each timer is good, neutral or a time sink with a daily allowance.
export const kindOf = m => m?.kind === 'good' || m?.kind === 'bad' ? m.kind : 'neutral';
export const allowOf = m => Math.max(0, +m?.allow || 0);
// Time sinks the day score counts: Screen Time has a cap of its own, so it isn't counted twice.
// Nor is Idle: its minutes count in Idle / Drift, which has a cap of its own.
export const ownCap = id => id === 'screen' || id === 'idle';
export const sinks = () => active('moments').filter(m => kindOf(m) === 'bad' && !ownCap(m.id));
export const moment = id => S.lists.moments.find(x => x.id === id);

/* ---------- events ---------- */
// Events indexed by day, rebuilt only when the list changes: every count on screen is a lookup,
// not a scan of months of logs.
let evVer = 0, idx = null, idxVer = -1, idxRef = null;
export const evVersion = () => evVer;
export const eventsChanged = () => { evVer++; };
function byDay() {
  if (idxVer !== evVer + dayHooks.ver * 1e9 || idxRef !== S.events) {
    idx = new Map();
    for (const e of S.events) { const d = dayOf(e.at); let a = idx.get(d); if (!a) idx.set(d, a = []); a.push(e); }
    idxVer = evVer + dayHooks.ver * 1e9; idxRef = S.events;
  }
  return idx;
}
export const eventsOn = (d, k) => { const a = byDay().get(d) || []; return k ? a.filter(e => e.k === k) : a.slice(); };
export const sumOn = (d, k) => eventsOn(d, k).reduce((a, e) => a + (+e.v || 0), 0);
export function addEvent(k, v = 1, extra = {}) {
  const e = { id: extra.id || uid(), k, at: extra.at || Date.now(), v, src: extra.src || 'app', ...extra };
  if (S.gone[e.id] || (extra.id && eventsOn(dayOf(e.at)).some(x => x.id === e.id))) return null;
  S.events.push(e); evVer++;
  return e;
}
// The last log of a kind (any day), for "last one 12 min ago" next to every log button.
export const lastLog = k => { let best = null; for (const e of S.events) if (e.k === k && (!best || e.at >= best.at)) best = e; return best; };
export function removeEvent(id) {
  const i = S.events.findIndex(e => e.id === id);
  if (i < 0) return null;
  const [e] = S.events.splice(i, 1); S.gone[id] = Date.now(); evVer++;
  if (P[id]) { delete P[id]; savePriv(); }
  return e;
}
// Food and water other apps put in Apple Health (Google Health…) that day, beyond DayPulse's own
// logs: Health's day total, less the meals DayPulse sent there itself (marked hs), unless the total
// already leaves DayPulse out (x). k: kc, p, cb, ft or w (ml).
const OWN = { kc: 'kcal', p: 'p', cb: 'cb', ft: 'ft' };
export const hkFood = (d, k) => {
  const f = S.health?.[d]?.food, v = f ? +f[k] : 0; if (!(v > 0)) return 0;
  const own = f.x || k === 'w' ? 0 : eventsOn(d, 'meal').filter(e => e.hs).reduce((a, e) => a + (+e[OWN[k]] || 0), 0);
  return Math.max(0, Math.round((v - own) * 10) / 10);
};
export const water = d => sumOn(d, 'water') + hkFood(d, 'w');
export const meals = d => eventsOn(d, 'meal');
export const protein = d => meals(d).reduce((a, e) => a + (+e.p || 0), 0) + hkFood(d, 'p');
export const kcal = d => meals(d).reduce((a, e) => a + (+e.kcal || 0), 0) + hkFood(d, 'kc');

/* ---------- The Floor & day score ---------- */
export const chk = (d, key) => !!peekDay(d)?.c?.[key];
// Floor items the day itself can prove (guess.js fills these in): "Out of bed" once you're up.
export const evidence = { up: null };
export const floorWhy = (d, f) => (f.id === 'up' || f.auto === 'up') && !chk(d, `f:${f.id}`) && !peekDay(d)?.c?.[`x:${f.id}`] ? evidence.up?.(d) || null : null;
export function floorDone(d, f) {
  if (chk(d, `f:${f.id}`)) return true;
  if (floorWhy(d, f)) return true;
  if (f.sub) { const subs = active(f.sub); return subs.length > 0 && subs.every(s => chk(d, `${f.sub}:${s.id}`)); }
  if (f.auto === 'fuel') return water(d) >= 1000 && meals(d).some(m => m.meal || (+m.kcal || 0) >= 350);
  return false;
}
// Built habits: a Floor item done 21 days running can leave the Floor (f.grad = the day it did).
// From that day it no longer counts toward the Floor's %; earlier days stay as they were.
// One Floor item over time. Untracked days (app not opened, nothing logged) break a streak but
// don't weaken Strength: you may well have done it.
export function streakOf(f, d = today()) {
  let n = 0, x = floorDone(d, f) ? d : addDays(d, -1);
  while (x >= S.settings.start && floorDone(x, f) && n < 400) { n++; x = addDays(x, -1); }
  return n;
}
// Don't miss twice: done the day before yesterday, missed yesterday, so today would be the second.
export const missedYesterday = (f, d = today()) => { const y = addDays(d, -1), z = addDays(d, -2); return z >= S.settings.start && tracked(y) && !(f.grad && y >= f.grad) && !floorDone(y, f) && floorDone(z, f); };
// Strength (0–1): every done day pulls it up, every missed day lets it slip a little, so one bad
// day never wipes out a month. Half-life about two weeks.
export function floorStats(f, d = today()) {
  const m = Math.pow(0.5, 1 / 13), from = [S.settings.start, addDays(d, -180)].sort().pop(), d30 = addDays(d, -30);
  let best = 0, run = 0, str = 0, n30 = 0, t30 = 0;
  for (let y = from; y <= d; y = addDays(y, 1)) {
    const ok = floorDone(y, f), isT = y === d;
    if (ok) best = Math.max(best, ++run); else if (!isT) run = 0;
    if (ok) str = str * m + (1 - m); else if (!isT && tracked(y)) str *= m;
    if (!isT && y > d30) { t30++; if (ok) n30++; }
  }
  return { cur: streakOf(f, d), best, strength: str, pct30: t30 ? n30 / t30 : null, n30, t30, missed: missedYesterday(f, d) };
}
// onFloor === false: still a to-do (and still a routine step), just not on the daily Floor or its score.
export const floorOn = (d = today()) => active('floor').filter(f => f.onFloor !== false && (!f.grad || d < f.grad));
export const builtOn = (d = today()) => active('floor').filter(f => f.onFloor !== false && f.grad && d >= f.grad);
export function floorPct(d) { const f = floorOn(d); return f.length ? f.filter(x => floorDone(d, x)).length / f.length : 0; }
export function repsPct(d) { const r = active('reps'); return r.length ? r.filter(x => chk(d, `reps:${x.id}`)).length / r.length : 0; }
export const dayPct = d => modeOf(d) === 'full' ? 0.6 * floorPct(d) + 0.4 * repsPct(d) : floorPct(d);
export function dayXp(d) {
  let x = 0;
  for (const f of active('floor')) if (f.onFloor !== false && floorDone(d, f)) x += +f.xp || 0;
  if (modeOf(d) === 'full') for (const r of active('reps')) if (chk(d, `reps:${r.id}`)) x += +r.xp || 0;
  x += sumOn(d, 'urge_resisted') * 10;
  if (d < today() && peekDay(d)) for (const hb of active('habits')) if (sumOn(d, hb.id) <= (+hb.cap || 0)) x += +hb.xp || 0;
  return x;
}
export const TIERS = [[0, 'Reset'], [250, 'Steady Footing'], [700, 'Sharp Edge'], [1500, 'High Agency'], [2800, 'Unshakeable'], [4500, 'Heavyweight'], [7000, 'Fully Built']];
let xpCache = { key: '', v: 0 };
export function totalXp() {
  const key = `${Object.keys(S.days).length}|${evVer}|${S.events.length}|${JSON.stringify(S.days[today()] || {})}`;
  if (xpCache.key === key) return xpCache.v;
  const days = new Set([...Object.keys(S.days), ...S.events.map(e => dayOf(e.at))]);
  let v = 0; for (const d of days) v += dayXp(d);
  xpCache = { key, v }; return v;
}
export function tier(xp = totalXp()) {
  let i = 0; while (i + 1 < TIERS.length && xp >= TIERS[i + 1][0]) i++;
  const next = TIERS[i + 1];
  return { level: i + 1, name: TIERS[i][1], xp, next: next?.[0] ?? null, frac: next ? (xp - TIERS[i][0]) / (next[0] - TIERS[i][0]) : 1 };
}

/* ---------- Screen Time (iPhone + iPad) ---------- */
// Apple doesn't let web apps read Screen Time. Shortcuts' "App is Opened / Closed" automations
// send app_open / app_close (val 1 iPhone, 2 iPad, app = app name). iOS sends "Is Closed" only when
// you leave the app: lock the phone inside it and the close comes late or never. So a session ends at
// its close, the next open, or DayPulse coming to the front on that device (app_seen), and it counts
// at most L minutes if it closed (L fitted to the totals you type from Apple's Screen Time, else 30)
// and at most U if it never did (your usual closed session, else 8). A typed total is Apple's own
// number, so it wins for the day; sessions after it are added on top.
export const DEVICES = { 1: 'iPhone', 2: 'iPad' };
export const thisDev = () => { const ua = navigator.userAgent || ''; return /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 2 : 1; };
const SCR_EV = new Set(['app_open', 'app_close', 'app_seen']);
function rawSessions(d) {
  const d0 = dayStart(d), d1 = dayStart(addDays(d, 1)), out = [], open = {};
  const ev = [...eventsOn(addDays(d, -1)), ...eventsOn(d)].filter(e => SCR_EV.has(e.k) && e.at > d0 - 3 * 36e5 && e.at < d1).sort((a, b) => a.at - b.at);
  const end = (dev, at, closed) => { const o = open[dev]; if (!o) return; delete open[dev]; out.push({ a0: o.at, b0: at, dev, app: o.app || 'App', closed }); };
  for (const e of ev) { const dev = +e.v === 2 ? 2 : 1; if (e.k === 'app_open') { end(dev, e.at, false); open[dev] = e; } else end(dev, e.at, e.k === 'app_close'); }
  for (const dev of Object.keys(open)) end(+dev, Math.min(Date.now(), d1), false); // still open
  return { d0, d1, out };
}
export const typedScreen = (d, dev) => eventsOn(d, 'screen_total').filter(e => (+e.dev || 1) === dev).pop() || null;
const capOf = (s, M) => (s.closed ? M.L : Math.min(M.U, M.L)) * 6e4;
const timedUntil = (out, dev, M, until, d0) => out.filter(s => s.dev === dev && s.a0 < until).reduce((t, s) => t + Math.max(0, Math.min(s.b0, s.a0 + capOf(s, M), until) - Math.max(s.a0, d0)), 0) / 6e4;
let scrMemo = { key: '', v: null };
export function screenModel() {
  const key = `${evVer}|${S.events.length}|${today()}`;
  if (scrMemo.key === key) return scrMemo.v;
  const lens = [], typed = [];
  for (let i = 0; i <= 28; i++) {
    const d = addDays(today(), -i); if (d < S.settings.start) break;
    const R = rawSessions(d);
    for (const s of R.out) { const m = (s.b0 - s.a0) / 6e4; if (s.closed && m >= 0.25 && m <= 30) lens.push(m); }
    for (const dev of [1, 2]) { const t = typedScreen(d, dev); if (t && R.out.some(s => s.dev === dev)) typed.push({ R, dev, t }); }
  }
  lens.sort((a, b) => a - b);
  const U = lens.length >= 3 ? clamp(Math.round(lens[lens.length >> 1]), 3, 20) : 8;
  let L = 30;
  if (typed.length >= 2) {
    let best = Infinity;
    for (const c of [10, 15, 20, 30, 45, 60, 90]) {
      const M = { L: c, U }, err = typed.reduce((x, { R, dev, t }) => x + Math.abs(timedUntil(R.out, dev, M, t.at, R.d0) - +t.v), 0);
      if (err < best - 0.5) { best = err; L = c; }
    }
  }
  scrMemo = { key, v: { L, U, fitted: typed.length >= 2 ? typed.length : 0 } };
  return scrMemo.v;
}
export function screenSessions(d) {
  if (SCREEN_OFF) return [];
  const { d0, d1, out } = rawSessions(d), M = screenModel(), res = [];
  for (const s of out) {
    const cap = capOf(s, M), a = Math.max(s.a0, d0), b = Math.min(s.b0, s.a0 + cap, d1, Date.now());
    if (b > a) res.push({ a, b, dev: s.dev, app: s.app, est: !s.closed || s.b0 - s.a0 > cap });
  }
  return res;
}
// Screen Time is being tracked (the App Opened automation, or a typed total) in the last 3 days.
// Off once you delete the automations: its tiles, rows and questions step out of the way.
// Screen Time is off everywhere (you asked for it gone): nothing reads it, shows it or counts it.
export const SCREEN_OFF = true;
export const screenOn = () => { if (SCREEN_OFF) return false; const t = Date.now() - 3 * 864e5; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.at < t) continue; if (e.k === 'app_open' || e.k === 'screen_total') return true; } return false; };
export function screenMins(d) {
  if (SCREEN_OFF) return { iphone: 0, ipad: 0, total: 0, apps: {}, sessions: [], typed: {}, est: false };
  const ss = screenSessions(d), by = { 1: 0, 2: 0 }, apps = {}, typed = {};
  for (const x of ss) { const m = (x.b - x.a) / 6e4; by[x.dev] += m; apps[x.app] = (apps[x.app] || 0) + m; }
  for (const dev of [1, 2]) {
    const t = typedScreen(d, dev); if (!t) continue;
    typed[dev] = 1; by[dev] = +t.v + ss.filter(x => x.dev === dev && x.b > t.at).reduce((m, x) => m + (x.b - Math.max(x.a, t.at)) / 6e4, 0);
  }
  return { iphone: Math.round(by[1]), ipad: Math.round(by[2]), total: Math.round(by[1] + by[2]), apps, sessions: ss, typed, est: ss.some(x => x.est && !typed[x.dev]) };
}
// DayPulse in front on this device means no other app is: end an open session there.
export function screenSeen() {
  const dev = thisDev(), now = Date.now();
  const last = S.events.filter(e => SCR_EV.has(e.k) && (+e.v === 2 ? 2 : 1) === dev && e.at > now - 3 * 36e5 && e.at <= now).sort((a, b) => a.at - b.at).pop();
  return last?.k === 'app_open' ? !!addEvent('app_seen', dev, { src: 'seen' }) : false;
}

/* ---------- habits ---------- */
// Idle / Drift also counts Screen Time automatically (Settings → Goals to turn off), but only the
// drifting part: not phone time while a good timer runs (Duty, Study, Strength...: the phone is a
// work tool there) and not study apps (lectures on the iPad are study, not drift).
const STUDY_APP = /marrow|prepladder|dams|cerebellum|anki|pg ?27|neet|doctorme|daypulse|kindle|books|pdf|notes|goodnotes|notability|uptodate|medscape|epocrates|pubmed/i;
export function driftScreen(d) {
  const sc = screenMins(d), now = Date.now();
  // Good timers merged first: Duty and Study running together must not take the same minutes off twice.
  // Plus time you were on duty with no timer running (PG27's attendance: you said you were in).
  const iv = S.blocks.filter(b => moment(b.c)?.kind === 'good').map(b => [b.a, b.b ?? now]);
  for (const f of hooks.good) { try { iv.push(...f(d).filter(x => x[1] > x[0])); } catch (e) { console.warn(e); } }
  const good = [];
  for (const [a, b] of iv.sort((x, y) => x[0] - y[0])) {
    const l = good[good.length - 1]; if (l && a <= l[1]) l[1] = Math.max(l[1], b); else good.push([a, b]);
  }
  let off = 0;
  for (const x of sc.sessions) {
    if (STUDY_APP.test(String(x.app || ''))) { off += (x.b - x.a) / 6e4; continue; }
    for (const [a, b] of good) { const o = Math.min(x.b, b) - Math.max(x.a, a); if (o > 0) off += o / 6e4; }
  }
  return Math.max(0, Math.round(sc.total - off));
}
// Rounded so three ⅓ shares make exactly 1.
export const countOn = (d, id) => Math.round((sumOn(d, id) + (id === 'drift' ? idleMins(d) + (S.settings.screenAsDrift ? driftScreen(d) : 0) : 0)) * 1000) / 1000;
// Minutes in the Idle group that day (the check-in's "Just idle", or its timer): Idle / Drift counts them.
export function idleMins(d) {
  let m = 0; const now = Date.now();
  for (const b of S.blocks) if (b.c === 'idle' && dayOf(b.a) === d) m += Math.max(0, ((b.b ?? now) - b.a) / 6e4);
  return Math.round(m);
}
// A count that can hold shares: 1½, ⅓, 2.
const FR = [[1 / 2, '½'], [1 / 3, '⅓'], [2 / 3, '⅔'], [1 / 4, '¼'], [3 / 4, '¾'], [1 / 5, '⅕'], [2 / 5, '⅖'], [3 / 5, '⅗'], [4 / 5, '⅘'], [1 / 6, '⅙'], [5 / 6, '⅚']];
export const qty = n => { n = +n || 0; const w = Math.floor(n + 1e-6), f = n - w; if (f < 0.006) return String(w); const g = FR.find(([x]) => Math.abs(x - f) < 0.006); return g ? `${w || ''}${g[1]}` : String(Math.round(n * 100) / 100); };
// Who with: 1 = alone, 2+ = the group's size (the log is your share, 1/N). null = not said.
export const withOf = e => +e.w >= 1 ? +e.w : null;
export const shareTxt = n => n === 1 ? 'alone' : n >= 5 ? '5+ of you' : `${n} of you`;
// What one log cost: the price it was logged at (₹10 or ₹25 cigarette), else the habit's default.
export const costOf = e => e.cost != null ? +e.cost : +(habit(e.k)?.cost || 0);
export const pricesOf = hb => (Array.isArray(hb?.prices) ? hb.prices : []).map(Number).filter(x => x > 0);
export const spentOn = (d, id) => eventsOn(d, id).reduce((a, e) => a + paidOf(e), 0);
// What you paid for one log: its price × how much of it was yours (½ of a shared J = half the price).
export const paidOf = e => Math.round(costOf(e) * (+e.v || 1) * 100) / 100;
// Typical price lately (for "reclaimed"): the average of the last 30 days' logs, else the default.
const tcMemo = new Map();
export function typicalCost(hb) {
  const key = `${hb.id}|${evVer}|${hb.cost}`; if (tcMemo.has(key)) return tcMemo.get(key);
  if (tcMemo.size > 50) tcMemo.clear();
  const v = typicalCost0(hb); tcMemo.set(key, v); return v;
}
function typicalCost0(hb) {
  // Every log counts at the price it was logged at (a plain + is the default price), not only the
  // priced ones: else ten ₹10 taps and twenty plain ₹25 ones would average ₹10.
  const from = Date.now() - 30 * 864e5, ev = S.events.filter(e => e.k === hb.id && e.at >= from && !(+e.w > 1) && costOf(e) > 0);
  return ev.length ? ev.reduce((a, e) => a + costOf(e), 0) / ev.length : +hb.cost || 0;
}
export function lastSlip(id) { let t = 0; for (const e of S.events) if (e.k === id && e.at > t) t = e.at; return t || null; }
// Days in a row (ending yesterday, plus today if still under) at or under the cap.
export function capStreak(hb) {
  let n = 0, d = today();
  if (countOn(d, hb.id) <= (+hb.cap || 0)) n++;
  for (let i = 1; i < 400; i++) {
    d = addDays(today(), -i);
    if (d < S.settings.start) break;
    if (countOn(d, hb.id) <= (+hb.cap || 0)) n++; else break;
  }
  return n;
}

/* ---------- moments (24h map) ---------- */
export const running = () => S.blocks.find(b => b.b == null) || null;
// Called with each timer block as it stops (tasks.js ticks the task a timer belongs to).
export const hooks = { end: [], good: [] };
export const ended = b => { for (const f of hooks.end) { try { f(b); } catch (e) { console.warn(e); } } };
export function startMoment(c, at = Date.now()) {
  const r = running();
  if (r && r.c === c) return r;
  // A late tap (a widget tap taken in after another timer started): never end the running one
  // before it began, and never start the new one inside it.
  if (r && at < r.a + 60000) at = Math.min(Math.max(at, r.a + 60000), Math.max(Date.now(), r.a + 60000));
  // A to-do's block cut off by another timer is paused, never finished (no tick, the minutes stay).
  if (r) { if (r.task) r.pause = 1; r.b = at; r.u = Date.now(); ended(r); }
  const b = { id: uid(), c, a: at, b: null, u: Date.now() };
  // What it cut off, so a slip of the finger on another tile can hand the time back (toggleMoment).
  if (r && !r.task && r.c !== c) b.prev = r.c;
  S.blocks.push(b); return b;
}
export function stopMoment(at = Date.now(), o = {}) {
  const r = running(); if (r) { r.b = Math.max(r.a + 60000, at); r.u = Date.now(); ended(r); }
  // You stopped what you started on duty (Study between patients): Duty carries on, if the shift is
  // still on (hooks.dutyOn says so) and you haven't left the hospital.
  if (o.resume && r && r.prev === 'duty' && r.c !== 'duty' && moment('duty') && hooks.dutyOn?.(r.b)) { const b = startMoment('duty', r.b); b.back = 1; b.u = Date.now(); }
  return r;
}
// Toggled off within 3 minutes of cutting another timer off (a mis-tap on the wrong tile): the one
// it cut off carries on from now, so Duty doesn't quietly end because Study was tapped by mistake.
export function toggleMoment(c, at = Date.now()) {
  const r = running();
  if (r && r.c === c) {
    if (r.task) r.pause = 1; /* Stop isn't Done: a to-do's timer stopped from its tile leaves the to-do open */
    stopMoment(at, { resume: r.prev === 'duty' });
    if (r.prev === 'duty' && running()?.c === 'duty') return null;
    if (r.prev && !r.task && at - r.a <= 3 * 6e4 && moment(r.prev)) { const b = startMoment(r.prev, Math.max(at, r.a)); b.back = 1; b.u = Date.now(); }
    return null;
  }
  return startMoment(c, at);
}
export function removeBlock(id) { const i = S.blocks.findIndex(b => b.id === id); if (i >= 0) { S.blocks.splice(i, 1); S.gone[id] = Date.now(); } }
// The state as loaded: the first change is measured against it.
try { last = take().parts; } catch { /* ignore */ }

// Start-date clamp: the last n days ending at `end`, never before Settings → Start. One shared helper for every view.
export const daysBack = (n, end = today()) => {
  const st = S.settings?.start, out = [];
  for (let i = n - 1; i >= 0; i--) { const d = addDays(end, -i); if (!st || d >= st) out.push(d); }
  return out.length ? out : [end];
};
export const beforeStart = d => !!S.settings?.start && d < S.settings.start;
/** "30d" when the window is full, else the real span: "since 16 Dec". */
export const spanLabel = (n, end = today()) => {
  const st = S.settings?.start;
  if (!st || addDays(end, -(n - 1)) >= st) return `${n}d`;
  return `since ${fmtDay(st).split(' ').slice(1).join(' ')}`;
};
