// Today: win The Floor (a Low-Battery day is 100% when the basics are done), or go Full-Build.

// Good morning / afternoon / evening, how much of the waking day is gone, and what's done.
import { lightsOutFor } from '../ideal.js';
import { bedAskHtml } from '../bedask.js';
import { nowMin as nowMinNow, slot, S, h, DEFAULT_NORTH_STAR, today, addDays, fmtDay, day, peekDay, tracked, stampDay, active, chk, floorDone, floorWhy, floorPct, floorOn, builtOn, streakOf, missedYesterday, dur, hm, minOfDay, plural, moment, showName, DOW, repsPct, dayPct, dayXp, tier, modeOf, water, meals, sumOn, addEvent, removeEvent, touch, parseD, running, nowMin } from '../core.js';
import { ring, bar, seg, CHECK, ICON, ii, haptic, toast, openSheet, closeSheet } from '../ui.js';
import { confetti } from '../motion.js';
import { dayParts, beforeTick, afterTick, tookOf, liveTask, timerOf, tasksOn, isDone, leftFrom, alarmRow, weightOf, impactOf, taskIcon, isPgMuted } from '../tasks.js';
import { order, totals, awakeLeft, autoLine, pgDrop, tomorrowRow, runRow, routineRow, routineDD, taskRow, tierOf, passedOf, doctorCard } from './plan.js';
import { skippedOn } from '../menu.js';
import { canCopy } from '../templates.js';
import { pgDay, pgToday } from '../pg27.js';
import { paint } from '../ledger.js';
import { topStrip, focusScore, rulesCard } from './rules.js';
import { blueprintCard } from './dossier.js';
import { ACT, app, commit, CHANGE, later } from '../act.js';
import * as sync from '../sync.js';
import { openReset, openDebrief, openShield } from './flows.js';
import { openSettings, wxStrip } from './settings.js';
import { openEditor } from './editor.js';
import { routineProgress } from '../player.js';
import { nowCard } from './now.js';
import { setupCard } from './setup.js';
import { studyWeek, studyMovers, mondayOf, shutdownMin, tonight, weekTargetLabel, todayPaceLabel } from '../coach.js';
import { go, row, group } from './kit.js';
import { weekStrip, daySummary } from './day.js';
import { written, streak as jStreak } from '../journal.js';
import { tipCard, nextTip, newCard } from './insights.js';
import { cleanCard } from '../clean.js';
import { aiCard } from './coachai.js';
import { todayPro, energyBudget } from '../replan.js';
import { playSfx } from '../sfx.js';
import { VW, VH } from '../batcanvas.js';
import { ritualPill } from '../ritual.js';
import { renderBatWeekStrip } from '../charts.js';
import { groupsOf, groupedKeysOf, resolveGroup, todayGroupCard } from '../groups.js';
import { dd, ddAll } from '../dd.js';
import { brief } from '../brief.js';
import { calEvents, calKind, calState, calAt, calSync, calBlocks } from '../cal.js';
import { openHours, choices, matchAnswer, answer, answerSplit, skipHour } from '../checkin.js';
import { aiState, parseCheckin } from '../ai.js';
import './control.js';
export const bedMin = () => { const o = lightsOutFor(tonight()); if (o != null) return o % 1440; const b = shutdownMin(); return b != null ? (b + 30) % 1440 : 23 * 60 + 30; };
export { dayParts } from '../tasks.js';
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
// The bat emblem: a live canvas (js/batcanvas.js) filled from the bottom by the day's completion.
// Its size is in the HTML so a re-render never resets it.
function batEmblem(pct) {
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  return `<button type="button" class="bat${pct >= 100 ? ' bat-full' : ''}" data-act="bat-break" data-key="bat" aria-label="Today ${pct}% complete. Show the breakdown">
    <canvas class="bat-cv" data-pct="${pct}" width="${VW * dpr}" height="${VH * dpr}" aria-hidden="true"></canvas>
    <span class="bat-pct num" data-odo="bat-pct">${pct}%</span></button>`;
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
const fmtW = x => Number.isInteger(x) ? String(x) : x.toFixed(1);
ACT['bat-break'] = () => openSheet(() => {
  const d = today(), P = dayParts(d);
  const wlbl = (n, b, wt) => {
    if (!b || wt == null) return n;
    if (n === 'PG27' && Math.abs(wt - b * 3) < 0.01) return `${n} ×3`;
    if (n === 'The Floor' && Math.abs(wt - b) < 0.01) return `${n} ×1`;
    return `${n} (${fmtW(wt)} wt)`;
  };
  const top3 = tasksOn(d)
    .filter(t => ['plan', 'repeat', 'pg', 'floor'].includes(t.kind) && !isDone(d, t.key) && !chk(d, `x:${t.key}`) && !chk(d, `ib:${t.key}`) && !(t.kind === 'pg' && isPgMuted(t.it?.pg)))
    .map(t => ({ t, w: weightOf(t, d), imp: impactOf(d, t) }))
    .filter(x => x.imp)
    .sort((a, b) => b.w - a.w || (b.imp.gainBat - a.imp.gainBat))
    .slice(0, 3);
  const topHtml = top3.length
    ? `<div class="lbl" style="margin-top:14px">Biggest Bat boosts left</div>
      <div class="card flush bb-top">${top3.map(({ t, imp }) => `<div class="row"><span class="em">${h(taskIcon(t))}</span><span class="grow"><div class="t">${h(t.name)}</div></span><span class="imp-pill num">+${imp.gainBat}% Bat</span><button class="btn sm primary" data-act="bat-go" data-k="${h(t.key)}" data-kind="${t.kind}" aria-label="Start ${h(t.name)}">▶</button></div>`).join('')}</div>`
    : '';
  return `<h3 class="bb-h">${ICON.target} Today, all of it</h3><p class="lead num">${P.dn} of ${P.all} done · ${fmtW(P.wdn)}/${fmtW(P.wall)} wt · <b>${P.pct}% complete</b></p>
    <div class="card flush bb-list">${P.parts.map(([n, a, b, wd, wt]) => `<div class="row"><span class="grow"><div class="t">${wlbl(n, b, wt)}</div></span><span class="num bb-v">${a}/${b}</span><i class="bb-bar"><i style="width:${wt ? Math.round(wd / wt * 100) : (b ? Math.round(a / b * 100) : 0)}%"></i></i></div>`).join('')}</div>
    ${topHtml}
    <p class="hint">Bat fills by priority weight: PG27 & Study ×3 · Gym & health ×2 · Other & Floor ×1 · Low ×0.5.</p>
    <button class="btn block" data-act="bat-close">Close</button>`;
}, { cls: 'bb-sheet' });
ACT['bat-go'] = el => {
  const k = el.dataset.k, kind = el.dataset.kind;
  closeSheet();
  if (kind === 'floor') ACT.floor?.({ dataset: { id: k.slice(2), d: today() } });
  else ACT['tk-play']?.({ dataset: { k } });
};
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
  const hint = live ? `<span class="tk-live">${ii('clock')} <span class="num" data-since="${lt.a}"></span> · tap when done</span>` : why ? `Ticked from your day · ${h(why)}` : f.auto === 'fuel' ? `${water(d)} ml · ${meals(d).length} ${meals(d).length === 1 ? 'meal' : 'meals'}`
    : [twice ? '<span class="warn-t">Missed yesterday · don\'t miss twice</span>' : '', steps, done && took ? `${ii('clock')} ${dur(took)}` : '', !done && !steps && !twice && modeOf(d) === 'low' && MINI[f.id] ? `🔋 ${MINI[f.id]}` : ''].filter(Boolean).join(' · ');
  const side = f.auto === 'fuel' ? `<button class="fx" data-act="water" aria-label="Add ${S.settings.glass} ml water">+${S.settings.glass}<small>ml</small></button>`
    : `<button class="fx" data-act="habit" data-id="${h(f.id)}" aria-label="${h(f.name)}: streak and history">${n >= 2 ? `${ii('flame')} ${n}` : ''}<span class="faint">${ICON.chev}</span></button>`;
  return `<div class="frow${live ? ' tk-r run' : ''}" data-key="f-${f.id}" data-menu="f:${h(f.id)}"><button class="row${done ? ' on done' : ''}" data-act="floor" data-id="${f.id}">
      <span class="chk">${CHECK}</span><span class="em">${h(f.icon || '•')}</span>
      <span class="grow"><div class="t">${h(f.name)}</div>${hint ? `<div class="s">${hint}</div>` : ''}</span></button>${side}</div>`;
}
ACT['day-done-tog'] = () => { S.ui.dayDoneOpen = !S.ui.dayDoneOpen; haptic(); app.render(); };

// Today's "3/12": routines (not all skipped), loose Floor items, your to-dos and PG27's, done out of
// all. The one rule: Flow and the widget's Today's Timeline show the same count from dayCount(d).
function countOf(d, routines, loose, main, pg) {
  const activeRts = routines.filter(t => !routineProgress(d, t)?.allSkipped);
  const counted = [...activeRts, ...loose, ...main, ...pg];
  const doneAll = activeRts.filter(t => isDone(d, t.key) || !!routineProgress(d, t)?.partialSettled).length + loose.filter(f => floorDone(d, f)).length
    + main.filter(t => !groupedKeysOf(d).has(t.key) && isDone(d, t.key)).length + pg.filter(t => isDone(d, t.key)).length;
  return { counted, doneAll };
}
export function dayCount(d = today()) {
  const floor = floorOn(d).filter(f => !chk(d, `x:f:${f.id}`)), gKeys = groupedKeysOf(d);
  const all = tasksOn(d).filter(t => !chk(d, `x:${t.key}`) && !chk(d, `ib:${t.key}`));
  const by = k => all.filter(t => tierOf(t) === k);
  const routines = by('routine'), inRt = new Set(routines.flatMap(t => t.it.items || []));
  const { counted, doneAll } = countOf(d, routines, floor.filter(f => !inRt.has(f.id)), by('today'), by('pg').filter(t => !gKeys.has(t.key)));
  return { dn: doneAll, n: counted.length };
}
function dayCard(d) {
  const rec = peekDay(d), mode = modeOf(d), hour = new Date().getHours();
  const floor = floorOn(d).filter(f => !chk(d, `x:f:${f.id}`)), built = builtOn(d), reps = active('reps'), edge = edgeFor(d);
  const all = tasksOn(d).filter(t => !chk(d, `x:${t.key}`) && !chk(d, `ib:${t.key}`)), live = liveTask(), left = leftFrom(d), sk = d === today() ? skippedOn(d) : [];
  const gKeys = groupedKeysOf(d);
  const activeGroups = groupsOf(d).map(g => resolveGroup(d, g)).filter(rg => rg.items.length);
  const by = k => all.filter(t => tierOf(t) === k);
  const rtAt = t => { const a = rec?.c?.[`l:${t.key}`] || t.at; return /^\d{1,2}:\d{2}$/.test(a || '') ? slot(+a.split(':')[0] * 60 + +a.split(':')[1]) : t.wake ? -1 : 9999; };
  const routines = by('routine').sort((a, b) => rtAt(a) - rtAt(b)), inRt = new Set(routines.flatMap(t => t.it.items || []));
  const loose = floor.filter(f => !inRt.has(f.id));
  const main = order(d, by('today')), autos = by('auto'), pg = by('pg').filter(t => !gKeys.has(t.key));

  const isSettledRt = t => isDone(d, t.key) || !!routineProgress(d, t)?.settled;
  const openRt = routines.filter(t => !isSettledRt(t)), doneRt = routines.filter(t => isSettledRt(t));
  const openFl = loose.filter(f => !floorDone(d, f)), doneFl = loose.filter(f => floorDone(d, f));
  const openMain = main.filter(t => !gKeys.has(t.key) && !isDone(d, t.key)), doneMain = main.filter(t => !gKeys.has(t.key) && isDone(d, t.key));
  const doneCount = doneRt.length + doneFl.length + doneMain.length;
  // The quick filter (Today only): All · Open · PG27 · Floor.
  const f = d === today() ? S.ui.tdFilter || 'all' : 'all', A = f === 'all';
  const sFl = A || f === 'open' || f === 'floor', sMain = A || f === 'open', sPg = A || f === 'open' || f === 'pg';
  const drop = sPg && !(f === 'pg' && pg.length) ? pgDrop(d, pg, live) : '';

  const du = moment('duty'), dutyLive = running()?.c === 'duty', pgd = pgDay(d);
  const dutySegs = pgd?.planned?.segs || pgd?.duty?.segs || [], dutyMins = paint(d).totals.duty || 0;
  const dutyRow = du && !du.archived ? `<div class="frow u-duty${dutyLive ? ' run' : ''}" data-key="u-duty"><div class="row"><span class="em">${h(du.icon || '🩺')}</span><span class="grow"><div class="t">${h(showName(du))}</div><div class="s num">${dutyLive ? `<span class="tk-live">⏱ <span data-since="${running().a}"></span> live · started ${hm(minOfDay(running().a))}</span>` : [dutyMins ? `${dur(dutyMins)} today` : '', dutySegs.length ? `shift ${dutySegs.map(([a, b]) => `${hm(a)}–${hm(b % 1440)}`).join(', ')}` : ''].filter(Boolean).join(' · ') || 'Hospital duty'}</div></span><button type="button" class="btn sm${dutyLive ? '' : ' primary'}" data-act="m-duty">${dutyLive ? 'Stop' : '▶ Start'}</button></div></div>` : '';

  const { counted, doneAll } = countOf(d, routines, loose, main, pg);
  const fs = d === today() && hour >= 12 ? focusScore(d) : null;
  const passed = main.filter(t => passedOf(d, t, live) === 'ask');
  const awake = d === today() ? awakeLeft() : null;
  // Only what has a time counts against the day; what has none is said apart, as "unscheduled".
  const hasTime = t => /^\d{1,2}:\d{2}/.test(rec?.c?.[`l:${t.key}`] || t.at || '');
  const openLeft = [...main, ...pg].filter(t => !isDone(d, t.key) && !routineProgress(d, t)?.settled && !t.wake && !passedOf(d, t, live)), restOf = t => Math.max(0, (t.est || 0) - tookOf(d, t.key));
  const need = openLeft.filter(hasTime).reduce((a, t) => a + restOf(t), 0), unsched = openLeft.filter(t => !hasTime(t)).reduce((a, t) => a + restOf(t), 0);
  const over = awake != null && need > awake + 15 ? need - awake : 0;
  const chk1 = passed.length ? `<button class="link small" data-act="bl-next" data-d="${d}">${passed.length === 1 ? `${h(passed[0].name)} passed: did you?` : `${passed.length} passed: did you?`}</button>` : '';
  const proHtml = todayPro(d).replace('>⚡ ', `>${ICON.bolt} `);
  const fit = !proHtml && awake != null && (need || unsched || chk1) ? `<p class="hint tk-fit${over ? ' bad-t' : ''}" data-key="tk-fit">${over ? `⚠️ Overplanned: ${dur(need)} left to do, ${dur(awake)} of your day left.` : need ? `${dur(need)} left planned · ${dur(awake)} of day left` : `Nothing else planned · ${dur(awake)} of day left`}${unsched ? ` · <span class="faint">+${dur(unsched)} unscheduled</span>` : ''}${chk1 ? ` · ${chk1}` : ''}</p>` : '';

  const y = addDays(d, -1), cp = d === today() && main.length < 2 && canCopy(y, d), tp = (S.lists.tpl || []).length;
  const quick = d === today() && (cp || (tp && !main.length)) ? `<div class="chips flat tk-quick" data-key="tk-quick">${cp ? `<button class="chip" data-act="tk-copy" data-f="${y}" data-d="${d}">⧉ Copy yesterday's plan</button>` : ''}${tp ? `<button class="chip" data-act="tpl-open" data-d="${d}">📋 From a template</button>` : ''}</div>` : '';
  const empty = !openRt.length && !openFl.length && !openMain.length && !activeGroups.length && !doneCount ? `<button class="row tk-empty" data-act="tk-new"><span class="em">🗒️</span><span class="grow"><div class="t">${hour < 14 ? 'What does today need?' : 'What\'s left for today?'}</div><div class="s">Add a to-do with a time, alarm, or timer.</div></span><span class="faint">${ICON.chev}</span></button>` : '';
  const bundle = !routines.length && morningLeft(d, true).length >= 2 && hour >= 4 && hour < 15 ? `<button class="row tap bundle" data-key="bundle" data-act="floor-morning"><span class="em">☀️</span><span class="grow"><div class="t">Morning routine done</div><div class="s">${h(morningLeft(d, true).map(f => f.name).join(' · '))}</div></span><span class="btn sm">Tick ${morningLeft(d, true).length}</span></button>` : '';

  const headRight = `<span class="end num">${fs ? `<button class="pill fs-pill" ${go('fscore')} aria-label="Focus score ${fs.score}">🎯 ${fs.score}</button> ` : ''}${counted.length && doneAll === counted.length ? '<b class="good-t">✓ All done</b>' : `${doneAll}/${counted.length}`}<button class="pill modepill" data-act="mode-flip" aria-label="Switch day mode">${mode === 'low' ? '🔋 Low' : '⚡ Full'}</button></span>`;

  // Compact Today: every routine is one collapsed dropdown (title, steps done, time, ▶, ⋯); the rest sits in
  // collapsible sections. Open/closed is remembered for this session (dd.js).
  const SEC = [], sec = (k, title, sub, body, def = true) => { if (!body) return ''; SEC.push([`td:${k}`, def]); return dd(`td:${k}`, `<b class="dd-n">${title}</b>`, body, { def, cls: 'dd-sec', sub }); };
  const rtHtml = sFl ? openRt.map(t => { SEC.push([`rt:${t.key}`, false]); return routineDD(d, t, live); }).join('') : '';
  const flHtml = sFl ? sec('floor', 'Floor', `${doneFl.length}/${loose.length}`, `${A || f === 'floor' ? bundle : ''}${openFl.map(x => floorRow(d, x)).join('')}`) : '';
  const gpHtml = sMain && activeGroups.length ? sec('sets', 'Focus Sets', `${activeGroups.filter(rg => rg.items.length && rg.doneCount === rg.items.length).length}/${activeGroups.length}`, activeGroups.map(rg => todayGroupCard(d, rg)).join('')) : '';
  const tdHtml = sMain ? sec('todos', 'Standalone To-dos', `${doneMain.length}/${openMain.length + doneMain.length}`, openMain.map(t => taskRow(d, t, live)).join('')) : '';
  const pgBody = f === 'pg' && pg.length ? order(d, pg).map(t => taskRow(d, t, live)).join('') : sPg ? drop : '';
  const pgHtml = sec('pg', 'PG27', pg.length ? `${pg.filter(t => isDone(d, t.key)).length}/${pg.length}` : '', pgBody);
  const moreBody = `<button class="row" data-act="edit-floor"><span class="em faint">${ICON.edit}</span><span class="link">Customize the Floor</span></button>${A && d === today() ? alarmRow() : ''}${A && hour >= 17 ? tomorrowRow(d) : ''}`;
  SEC.push(['td:more', false]);
  const moreHtml = dd('td:more', '<span class="faint">More</span>', moreBody, { cls: 'dd-sec dd-more-sec' });
  const allBtn = SEC.length > 1 ? ddAll('today', SEC) : '';

  const card = `<div class="sec" data-key="day-h"><span class="sec-l">${ICON.check}Today's Day</span>${allBtn}${headRight}</div>${fit}${proHtml}${d === today() ? topStrip(d) : ''}
  <div class="card flush td-dd" data-key="day">
    ${sMain ? `${d === today() ? runRow(d) : ''}${dutyRow}` : ''}
    ${rtHtml}${flHtml}${A ? `${empty}${quick}` : ''}${gpHtml}${tdHtml}${pgHtml}
    ${filterEmpty(d, f, { openRt, openFl, openMain, pg, drop })}
    ${A ? autoLine(d, autos) : ''}
    ${doneCount && (A || f === 'floor') ? `<button type="button" class="row day-done-tog${S.ui.dayDoneOpen ? ' on' : ''}" data-key="day-done-tog" data-act="day-done-tog" aria-expanded="${!!S.ui.dayDoneOpen}"><span class="em good-t">✓</span><span class="grow"><div class="t">Completed (${doneCount})</div></span><span class="pg-car">${ICON.chev}</span></button>
      ${S.ui.dayDoneOpen ? `<div class="day-done-list" data-key="day-done">${doneRt.map(t => routineDD(d, t, live)).join('')}${doneFl.map(x => floorRow(d, x)).join('')}${A ? doneMain.map(t => taskRow(d, t, live)).join('') : ''}</div>` : ''}` : ''}
    ${A && left.length ? `<button class="row tk-left" data-act="tk-carry"><span class="em">↪︎</span><span class="grow"><div class="t">${plural(left.length, 'task')} left from ${left[0].d === addDays(d, -1) ? 'yesterday' : fmtDay(left[0].d)}</div><div class="s">${h(left.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="btn sm">Move here</span></button>` : ''}
    ${A && sk.length ? `<button class="row tk-sk" data-key="tk-sk" data-act="tm-skipped"><span class="em faint">⏭</span><span class="grow"><div class="s">${plural(sk.length, 'thing')} skipped today: ${h(sk.slice(0, 3).map(t => t.name).join(' · '))}</div></span><span class="link small">Bring back</span></button>` : ''}
    <button class="row" data-act="tk-new"><span class="em faint">＋</span><span class="link">Add a to-do</span></button>
    ${moreHtml}
  </div>
  ${built.length ? `<div class="card built" data-key="built"><div class="hstack"><button class="grow sec-l sm" ${go('floor')}><b>Built habits</b><span class="faint">${ICON.chev}</span></button>${built.some(f => !floorDone(d, f)) ? '<button class="btn sm" data-act="built-all">All done</button>' : '<span class="pill good">✓ Today</span>'}</div>
    <div class="chips flat" style="margin-top:10px">${built.map(x => `<button class="chip${floorDone(d, x) ? ' on' : ''}" data-act="floor" data-id="${h(x.id)}">${h(x.icon || '•')} ${h(x.name)}</button>`).join('')}</div></div>` : ''}
  ${mode === 'full' ? group('', [row({ id: 'reps', icon: '🎸', title: 'Personality reps', sub: `${reps.filter(r => chk(d, `reps:${r.id}`)).length} of ${reps.length} today`, value: `${Math.round(repsPct(d) * 100)}%` }),
    edge ? `<div class="row lrow" data-key="edge"><span class="em">💡</span><span class="grow"><div class="t">${h(edge.name)}</div><div class="s"><button class="link small" data-act="edge-next">Another</button></div></span><button class="chip${chk(d, 'edge') ? ' on' : ''}" data-act="edge-done">${chk(d, 'edge') ? '✓ Done' : 'Done'}</button></div>` : ''], 'full') : ''}`;
  // Swipe a row right to tick it, left to move it (Today only; the duty row has no tick).
  return d === today() ? card.replace(/<div class="frow(?! u-duty| rt-st)/g, '<div data-swipe-row class="frow') : card;
}
// A filter that shows nothing says so.
function filterEmpty(d, f, o) {
  if (f === 'all') return '';
  const n = f === 'open' ? o.openRt.length + o.openFl.length + o.openMain.length + o.pg.filter(t => !isDone(d, t.key)).length : f === 'floor' ? o.openRt.length + o.openFl.length : f === 'pg' ? o.pg.length + (o.drop ? 1 : 0) : 1;
  return n ? '' : `<div class="row td-fe" data-key="td-fe"><span class="em good-t">${ICON.check}</span><span class="grow"><div class="s">${f === 'floor' ? 'The Floor is all done today.' : f === 'pg' ? 'Nothing from PG27 today.' : 'Nothing open. Everything is done.'}</div></span></div>`;
}
const FILTERS = [['all', 'All'], ['open', 'Open'], ['pg', 'PG27'], ['floor', 'Floor']];
const filterChips = () => { const f = S.ui.tdFilter || 'all'; return `<div class="td-flt" role="tablist" data-key="td-flt">${FILTERS.map(([k, l]) => `<button class="td-fc${f === k ? ' on' : ''}" role="tab" aria-selected="${f === k}" data-act="td-filter" data-f="${k}">${l}</button>`).join('')}</div>`; };
ACT['td-filter'] = el => { S.ui.tdFilter = el.dataset.f === 'all' ? '' : el.dataset.f; haptic(); app.render(); };

// The bento HUD under the hero: the day's energy against what's planned, and NEET PG this week.
function bento(d) {
  const E = energyBudget(d), over = E.loadMins > E.capMins + 10, w = Math.round(Math.min(100, E.capMins ? E.loadMins / E.capMins * 100 : 0));
  const W = studyWeek(d), max = Math.max(60, ...W.days.map(x => x.m || 0)), gap = W.done - W.pace;
  const pace = W.done >= W.goal ? ['good', 'Target hit'] : [gap <= -30 ? 'warn' : gap >= 30 ? 'good' : '', todayPaceLabel(W)];
  return `<div class="bento" data-key="bento">
    <button class="bt bt-en${E.pct < 75 ? ' low' : ''}${over ? ' over' : ''}" data-act="go" data-v="flow" aria-label="Energy ${E.pct}%, ${h(E.label)}. Open Flow">
      <span class="bt-k">${ICON.bolt}Energy</span><b class="bt-n num"><span data-odo="bt-en">${E.pct}</span><small>%</small></b><span class="bt-s">${h(E.label)}</span>
      <i class="bt-bar"><i style="width:${w}%"></i></i><span class="bt-f num">${dur(E.loadMins)} of ${dur(E.capMins)} realistic</span></button>
    <button class="bt bt-pg" ${go('study')} aria-label="NEET PG: ${h(pace[1])} today, ${dur(W.done)} of ${h(weekTargetLabel(W))}">
      <span class="bt-k">${ICON.target}NEET PG · week</span><b class="bt-n num" data-odo="bt-pg" data-odo-fmt="dur">${dur(W.done)}</b><span class="bt-s ${pace[0]}-t">${pace[1]}</span><span class="bt-f num">of ${h(weekTargetLabel(W))}</span>
      <span class="bt-ch">${W.days.map(x => `<i class="${x.d === d ? 'on' : ''}${x.m == null ? ' fut' : ''}" style="height:${x.m ? Math.max(8, Math.round(x.m / max * 100)) : 6}%"></i>`).join('')}</span></button>
  </div>`;
}

export function render() {
  setVibe();
  const d = today(), rec = peekDay(d), T = tier(), mood = rec?.mood, hour = new Date().getHours(), coach = mood ? COACH[mood] : null;
  const yd = addDays(d, -1);
  return `${topBar('Today', `${fmtDay(d)} · Lv ${T.level} ${T.name}`, `<button class="iconbtn" data-act="cmdk-open" aria-label="Spotlight search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg></button>`)}
  ${greet(d)}
  ${ritualPill(d)}
  ${d === today() && nowMinNow() >= 720 ? bedAskHtml(d) : ''}
  <div class="td-cockpit" data-key="td-cockpit">
    <div class="td-bento-wrap" data-key="td-bento">${bento(d)}</div>
    <div class="td-main" data-key="td-main">${setupCard()}
      ${rulesCard()}
      ${nowCard()}
      ${ckCard()}
      ${calStrip(d)}
      ${filterChips()}
      ${dayCard(d)}</div>
    <div class="td-intel-wrap" data-key="td-iw">
      ${!coach || pickMood ? `<div class="card" data-key="mood"><h2>How's the battery?</h2>
        <div class="mood">${MOODS.map(([v, e]) => `<button data-act="mood" data-v="${v}" aria-pressed="${mood === v}" aria-label="Mood ${v}">${e}</button>`).join('')}</div></div>` : ''}
      ${group('', [
        row({ id: 'day', p: { d: yd }, key: 'tyday', icon: '↩️', title: 'Yesterday', sub: tracked(yd) ? daySummary(yd) : 'App not opened', value: tracked(yd) ? `${Math.round(dayPct(yd) * 100)}%` : '' }),
        row({ id: 'journal', key: 'tjournal', icon: '📖', title: 'Journal', sub: written(d) ? 'Tonight\'s page is written' : hour >= 18 ? 'Tonight\'s page is waiting' : !written(yd) && tracked(yd) ? 'Yesterday\'s page is empty' : 'A page a night, started by your numbers', value: (n => n ? `${ii('flame')} ${n}` : '')(jStreak(d)) }),
        row({ id: 'insights', key: 'tins', icon: '📊', title: 'Insights & Week', sub: 'Score ring, 90-day grid, trends & patterns' }),
      ], 'tyd')}
    </div>
  </div>`;
}
let pickMood = false;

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
  stampDay(d); haptic(2); playSfx('done'); commit();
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
  if (!was && floorPct(d) >= 1 && d === today()) setTimeout(() => { haptic(2); playSfx('done'); confetti(); toast('The Floor is won. That\'s a 100% day.'); }, 250);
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

// ── Merged from views/briefcard.js (9.80) ──
// Your brief on Today: the three things your own data says most clearly right now.

export function briefCard(mood) {
  const L = brief(); if (!L.length) return '';
  return `<div class="card brief" data-key="brief"><div class="br-h"><b>Your brief</b><span class="faint small">from your own days</span>${mood ? `<button class="br-m" data-act="mood-again" aria-label="Change battery">${MOODS[mood - 1][1]}</button>` : ''}</div>
    ${L.map((x, i) => `<div class="br-r" data-key="br-${i}"><span class="em">${x.i}</span><p class="small">${x.t}</p>${x.act ? `<button class="btn sm" data-act="${x.act.a}" data-id="${h(x.act.id)}">${h(x.act.l)}</button>` : x.go ? `<button class="iconbtn sm br-go" ${go(x.go, x.p)} aria-label="More">›</button>` : ''}</div>`).join('')}</div>`;
}

// ── Merged from views/calview.js (9.80) ──
// Calendar & Reminders: the slim line on Today (what's on your calendar next) and its Settings sheet.

// Today: the rest of today's calendar in one line (tap for Flow). Nothing when there's nothing.
export function calStrip(d = today()) {
  if (!S.settings.calRead || d !== today()) return '';
  const M = nowMin(), L = calEvents(d).filter(e => e.all || e.at + e.len > M).slice(0, 3);
  if (!L.length) return '';
  const one = e => `${calKind(e) === 'duty' ? '🩺' : calKind(e) === 'exam' ? '📝' : ''}<b>${h(e.t)}</b> <span class="faint num">${e.all ? 'all day' : e.at <= M ? `now · till ${hm((e.at + e.len) % 1440)}` : hm(e.at)}</span>`;
  return `<button class="card tap cal-s" data-key="cal-s" ${go('flow')}><span class="em">📅</span><span class="grow small">${L.map(one).join(' · ')}</span></button>`;
}

const word = s => ({ ok: 'Allowed', ask: 'Not asked yet', denied: 'Not allowed: turn it on in iPhone Settings → Privacy & Security', write: 'Add-only access: allow Full Access in iPhone Settings → Privacy & Security' }[s] || 'Opens in the DoctorMe app');
export function calView() {
  const st = calState(), on = k => S.settings[k] ? 'checked' : '';
  const tog = (k, t, s) => `<label class="toggle"><input type="checkbox" data-ch="cal-set" data-k="${k}" ${on(k)}><span><b>${t}</b><br><small class="faint">${s}</small></span></label>`;
  const n = S.settings.calWrite ? calBlocks().length : 0;
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Calendar & Reminders</h3><span></span></div>
    <div class="lbl">Calendar · ${h(word(st.cal))}</div>
    <div class="card">${tog('calRead', 'Show my calendar in DayPulse', 'Duty rosters, exams and classes appear in Flow and on Today; the coach knows about them.')}
      ${tog('calWrite', 'Put my plan on the calendar', `Today's and tomorrow's timed to-dos and PG27 study blocks go on a "DayPulse" calendar${n ? ` (${n} now)` : ''}, so the Calendar app and your Watch show them.`)}</div>
    <div class="lbl">Reminders · ${h(word(st.rem))}</div>
    <div class="card">${tog('remSync', 'Sync to-dos with Reminders', 'Today\'s to-dos sit in a "DayPulse" list. Tick either one and the other ticks; a reminder added there (Siri, your Watch, a Mac) lands on today.')}</div>
    <p class="hint">Works with a free Apple ID. Nothing private goes out: the private habit and anything named like it stay in the app.${calAt() ? ` Last synced ${hm(minOfDay(calAt()))}.` : ''}</p>
    ${S.settings.calRead || S.settings.calWrite || S.settings.remSync ? '<button class="btn sm" data-act="cal-now">Sync now</button>' : ''}`;
}
CHANGE['cal-set'] = el => { S.settings[el.dataset.k] = el.checked; touch('settings'); haptic(); commit(); if (el.checked) calSync({ ask: true }); };
ACT['cal-now'] = () => { haptic(); calSync({ ask: true }); };
ACT['s-cal'] = () => openSheet(calView);

// ── Merged from views/ckcard.js (9.80) ──
// The hourly check-in on Today: one past hour at a time, oldest first, answered in one tap.

export function ckCard() {
  if (S.settings.checkin === false) return '';
  const L = openHours(); if (!L.length) return '';
  const o = L[0], { ms: ms0, dk, allMs = ms0, allDk = dk } = choices(o), ms = allMs.slice(0, 5), b = `data-h="${o.h}"`;
  const chip = (k, id, lab) => `<button class="chip" data-act="ck-pick" ${b} data-k="${k}" data-id="${h(id)}">${lab}</button>`;
  const optMs = allMs.map(m => `<option value="m:${h(m.id)}">${h(m.icon || '⏱')} ${h(showName(m))}</option>`).join('');
  const optDk = allDk.length ? `<optgroup label="Saved activities">${allDk.map(x => `<option value="d:${h(x.id)}">⏳ ${h(x.name)}</option>`).join('')}</optgroup>` : '';
  return `<div class="card ck" data-key="ck" style="padding:12px 14px">
    <div class="ck-h"><b>What were you doing, ${hm(o.h)}–${hm(o.h + 60)}?</b>${L.length > 1 ? `<span class="faint small num">1 of ${L.length}</span>` : ''}</div>
    <p class="hint" style="margin:2px 0 6px">${dur(o.m)} not on a timer${o.gaps.length === 1 ? ` (${hm(o.gaps[0][0])}–${hm(o.gaps[0][1])})` : ''}</p>
    <div class="chips flat">${ms.map(m => chip('m', m.id, `${h(m.icon || '⏱')} ${h(showName(m))}`)).join('')}${dk.map(x => chip('d', x.id, `⏳ ${h(x.name)}`)).join('')}${chip('idle', '', '⏳ Just idle')}</div>
    <select class="in sm ck-sel" data-ch="ck-drop" ${b} aria-label="Pick any timer or activity">
      <option value="">Link to any timer or activity…</option>
      <optgroup label="Timers & moments">${optMs}</optgroup>
      ${optDk}
      <optgroup label="Other"><option value="idle:">⏳ Just idle</option></optgroup>
    </select>
    <div class="ck-in"><input class="in sm" data-in="ck-txt" placeholder="Something else…" autocomplete="off" enterkeyhint="done"><button class="btn sm primary" data-act="ck-save" ${b}>Save</button><button class="link small" data-act="ck-skip" ${b}>Skip</button>${L.length > 2 ? `<button class="link small" data-act="ck-skip-all">Skip all ${L.length}</button>` : ''}</div>
  </div>`;
}
const done = msg => { if (!msg) return; haptic(); commit(); toast(msg); };
ACT['ck-pick'] = el => done(answer(+el.dataset.h, { k: el.dataset.k, id: el.dataset.id || null }));
CHANGE['ck-drop'] = el => {
  if (!el.value) return;
  const i = el.value.indexOf(':'), k = i >= 0 ? el.value.slice(0, i) : el.value, id = i >= 0 ? el.value.slice(i + 1) || null : null;
  el.value = '';
  done(answer(+el.dataset.h, { k, id }));
};
ACT['ck-save'] = async el => {
  const inp = document.querySelector('[data-in="ck-txt"]'), v = inp?.value || '', a = matchAnswer(v), hr = +el.dataset.h;
  if (!a) { toast('Type what you were doing, or tap one above'); return; }
  // Saved: the box empties (it keeps its text while focused otherwise) and the keyboard goes.
  const clear = () => { if (inp) { inp.value = ''; inp.blur(); } };
  // Several things in your own words ("lecture till 2:20, then a nap"): the on-device model splits
  // them, each takes its own part of the hour. Without the model, the whole hour goes to the words.
  if (a.k === 'new' && SPLIT.test(v) && aiState().ok) {
    const was = el.textContent; el.disabled = true; el.textContent = '…';
    // After the wait, still one undoable change with its own Undo.
    const run = fn => (later.wrap ? later.wrap('Check-in', fn) : fn());
    let msg = null;
    try {
      const r = await parseCheckin(v, hm(hr), hm(hr + 60));
      const one = r.ok && r.list.length === 1 ? matchAnswer(r.list[0].what) : null;
      if (r.ok && r.list.length > 1) run(() => { msg = answerSplit(hr, r.list); done(msg); });
      else if (one && one.k !== 'new') run(() => { msg = answer(hr, one); done(msg); });
      if (!msg) run(() => done(answer(hr, a)));
      clear(); return;
    } catch (e) { console.warn(e); run(() => done(answer(hr, a))); clear(); return; } finally { el.disabled = false; el.textContent = was; }
  }
  clear(); done(answer(hr, a));
};
const SPLIT = /\b(then|and|till|until|after|before|from)\b|,|\d/i;
ACT['ck-skip'] = el => { skipHour(+el.dataset.h); haptic(); commit(); };
// A backlog of hours: clear them all without saying anything (nothing is logged, nothing counts as idle).
ACT['ck-skip-all'] = () => { const L = openHours(); for (const o of L) skipHour(o.h); haptic(); commit(); toast(`Skipped ${L.length} hours · nothing logged`); };
