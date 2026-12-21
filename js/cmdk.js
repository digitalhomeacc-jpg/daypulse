// Universal Spotlight command palette (⌘K / / / Search button / pull-down from top):
// natural-language quick actions (+500ml, 40g whey, 25m cardio at 7pm, revise pharma 45m, replan,
// cockpit, urge, morning, debrief, gotham/rain/brown/silence, stealth) + instant search across open
// to-dos, The Floor, Flow blocks, PG27, non-vaulted habits, screens, and Settings.
// Privacy contract: vaulted/private habit names NEVER surface while Stealth is on or Vault is locked.
import { S, h, today, addDays, fmtDay, peekDay, dur, hm, active, moment, showName, water, protein, addEvent, removeEvent, touch, floorOn, floorDone, vault, dayOf, minOfDay } from './core.js';
import { ICON, haptic, toast, sheetOpen, closeSheet } from './ui.js';
import { ACT, app, commit } from './act.js';
import { SCREENS, push } from './nav.js';
import { tasksOn, isDone, parseQuick, addTask, dropTask, timerOf } from './tasks.js';
import { blocksOf } from './views/blocks.js';
import { openBlockEdit } from './views/map.js';
import { pgFlow, pgToday } from './pg27.js';
import { FOOD_LIB } from './body.js';
import { openReplan, openDraft } from './replan.js';
import { openCockpit } from './cockpit.js';
import { openRitual } from './ritual.js';
import { openShield, openSOS, openShutdown } from './views/flows.js';
import { openSettings, openCloud, openStudio, openData } from './views/settings.js';
import * as audio from './audio.js';
import { playSfx } from './sfx.js';
import { isPriv } from './ai.js';
import { norm } from './pva.js';

let el = null, query = '', selIdx = 0, items = [], opener = null;

export const cmdkOpen = () => !!el;

const capFirst = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const clip = (s, n = 44) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

function isHiddenPrivate(name, it) {
  if (it?.vault || timerOf(it)?.vault) return true;
  if ((S.settings.stealth || !vault.open) && name && isPriv(name)) return true;
  return false;
}

const FOODS_FLAT = FOOD_LIB.flatMap(([, list]) => list.map(f => ({ name: f.name, p: +f.p || 0, kcal: +f.kcal || 0, cb: +f.cb || 0, ft: +f.ft || 0 })));

function matchFood(label) {
  const q = norm(label); if (!q) return null;
  const user = (S.lists.foods || []).map(f => ({ name: f.name, p: +f.p || 0, kcal: +f.kcal || 0, cb: +f.cb || 0, ft: +f.ft || 0 }));
  return user.find(f => norm(f.name).includes(q)) || FOODS_FLAT.find(f => norm(f.name).includes(q)) || null;
}

// Instant commands available both to NL execution and keyword matching.
function commandDefs() {
  return [
    { id: 'replan', keys: ['replan', 'reschedule', 'replan today'], title: 'Replan the rest of today', sub: 'Slot open tasks around duty & energy', icon: ICON.sync, badge: 'Command', run: () => openReplan(today()) },
    { id: 'draft', keys: ['draft', 'draft day', 'draft plan'], title: "Draft today's plan", sub: 'Build a realistic full-day layout', icon: ICON.spark, badge: 'Command', run: () => openDraft(today()) },
    { id: 'cockpit', keys: ['cockpit', 'focus cockpit', 'focus'], title: 'Open Focus Cockpit', sub: 'Full-screen live timer HUD', icon: ICON.target, badge: 'HUD', run: () => { if (!openCockpit()) { app.go('flow'); toast('Start a task or timer to open the Focus Cockpit'); } } },
    { id: 'urge', keys: ['urge', 'shield', 'urge shield', 'urge wave', '90s'], title: '90-Second Urge Wave', sub: 'Breathe through the wave', icon: ICON.shield, badge: 'Shield', run: () => openShield() },
    { id: 'sos', keys: ['sos', 'hard moment'], title: 'Hard Moment (SOS)', sub: 'Emergency pause & anchor', icon: ICON.sos, badge: 'SOS', run: () => openSOS() },
    { id: 'morning', keys: ['morning', 'ritual', 'morning ritual'], title: 'Morning Ritual Deck', sub: 'Readiness, First Move, North Star', icon: ICON.sparkle, badge: 'Ritual', run: () => openRitual('morning') },
    { id: 'debrief', keys: ['debrief', 'evening', 'evening debrief'], title: 'Evening Debrief Deck', sub: 'Day grade, balance, lights out', icon: ICON.moon, badge: 'Ritual', run: () => openRitual('evening') },
    { id: 'shutdown', keys: ['shutdown', 'night shutdown', 'lights out'], title: 'Night Shutdown', sub: 'Rule for tomorrow & sleep transition', icon: ICON.moon, badge: 'Sleep', run: () => openShutdown() },
    { id: 'gotham', keys: ['gotham', 'gotham night'], title: 'Soundscape · Gotham Night', sub: 'Low rumble + distant rain', icon: ICON.wave, badge: 'Sound', run: () => { audio.play('gotham', +S.settings.noiseVol || 0.5); haptic(); playSfx('tick'); toast('Soundscape · Gotham Night'); } },
    { id: 'rain', keys: ['rain', 'rain noise'], title: 'Soundscape · Rain', sub: 'Ambient rain generator', icon: ICON.wave, badge: 'Sound', run: () => { audio.play('rain', +S.settings.noiseVol || 0.5); haptic(); playSfx('tick'); toast('Soundscape · Rain'); } },
    { id: 'brown', keys: ['brown', 'brown noise'], title: 'Soundscape · Brown noise', sub: 'Deep focus noise bed', icon: ICON.wave, badge: 'Sound', run: () => { audio.play('brown', +S.settings.noiseVol || 0.5); haptic(); playSfx('tick'); toast('Soundscape · Brown noise'); } },
    { id: 'silence', keys: ['silence', 'mute', 'stop sound', 'sound off'], title: 'Silence soundscape', sub: 'Stop ambient audio', icon: ICON.wave, badge: 'Sound', run: () => { audio.stop(); haptic(); playSfx('tick'); toast('Soundscape off'); } },
    { id: 'stealth', keys: ['stealth', 'stealth mode', 'privacy mode'], title: S.settings.stealth ? 'Turn Stealth Mode off' : 'Turn Stealth Mode on', sub: S.settings.stealth ? 'Currently hiding private habit names' : 'Currently showing full habit names', icon: ICON.lock, badge: 'Privacy', run: () => { S.settings.stealth = !S.settings.stealth; touch('settings'); haptic(); playSfx('tick'); commit(); toast(S.settings.stealth ? 'Stealth on: private names hidden' : 'Stealth off'); } },
  ];
}

/* ---------- Natural-Language Action Parser ---------- */
export function parseAction(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return null;

  // 1. Water: "+500ml", "500 ml", "1.5L water", "water 300"
  let m = /^\+?\s*(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)(?:\s+(?:water|h2o))?$/i.exec(txt);
  if (!m) m = /^(?:water|drink|h2o)\s*\+?\s*(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)?$/i.exec(txt);
  if (m) {
    const val = parseFloat(m[1]), unit = (m[2] || '').toLowerCase();
    const isLitres = unit.startsWith('l') || (!unit && val > 0 && val <= 5);
    const ml = Math.max(50, Math.min(3000, Math.round(isLitres ? val * 1000 : val)));
    const cur = water(today());
    return {
      id: 'nl-water',
      kind: 'run',
      title: `Log +${ml} ml water`,
      sub: `Today ${cur.toLocaleString('en-IN')} → ${(cur + ml).toLocaleString('en-IN')} ml`,
      icon: ICON.bolt,
      badge: 'Log now',
      run: () => {
        const ev = addEvent('water', ml);
        haptic(); playSfx('tick'); commit();
        toast(`+${ml} ml · ${water(today()).toLocaleString('en-IN')} ml today`, () => { removeEvent(ev.id); commit(); });
      },
    };
  }

  // 2. Protein / Quick meal: "40g whey", "log 30g protein", "log paneer 26g"
  if (!/\b(?:at|@)\s*\d/i.test(txt)) {
    let grams = 0, rawLabel = '';
    const pmA = /^(?:log\s+|eat\s+|ate\s+|\+\s*)?(\d{1,3})\s*g(?:rams?)?(?:\s+of)?(?:\s+protein)?(?:\s+(.+))?$/i.exec(txt);
    const pmB = !pmA ? /^(?:log|eat|ate)\s+(.+?)\s+(\d{1,3})\s*g(?:\s*(?:of\s+)?protein)?$/i.exec(txt) : null;
    if (pmA) { grams = +pmA[1]; rawLabel = (pmA[2] || '').trim(); }
    else if (pmB) { rawLabel = (pmB[1] || '').trim(); grams = +pmB[2]; }
    if ((pmA || pmB) && grams >= 1 && grams <= 250 && !/^m\b/i.test(rawLabel)) {
      const cleanedLabel = rawLabel.replace(/^(?:of\s+)?protein\s*/i, '').trim();
      const baseFood = cleanedLabel ? matchFood(cleanedLabel) : null;
      const kcal = baseFood && baseFood.p > 0 ? Math.round(baseFood.kcal * (grams / baseFood.p)) : Math.round(grams * 5);
      const cb = baseFood && baseFood.p > 0 ? Math.round(baseFood.cb * (grams / baseFood.p)) : 0;
      const ft = baseFood && baseFood.p > 0 ? Math.round(baseFood.ft * (grams / baseFood.p)) : 0;
      const displayName = cleanedLabel ? `${capFirst(cleanedLabel)} · ${grams}g protein` : `Quick protein (${grams}g)`;
      const curP = Math.round(protein(today()));
      return {
        id: 'nl-protein',
        kind: 'run',
        title: `Log ${displayName}`,
        sub: `+${grams} g protein · ~${kcal} kcal (today ${curP} → ${curP + grams} g)`,
        icon: ICON.meal,
        badge: 'Log fuel',
        run: () => {
          const ev = addEvent('meal', 1, { f: 'cmdk', name: displayName, p: grams, kcal, cb, ft, meal: grams >= 20 });
          haptic(); playSfx('tick'); commit();
          toast(`Logged ${displayName}`, () => { removeEvent(ev.id); commit(); });
        },
      };
    }
  }

  // 3. Instant Commands: replan, cockpit, urge, shield, morning, debrief, gotham, rain, brown, silence, stealth
  const low = txt.toLowerCase();
  const cmd = commandDefs().find(c => c.keys.includes(low));
  if (cmd) return { ...cmd, kind: 'run', badge: 'Run' };

  // 4. Timed Flow Block or To-do: "25m cardio at 7pm", "revise pharma 45m"
  const cleanNL = txt.replace(/^(?:add|plan|schedule|create)\s+/i, '').trim();
  const p = parseQuick(cleanNL, today());
  if (p.found && p.name && p.name.length >= 2 && !isHiddenPrivate(txt, null) && !isHiddenPrivate(p.name, null)) {
    const title = capFirst(p.name), d = p.d || today();
    const atM = p.at ? (+p.at.split(':')[0] * 60 + +p.at.split(':')[1]) : null;
    const whenTxt = [
      d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : fmtDay(d),
      p.wake ? 'First thing' : atM != null ? hm(atM) : 'Any time',
      p.est ? dur(p.est) : '',
    ].filter(Boolean).join(' · ');
    return {
      id: 'nl-task',
      kind: 'run',
      title: `${p.at ? 'Schedule on Flow' : 'Add to-do'}: ${title}`,
      sub: whenTxt,
      icon: p.at ? ICON.clock : ICON.plus,
      badge: p.at ? 'Flow block' : 'To-do',
      run: () => {
        const t = addTask(d, title, p.est || null, null, { at: p.at || undefined, when: p.wake ? 'wake' : undefined, star: p.star ? 1 : undefined });
        haptic(2); playSfx('done'); commit();
        toast(`${p.at ? 'Scheduled' : 'Added'}: ${title}`, () => { dropTask(d, t.id); commit(); });
      },
    };
  }

  return null;
}

/* ---------- Instant Search Groups ---------- */
const BODY_SCREENS = [
  ['playbooks', 'Life Playbooks', 'Detailed plans for Study, Food, Gym, Sleep & Life', ICON.target],
  ['flow', 'Flow timeline', '24h blocks, routines, free gaps', ICON.map],
  ['ideal', 'Sleep & Ideal Day', 'Everyday lights out, wake time & shutdown', ICON.moon],
  ['map24', '24h Map & Gaps', 'Total time spent today & unmapped gaps', ICON.map],
  ['hours', 'Your Week (Total Hours)', '7-day time spent breakdown by activity', ICON.clock || ICON.chart],
  ['fuel', 'Fuel & Macros', 'Calories, protein, Indian food library', ICON.meal],
  ['gym', 'Gym & Workouts', 'Sets, progression, PRs', ICON.dumbbell],
  ['sleep', 'Sleep & Recovery', 'Watch sleep stages & trend', ICON.moon],
  ['weight', 'Weight & Pace', 'Scale trend & measurements', ICON.target],
  ['water', 'Hydration', 'Daily glasses & streak', ICON.bolt],
  ['ready', 'Readiness Score', 'HRV, resting HR & duty load', ICON.health],
  ['insights', 'Insights & Telemetry', 'Score ring, 90-day grid, correlations', ICON.insights],
  ['study', 'NEET PG Study', 'Weekly study hours & correlations', ICON.target],
  ['year', 'Your Year', '365-day score grid & best hour', ICON.cal],
  ['self', 'Self-Analysis', 'Day score & best vs worst days', ICON.spark],
  ['plan', 'Plan vs Actual', 'Planned minutes vs reality', ICON.clock],
  ['repeats', 'Repeats & Chores', 'Recurring tasks & routines', ICON.sync],
  ['rules', 'Rules for Tomorrow', 'Evening guardrails', ICON.shield],
  ['people', 'People', 'Social energy & balance', ICON.person],
  ['journal', 'Journal', 'Night reflection pages', ICON.note],
  ['ach', 'Achievements', 'Earned milestones', ICON.sparkle],
  ['search', 'Deep Search (History)', 'Search 400 days of tasks & journal', ICON.spark],
];

function settingsItems() {
  const dm = !!window.webkit?.messageHandlers?.dm;
  const list = [
    { id: 'set-main', title: 'Settings', sub: 'All preferences & account', icon: ICON.gear, run: () => openSettings() },
    { id: 'set-privacy', title: 'Privacy & PIN', sub: `Stealth ${S.settings.stealth ? 'on' : 'off'}`, icon: ICON.lock, run: () => ACT['s-privacy']?.() },
    { id: 'set-goals', title: 'Goals & Baseline', sub: `Water ${S.settings.waterGoal} ml · Protein ${S.settings.proteinGoal} g`, icon: ICON.target, run: () => ACT['s-goals']?.() },
    { id: 'set-custom', title: 'Customize Lists', sub: 'Floor, habits, groups, foods', icon: ICON.sliders, run: () => ACT['s-custom']?.() },
    { id: 'set-ns', title: 'Personal North Star', sub: 'Private anchor on Today & Urge Wave', icon: ICON.spark, run: () => ACT['s-ns']?.() },
    { id: 'set-studio', title: 'Widgets & Shortcuts', sub: 'Lock Screen, Action Button, Back Tap', icon: ICON.bolt, run: () => openStudio() },
    { id: 'set-cloud', title: 'Cloud & PG27 Sync', sub: 'Account sync status', icon: ICON.cloud, run: () => openCloud() },
    { id: 'set-data', title: 'Data & Backup', sub: 'Export, restore, health import', icon: ICON.box, run: () => openData() },
  ];
  if (dm) list.push({ id: 'set-dm', title: 'DoctorMe Native Settings', sub: 'Places, alarms, haptics & sound preview, Health', icon: ICON.phone, run: () => ACT['s-dm']?.() });
  return list;
}

const QUICK_HINTS = [
  ['+500ml', 'Fill query: +500ml'],
  ['40g whey', 'Fill query: 40g whey'],
  ['25m cardio at 7pm', 'Fill query: 25m cardio at 7pm'],
  ['gotham', 'Play Gotham Night'],
];

function buildGroups(raw) {
  const txt = String(raw || '').trim(), q = norm(txt), groups = [];
  const d = today();
  const action = txt ? parseAction(txt) : null;
  if (action) groups.push({ label: 'Run action', rows: [action] });

  if (!txt) {
    // Starter palette when opened fresh: top commands, open to-dos, and key rooms.
    groups.push({
      label: 'Quick Commands',
      rows: commandDefs().slice(0, 6).map(c => ({ ...c })),
    });
    const openT = tasksOn(d)
      .filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !isDone(d, t.key) && !peekDay(d)?.c?.[`x:${t.key}`] && !isHiddenPrivate(t.name, t.it))
      .slice(0, 4)
      .map(t => ({
        id: `tk-${t.key}`,
        title: t.name,
        sub: [t.at || (t.wake ? 'First thing' : 'To-do'), t.est ? dur(t.est) : ''].filter(Boolean).join(' · '),
        icon: ICON.check,
        badge: 'To-do',
        run: () => ACT['tm-open']?.({ dataset: { k: t.key, d } }),
      }));
    if (openT.length) groups.push({ label: 'Open To-dos', rows: openT });
    groups.push({
      label: 'Jump To',
      rows: [
        { id: 'jmp-flow', title: 'Flow', sub: '24h timeline & quick timers', icon: ICON.map, badge: 'Tab', run: () => app.go('flow') },
        { id: 'jmp-body', title: 'Body', sub: 'Sleep, Fuel, Gym & Telemetry', icon: ICON.health, badge: 'Tab', run: () => app.go('health') },
        { id: 'jmp-control', title: 'Control', sub: 'Urge Wave, Break, Build & Balance', icon: ICON.control, badge: 'Tab', run: () => app.go('control') },
        ...BODY_SCREENS.filter(([id]) => ['insights', 'fuel', 'gym'].includes(id)).map(([id, title, sub, icon]) => ({
          id: `scr-${id}`, title, sub, icon, badge: 'Screen', run: () => push(id),
        })),
        { id: 'jmp-set', title: 'Settings', sub: 'Preferences, Privacy, Sound & Sync', icon: ICON.gear, badge: 'Sheet', run: () => openSettings() },
      ],
    });
    return groups;
  }

  const hit = s => norm(s).includes(q);

  // Commands (avoid duplicating the top NL run action if same id)
  const cmds = commandDefs()
    .filter(c => c.id !== action?.id && (hit(c.title) || hit(c.sub) || c.keys.some(k => hit(k))))
    .slice(0, 5);
  if (cmds.length) groups.push({ label: 'Commands', rows: cmds });

  // Open To-dos
  const todos = tasksOn(d)
    .filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !isDone(d, t.key) && !peekDay(d)?.c?.[`x:${t.key}`] && !isHiddenPrivate(t.name, t.it) && hit(t.name))
    .slice(0, 6)
    .map(t => ({
      id: `td-${t.key}`,
      title: t.name,
      sub: [t.at || (t.wake ? 'First thing' : 'Open today'), t.est ? dur(t.est) : ''].filter(Boolean).join(' · '),
      icon: ICON.check,
      badge: 'To-do',
      run: () => ACT['tm-open']?.({ dataset: { k: t.key, d } }),
    }));
  if (todos.length) groups.push({ label: 'Open To-dos', rows: todos });

  // Floor items
  const fl = floorOn(d)
    .filter(f => !isHiddenPrivate(f.name, f) && hit(f.name))
    .slice(0, 5)
    .map(f => ({
      id: `fl-${f.id}`,
      title: f.name,
      sub: floorDone(d, f) ? 'Floor · Done today' : 'Floor · Not yet today',
      icon: ICON.flame,
      badge: 'Floor',
      run: () => push('fitem', { id: f.id }),
    }));
  if (fl.length) groups.push({ label: 'The Floor', rows: fl });

  // Flow blocks (live/logged blocks today + timed Flow items, excluding vaulted)
  const blkHits = [];
  const seenBlk = new Set();
  for (const b of S.blocks) {
    if (dayOf(b.a) !== d) continue;
    const m = moment(b.c);
    if (m?.vault || isHiddenPrivate(m ? showName(m) : b.c, m)) continue;
    const nm = m ? showName(m) : b.c;
    const text = `${nm} ${b.note || ''}`;
    if (!hit(text)) continue;
    seenBlk.add(b.id);
    const aM = minOfDay(b.a), eM = b.b != null ? minOfDay(b.b) : null;
    blkHits.push({
      id: `blk-${b.id}`,
      title: b.note ? `${nm} · ${clip(b.note, 26)}` : nm,
      sub: `Logged ${hm(aM)}–${b.b == null ? 'now' : hm(eM)}`,
      icon: ICON.map,
      badge: b.b == null ? 'Live' : 'Flow',
      run: () => openBlockEdit(b.id, d),
    });
  }
  const B = blocksOf(d);
  for (const x of [...B.timed, ...B.open]) {
    if (blkHits.length >= 6) break;
    if (isHiddenPrivate(x.t.name, x.t.it) || !hit(x.t.name)) continue;
    if (todos.some(td => td.id === `td-${x.t.key}`)) continue;
    blkHits.push({
      id: `fblk-${x.t.key}`,
      title: x.t.name,
      sub: x.at != null ? `Flow · ${hm(x.at)}` : 'Flow tray',
      icon: ICON.clock,
      badge: 'Flow',
      run: () => { app.go('flow'); },
    });
  }
  if (blkHits.length) groups.push({ label: 'Flow Blocks', rows: blkHits.slice(0, 6) });

  // PG27 Study items & blocks
  const pgHits = [];
  const pgSeen = new Set();
  for (const b of pgFlow(d)) {
    const title = b.t || 'PG27 study';
    if (!hit(title) || pgSeen.has(title)) continue;
    pgSeen.add(title);
    pgHits.push({ id: `pgb-${b.from}`, title, sub: `${b.from} · ${dur(+b.m || 50)}`, icon: ICON.target, badge: 'PG27', run: () => push('study') });
  }
  for (const it of pgToday(d)?.items || []) {
    const pgTitle = it?.t || it?.n || '';
    if (!pgTitle || !hit(pgTitle) || pgSeen.has(pgTitle)) continue;
    pgSeen.add(pgTitle);
    pgHits.push({ id: `pgi-${it.k}`, title: pgTitle, sub: it.done ? 'PG27 · Done' : `${it.m ? dur(+it.m) : 'Open'} · PG27`, icon: ICON.target, badge: 'PG27', run: () => push('study') });
  }
  if (pgHits.length) groups.push({ label: 'PG27 Study', rows: pgHits.slice(0, 5) });

  // Habits (STRICT privacy: never surface vaulted habits in Spotlight; match only against showName)
  const hbHits = active('habits')
    .filter(hb => !hb.vault && hit(showName(hb)))
    .slice(0, 5)
    .map(hb => ({
      id: `hb-${hb.id}`,
      title: showName(hb),
      sub: 'Control · Habit dossier',
      icon: ICON.shield,
      badge: 'Habit',
      run: () => push('watch', { id: hb.id }),
    }));
  if (hbHits.length) groups.push({ label: 'Habits', rows: hbHits });

  // Body & Insights screens
  const scrHits = BODY_SCREENS
    .filter(([id, title, sub]) => SCREENS[id] && (hit(title) || hit(sub) || hit(id)))
    .slice(0, 6)
    .map(([id, title, sub, icon]) => ({
      id: `scr-${id}`,
      title,
      sub,
      icon,
      badge: 'Screen',
      run: () => push(id),
    }));
  if (scrHits.length) groups.push({ label: 'Body & Insights', rows: scrHits });

  // Settings
  const setHits = settingsItems()
    .filter(s => hit(s.title) || hit(s.sub))
    .slice(0, 5)
    .map(s => ({ ...s, badge: 'Settings' }));
  if (setHits.length) groups.push({ label: 'Settings', rows: setHits });

  return groups;
}

/* ---------- Overlay Rendering & Interaction ---------- */
function renderList() {
  if (!el) return;
  const list = el.querySelector('.cmdk-list'), clr = el.querySelector('.cmdk-clr');
  if (!list) return;
  if (clr) clr.hidden = !query;
  const groups = buildGroups(query);
  items = [];
  if (!groups.length) {
    list.innerHTML = `<div class="cmdk-empty"><p>No matching item for “${h(query.trim())}”</p><small>Try <b>+500ml</b>, <b>40g whey</b>, <b>25m cardio at 7pm</b>, <b>replan</b>, or a screen name.</small></div>`;
    selIdx = 0;
    return;
  }
  const html = groups.map(g => `
    <div class="cmdk-sec">${h(g.label)}</div>
    ${g.rows.map(r => {
      const idx = items.length;
      items.push(r);
      const isRun = r.kind === 'run';
      const isSel = idx === selIdx;
      return `<button type="button" class="cmdk-row${isRun ? ' cmdk-run' : ''}${isSel ? ' sel' : ''}" data-cmdk-idx="${idx}" role="option" aria-selected="${isSel}">
        <span class="cmdk-ic" aria-hidden="true">${r.icon || ICON.spark}</span>
        <span class="cmdk-txt"><b class="cmdk-t">${h(r.title)}</b>${r.sub ? `<small class="cmdk-s">${h(r.sub)}</small>` : ''}</span>
        <span class="cmdk-meta">${r.badge ? `<span class="cmdk-badge">${h(r.badge)}</span>` : ''}<kbd class="cmdk-kbd" aria-hidden="true">↵</kbd></span>
      </button>`;
    }).join('')}
  `).join('');
  if (selIdx >= items.length) selIdx = 0;
  list.innerHTML = html;
  paintSelection(false);
}

function paintSelection(scroll = true) {
  if (!el) return;
  const rows = el.querySelectorAll('.cmdk-row');
  rows.forEach((row, i) => {
    const on = i === selIdx;
    row.classList.toggle('sel', on);
    row.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on && scroll) row.scrollIntoView({ block: 'nearest' });
  });
}

function runItem(idx) {
  const it = items[idx];
  if (!it?.run) return;
  closeCmdK({ quiet: true });
  haptic();
  try { it.run(); } catch (err) { console.error(err); toast('Action failed'); }
}

function onOverlayKey(e) {
  if (!el) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault(); e.stopPropagation();
    if (items.length) { selIdx = (selIdx + 1) % items.length; paintSelection(true); }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    if (items.length) { selIdx = (selIdx - 1 + items.length) % items.length; paintSelection(true); }
  } else if (e.key === 'Enter') {
    if (items.length) { e.preventDefault(); e.stopPropagation(); runItem(selIdx); }
  } else if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    closeCmdK();
  }
}

export function openCmdK(initialQuery = '') {
  if (sheetOpen()) closeSheet();
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (el) {
    if (initialQuery) { query = initialQuery; selIdx = 0; const inp = el.querySelector('.cmdk-in'); if (inp) inp.value = query; renderList(); }
    el.querySelector('.cmdk-in')?.focus();
    return;
  }
  query = String(initialQuery || '');
  selIdx = 0;
  el = document.createElement('div');
  el.className = 'cmdk';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Spotlight Search & Commands');
  el.innerHTML = `<div class="cmdk-panel">
    <div class="cmdk-bar">
      <span class="cmdk-mag" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg></span>
      <input type="search" class="cmdk-in" value="${h(query)}" placeholder="Search or run (+500ml, 40g whey, 25m cardio at 7pm)…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Spotlight search input">
      <button type="button" class="cmdk-clr" aria-label="Clear query" ${query ? '' : 'hidden'}>${ICON.x}</button>
      <kbd class="cmdk-shortcut" aria-hidden="true">⌘K</kbd>
      <button type="button" class="cmdk-cancel">Cancel</button>
    </div>
    <div class="cmdk-hints">${QUICK_HINTS.map(([qStr, lab]) => `<button type="button" class="cmdk-hint" data-cmdk-hint="${h(qStr)}" aria-label="${h(lab)}">${h(qStr)}</button>`).join('')}</div>
    <div class="cmdk-list" role="listbox" aria-label="Spotlight results"></div>
  </div>`;
  document.body.append(el);
  document.documentElement.classList.add('cmdk-on');
  renderList();

  const inp = el.querySelector('.cmdk-in');
  inp.addEventListener('input', () => { query = inp.value; selIdx = 0; renderList(); });
  inp.addEventListener('keydown', onOverlayKey);
  el.querySelector('.cmdk-clr').addEventListener('click', () => { query = ''; inp.value = ''; selIdx = 0; renderList(); inp.focus(); });
  el.querySelector('.cmdk-cancel').addEventListener('click', () => closeCmdK());
  el.addEventListener('click', e => {
    if (e.target === el) { closeCmdK(); return; }
    const rowBtn = e.target.closest('[data-cmdk-idx]');
    if (rowBtn) { runItem(+rowBtn.dataset.cmdkIdx); return; }
    const hintBtn = e.target.closest('[data-cmdk-hint]');
    if (hintBtn) {
      const qStr = hintBtn.dataset.cmdkHint || '';
      if (qStr === 'replan' || qStr === 'gotham' || qStr === 'urge') {
        const a = parseAction(qStr);
        if (a?.run) { closeCmdK({ quiet: true }); haptic(); a.run(); return; }
      }
      query = qStr; inp.value = qStr; selIdx = 0; renderList(); inp.focus();
    }
  });
  requestAnimationFrame(() => { el?.classList.add('on'); inp.focus(); });
  haptic();
}

export function closeCmdK(opts = {}) {
  if (!el) return;
  const x = el; el = null; items = [];
  document.documentElement.classList.remove('cmdk-on');
  x.classList.remove('on');
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => x.remove(), rm ? 0 : 180);
  if (!opts.quiet && opener?.isConnected) { try { opener.focus({ preventScroll: true }); } catch { /* ignore */ } }
  opener = null;
}

/* ---------- Pull-down Spotlight gesture from top of scroll ---------- */
let pullBound = false;
export function bindPullSpotlight() {
  if (pullBound) return;
  pullBound = true;
  let y0 = 0, x0 = 0, armed = false, fired = false;
  document.addEventListener('touchstart', e => {
    fired = false; armed = false;
    if (e.touches.length !== 1 || window.scrollY > 4 || cmdkOpen() || sheetOpen()) return;
    if (document.documentElement.classList.contains('ck-on') || document.documentElement.classList.contains('rt-on')) return;
    if (e.target.closest?.('.sheet-root.on, .cockpit, .ritual, .cmdk, [data-swipe-row], .sc-stage, input, textarea, select')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; armed = true;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!armed || fired || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (dy < -8) { armed = false; return; }
    if (dy > 76 && Math.abs(dy) > 1.8 * Math.abs(dx) && window.scrollY <= 4) {
      fired = true; armed = false;
      haptic('swipeDetent');
      openCmdK();
    }
  }, { passive: true });
  document.addEventListener('touchend', () => { armed = false; fired = false; }, { passive: true });
  document.addEventListener('touchcancel', () => { armed = false; fired = false; }, { passive: true });
}

ACT['cmdk-open'] = () => openCmdK();
