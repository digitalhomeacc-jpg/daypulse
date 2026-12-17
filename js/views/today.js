// Today: win The Floor (a Low-Battery day is 100% when the basics are done), or go Full-Build.
import { lightsOutFor } from '../ideal.js';
import { slot, S, h, DEFAULT_NORTH_STAR, today, addDays, fmtDay, day, peekDay, tracked, stampDay, active, chk, floorDone, floorWhy, floorPct, floorOn, builtOn, streakOf, missedYesterday, dur, hm, minOfDay, plural, moment, showName, DOW, repsPct, dayPct, dayXp, tier, modeOf, water, meals, sumOn, addEvent, removeEvent, touch, parseD, running } from '../core.js';
import { ring, bar, seg, CHECK, ICON, haptic, toast, openSheet, closeSheet } from '../ui.js';
import { confetti } from '../motion.js';
import { beforeTick, afterTick, tookOf, liveTask, timerOf, tasksOn, isDone, leftFrom, alarmRow } from '../tasks.js';
import { order, totals, awakeLeft, autoLine, pgDrop, tomorrowRow, weekCard, runRow, routineRow, taskRow, tierOf, passedOf, doctorCard } from './plan.js';
import { skippedOn } from '../menu.js';
import { canCopy } from '../templates.js';
import { pgDay, pgToday } from '../pg27.js';
import { paint } from '../ledger.js';
import { topStrip, focusScore } from './drive.js';
import { blueprintCard } from './dossier.js';
import { ACT, app, commit } from '../act.js';
import * as sync from '../sync.js';
import { openReset, openDebrief, openShield } from './flows.js';
import { openSettings } from './settings.js';
import { openEditor } from './editor.js';
import { nowCard } from './now.js';
import { setupCard } from './setup.js';
import { studyWeek, studyMovers, mondayOf } from '../coach.js';
import './habit.js';
import { go, row, group } from './kit.js';
import { weekStrip, daySummary } from './day.js';
import { written, streak as jStreak } from '../journal.js';
import { tipCard, nextTip, newCard } from './extra.js';
import { cleanCard } from '../clean.js';
import { shutdownMin, tonight } from '../coach.js';
import { rulesCard } from './rules.js';
import { ckCard } from './ckcard.js';
import { briefCard } from './briefcard.js';
import { aiCard } from './coachai.js';
import { calStrip } from './calview.js';
import { wxStrip } from './wxview.js';
import { todayPro, energyBudget } from '../replan.js';

// Good morning / afternoon / evening, how much of the waking day is gone, and what's done.
export const bedMin = () => { const o = lightsOutFor(tonight()); if (o != null) return o % 1440; const b = shutdownMin(); return b != null ? (b + 30) % 1440 : 23 * 60 + 30; };
// The day in one number: to-dos (one-offs and repeats due), the Floor and PG27's list for today.
// Counts only: no names, so nothing private shows here or in its breakdown.
export function dayParts(d = today()) {
  const r = peekDay(d), T = tasksOn(d).filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !r?.c?.[`x:${t.key}`]);
  const F = floorOn(d), G = (pgToday(d)?.items || []).filter(x => x?.k && !r?.c?.[`x:pg:${x.k}`]);
  const parts = [['To-dos', T.filter(t => isDone(d, t.key)).length, T.length], ['The Floor', F.filter(f => floorDone(d, f)).length, F.length], ['PG27', G.filter(x => isDone(d, `pg:${x.k}`)).length, G.length]];
  const dn = parts.reduce((a, p) => a + p[1], 0), all = parts.reduce((a, p) => a + p[2], 0);
  return { parts, dn, all, pct: all ? Math.round(dn / all * 100) : 0 };
}
// Ambient glow at the top of the screen: duty (steel-crimson), focus (teal, something running),
// low (slate: short battery), peak (gold: a full tank). Set lightly on each Today/Flow render.
export function setVibe(d = today()) {
  let v = 'focus';
  try {
    const E = energyBudget(d), mood = peekDay(d)?.mood;
    v = running()?.c === 'duty' ? 'duty' : liveTask() ? 'focus' : E.pct <= 70 || (mood && mood <= 2) ? 'low' : E.pct >= 90 ? 'peak' : 'focus';
  } catch { /* keep focus */ }
  if (document.documentElement.dataset.vibe !== v) document.documentElement.dataset.vibe = v;
}
// An original, angular bat silhouette (68×42), filled from the bottom by the day's completion.
const BAT = '2,11 12,6 22,5 29,10 31,3 33,8 35,8 37,3 39,10 46,5 56,6 66,11 61,21 56,19 52,29 46,25 40,37 34,41 28,37 22,25 16,29 12,19 7,21';
function batEmblem(pct) {
  const y = (42 * (1 - pct / 100)).toFixed(1);
  return `<button type="button" class="bat${pct >= 100 ? ' bat-full' : ''}" data-act="bat-break" data-key="bat" aria-label="Today ${pct}% complete. Show the breakdown">
    <svg viewBox="0 0 68 42" width="68" height="42" aria-hidden="true"><defs><clipPath id="bat-clip"><polygon points="${BAT}"/></clipPath>
      <linearGradient id="bat-gold" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#E5B84B"/><stop offset="1" stop-color="#F6D365"/></linearGradient></defs>
      <polygon points="${BAT}" fill="#141922"/>
      <g clip-path="url(#bat-clip)"><rect class="bat-fill" x="0" y="${y}" width="68" height="${(42 - y).toFixed(1)}" fill="url(#bat-gold)"/>${pct > 0 && pct < 100 ? `<rect class="bat-crest" x="-24" y="${y}" width="24" height="1.6"/>` : ''}</g>
      <polygon points="${BAT}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1" stroke-linejoin="miter"/></svg>
    <span class="bat-pct num">${pct}%</span></button>`;
}
function greet(d) {
  const now = new Date(), M = now.getHours() * 60 + now.getMinutes(), H = now.getHours(), rec = peekDay(d);
  // The day runs 4 am to 4 am: a first open at 00:14 is still last night, not when you got up.
  const seen = rec?.seen ? new Date(rec.seen).getHours() * 60 + new Date(rec.seen).getMinutes() : null, up = seen != null && seen >= 240 ? seen : 7 * 60;
  const bed = bedMin(), end = bed < 240 ? bed + 1440 : bed < up ? bed + 1440 : bed;
  const m = M < 240 ? M + 1440 : M, frac = Math.max(0, Math.min(1, (m - up) / Math.max(60, end - up))), left = Math.max(0, end - m);
  const duty = running()?.c === 'duty', hi = duty && (H < 5 || H >= 22) ? 'On the night shift' : H < 5 ? 'Still up' : H < 12 ? 'Good morning' : H < 17 ? 'Good afternoon' : 'Good evening';
  const ns = String(S.settings.northStar ?? DEFAULT_NORTH_STAR).trim();
  const big = left ? dur(left) : duty ? 'On shift' : 'Wind down', cap = duty && !left ? 'today counts until the shift ends' : left ? 'of your day left' : 'lights out is here';
  return `<div class="card hero" data-key="greet"><div class="hero-l"><div class="hero-hi">${ICON.spark}<b>${hi}</b></div>
    <div class="hero-big"><b class="num">${big}</b><span>${cap}</span></div>
    <i class="gr-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i></i>${ns ? `<div class="ns-line ns-today">${h(ns)}</div>` : ''}</div>
    ${batEmblem(dayParts(d).pct)}</div>`;
}
ACT['bat-break'] = () => openSheet(() => {
  const P = dayParts(today());
  return `<h3 class="bb-h">${ICON.target} Today, all of it</h3><p class="lead num">${P.dn} of ${P.all} done · <b>${P.pct}% complete</b></p>
    <div class="card flush bb-list">${P.parts.map(([n, a, b]) => `<div class="row"><span class="grow"><div class="t">${n}</div></span><span class="num bb-v">${a}/${b}</span><i class="bb-bar"><i style="width:${b ? Math.round(a / b * 100) : 0}%"></i></i></div>`).join('')}</div>
    <p class="hint">${P.parts.map(([n, a, b]) => `${n} ${a}/${b}`).join(' · ')} · ${P.pct}% complete</p>
    <button class="btn block" data-act="bat-close">Close</button>`;
}, { cls: 'bb-sheet' });
ACT['bat-close'] = () => closeSheet();
export const MOODS = [[1, '😩'], [2, '😔'], [3, '😐'], [4, '🙂'], [5, '🔥']];
export const COACH = {
  1: ['Drained', 'You don\'t need to fix everything. Tap the 5-Min Get-Up Reset and go one minute at a time.'],
  2: ['Heavy', 'Stay on Low-Battery. Brush, shower, 5-minute tidy, eat once. That is a 100% day.'],
  3: ['Restless', 'Phone down for 5 minutes. Cold water, clear the desk, or pick up the guitar.'],
  4: ['Steady', 'Lock The Floor, eat right, and stack one personality rep.'],
  5: ['Locked in', 'Switch to Full-Build and hit the heavy stuff: barbell, deep study, getting out in the world.'],
};
export const syncDot = () => { const st = sync.status.state; return st === 'error' ? '<i class="dot err"></i>' : st === 'syncing' ? '<i class="dot"></i>' : ''; };
// Shortcut taps, the widget and the Watch all go through the cloud: when this phone can't reach
// it (signed out, an error, or no inbox check for a while), say so where you'll see it.
let shownAt = Date.now(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') shownAt = Date.now(); });
const usedCloud = () => { try { return !!localStorage.getItem('daypulse.lastEmail') || !!S.sync?.lastPulled; } catch { return false; } };
export function syncWarn() {
  const st = sync.status, a = sync.account();
  if (!a) return usedCloud() ? `<button class="syncwarn" data-act="s-cloud" data-key="syncwarn"><b>Signed out.</b> Shortcut taps, the widget and the Watch are waiting in the cloud and can't reach this phone. <u>Sign in</u></button>` : '';
  if (st.state === 'error' && !/^Offline/.test(st.error)) return `<button class="syncwarn" data-act="s-sync" data-key="syncwarn"><b>Not syncing:</b> ${h(st.error)}. Shortcut taps can't arrive until this is fixed. <u>Try again</u></button>`;
  const old = st.inboxAt ? Date.now() - st.inboxAt.getTime() : 0;
  if (old > 3 * 6e4 && Date.now() - shownAt > 45000 && st.state !== 'syncing' && document.visibilityState === 'visible' && navigator.onLine !== false) return `<button class="syncwarn" data-act="s-sync" data-key="syncwarn"><b>Shortcut taps last checked ${Math.round(old / 6e4)} min ago.</b> <u>Check now</u></button>`;
  return '';
}
import('../nav.js').then(n => { n.frame.warn = syncWarn; });
// In the iPhone app (DoctorMe) both apps live in one: this switches to PG27 (the app catches the link).
const appSwitch = () => window.DoctorMe ? '<a class="dm-sw" href="../neetpg-2027/" aria-label="Switch to PG27">PG27 ⇄</a>' : '';
export const topBar = (title, sub, extra = '') => `<header class="top"><h1>${title}<span class="sub">${sub}</span></h1>${appSwitch()}${extra}
  <button class="iconbtn${S.settings.stealth ? ' on' : ''}" data-act="stealth" aria-label="Stealth mode ${S.settings.stealth ? 'on' : 'off'}">${S.settings.stealth ? ICON.lock : ICON.eye}</button>
  <button class="iconbtn" data-act="settings" aria-label="Settings">${ICON.gear}${syncDot()}</button></header>${syncWarn()}`;
ACT.stealth = () => { S.settings.stealth = !S.settings.stealth; touch('settings'); haptic(); commit(); toast(S.settings.stealth ? 'Stealth on: private names hidden' : 'Stealth off'); };
ACT.settings = () => openSettings();

export const edgeFor = d => { const e = active('edge'); if (!e.length) return null; const off = peekDay(d)?.edgeShift || 0; return e[(Math.floor(parseD(d).getTime() / 864e5) + off) % e.length]; };

// The smallest version that still counts, shown on a Low-Battery day.
const MINI = { up: 'Feet on the floor. Sit up first if that\'s all there is.', brush: 'Two minutes. That\'s all.', shower: 'A 2-minute rinse counts.', room: 'Make the bed. That\'s it.', am: 'Splash of water and moisturiser.', pm: 'Brush and wash your face.', fuel: 'One glass of water and one real meal.' };
// A Floor row: tap it to tick; the streak on the right opens the habit (steps, history, Strength).
function floorRow(d, f) {
  const done = floorDone(d, f), subs = f.sub ? active(f.sub) : [];
  const nSub = subs.filter(s => chk(d, `${f.sub}:${s.id}`)).length, why = floorWhy(d, f), n = streakOf(f, d);
  const twice = !done && missedYesterday(f, d);
  const steps = subs.length && nSub && !done ? `${nSub}/${subs.length} steps` : '';
  const key = `f:${f.id}`, lt = liveTask(), live = lt?.key === key && lt.d === d, took = tookOf(d, key);
  const hint = live ? `<span class="tk-live">⏱ <span class="num" data-since="${lt.a}"></span> · tap when done</span>` : why ? `Ticked from your day · ${h(why)}` : f.auto === 'fuel' ? `${water(d)} ml · ${meals(d).length} ${meals(d).length === 1 ? 'meal' : 'meals'}`
    : [twice ? '<span class="warn-t">Missed yesterday · don\'t miss twice</span>' : '', steps, done && took ? `⏱ ${dur(took)}` : '', !done && !steps && !twice && modeOf(d) === 'low' && MINI[f.id] ? `🔋 ${MINI[f.id]}` : ''].filter(Boolean).join(' · ');
  const side = f.auto === 'fuel' ? `<button class="fx" data-act="water" aria-label="Add ${S.settings.glass} ml water">+${S.settings.glass}<small>ml</small></button>`
    : `<button class="fx" data-act="habit" data-id="${h(f.id)}" aria-label="${h(f.name)}: streak and history">${n >= 2 ? `🔥 ${n}` : ''}<span class="faint">${ICON.chev}</span></button>`;
  return `<div class="frow${live ? ' tk-r run' : ''}" data-key="f-${f.id}" data-menu="f:${h(f.id)}"><button class="row${done ? ' on done' : ''}" data-act="floor" data-id="${f.id}">
      <span class="chk">${CHECK}</span><span class="em">${h(f.icon || '•')}</span>
      <span class="grow"><div class="t">${h(f.name)}</div>${hint ? `<div class="s">${hint}</div>` : ''}</span></button>${side}</div>`;
}
ACT['day-done-tog'] = () => { S.ui.dayDoneOpen = !S.ui.dayDoneOpen; haptic(); app.render(); };

function dayCard(d) {
  const rec = peekDay(d), mode = modeOf(d), hour = new Date().getHours();
  const floor = floorOn(d), built = builtOn(d), reps = active('reps'), edge = edgeFor(d);
  const all = tasksOn(d).filter(t => !chk(d, `x:${t.key}`)), live = liveTask(), left = leftFrom(d), sk = d === today() ? skippedOn(d) : [];
  const by = k => all.filter(t => tierOf(t) === k);
  const rtAt = t => { const a = rec?.c?.[`l:${t.key}`] || t.at; return /^\d{1,2}:\d{2}$/.test(a || '') ? slot(+a.split(':')[0] * 60 + +a.split(':')[1]) : t.wake ? -1 : 9999; };
  const routines = by('routine').sort((a, b) => rtAt(a) - rtAt(b)), inRt = new Set(routines.flatMap(t => t.it.items || []));
  const loose = floor.filter(f => !inRt.has(f.id));
  const main = order(d, by('today')), autos = by('auto'), pg = by('pg');

  const openRt = routines.filter(t => !isDone(d, t.key)), doneRt = routines.filter(t => isDone(d, t.key));
  const openFl = loose.filter(f => !floorDone(d, f)), doneFl = loose.filter(f => floorDone(d, f));
  const openMain = main.filter(t => !isDone(d, t.key)), doneMain = main.filter(t => isDone(d, t.key));
  const doneCount = doneRt.length + doneFl.length + doneMain.length;

  const du = moment('duty'), dutyLive = running()?.c === 'duty', pgd = pgDay(d);
  const dutySegs = pgd?.planned?.segs || pgd?.duty?.segs || [], dutyMins = paint(d).totals.duty || 0;
  const dutyRow = du && !du.archived ? `<div class="frow u-duty${dutyLive ? ' run' : ''}" data-key="u-duty"><div class="row"><span class="em">${h(du.icon || '🩺')}</span><span class="grow"><div class="t">${h(showName(du))}</div><div class="s num">${dutyLive ? `<span class="tk-live">⏱ <span data-since="${running().a}"></span> live · started ${hm(minOfDay(running().a))}</span>` : [dutyMins ? `${dur(dutyMins)} today` : '', dutySegs.length ? `shift ${dutySegs.map(([a, b]) => `${hm(a)}–${hm(b % 1440)}`).join(', ')}` : ''].filter(Boolean).join(' · ') || 'Hospital duty'}</div></span><button type="button" class="btn sm${dutyLive ? '' : ' primary'}" data-act="m-duty">${dutyLive ? 'Stop' : '▶ Start'}</button></div></div>` : '';

  const counted = [...routines, ...loose, ...main, ...pg];
  const doneAll = doneCount + pg.filter(t => isDone(d, t.key)).length;
  const fs = d === today() && hour >= 12 ? focusScore(d) : null;
  const passed = main.filter(t => passedOf(d, t, live) === 'ask');
  const awake = d === today() ? awakeLeft() : null;
  const need = [...main, ...pg].filter(t => !isDone(d, t.key) && !t.wake && !passedOf(d, t, live)).reduce((a, t) => a + Math.max(0, (t.est || 0) - tookOf(d, t.key)), 0);
  const over = awake != null && need > awake + 15 ? need - awake : 0;
  const chk1 = passed.length ? `<button class="link small" data-act="bl-next" data-d="${d}">${passed.length === 1 ? `${h(passed[0].name)} passed: did you?` : `${passed.length} passed: did you?`}</button>` : '';
  const fit = awake != null && (need || chk1) ? `<p class="hint tk-fit${over ? ' bad-t' : ''}" data-key="tk-fit">${over ? `⚠️ Overplanned: ${dur(need)} left to do, ${dur(awake)} of your day left.` : need ? `${dur(need)} left planned${pg.some(t => !isDone(d, t.key)) ? ' (PG27 incl.)' : ''} · ${dur(awake)} of day left` : `Nothing else planned · ${dur(awake)} of day left`}${chk1 ? ` · ${chk1}` : ''}</p>` : '';

  const y = addDays(d, -1), cp = d === today() && main.length < 2 && canCopy(y, d), tp = (S.lists.tpl || []).length;
  const quick = d === today() && (cp || (tp && !main.length)) ? `<div class="chips flat tk-quick" data-key="tk-quick">${cp ? `<button class="chip" data-act="tk-copy" data-f="${y}" data-d="${d}">⧉ Copy yesterday's plan</button>` : ''}${tp ? `<button class="chip" data-act="tpl-open" data-d="${d}">📋 From a template</button>` : ''}</div>` : '';
  const empty = !openRt.length && !openFl.length && !openMain.length && !doneCount ? `<button class="row tk-empty" data-act="tk-new"><span class="em">🗒️</span><span class="grow"><div class="t">${hour < 14 ? 'What does today need?' : 'What\'s left for today?'}</div><div class="s">Add a to-do with a time, alarm, or timer.</div></span><span class="faint">${ICON.chev}</span></button>` : '';
  const bundle = !routines.length && morningLeft(d, true).length >= 2 && hour >= 4 && hour < 15 ? `<button class="row tap bundle" data-key="bundle" data-act="floor-morning"><span class="em">☀️</span><span class="grow"><div class="t">Morning routine done</div><div class="s">${h(morningLeft(d, true).map(f => f.name).join(' · '))}</div></span><span class="btn sm">Tick ${morningLeft(d, true).length}</span></button>` : '';

  const headRight = `<span class="end num">${fs ? `<button class="pill fs-pill" ${go('fscore')} aria-label="Focus score ${fs.score}">🎯 ${fs.score}</button> ` : ''}${counted.length && doneAll === counted.length ? '<b class="good-t">✓ All done</b>' : `${doneAll}/${counted.length}`}<button class="pill modepill" data-act="mode-flip" aria-label="Switch day mode">${mode === 'low' ? '🔋 Low' : '⚡ Full'}</button></span>`;

  return `<div class="sec" data-key="day-h"><button class="sec-l" ${go('plan')}>${ICON.check}Today's Day<span class="faint">${ICON.chev}</span></button>${headRight}</div>${fit}${todayPro(d).replace('>⚡ ', `>${ICON.bolt} `)}${d === today() ? topStrip(d) : ''}
  <div class="card flush" data-key="day">
    ${d === today() ? runRow(d) : ''}${dutyRow}${bundle}
    ${openRt.map(t => routineRow(d, t, live)).join('')}${openFl.map(f => floorRow(d, f)).join('')}${empty}${quick}${openMain.map(t => taskRow(d, t, live)).join('')}
    ${pgDrop(d, pg, live)}
    ${autoLine(d, autos)}
    ${doneCount ? `<button type="button" class="row day-done-tog${S.ui.dayDoneOpen ? ' on' : ''}" data-key="day-done-tog" data-act="day-done-tog" aria-expanded="${!!S.ui.dayDoneOpen}"><span class="em good-t">✓</span><span class="grow"><div class="t">Completed (${doneCount})</div></span><span class="pg-car">${ICON.chev}</span></button>
      ${S.ui.dayDoneOpen ? `<div class="day-done-list" data-key="day-done">${doneRt.map(t => routineRow(d, t, live)).join('')}${doneFl.map(f => floorRow(d, f)).join('')}${doneMain.map(t => taskRow(d, t, live)).join('')}</div>` : ''}` : ''}
    ${d === today() ? alarmRow() : ''}
    ${left.length ? `<button class="row tk-left" data-act="tk-carry"><span class="em">↪︎</span><span class="grow"><div class="t">${plural(left.length, 'task')} left from ${left[0].d === addDays(d, -1) ? 'yesterday' : fmtDay(left[0].d)}</div><div class="s">${h(left.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="btn sm">Move here</span></button>` : ''}
    ${sk.length ? `<button class="row tk-sk" data-key="tk-sk" data-act="tm-skipped"><span class="em faint">⏭</span><span class="grow"><div class="s">${plural(sk.length, 'thing')} skipped today: ${h(sk.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="link small">Bring back</span></button>` : ''}
    <button class="row" data-act="tk-new"><span class="em faint">＋</span><span class="link">Add a to-do</span></button>
    <button class="row" data-act="edit-floor"><span class="em faint">${ICON.edit}</span><span class="link">Customize the Floor</span></button>
    ${hour >= 17 ? tomorrowRow(d) : ''}
  </div>
  ${built.length ? `<div class="card built" data-key="built"><div class="hstack"><button class="grow sec-l sm" ${go('floor')}><b>Built habits</b><span class="faint">${ICON.chev}</span></button>${built.some(f => !floorDone(d, f)) ? '<button class="btn sm" data-act="built-all">All done</button>' : '<span class="pill good">✓ Today</span>'}</div>
    <div class="chips flat" style="margin-top:10px">${built.map(f => `<button class="chip${floorDone(d, f) ? ' on' : ''}" data-act="floor" data-id="${h(f.id)}">${h(f.icon || '•')} ${h(f.name)}</button>`).join('')}</div></div>` : ''}
  ${mode === 'full' ? group('', [row({ id: 'reps', icon: '🎸', title: 'Personality reps', sub: `${reps.filter(r => chk(d, `reps:${r.id}`)).length} of ${reps.length} today`, value: `${Math.round(repsPct(d) * 100)}%` }),
    edge ? `<div class="row lrow" data-key="edge"><span class="em">💡</span><span class="grow"><div class="t">${h(edge.name)}</div><div class="s"><button class="link small" data-act="edge-next">Another</button></div></span><button class="chip${chk(d, 'edge') ? ' on' : ''}" data-act="edge-done">${chk(d, 'edge') ? '✓ Done' : 'Done'}</button></div>` : ''], 'full') : ''}`;
}

export function render() {
  setVibe();
  const d = today(), rec = peekDay(d), T = tier(), mood = rec?.mood, hour = new Date().getHours(), coach = mood ? COACH[mood] : null;
  return `${topBar('Today', `${fmtDay(d)} · Lv ${T.level} ${T.name}`, `<button class="iconbtn" ${go('search')} aria-label="Search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg></button>`)}
  ${greet(d)}
  ${setupCard()}
  ${rulesCard()}
  ${nowCard()}
  ${ckCard()}
  ${briefCard(mood)}
  ${calStrip(d)}
  ${wxStrip(d)}
  ${dayCard(d)}
  ${weekCard(d)}
  ${aiCard(d)}
  ${blueprintCard('td-bp')}
  ${cleanCard() || (k => k ? tipCard(k) : '')(nextTip())}
  ${doctorCard(d)}
  ${coach && !pickMood ? ''
    : `<div class="card" data-key="mood"><h2>How's the battery?</h2>
    <div class="mood">${MOODS.map(([v, e]) => `<button data-act="mood" data-v="${v}" aria-pressed="${mood === v}" aria-label="Mood ${v}">${e}</button>`).join('')}</div></div>`}
  <div class="sec" data-key="days-h"><button class="sec-l" ${go('week', { w: mondayOf(d) })}>Your days<span class="faint">${ICON.chev}</span></button><span class="end"><button class="link" ${go('calendar', { m: d.slice(0, 7) })}>Calendar</button></span></div>
  ${group('', [row({ id: 'day', p: { d: addDays(d, -1) }, key: 'tyday', icon: '↩️', title: 'Yesterday', sub: tracked(addDays(d, -1)) ? daySummary(addDays(d, -1)) : 'App not opened', value: tracked(addDays(d, -1)) ? `${Math.round(dayPct(addDays(d, -1)) * 100)}%` : '' }),
    row({ id: 'journal', key: 'tjournal', icon: '📖', title: 'Journal', sub: written(d) ? 'Tonight\'s page is written' : hour >= 18 ? 'Tonight\'s page is waiting' : !written(addDays(d, -1)) && tracked(addDays(d, -1)) ? 'Yesterday\'s page is empty' : 'A page a night, started by your numbers', value: (n => n ? `🔥 ${n}` : '')(jStreak(d)) })], 'tyd')}`;
}
let pickMood = false;

// NEET PG is the headline: this week's study (PG27 + DayPulse) against your weekly target, and
// what moves it, from your own days.
function pgCard(d) {
  const W = studyWeek(d), mv = studyMovers(), max = Math.max(60, ...W.days.map(x => x.m || 0)), gap = W.done - W.pace;
  const status = W.done >= W.goal ? '<span class="pill good">Target hit</span>' : Math.abs(gap) < 30 ? '<span class="pill">On pace</span>' : gap > 0 ? `<span class="pill good">${dur(gap)} ahead</span>` : `<span class="pill warn">${dur(-gap)} behind</span>`;
  return `<div class="card pgcard tap" data-key="pg" role="button" ${go('study')}>
    <div class="kick"><span>NEET PG · THIS WEEK</span><span class="end">${status}<span class="faint">${ICON.chev}</span></span></div>
    <div class="pg-n"><b class="num">${dur(W.done)}</b><span class="muted"> of ${dur(W.goal)}</span></div>
    <div class="pg-days">${W.days.map(x => `<div class="${x.d === d ? 'on' : ''}${x.m == null ? ' fut' : ''}"><i style="height:${x.m ? Math.max(6, Math.round(x.m / max * 100)) : 4}%"></i><span>${DOW[parseD(x.d).getDay()][0]}</span></div>`).join('')}</div>
    ${mv.length ? `<p class="hint" style="margin:10px 0 0">${h(mv[0].k === 'sleep' ? 'Short nights cost you study' : 'One habit is costing you study')} · tap for more</p>` : ''}
  </div>`;
}
// The morning items still open, for one "Morning routine done" tap.
const MORNING = ['up', 'brush', 'shower', 'am'];
// shown: only what is still on the Floor; ticked: built ones too, so they don't count as missed.
const morningLeft = (d, shown) => (shown ? floorOn(d) : active('floor')).filter(f => MORNING.includes(f.id) && !floorDone(d, f));

/* ---------- actions ---------- */
ACT['built-all'] = () => {
  const d = today(), r = day(d), set = builtOn(d).filter(f => !floorDone(d, f)).map(f => `f:${f.id}`);
  for (const k of set) r.c[k] = 1; stampDay(d); haptic(2); commit();
  toast(`Built habits ticked · ${set.length}`, () => { for (const k of set) delete day(d).c[k]; stampDay(d); commit(); });
};
ACT['floor-morning'] = () => {
  const d = today(), r = day(d), left = morningLeft(d), keys = [];
  for (const f of left) { keys.push(`f:${f.id}`); if (f.sub) for (const s of active(f.sub)) keys.push(`${f.sub}:${s.id}`); }
  const set = keys.filter(k => !r.c[k]); for (const k of set) r.c[k] = 1; delete r.c['x:up'];
  stampDay(d); haptic(2); commit();
  toast(floorPct(d) >= 1 ? 'Morning done. The Floor is won.' : `Morning done · ${left.length} ticked`, () => { for (const k of set) delete day(d).c[k]; stampDay(d); commit(); });
};
ACT.mode = el => { const d = today(); day(d).mode = el.dataset.v; stampDay(d); haptic(); commit(); };
ACT.floor = el => {
  const d = el.dataset.d && el.dataset.d <= today() ? el.dataset.d : today(), f = active('floor').find(x => x.id === el.dataset.id); if (!f) return;
  const r = day(d), was = floorDone(d, f);
  if (beforeTick(d, `f:${f.id}`)) return;
  // Ticked from evidence ("Out of bed" from a duty start): unticking it keeps it off today.
  if (was && floorWhy(d, f)) { r.c[`x:${f.id}`] = 1; stampDay(d); haptic(); commit(); return; }
  if (!was) delete r.c[`x:${f.id}`];
  if (f.sub) { for (const s of active(f.sub)) { if (was) delete r.c[`${f.sub}:${s.id}`]; else r.c[`${f.sub}:${s.id}`] = 1; } }
  if (was) delete r.c[`f:${f.id}`]; else r.c[`f:${f.id}`] = 1;
  if (was && f.auto === 'fuel' && floorDone(d, f)) { toast('Ticked automatically: water ≥ 1 L and a real meal'); }
  stampDay(d); haptic(was ? 1 : 1); commit();
  afterTick(d, `f:${f.id}`, was);
  if (!was && floorPct(d) >= 1 && d === today()) setTimeout(() => { haptic(2); confetti(); toast('The Floor is won. That\'s a 100% day.'); }, 250);
};
ACT.sub = el => { const d = el.dataset.d && el.dataset.d <= today() ? el.dataset.d : today(), r = day(d), k = `${el.dataset.l}:${el.dataset.id}`; if (r.c[k]) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); };
ACT.rep = el => { const d = el.dataset.d && el.dataset.d <= today() ? el.dataset.d : today(), r = day(d), k = `reps:${el.dataset.id}`; if (beforeTick(d, k)) return; const was = !!r.c[k]; if (was) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); afterTick(d, k, was); };
ACT['pin-done'] = () => { const d = today(), r = day(d); if (r.c.pin) delete r.c.pin; else { r.c.pin = 1; toast('First move done. Momentum is real.'); } stampDay(d); haptic(); commit(); };
ACT.mood = el => { const d = today(), r = day(d), v = +el.dataset.v; r.mood = r.mood === v ? undefined : v; pickMood = false; stampDay(d); haptic(); commit(); };
ACT['mood-again'] = () => { pickMood = true; haptic(); app.render(); };
ACT['mode-flip'] = () => { const d = today(); day(d).mode = modeOf(d) === 'low' ? 'full' : 'low'; stampDay(d); haptic(); commit(); toast(modeOf(d) === 'low' ? 'Low-Battery day: win the Floor and it counts as 100%.' : 'Full-Build day: Floor 60%, personality reps 40%.'); };
ACT['edge-next'] = () => { const d = today(), r = day(d); r.edgeShift = (r.edgeShift || 0) + 1; stampDay(d); haptic(); commit(); };
ACT['edge-done'] = el => { const d = el?.dataset?.d && el.dataset.d <= today() ? el.dataset.d : today(), r = day(d); if (r.c.edge) delete r.c.edge; else r.c.edge = 1; stampDay(d); haptic(); commit(); };
ACT.water = () => {
  const e = addEvent('water', +S.settings.glass || 250); haptic(); commit();
  toast(`+${+S.settings.glass || 250} ml · ${water(today())} ml today`, () => { removeEvent(e.id); commit(); });
};
ACT.reset = () => openReset();
ACT.debrief = () => openDebrief();
ACT.shield = () => openShield();
ACT['edit-floor'] = () => openEditor('floor');
ACT['edit-reps'] = () => openEditor('reps');
ACT['edit-edge'] = () => openEditor('edge');
