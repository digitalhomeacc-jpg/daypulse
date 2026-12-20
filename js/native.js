// The iPhone app (DoctorMe). When DayPulse runs inside it (not in Safari), this hands the Home Screen
// and Lock Screen widgets, the Lock Screen timer and the reminders what they show, and takes in what
// was tapped on a widget while the app was closed: each tap is applied at the time it was made,
// exactly like a Shortcut tap (applyQuick), once. In Safari none of this runs.
import { evVersion, hooks, dayHooks, iso, parseD, dayOf, addEvent, startMoment, stopMoment, dur, S, floorOn, floorDone, lastLog, pricesOf, onSave, today, running, moment, active, showName, countOn, water, changeSrc, save, day, peekDay, stampDay, dayStart, minOfDay, hm, allowOf, addDays, meals, eventsOn, protein, kcal, habit, spentOn, nowMin, slot, minIn } from './core.js';
import { serverExtras, shutdownMin, shutdownEv, shutdownStats, tonight, studyWeek, slipHabits, riskWindow, urgeGuess } from './coach.js';
// Counted habits a widget may name: never the private one or a quiet one.
const urgeHabits = () => slipHabits().filter(hb => !hb.vault && !hb.quiet);
// Urges beaten for one habit on a day ('nrt' = gum instead), and the last one.
const urgesOf = id => d => eventsOn(d, 'urge_resisted').filter(e => id === 'nrt' ? e.sw === 'nrt' : e.on === id && e.sw !== 'nrt');
const lastUrge = id => S.events.filter(e => e.k === 'urge_resisted' && (id === 'nrt' ? e.sw === 'nrt' : e.on === id && e.sw !== 'nrt')).reduce((a, e) => Math.max(a, e.at), 0);
import { score } from './analysis.js';
import { doctorWeek, widgetTasks, tookOf, usualOf, tasksOn, doneAt, dayParts } from './tasks.js';
import { bedInfo, sleepOfDay, mergedFree } from './timeline.js';
import { dayPlan, allTasks, startOf } from './pva.js';
import { dutyPlanned, dutyAttend, pgLinked, sleepHours } from './pg27.js';
import { topMoves, widgetMoves } from './views/now.js';
import { pace } from './views/quit.js';
import { applyQuick, applyHealthPayload } from './quick.js';
import { alarmsAhead, orderDue, taskBy, liveTask, taskIcon, timerOf, isDone, isRoutine, startTask, chunkTask } from './tasks.js';
import { toast, haptic, closeSheet } from './ui.js';
import { pgDay, pgFlow, pgToday } from './pg27.js';
import { playSnap, playing, widgetRoutines, widgetPlay, startRoutine, startRun, stopRoutine, routineOwns } from './player.js';
import { shieldSnap } from './views/flows.js';
import { gymOn, setsOn, volOn, sessions7, addSet, exOf, nextSet, targetSet, nextPlan, planOf, startPlan, proteinPlan, macro, kcalGoal } from './body.js';
import { startRest, resting, restFor, upNext } from './rest.js';
import { ACT } from './act.js';
import { calSync, calSoon, calOnChange } from './cal.js';
import { follow } from './music.js';
import { paint } from './ledger.js';
import { wakeHooks, ideal, wakeTimes, wakeFor, morningRoutine, makeMorning, dayPhases, dutyOf, lightsOutFor } from './ideal.js';
import { rise } from './audio.js';
import { checkAlarms, answerFrom } from './checkin.js';
import { workoutStart, workoutEnd, motionIn } from './sensed.js';
import { facts, weekFacts, isPriv, aiwSnap, aiwLine } from './ai.js';
import { widgetLines } from './brief.js';
import { restOfDay } from './dayplan.js';
import { stepsSrc, addTask, setDone } from './tasks.js';
import { planList, allEx } from './body.js';

const H = window.webkit?.messageHandlers?.dm;
export const inApp = !!H;
const post = (t, d) => { try { H.postMessage({ t, d }); } catch { /* the app went away */ } };

// What the widgets show. Names as on the Lock Screen (stealth names), never the private habit.
// The model's facts are a few kB of work: made again only when something was saved, the day turned,
// or 10 minutes passed (they name the time now and the free windows left), not on every push.
let aiSaves = 0; onSave(() => { aiSaves++; });
const aiMemo = new Map();
function memoAI(name, t, make) {
  const key = `${t}|${evVersion()}|${aiSaves}|${Math.floor(Date.now() / 6e5)}`, m = aiMemo.get(name);
  if (m && m.key === key) return m.v;
  const v = make(); aiMemo.set(name, { key, v }); return v;
}
export function nativeSnap() {
  const st = S.settings.stealth; S.settings.stealth = true;
  try {
    const t = today(), w = serverExtras(topMoves(4)).widget, r = running(), rm = r && moment(r.c);
    const run = w.task ? { i: w.task.i, n: w.task.n, a: w.task.a, e: w.task.e, task: 1, k: w.task.k, c: rm?.color || '#4cc9c0' }
      : w.run ? { i: w.run.i, n: w.run.n, a: r?.a || w.run.since, e: null, task: 0, c: w.run.c } : null;
    // Which timer runs (study, sleep…), so a tap from a widget or Siri can start the study playlist
    // or the night's noise even before this page wakes up. Never a private one.
    if (run && rm && !rm.vault) run.mid = rm.id;
    const btn = [];
    // The last 7 days of a counter, oldest first (One habit's medium widget draws them as bars).
    const h7 = k => Array.from({ length: 7 }, (_, i) => { const d = addDays(t, i - 6); return k === 'water' ? water(d) : countOn(d, k); });
    // Timers you start and stop are your to-dos' timers: each tile names the to-do it runs now (the
    // Routine tile is "Morning routine" in the morning), with what's due first. Never Screen or a private one.
    const nowM = nowMin(), P = playing(), tl = active('moments').filter(m => !m.vault && m.id !== 'screen' && !m.noTimer).map((m, i) => {
      const on = r?.c === m.id, ct = on ? null : chunkTask(m.id, t), rt = on && r.task ? taskBy(t, r.task) : null, pl = on && P && (!r.task || r.task.startsWith('f:') || P.src === r.task || (P.steps || []).some(x => x.f && `f:${x.f}` === r.task));
      const n = pl ? P.name : rt && rt.key.startsWith('f:') ? showName(m) : rt ? rt.name : ct ? ct.t.name : showName(m);
      const i0 = pl ? P.icon : rt && !rt.key.startsWith('f:') ? taskIcon(rt) : ct ? taskIcon(ct.t) : m.icon;
      const sh = m.id === 'duty' ? dutyPlanned(t) : null, inShift = sh?.segs?.some(([x, y]) => nowM >= x - 30 && nowM < y);
      const o = on ? -1 : inShift ? 0 : ct ? ct.s : sh ? 5 : 10 + i + (m.kind === 'good' ? 0 : 20);
      // td: the seconds this timer already ran today (finished stretches), for the stopped tile's "today".
      const td = Math.round(S.blocks.filter(b => b.c === m.id && b.b != null && dayOf(b.a) === t).reduce((x, b) => x + Math.max(0, b.b - b.a), 0) / 1000);
      return { o, b: { k: `toggle:${m.id}`, ty: 't', n, i: i0 || m.icon || '⏱', c: m.color || '#64748b', on: on ? 1 : 0, a: on ? r.a : 0, td,
        // Duty: when the shift ends, so the tile and the Lock Screen count down to it from the first tap.
        ...(m.id === 'duty' ? { end: shiftEnd(t, Date.now()) || 0 } : {}) } };
    });
    for (const x of tl.sort((a, b) => a.o - b.o)) btn.push(x.b);
    // Counters: each tap is one (or one glass of water).
    for (const hb of active('habits').filter(hb => !hb.vault && !hb.quiet))
      btn.push({ k: hb.id, ty: 'c', n: showName(hb), i: hb.icon || '•', c: hb.color || '#64748b', cnt: countOn(t, hb.id), cap: +hb.cap || 0, u: hb.unit === 'min' ? 'min' : '', step: hb.unit === 'min' ? +hb.step || 15 : 1, la: lastLog(hb.id)?.at || 0, pr: hb.unit === 'min' ? [] : pricesOf(hb), h7: h7(hb.id) });
    btn.push({ k: 'water', ty: 'c', n: 'Water', i: '💧', c: '#38bdf8', cnt: water(t), cap: 0, u: 'ml', step: +S.settings.glass || 250, goal: +S.settings.waterGoal || 0, la: lastLog('water')?.at || 0, h7: h7('water') });
    // Urge beaten, one per habit, so every win says what it was for (and gum, when it's a swap of yours).
    for (const hb of urgeHabits()) {
      const k = `urge_resisted:${hb.id}`, ev = urgesOf(hb.id);
      btn.push({ k, ty: 'c', n: `Urge · ${showName(hb)}`, l: `Urge beaten · ${showName(hb)}`, i: '🛡️', hi: hb.icon || '•', on_: hb.id, c: '#22c55e', cnt: ev(t).length, cap: 0, u: '', step: 1, la: lastUrge(hb.id), h7: Array.from({ length: 7 }, (_, i) => ev(addDays(t, i - 6)).length) });
    }
    const gm = (S.lists.swaps || []).find(x => x.id === 'nrt' && !x.archived), gh = gm && habit(gm.on || 'cigs');
    if (gm && gh && !gh.vault) { const ev = urgesOf('nrt'); btn.push({ k: 'urge_resisted:nrt', ty: 'c', n: 'Gum instead', l: `Gum instead of ${showName(gh)}`, i: '🟩', on_: gh.id, c: '#16a34a', cnt: ev(t).length, cap: 0, u: '', step: 1, la: lastUrge('nrt'), h7: Array.from({ length: 7 }, (_, i) => ev(addDays(t, i - 6)).length) }); }
    // Tonight's shutdown for the Lock Screen widget: the time (minutes after midnight), done, nights on time.
    const T = shutdownMin(), ss = T != null ? shutdownStats(7) : null;
    const fl = (w.floor || []).map(f => ({ k: `floor:${f.id}`, i: f.i, n: f.n, ok: (w.floorDone || []).includes(f.id) ? 1 : 0 }));
    return {
      v: 1, at: Date.now(), d: t, de: dayEnds(t), run, todo: (w.todo || []).map(x => ({ k: x.k, i: x.i, n: x.n, at: x.at, e: x.e, ok: x.ok })),
      // For the widget menu: your foods (one tap logs the meal) and whether gum is on your swap list.
      food: (S.lists.foods || []).filter(f => !f.archived).slice(0, 6).map(f => ({ k: `meal:${f.id}`, n: f.name, p: +f.p || 0, kc: +f.kcal || 0 })),
      gum: (S.lists.swaps || []).some(x => x.id === 'nrt' && !x.archived) ? 1 : 0,
      btn, floor: fl, shut: { t: T, done: shutdownEv(tonight()) ? 1 : 0, ok: ss?.ok || 0, n: ss?.nights || 0 }, study: w.study || 0, sleep: w.sleep, next: w.next || '', lvl: w.lvl || '',
      // Reminders for the app to put on this phone (it replaces its own, so nothing is set twice).
      alarms: [...alarmsAhead().slice(0, 40).map(a => ({ id: a.id, ms: a.ms, title: a.name, body: a.label,
        // Each reminder's button: start the to-do, or mark the food ordered.
        act: a.id.includes('|dp|o:') ? { l: 'Ordered', k: 'ordered', n: a.key } : a.id.includes('|dp|grp:') ? { l: 'Play set', k: 'grp_play', n: a.key.slice(4), fg: 1 } : { l: 'Start', k: 'task', n: a.key, fg: 1 } })), ...allowAlarm(r, rm), ...checkAlarms(), ...shieldAlarms()],
      live: liveList(t, r, rm, w),
      ...glance(t),
      health: healthList(t),
    };
  } finally { S.settings.stealth = st; }
}

// For the Day score, Doctor mode, Study week, Food, Duty and Battery widgets. Only totals and the six
// Doctor mode pillars (duty, gym, fuel, sleep, study, clean): nothing names a habit.
function glance(t) {
  const out = {}, safe = (k, f) => { try { out[k] = f(); } catch { /* left out: the widget shows a dash */ } };
  safe('score', () => score(t)?.v ?? null);
  safe('dw', () => { const W = doctorWeek(t); return W ? { s: W.score, p: W.p.map(x => ({ k: x.k, i: x.i, n: x.n, v: x.v, got: x.got, goal: x.goal })) } : null; });
  safe('sw', () => { const W = studyWeek(t); return { g: W.goal, done: W.done, pace: Math.round(W.pace), m: W.days.map(x => x.m) }; });
  // The Fuel widget: protein and calories against goal, water, meals so far and what would close the gap.
  safe('fuel', () => { const pp = proteinPlan(t), ml = meals(t), toNx = it => ({ k: `meal:${it.f.id}`, n: it.f.name, p: +it.f.p || 0, kc: +it.f.kcal || 0, w: it.when || '' });
    return { p: Math.round(protein(t)), pg: +S.settings.proteinGoal || 140, k: Math.round(kcal(t)), kg: kcalGoal() || 0, w: water(t), wg: +S.settings.waterGoal || 0, gl: +S.settings.glass || 250,
      n: ml.length, la: ml.length ? Math.max(...ml.map(e => e.at)) : 0, nx: pp?.items?.[0] ? toNx(pp.items[0]) : null, nxs: (pp?.items?.slice(1) || []).map(toNx) }; });
  safe('mood', () => peekDay(t)?.mood ?? null);
  // The Day widget's bat emblem: the same completion as Today's hero (counts only).
  safe('bat', () => dayParts(t).pct);
  // Five short lines for Next move, Now, Day, PG27 and the Dynamic Island: the on-device model's
  // (every 60–90 minutes, or when the day changes phase), else worked out here.
  safe('aiw', () => {
    const r = running(), rm = r && moment(r.c), lt = liveTask(), tk = lt ? taskBy(lt.d, lt.key) : null;
    const run = rm && !rm.vault ? { n: tk && !tk.key.startsWith('f:') ? tk.name : showName(rm) } : null;
    return aiwSnap(widgetLines({ move: widgetMoves(1)[0] || null, run, score: out.score ?? null }));
  });
  // The wake alarm's next times (the ideal day), for the phone to ring; empty = its own fixed time.
  safe('wk', () => wakeTimes(4).map(x => ({ ms: x.ms, l: hm(x.m), t: x.label || 'Wake up' })));
  safe('wkI', () => ideal() ? 1 : 0);
  // The Battery widget: today's 1–5 and the last 7 days, oldest first (0 = not said).
  safe('m7', () => Array.from({ length: 7 }, (_, i) => +peekDay(addDays(t, i - 6))?.mood || 0));
  // The Gym widget: today's session exercise by exercise (what the next set is, sets done of the
  // plan, when the last set was for the rest countdown), or the next plan in the rotation.
  // No plan of your own: 3 working sets an exercise.
  safe('gym', () => {
    const G = gymOn(t), r = running(), NP = nextPlan(t), gp = planOf(peekDay(t)?.gymT || '');
    const ex = G.map(e => {
      const E = exOf(e.x) || { n: e.x, lo: 8, hi: 12 }, N = e.t ? targetSet(e.x, e.t, t) : nextSet(e.x, t), st = e.s || [], z = st[st.length - 1], kg = z ? +z[0] : N.kg;
      return { x: e.x, n: E.n, s: st.length, of: +e.t?.sets || 3, kg: kg ?? null, r: z ? +z[1] : N.reps, la: z?.[2] || 0, rest: restFor(e.x), bw: E.bw && !kg ? 1 : 0, up: !z && N.up ? 1 : 0 };
    });
    const cur = ex.findIndex(x => x.s < x.of);
    return { on: r?.c === 'gym' ? r.a : 0, has: moment('gym') ? 1 : 0, n: gp ? gp[1] : G.length ? 'Today' : null, ex: ex.slice(0, 8), cur,
      np: G.length ? null : { k: NP[0], n: NP[1], x: NP[2].map(x => exOf(x)?.n).filter(Boolean).slice(0, 4) }, sets: setsOn(t), vol: volOn(t), n7: sessions7(t) };
  });
  safe('duty', () => ({ pl: dutyPlanned(t) ? 1 : 0, s: dutyAttend(t)?.s || '' }));
  // The Today and Now widgets: to-dos and the Floor in one list, each with what you planned (e), what
  // it usually takes you (u) and what it has taken today (tk); the one running (lt), and today's plan
  // against what happened (pv) with your usual overrun over 4 weeks (r: took / planned).
  safe('day', () => {
    const lt = liveTask(), live = lt && lt.d === t && !lt.m?.vault ? lt : null;
    const row = (k, i, n, at, e, ok, f) => { const tk = tookOf(t, k), u = usualOf(k, t); return { k, i, n, at: at ?? null, e: e || null, u: u && u !== e ? u : null, tk: tk || 0, ok: ok ? 1 : 0, f: f ? 1 : 0, run: live?.key === k ? 1 : 0 }; };
    // Ones with no time (or a missed one) get the time the coach's plan fits them in (pa, "~7:30p").
    let fit = {}; try { for (const x of restOfDay(t)?.rows || []) if (x.move) fit[x.key] = x.at % 1440; } catch { fit = {}; }
    const todo = widgetTasks(t).map(x => ({ ...row(x.k, x.i, x.n, x.at, x.e, x.ok, 0), ...(x.ms ? { ms: 1 } : {}), ...(fit[x.k] != null && !x.ok ? { pa: fit[x.k] } : {}) }));
    // To-dos and PG27's list only: the Floor has its own card (and its count on the Now strip).
    const all = todo;
    // Open ones by when they happen (their time, or where the plan fits them), missed ones after.
    const eff = x => x.at != null ? (x.at < 240 ? x.at + 1440 : x.at) : x.pa != null ? (x.pa < 240 ? x.pa + 1440 : x.pa) : 9999;
    const open = all.filter(x => !x.run && !x.ok).sort((a, b) => (a.ms || 0) - (b.ms || 0) || eff(a) - eff(b));
    return [...all.filter(x => x.run), ...open, ...all.filter(x => !x.run && x.ok)].slice(0, 14);
  });
  safe('lt', () => {
    const lt = liveTask(); if (!lt || lt.d !== t || lt.m?.vault) return null;
    const x = (out.day || []).find(y => y.k === lt.key); if (!x) return null;
    return { k: lt.key, i: x.i, n: x.n, a: lt.a, e: x.e || x.u || null, b: Math.max(0, x.tk - Math.round((Date.now() - lt.a) / 6e4)) };
  });
  // The Habit widget: each counted habit (never the private one) with what decides the next hour.
  safe('hab', () => urgeHabits().map(hb => {
    const p = pace(hb), w = riskWindow([hb.id]), ev = urgesOf(hb.id);
    return { id: hb.id, i: hb.icon || '•', n: showName(hb), c: hb.color || '#64748b', cnt: countOn(t, hb.id), cap: +hb.cap || 0, la: lastLog(hb.id)?.at || 0,
      nx: p?.early ? p.next : null, left: p ? p.left : null, ro: p?.runOut || null, w: w.from != null ? { f: w.from, t: w.to, n: w.n, of: w.total } : null,
      sp: Math.round(spentOn(t, hb.id)), ub: ev(t).length, gb: urgesOf('nrt')(t).filter(e => (e.on || 'cigs') === hb.id).length, gum: (S.lists.swaps || []).some(x => x.id === 'nrt' && !x.archived && (x.on || 'cigs') === hb.id) ? 1 : 0,
      h7: Array.from({ length: 7 }, (_, i) => countOn(addDays(t, i - 6), hb.id)), pr: pricesOf(hb).slice(0, 3) };
  }));
  // The Next move widget: the top of the Now list, each with a one-tap action where there is one.
  safe('mv', () => widgetMoves(3));
  // Which habit a bare "Urge beaten" is for right now (the Lock Screen widget's default).
  safe('ug', () => urgeGuess()?.id || null);
  // The Routine widget: today's routines, step by step, and the one playing.
  safe('rt', () => widgetRoutines(t));
  safe('pl', () => widgetPlay());
  // The Now widget through the day: the ideal day's phases from last night to tomorrow night (each
  // with its times in ms and one or two taps), what kind of day it is, and the Today strip.
  safe('idl', () => idealNow(t, out));
  // The Timeline widget: everything today that has a time, in order (to-dos, routines, PG27
  // lectures and blocks, the duty shift), with its length and whether it's done.
  // A PG27 row's play button starts a PG27 focus of the matching kind (anki, qbank, pyq, notes, other).
  const pgFocusKind = p => p?.kind === 'mis' ? 'qbank' : p?.kind === 'rev' ? 'notes' : p?.kind === 'blk' ? ({ Anki: 'anki', 'Q-bank': 'qbank', PYQs: 'pyq', Notes: 'notes' }[p.t] || 'other') : 'other';
  // Open study that doesn't fit before you sleep is counted here, not squeezed in past your sleep time.
  const UNP = { m: 0, n: 0 };
  safe('tl', () => {
    const r = peekDay(t), lt = liveTask(), rows = [];
    const mm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
    for (const x of tasksOn(t)) {
      if (r?.c?.[`ib:${x.key}`]) continue;
      const at = r?.c?.[`l:${x.key}`] || x.at; if (!at || x.kind === 'rep' || timerOf(x.it)?.vault || r?.c?.[`x:${x.key}`]) continue;
      const rt = (out.rt || []).find(y => y.k === x.key); let m = rt ? rt.s.reduce((a, y) => a + y.m, 0) : +x.est || usualOf(x.key, t) || 30;
      // Done (or going) late: the row sits where it really happened, as in Flow.
      const ok = isDone(t, x.key), live = lt?.key === x.key && lt.d === t, s0 = ok || live ? startOf(t, x.key) : null, dt = ok && !s0 ? doneAt(t, x.key) : null;
      /* A time before 4 am is the end of the day (the 00:30 night routine is tonight's, not last night's). */
      let a = slot(mm(at)), len = m;
      const took = ok || live ? tookOf(t, x.key) : 0;
      const sm = s0 ? slot(minIn(t, s0)) : null, dm = dt ? minIn(t, dt) : null;
      if (ok && took > 0) {
        if (sm != null && Math.abs(sm - a) > 10) a = sm;
        len = Math.max(1, Math.round(took));
      } else if (sm != null && Math.abs(sm - a) > 10) {
        a = sm; len = Math.max(m, Math.round(took || 0));
      } else if (dm != null && dm >= 0 && dm < 1680 && slot(dm) - m - a > 10) {
        a = Math.max(0, slot(dm) - Math.round(m));
      }
      m = len;
      const isPg = x.kind === 'pg' || (x.kind === 'plan' && x.it.pg);
      const ms = r?.c?.[`v:${x.key}`] === 'miss' && nowMin() >= a ? 1 : 0;
      rows.push({ k: x.key, i: taskIcon(x), n: x.name, a, m: Math.round(m), ok: ok ? 1 : 0, ...(ms ? { ms: 1 } : {}), ty: rt ? 'r' : isPg ? 'pg' : x.kind === 'floor' ? 'f' : 't', run: lt?.key === x.key ? 1 : 0, ra: lt?.key === x.key ? lt.a : 0, ...(rt ? { st: rt.s.length } : {}), ...(isPg ? { pk: pgFocusKind(x.pg) } : {}) });
    }
    // PG27's scheduled study blocks from its day plan (skip cumulative lectures wrapper when individual lectures exist).
    const PGFI = { lectures: '🎬', revision: '🔁', anki: '🃏', qbank: '❓', pyq: '📜', notes: '📝' };
    const PGFK = { anki: 'anki', qbank: 'qbank', pyq: 'pyq', notes: 'notes' };
    const hasIndivLecs = (pgToday(t)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
    const flowBlocks = pgFlow(t).filter(b => !(hasIndivLecs && b.kind === 'lectures'));
    for (const b of flowBlocks) {
      const a = slot(mm(b.from)), m = Math.max(5, Math.round(+b.m || 30)), got = Math.round(+b.got || 0), ok = got >= m * 0.8 ? 1 : 0;
      if (rows.some(y => y.ty === 'pg' && Math.abs(y.a - a) <= 5 && Math.abs(y.m - m) <= 10)) continue;
      rows.push({ k: `pgb:${b.id || a}`, i: PGFI[b.kind] || '📚', n: b.what ? `${b.t || 'Study'} · ${b.what}` : (b.t || 'PG27 study'), a, m, ok, ty: 'pg', run: 0, ra: 0, pk: PGFK[b.kind] || 'other' });
    }
    // Duty: the Duty timer's real stretches today; else where PG27 says you were; else the plan.
    const now = Date.now(), DB = S.blocks.filter(b => b.c === 'duty' && dayOf(b.a) === t && (b.b == null || b.b - b.a >= 5 * 6e4));
    const DM = []; for (const b of DB.sort((p, q) => p.a - q.a)) { const l = DM[DM.length - 1], e = b.b ?? now; if (l && b.a - l[1] < 5 * 6e4) { l[1] = Math.max(l[1], e); l[2] = l[2] || b.b == null; } else DM.push([b.a, e, b.b == null]); }
    const pSegs = pgDay(t)?.planned?.segs?.length ? pgDay(t).planned.segs : pgDay(t)?.duty?.segs?.length ? pgDay(t).duty.segs : null;
    const pIdeal = !pSegs && ideal() ? dutyOf(t, dutyPlanned(t), pgLinked()) : null;
    const pb = pSegs ? pSegs[pSegs.length - 1][1] : pIdeal ? pIdeal[1] : null;
    const ds = DM.length ? DM.map(([a, e, live]) => [minOfDay(a), minOfDay(a) + Math.round((e - a) / 6e4), live]) : (pgDay(t)?.duty?.segs || pgDay(t)?.planned?.segs || []).map(([a, b]) => [a, b, false]);
    const att = pgDay(t)?.att, offDuty = !DM.length && (att === 'missed' || att === 'leave');
    for (const [a, b, live] of ds) { const end = live && pb != null && pb > b ? pb : b; rows.push({ k: `duty:${a}`, i: '🏥', n: 'Duty', a, m: Math.max(5, end - a), ok: DM.length && !live ? 1 : 0, ty: 'd', run: live ? 1 : 0, ...(offDuty ? { ms: 1 } : {}), ...(live ? { ra: DB.find(b => b.b == null).a } : {}) }); }
    // Live & completed unscheduled moments today (merged within 5 min).
    const MB = S.blocks.filter(b => dayOf(b.a) === t && !b.task && b.c !== 'duty' && b.c !== 'screen' && b.c !== 'sleep' && moment(b.c) && !moment(b.c).vault).sort((p, q) => p.a - q.a);
    const MM = [];
    for (const b of MB) {
      const e = b.b ?? now, live = b.b == null;
      let prev = null;
      for (let i = MM.length - 1; i >= 0; i--) { if (MM[i].c === b.c && b.a - MM[i].e < 5 * 6e4) { prev = MM[i]; break; } }
      if (prev) { prev.e = Math.max(prev.e, e); prev.live = prev.live || live; if (live) prev.ra = b.a; }
      else MM.push({ c: b.c, a: b.a, e, live, ra: live ? b.a : 0 });
    }
    for (const mb of MM) {
      const durM = Math.max(1, Math.round((mb.e - mb.a) / 6e4));
      if (!mb.live && durM < 10) continue;
      const mom = moment(mb.c), name = showName(mom), a = slot(minIn(t, mb.a));
      if (rows.some(y => y.n === name && Math.max(y.a, a) < Math.min(y.a + y.m, a + durM))) continue;
      rows.push({ k: `mom:${mb.c}:${a}`, i: mom.icon || '⏱️', n: name, a, m: durM, ok: mb.live ? 0 : 1, ty: 'm', run: mb.live ? 1 : 0, ...(mb.live ? { ra: mb.ra || mb.a } : {}) });
    }
    // Untimed open PG27 tasks (lectures, revisions, mistakes): placed into remaining free gaps so the evening never looks empty.
    let flowLecLeft = flowBlocks.filter(b => b.kind === 'lectures').reduce((s, b) => s + Math.max(0, Math.round((+b.m || 0) - (+b.got || 0))), 0);
    const untimedPg = [];
    for (const x of tasksOn(t)) {
      if (!(x.kind === 'pg' || (x.kind === 'plan' && x.it.pg))) continue;
      if (r?.c?.[`ib:${x.key}`] || r?.c?.[`l:${x.key}`] || x.at || isDone(t, x.key) || r?.c?.[`x:${x.key}`] || x.pg?.kind === 'blk') continue;
      const est = Math.max(5, Math.round(+x.est || 30));
      if ((x.pg?.kind || 'new') === 'new' && flowLecLeft >= Math.min(15, est * 0.5)) {
        flowLecLeft = Math.max(0, flowLecLeft - est);
        continue;
      }
      untimedPg.push(x);
    }
    if (untimedPg.length) {
      const endM = sleepOfDay(t);
      const startCur = Math.ceil((slot(nowMin()) + 2) / 5) * 5;
      const busy = rows.filter(y => !y.ok && !y.ms).map(y => [y.a, y.a + y.m]);
      const gaps = mergedFree(busy, startCur, endM).windows.map(([ga, gb]) => [ga, gb]);
      let overflowAt = Math.max(endM, ...busy.map(([, bb]) => bb));
      for (const x of untimedPg) {
        const len = Math.max(5, Math.round((+x.est || 30) - Math.min(+x.est || 30, Math.max(+x.pg?.got || 0, tookOf(t, x.key)))));
        let placedAt = null;
        for (let gi = 0; gi < gaps.length; gi++) {
          const [ga, gb] = gaps[gi];
          if (gb - ga >= len) {
            placedAt = ga;
            if (ga + len < gb) gaps[gi] = [ga + len, gb]; else gaps.splice(gi, 1);
            break;
          }
        }
        if (placedAt == null) {
          if (gaps.length && gaps[gaps.length - 1][1] === endM) {
            const [ga] = gaps.pop();
            placedAt = ga;
            overflowAt = Math.max(overflowAt, ga + len);
          } else {
            placedAt = overflowAt;
            overflowAt += len;
          }
        }
        if (placedAt + len > endM) { UNP.m += len; UNP.n++; continue; }
        rows.push({ k: x.key, i: taskIcon(x), n: x.name, a: placedAt, m: len, ok: 0, ty: 'pg', run: lt?.key === x.key ? 1 : 0, ra: lt?.key === x.key ? lt.a : 0, pk: pgFocusKind(x.pg), un: 1 });
      }
    }
    return rows.sort((x, y) => x.a - y.a).slice(0, 30);
  });
  // The end of today for the Timeline's "left" and "free" is when YOU sleep: day(t).bed (the daily
  // "Sleeping tonight at?" ask), else the default lights out. A later block never moves it: it is sent as
  // `lastEnd` so the widget can warn, and open study that has no place before sleep is `unplacedM/N`.
  safe('tle', () => {
    const bi = bedInfo(t), e = sleepOfDay(t);
    /* Study planned comes only from PG27's own day plan (its study blocks and open tasks), never ideal-day placeholders. */
    const hasIndivLecs = (pgToday(t)?.items || []).some(it => it?.k && (it.kind || 'new') === 'new');
    const F = pgFlow(t).filter(b => !(hasIndivLecs && b.kind === 'lectures'));
    const st = F.length ? F.map(b => ({ a: slot(+b.from.slice(0, 2) * 60 + +b.from.slice(3, 5)), m: Math.round(+b.m), got: Math.round(+b.got || 0) })) : null;
    const pgOpen = tasksOn(t).filter(x => (x.kind === 'pg' || (x.kind === 'plan' && x.it.pg)) && !isDone(t, x.key) && !peekDay(t)?.c?.[`x:${x.key}`] && !peekDay(t)?.c?.[`ib:${x.key}`]);
    const pgTasksLeft = pgOpen.reduce((s, x) => s + Math.max(0, Math.round((+x.est || 0) - Math.max(+x.pg?.got || 0, tookOf(t, x.key)))), 0);
    const pgFlowLeft = F.reduce((s, b) => s + Math.max(0, Math.round((+b.m || 0) - (+b.got || 0))), 0);
    const pgLeft = Math.max(pgTasksLeft, pgFlowLeft);
    const pgCount = pgOpen.length;
    const att = pgDay(t)?.att;
    const baseMs = parseD(t).getTime();
    // Inboxed (Not today) PG27 items still open: they have no slot either.
    const rr = peekDay(t);
    let upM = UNP.m, upN = UNP.n;
    for (const x of tasksOn(t)) {
      if (!(x.kind === 'pg' || (x.kind === 'plan' && x.it.pg)) || !rr?.c?.[`ib:${x.key}`] || isDone(t, x.key) || rr?.c?.[`x:${x.key}`] || x.pg?.kind === 'blk') continue;
      upM += Math.max(5, Math.round(+x.est || 30)); upN++;
    }
    return { b: baseMs, e: baseMs + e * 6e4, src: 'sleep', ...(bi.lastEnd != null ? { lastEnd: baseMs + bi.lastEnd * 6e4 } : {}), unplacedM: Math.round(upM), unplacedN: upN, pgLeft, pgCount, ...(att === 'missed' || att === 'leave' ? { off: 1 } : {}), ...(st ? { st } : {}) };
  });
  // Siri and the Shortcuts app: what the questions are answered from ("How's my day", "How did I
  // sleep", "What's next", "My next set"), and the lists the voice commands pick from.
  safe('si', () => {
    const P = paint(t), W = studyWeek(t), sl = sleepHours(t), st = stepsSrc(t), G = out.gym, D = out.day || [];
    const nx = D.find(x => !x.ok && !x.run), sc = score(t)?.v;
    return { st: P.totals.study || 0, sw: W.done, sg: W.goal, steps: st.v, ssrc: st.src, sl: sl ? { m: Math.round(sl.h * 60), b: sl.bed || 0, w: sl.wake || 0, src: sl.src } : null,
      sc: sc ?? null, nx: nx ? { k: nx.k, n: nx.n, i: nx.i, at: nx.at } : null, ok: D.filter(x => x.ok).length, n: D.length, un: P.unmapped || 0,
      duty: pgDay(t)?.duty?.mins || P.totals.duty || 0, gym: P.totals.gym || 0 };
  });
  safe('mu', () => { const M = S.settings.music || {}; return { pl: M.pl || '', sh: M.sh ? 1 : 0, on: M.on ? 1 : 0, nz: S.settings.sleepNoise || '', vol: +S.settings.noiseVol || 0.5, fade: +S.settings.noiseFade || 0 }; });
  safe('plans', () => planList().map(p => ({ k: p[0], n: p[1], u: p[3] ? 1 : 0 })));
  safe('lifts', () => { const seen = new Set(); const L = []; for (let i = 0; i < 60 && L.length < 40; i++) for (const e of gymOn(addDays(t, -i))) if (!seen.has(e.x)) { seen.add(e.x); L.push({ x: e.x, n: exOf(e.x)?.n || e.x }); } for (const e of allEx()) { const id = Array.isArray(e) ? e[0] : e.id; if (L.length < 60 && id && !seen.has(id)) { seen.add(id); L.push({ x: id, n: exOf(id)?.n || id }); } } return L; });
  // The on-device model's facts for Siri's "Ask" and "Review my day" (no private habit in them).
  safe('ai', () => memoAI('ai', t, () => facts(t, { patterns: false })));
  // The last 7 days, one line each, for Siri's questions about the week.
  safe('aw', () => memoAI('aw', t, () => weekFacts(t)));
  safe('pv', () => {
    const P = dayPlan(t), A = allTasks(28).filter(x => x.both), e = A.reduce((a, x) => a + x.est, 0), tk = A.reduce((a, x) => a + x.took, 0);
    const D = (out.day || []), dn = D.filter(x => x.ok && x.e && x.tk);
    return { n: D.length, ok: D.filter(x => x.ok).length, e: dn.reduce((a, x) => a + x.e, 0), tk: dn.reduce((a, x) => a + x.tk, 0), pe: P.est, ptk: P.took, r: e >= 30 ? Math.round(tk / e * 100) / 100 : null };
  });
  return out;
}

function idealNow(t, out) {
  const linked = pgLinked(), now = Date.now(), r = running(), ph = [];
  // A bad day: Battery 1–2, or Low-Battery picked for today when your default is Full-Build.
  const low = (+peekDay(t)?.mood || 3) <= 2 || (peekDay(t)?.mode === 'low' && S.settings.mode === 'full');
  const shutDone = !!shutdownEv(tonight()), mr = morningRoutine(), mk = mr ? `r:${mr.id}` : null, fx = out.fuel?.nx, g = out.gym, cur = g?.ex?.[g.cur];
  const act = (k, l, x = {}) => ({ k, l, ...x });
  const acts = (p, d) => {
    if (d !== t) return [];
    switch (p.k) {
      case 'morning': return mk && taskBy(t, mk) ? [isDone(t, mk) ? null : act('routine_start', 'Start the morning', { n: mk, live: 1, s: 'play.fill' })].filter(Boolean) : [act('im_up', "I'm up", { live: 1, s: 'sun.max.fill' })];
      case 'breakfast': case 'lunch': case 'dinner': case 'snack': return fx ? [act(fx.k, `${fx.n} · ${fx.p} g`, { s: 'plus' })] : [act('', 'Fuel', { url: 'doctorme://dp#s/fuel', s: 'fork.knife' })];
      case 'rev': return [act('focus:qbank', 'Start 20 Q', { app: 'pg', live: 1, s: 'play.fill' }), act('', 'Revisions', { url: 'doctorme://pg', s: 'arrow.triangle.2.circlepath' })];
      case 'duty': case 'duty2': return r?.c === 'duty' ? [act('focus:qbank', '10 Q-bank', { app: 'pg', live: 1, s: 'play.fill' })] : [act('start:duty', 'Start duty', { live: 1, s: 'cross.case.fill' })];
      case 'block1': case 'studyA': return [act('focus:other', 'Start sprint 1', { app: 'pg', live: 1, s: 'play.fill' }), act('', 'Lecture', { lec: 1, s: 'play.rectangle.fill' })];
      case 'studyB': case 'block2': return [act('focus:qbank', 'Start Q-bank', { app: 'pg', live: 1, s: 'play.fill' })];
      case 'gym': return cur ? [act('gym_set', `+ Set · ${cur.kg != null ? `${cur.kg} kg × ` : '× '}${cur.r}`, { n: cur.x, s: 'checkmark' })] : g?.np ? [act('gym_plan', `Start ${g.np.n}`, { n: g.np.k, live: 1, s: 'play.fill' })] : [];
      case 'walk': return moment('walk') ? [act('toggle:walk', 'Start the walk', { live: 1, s: 'figure.walk' })] : [];
      case 'review': return [act('', 'Open the review', { url: 'doctorme://dp#review', s: 'calendar' })];
      case 'close': return [act('', 'Night Debrief', { url: 'doctorme://dp#debrief', s: 'moon.stars.fill' }), act('', 'PG27', { url: 'doctorme://pg', s: 'books.vertical.fill' })];
      case 'shutdown': return shutDone ? [] : [act('shutdown', 'Phone on the charger', { live: 1, s: 'powerplug.fill' })];
      default: return [];
    }
  };
  const okOf = (p, d) => d !== t ? 0 : p.k === 'morning' ? (mk && isDone(t, mk) ? 1 : 0) : p.k.startsWith('duty') ? (dutyAttend(t)?.s === 'in' ? 1 : 0) : p.k === 'gym' ? (g?.sets && (g.cur ?? -1) < 0 ? 1 : 0) : p.k === 'shutdown' ? (shutDone ? 1 : 0) : 0;
  for (const d of [addDays(t, -1), t, addDays(t, 1)]) {
    const L = dayPhases(d, { duty: dutyOf(d, dutyPlanned(d), linked), low: d === t && low }); if (!L) continue;
    const d0 = dayStart(d);
    for (const p of L) { const a = d0 + p.a * 6e4, b = d0 + p.b * 6e4; if (b < now - 36e5 || a > now + 30 * 36e5) continue; ph.push({ ...p, a, b, ok: okOf(p, d), go: acts(p, d) }); }
  }
  if (!ph.length) return null;
  const sw = out.sw, sg = sw ? Math.round(sw.g / 7) : 120, sl = sleepHours(t), fl = floorOn(t).map(f => ({ ok: floorDone(t, f) }));
  const hb = (out.hab || []).find(x => x.id === 'cigs') || (out.hab || []).find(x => x.cap > 0) || null;
  return { kind: dutyOf(t, dutyPlanned(t), linked) ? 'duty' : parseD(t).getDay() === 0 ? 'sun' : 'off', low: low ? 1 : 0, ph,
    strip: { st: Math.round(paint(t).totals.study || 0), sg, hb: hb ? { i: hb.i, n: hb.n, cnt: hb.cnt, cap: hb.cap } : null, fl: [fl.filter(x => x.ok).length, fl.length], sl: sl ? Math.round(sl.h * 10) / 10 : null, slg: +S.settings.sleepGoal || 7.5 } };
}

// Meals and water of today and yesterday, for Apple Health (the app saves the ones switched on in
// DoctorMe settings, once each, and takes out any that were undone here).
function healthList(t) {
  // The last 7 days (a meal filled in later, from Recap, goes too). v: a version that changes when the
  // meal is corrected, so Health takes the new numbers in place of the old.
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, -i)), R = x => Math.round(x * 10) / 10;
  const ver = e => { const k = `${R(+e.kcal || 0)}|${R(+e.p || 0)}|${R(macro(e, 'cb'))}|${R(macro(e, 'ft'))}|${e.at}`; let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 1000000007; return h; };
  return {
    days,
    meals: days.flatMap(d => meals(d).filter(e => !e.hs || e.hn).map(e => ({ id: e.id, d, at: e.at, v: ver(e), kcal: R(+e.kcal || 0), p: R(+e.p || 0), cb: R(macro(e, 'cb')), ft: R(macro(e, 'ft')), n: e.name || e.n || '' }))),
    water: days.flatMap(d => eventsOn(d, 'water').map(e => ({ id: e.id, d, at: e.at, ml: +e.v || 0 }))),
  };
}

// The Lock Screen and Dynamic Island: what each running timer shows, and its buttons (kind + note,
// sent back here as taps; fx is how the app changes the card at once, before this page sees the tap).
const B = (l, s, k, n = '', fx = 'end') => ({ l, s, k, n, fx });
const latestSet = d => { let best = null; for (const e of gymOn(d)) { const z = (e.s || [])[e.s.length - 1]; if (z && (!best || z[2] > best.z[2])) best = { x: e.x, z }; } return best; };
const exName = x => exOf(x)?.n || x;
// Duty still on at a moment: the shift (PG27's, else the Ideal day's) hasn't ended and you haven't left.
// The wake alarm: none the morning after a night shift (duty past 10 pm, or a 24-hour call), and never
// under 6 hours into a sleep that started late.
wakeHooks.skip = d => (pgDay(addDays(d, -1))?.duty?.segs || []).some(([a, b]) => b >= 22 * 60 || b - a >= 16 * 60);
wakeHooks.sleepAt = () => { const r = running(); return r?.c === 'sleep' ? r.a : null; };
// When day t ends for the widgets (their counts go back to zero then): midnight, or a night shift's
// end. A Duty timer that started today and is still on: its end isn't known yet, so the cap.
function dayEnds(t) {
  const mid = dayStart(addDays(t, 1));
  if (S.blocks.some(b => b.c === 'duty' && b.b == null && b.a >= dayStart(t) && b.a < mid)) return mid + 16 * 36e5;
  return Math.max(mid, dayHooks.until?.(t) || 0);
}
hooks.dutyOn = at => { const t = dayOf(at); return !(peekDay(t)?.away?.c === 'duty') && shiftEnd(t, at) > at; };
// The shift on at `now`, by the clock's date (a night shift's hours after midnight are that date's
// first segment, even while the day itself still counts as the one the shift began).
function shiftEnd(_t, now) {
  const t = iso(new Date(now));
  const segs = pgDay(t)?.duty?.segs || [], M = minOfDay(now);
  const g = segs.find(([a, b]) => a <= M + 15 && b > M) || segs.find(([, b]) => b > M);
  if (g) return dayStart(t) + g[1] * 6e4;
  // No shift from PG27 today: the Ideal day's duty hours (9 to 5, Saturday 9 to 1).
  const D = !segs.length && ideal() ? dutyOf(t, dutyPlanned(t), pgLinked()) : null;
  return D && D[1] > M ? dayStart(t) + D[1] * 6e4 : 0;
}
// What comes after the one running, for the Lock Screen's second line ("then Call home 9:00p").
function thenNext(t, k) {
  try { const x = widgetTasks(t).find(y => !y.ok && y.k !== k); return x ? ` · then ${x.n}${x.at != null ? ` ${hm(x.at)}` : ''}` : ''; } catch { return ''; }
}
function liveList(t, r, rm, w) {
  const now = Date.now(), out = [];
  const PL = playSnap();
  if (w.task && rm?.id !== 'sleep' && !(PL && routineOwns(w.task.k))) {
    const k = w.task.k, e = Math.max(+w.task.e || 0, +peekDay(t)?.xt?.[k] || 0);
    out.push({ id: 'dp', t: w.task.n, i: w.task.i, c: rm?.color || '#4cc9c0', sub: e ? `${e} min planned${thenNext(t, k)}` : aiwLine('di') || `To-do${thenNext(t, k)}`, a: w.task.a, g: e,
      b: [B('Done', 'checkmark', 'task_done', k), B('+5 min', 'plus', 'task_plus5', k, '+5'), B('Stop', 'stop.fill', 'task_stop', k), B('Undo', 'arrow.uturn.backward', 'task_cancel', k)] });
  } else if (r && rm && !rm.vault && rm.id !== 'sleep' && !(PL && r.task && routineOwns(r.task))) {
    const al = allowOf(rm), x = { id: 'dp', kind: rm.id, t: showName(rm), i: rm.icon || '⏱', c: rm.color || '#4cc9c0', sub: aiwLine('di') || `DayPulse${thenNext(t, '')}`, a: r.a, mir: rm.id === 'study' ? 1 : 0, b: [B('Stop', 'stop.fill', `stop:${rm.id}`)] };
    if (al) Object.assign(x, { g: al, al: 1, sub: `${al} min allowance` });
    if (rm.id === 'duty') {
      const end = shiftEnd(t, now);
      if (end > r.a) Object.assign(x, { end, sub: `Shift ends ${hm(minOfDay(end))}` });
      x.b = [B('Off duty now', 'figure.walk', 'stop:duty')];
    }
    if (rm.id === 'gym') {
      // A loaded workout: + Set goes to the exercise on now (the next one once this one's sets are done).
      const L = latestSet(t), R = resting(), G = gymOn(t), U = L ? upNext(L.x, t) : null, cx = U?.x || (!L && G[0]?.x) || L?.x;
      x.n = setsOn(t); x.nl = U?.moved || (!L && cx) ? `# sets · next ${exName(cx)}` : L ? `# sets · ${exName(L.x)} ${L.z[0] ? `${L.z[0]}×` : ''}${L.z[1]}` : '# sets';
      x.rs = 90;
      if (R && R.a + R.s * 1000 > now) Object.assign(x, { cd: R.a + R.s * 1000, cdl: 'Rest' });
      x.b = cx ? [B('+ Set', 'plus', 'gym_set', cx, 'set'), B('Stop', 'stop.fill', 'stop:gym')] : x.b;
    }
    out.push(x);
  }
  // A routine playing: one card, step by step (the step, step k of n, its countdown, Next step, Stop).
  const P = PL, PP = playing(), sk = PP?.src === 'run' ? PP.steps?.[PP.i]?.k : null; // a to-do in the player: Undo takes back a start by mistake
  if (P) out.push({ id: 'routine', t: P.s || P.n, i: P.si || P.i, c: '#a78bfa', sub: `${P.n} · step ${P.k} of ${P.of}${P.p ? ' · paused' : ''}`, a: P.a || now, ...(P.p ? { p: 1, el: P.e } : {}), k: P.k, of: P.of,
    ...(P.end && P.end > now ? { cd: P.end, cdl: 'Step' } : {}), b: [B('Next step', 'forward.end.fill', 'routine_next', '', 'next'), B('Skip', 'arrow.uturn.forward', 'routine_skip', '', 'skip'), B('Stop', 'stop.fill', 'routine_end', '', 'end'), ...(sk ? [B('Undo', 'arrow.uturn.backward', 'task_cancel', sk)] : [])] });
  const U = shieldSnap();
  // The Urge Wave: the 90 seconds counting down while you breathe, then the closeout.
  const ub = U && U.stage === 'breathe' && U.start + 90e3 > now;
  if (U) out.push({ id: 'urge', t: U.n ? `Urge Wave · ${U.n}` : 'Urge Wave', i: '🛡️', c: '#22c55e', sub: ub ? 'In 4 · hold 4 · out 6. It peaks at 0:45, then falls.' : 'It passed. Log the win.', a: U.start, ...(ub ? { cd: U.start + 90e3, cdl: 'Breathe' } : {}), x: U.start + 20 * 6e4,
    b: [B(U.n ? `Beat it · ${U.n}` : 'I beat it', 'checkmark.shield.fill', U.on ? `urge_resisted:${U.on}` : 'urge_resisted')] });
  const o = orderDue(now)[0];
  if (o) out.push({ id: 'order', t: `Order ${o.t.name} now`, i: '🛵', c: '#f97316', sub: `For ${hm(o.a)}`, a: dayStart(t) + o.from * 6e4, cd: dayStart(t) + o.a * 6e4, cdl: 'Meal', x: dayStart(t) + (o.a + 30) * 6e4,
    b: [B('Ordered', 'checkmark', 'ordered', o.t.key)] });
  return out;
}
// If–Then swaps you set for an hour: a quiet reminder 30 minutes before it, today and tomorrow.
// It names the hour and the swap, never the habit.
function shieldAlarms(now = Date.now()) {
  const out = [];
  for (const hb of active('habits')) {
    if (hb.vault || !hb.hourPlan) continue;
    for (const [hr, sw] of Object.entries(hb.hourPlan)) for (const d of [today(), addDays(today(), 1)]) {
      const ms = dayStart(d) + (+hr * 60 - 30) * 6e4; if (ms <= now) continue;
      out.push({ id: `${d}|dp|shield|${hb.id}|${hr}`, ms, title: `If–Then · ${hm(+hr * 60)}`, body: `Your hard hour starts in 30 minutes. Then: ${String(sw).slice(0, 80)}` });
    }
  }
  return out.slice(0, 6);
}
// A time sink running: a reminder when its allowance is used up, with Stop.
function allowAlarm(r, rm) {
  const al = r && rm && !rm.vault ? allowOf(rm) : 0, ms = al ? r.a + al * 6e4 : 0;
  return ms > Date.now() ? [{ id: `${today()}|dp|allow|${r.a}`, ms, title: showName(rm), body: `${al} min allowance used. Stop now?`, act: { l: 'Stop', k: `stop:${rm.id}` } }] : [];
}

// Taps that only the Lock Screen sends. Each runs as if at its own time (Date.now reads the tap time).
const atTime = (at, fn) => { const real = Date.now; Date.now = () => at; try { return fn(); } finally { Date.now = real; } };
function custom(x, at) {
  // The day the tap was made (a tap at 23:58 taken in at 00:05 is yesterday's).
  const k = String(x.kind || ''), d = dayOf(at), note = String(x.note || '');
  // An Apple Watch workout started or ended (the Workout action in a Shortcuts automation).
  if (k === 'wk_start') return workoutStart(note, at);
  // Apple Health's numbers from the DoctorMe "Health data" action (a Shortcut reading Health).
  if (k === 'health') { let p; try { p = JSON.parse(note); } catch { return null; } return p && typeof p === 'object' ? applyHealthPayload(p, at) : null; }
  if (k === 'wk_end') return workoutEnd(note, at);
  // Done on a to-do the player is on: the player moves to its next step (as Next does).
  if (k === 'task_done') { const P = playing(), x = P?.steps?.[P.i]; if (x && (x.k || x.g) === (note.split('@')[0] || x.k || x.g)) { changeSrc(`Widget: ${x.n} done`, 'shortcut'); atTime(at, () => ACT['pl-next']()); return `${x.n} · done ✓`; } }
  // A Timers tile (or a Control) starts the to-do its timer runs now, so the time lands on that
  // to-do and its Map timer together; a routine plays step by step. Stopping is the plain toggle.
  // (A tile sends start:<timer> when it showed off and stop:<timer> when it showed on, so a late tap
  // never turns a timer the other way.)
  const tid = k.startsWith('toggle:') ? k.slice(7) : k.startsWith('start:') && note !== 'place' ? k.slice(6) : null;
  if (tid && (!note || k.startsWith('start:')) && running()?.c !== tid) {
    const ct = chunkTask(tid, d, at);
    if (ct) return atTime(at, () => {
      if (ct.t.kind === 'repeat' && isRoutine(ct.t.it)) { startRoutine(ct.t.key, true); return playing() ? `Started · ${ct.t.name}` : null; }
      const rr = running(); if (rr?.task && rr.task !== ct.t.key) rr.pause = 1; // switching away isn't finishing it
      return startTask(ct.t.key, at) ? `Started · ${ct.t.name}` : null;
    });
  }
  if (k === 'gym_set' && note.includes('|')) return atTime(at, () => {
    const [x0, kg0, r0] = note.split('|'), G = gymOn(d), cur = G.find(e => (e.s || []).length < (e.t?.sets || 3));
    const x = x0 && exOf(x0) ? x0 : cur?.x || G[G.length - 1]?.x; if (!x) return null;
    const E = G.find(e => e.x === x), z = E?.s?.[E.s.length - 1], N = E?.t ? targetSet(x, E.t, d) : nextSet(x, d);
    const kg = kg0 !== '' && kg0 != null && +kg0 >= 0 ? +kg0 : z ? +z[0] : N.kg, reps = +r0 > 0 ? +r0 : z ? +z[1] : N.reps; if (kg == null || !reps) return null;
    addSet(x, kg, reps, d); startRest(x);
    return `Set: ${exName(x)} ${kg ? `${kg}×` : ''}${reps}`;
  });
  // Siri's "Add a to-do": note = {"n": name, "at": "HH:MM", "m": minutes}.
  if (k === 'task_add') { let o = {}; try { o = JSON.parse(note); } catch { o = { n: note }; } const n = String(o.n || '').trim(); if (!n) return null;
    const tk = addTask(d, n, +o.m || null, null, /^\d{1,2}:\d{2}$/.test(o.at || '') ? { at: o.at.padStart(5, '0') } : {}); return `Added · ${tk.name}${tk.at ? ` at ${tk.at}` : ''}`; }
  if (k === 'gym_set') return atTime(at, () => {
    const E = gymOn(d).find(e => e.x === note), z = E?.s?.[E.s.length - 1], ns = z ? null : E?.t ? targetSet(note, E.t, d) : nextSet(note, d);
    const kg = z ? z[0] : ns?.kg, reps = z ? z[1] : ns?.reps; if (!exOf(note) || kg == null || !reps) return null;
    addSet(note, kg, reps, d); startRest(note);
    return `Set: ${exName(note)} ${kg ? `${kg}×` : ''}${reps}`;
  });
  // "I'm up" on the wake alarm: Sleep ends (that's the wake time), and the 30-minute morning starts.
  if (k === 'im_up') return atTime(at, () => {
    const r = running(); if (r?.c === 'sleep') { addEvent('stop:sleep', 1, { at, src: 'alarm' }); const x = stopMoment(at); if (x) x.u = Date.now(); }
    if (!eventsOn(d, 'wake').length) addEvent('wake', 1, { at, src: 'alarm' });
    // "Out of bed" on the Floor: that's what I'm up means.
    const up = floorOn(d).find(f => f.id === 'up' || /out of bed|get up|feet on/i.test(f.name || ''));
    if (up && !floorDone(d, up)) setDone(d, `f:${up.id}`, true, at);
    let rp = morningRoutine(), made = false; if (!rp) { rp = makeMorning(); made = true; }
    if (document.visibilityState === 'visible') rise();
    // Only with "Start timers by themselves"; otherwise the routine waits for a Start tap.
    if (S.settings.autoStart === true && !playing()) startRoutine(`r:${rp.id}`, true);
    const W = wakeFor(d), late = W != null ? Math.round(minOfDay(at) - W) : null;
    return `Up at ${hm(minOfDay(at))}${late == null ? '' : late > 5 ? ` · ${dur(late)} after the alarm` : ' · on time'}${S.settings.autoStart === true ? '. ' : ' · '}${playing() ? `${rp.name} started` : S.settings.autoStart === true ? 'Morning' : `${rp.name} ready when you are`}${made ? ' (made for you: water, 10 min outside, brush, shower)' : ''}.`;
  });
  // Gym widget: start the next plan in the rotation (and the Gym timer: you're there).
  if (k === 'gym_plan') return atTime(at, () => {
    const P = startPlan(note || nextPlan(d)[0], d); if (!P) return null;
    if (moment('gym') && running()?.c !== 'gym') { const rr = startMoment('gym', at); if (rr) rr.u = Date.now(); }
    return `${P[1]} started`;
  });
  // Routine widget: start one (without opening the player over the screen), skip a step, or start
  // the run of what's next.
  // Leaving the hospital: Duty pauses (it's usually lunch or another block), it doesn't quietly end.
  // The pause shows on Now and in the day's Places line; arriving again carries on.
  if (k === 'away:duty') {
    const r = running(); if (r?.c !== 'duty' && r?.prev !== 'duty') return null;
    // Studying on duty when you leave: that stops too, and Duty doesn't come back until you're in again.
    addEvent('away:duty', 1, { at, src: 'place' }); const dd0 = day(d); dd0.away = { c: 'duty', at }; stopMoment(at); r.away = 1; r.u = Date.now();
    const dd = day(d); dd.away = { c: 'duty', at }; stampDay(d);
    return `Duty paused · left at ${hm(minOfDay(at))}`;
  }
  if (k === 'start:duty' && x.note === 'place') {
    const dd = peekDay(d), aw = dd?.away?.c === 'duty' ? dd.away : null;
    addEvent('start:duty', 1, { at, src: 'place' });
    const rr = startMoment('duty', at); if (rr) rr.u = Date.now();
    if (aw) { delete day(d).away; stampDay(d); }
    return aw ? `Back on duty · away ${dur(Math.round((at - aw.at) / 6e4))}` : `Duty started · arrived ${hm(minOfDay(at))}`;
  }
  if (k === 'routine_start') { const tk = taskBy(d, note); if (!tk) return null; atTime(at, () => startRoutine(note, true)); return playing() ? `Started · ${tk.name}` : null; }
  // The hourly check-in answered on the notification: "<day>|<hour>|<answer>".
  if (k === 'ck') { const [cd, ch, ...v] = note.split('|'); return atTime(at, () => answerFrom(cd, +ch, v.join('|'))) || null; }
  if (k === 'routine_end') { if (!playing()) return null; atTime(at, () => stopRoutine()); return 'Routine stopped'; }
  // A Stop meant for the routine's step timer ends the routine (not just the timer, leaving it playing).
  if ((k === 'task_stop' || k === 'stop') && playing() && liveTask() && routineOwns(liveTask().key) && (k === 'stop' || note === '*' || note.split('@')[0] === liveTask().key)) { atTime(at, () => stopRoutine()); return 'Routine stopped'; }
  if (k === 'routine_skip') { if (!playing()) return null; atTime(at, () => ACT['pl-skip']()); return 'Step skipped'; }
  if (k === 'run_start') { if (playing()) return null; atTime(at, () => startRun(note || null)); return playing() ? 'Started what\'s next' : null; }
  if (k === 'routine_next') { if (!playing()) return null; changeSrc('Lock Screen: next step', 'shortcut'); atTime(at, () => ACT['pl-next']()); return 'Next step'; }
  if (k === 'grp_play') { // the user tapped "Play set" on the notification: that tap is what starts it
    if (playing() || !note) return null;
    atTime(at, () => ACT['grp-play']?.({ dataset: { id: note, d } })); return 'Set started';
  }
  if (k === 'ordered') {
    const t = taskBy(d, note); if (!t) return null;
    const r = day(d); if (!r.c[`o:${note}`]) { r.c[`o:${note}`] = at; stampDay(d); }
    return `Ordered · ${t.name}`;
  }
  if (k === 'task_plus5') {
    const lt = liveTask(), key = note === '*' ? lt?.key : note, t = key && taskBy(d, key); if (!t) return null;
    const r = day(d), cur = Math.max(+t.est || 0, +r.xt?.[key] || 0), el = lt?.key === key ? Math.ceil((at - lt.a) / 6e4) : 0;
    r.xt = { ...(r.xt || {}), [key]: Math.max(cur, el) + 5 }; stampDay(d);
    return `${t.name}: ${r.xt[key]} min planned`;
  }
  return undefined;
}

let tm = null;
let draining = false;
// What was last sent (without its timestamp), so the once-a-minute refresh can skip an unchanged snapshot.
let lastSig = '';
const sigOf = s => { const { at, ...r } = s; return JSON.stringify(r); };
const send = immediate => { const snap = nativeSnap(); lastSig = sigOf(snap); post('snap', { app: 'dp', snap, ...(immediate ? { now: 1 } : {}) }); };
const push = (immediate = true) => { clearTimeout(tm); tm = setTimeout(() => { if (draining) return; try { send(immediate); } catch (e) { console.warn(e); } }, 80); };
const flushNow = () => { clearTimeout(tm); if (draining) return; try { send(true); } catch (e) { console.warn(e); } };

// The app calls this with the widget taps it holds (oldest first); each is applied once, at its time.
const SEEN = 'daypulse.native.seen';
// DoctorMe settings opens a DayPulse screen (Add a Shortcut and the like).
// The app saved these meals to Apple Health: marked sent, so the Send to Health Shortcut skips them.
window.__dmHealthSent = ids => {
  const set = new Set(Array.isArray(ids) ? ids : []), now = Date.now(); let n = 0;
  for (const e of S.events) if (e.k === 'meal' && set.has(e.id) && !e.hs) { e.hs = now; e.hn = 1; e.u = now; n++; }
  if (n) { changeSrc(`Apple Health: ${n} food${n > 1 ? 's' : ''} saved`, 'shortcut'); save(); }
};
// The iPhone's own step counter (Core Motion: no Apple Health needed), the last 7 days by date.
window.__dmSteps = map => {
  let n = 0;
  for (const [d, v] of Object.entries(map || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(+v >= 0) || +v > 150000) continue;
    const o = S.health[d] || {}; if (+o.psteps === Math.round(+v)) continue;
    S.health[d] = { ...o, psteps: Math.round(+v), pat: Date.now() }; n++;
  }
  if (n) { save(); document.dispatchEvent(new Event('dp:render')); }
};
// The iPhone's motion (Core Motion): walking, running, cycling, in a vehicle, last 7 days.
window.__dmMotion = list => { if (motionIn(list)) { save(); document.dispatchEvent(new Event('dp:render')); } };
// Read by DoctorMe itself from Apple Health (a build signed with HealthKit): today's and yesterday's
// food, water, steps, sleep and workouts, in the Health Shortcut's own shape.
window.__dmHealthIn = list => {
  let n = 0;
  for (const p of Array.isArray(list) ? list : [list]) { if (p && typeof p === 'object') { try { applyHealthPayload(p, p.date ? Date.parse(`${p.date}T12:00:00`) : Date.now()); n++; } catch (e) { console.warn('health', e); } } }
  if (n) { save(); document.dispatchEvent(new Event('dp:render')); }
};
window.__dmOpen = act => { try { ACT[act]?.(); } catch { /* not on this screen */ } };
window.__dmTaps = list => {
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
  const msgs = [], ids = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || x.app !== 'dp' || !x.id) continue; ids.push(x.id);
    if (seen.has(x.id)) continue; seen.add(x.id);
    // One bad tap never stops the rest from being taken in.
    try {
      const at = Math.min(+x.at || Date.now(), Date.now()), c = custom(x, at);
      const m = c !== undefined ? c : applyQuick({ kind: x.kind, val: x.val, note: x.note || '', at, id: `w${x.id}`, src: x.note === 'place' ? 'place' : 'widget' });
      if (m) msgs.push(m);
      // "I beat it" on the Lock Screen closes the shield if it's still open here.
      if (m && String(x.kind || '').startsWith('urge_resisted') && shieldSnap()) closeSheet();
    } catch (e) { console.warn('tap', x.kind, e); }
  }
  if (msgs.length) {
    changeSrc(`Widget: ${msgs.slice(0, 3).join(' · ')}${msgs.length > 3 ? ` +${msgs.length - 3}` : ''}`, 'shortcut');
    save(); document.dispatchEvent(new Event('dp:render')); haptic();
    toast(msgs.length === 1 ? `From the widget: ${msgs[0]}` : `${msgs.length} widget taps added`);
  }
  try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-400))); } catch { /* ignore */ }
  if (ids.length) post('ack', { ids });
  draining = false; push();
};

if (inApp) {
  document.documentElement.classList.add('in-app');
  onSave(push);
  document.addEventListener('dp:live', () => { clearTimeout(tm); tm = setTimeout(() => { try { post('snap', { app: 'dp', snap: nativeSnap(), now: 1 }); } catch (e) { console.warn(e); } }, 50); });
  // Coming back (both the app's foreground signal and the page's own visibility fire): one drain, and
  // the picture goes after the taps are in and acked.
  let lastWake = 0;
  const wake = () => {
    if (Date.now() - lastWake < 300) return; lastWake = Date.now();
    draining = true; setTimeout(() => { if (draining) { draining = false; push(); } }, 1500);
    post('drain', { app: 'dp' }); calSync();
  };
  // Calendar and Reminders: after a change here (a tick, a new to-do), and whatever came back.
  onSave(calSoon);
  onSave(follow); follow(); // the state at open is the baseline: the first Study start after it plays
  document.addEventListener('dp:render', follow); // a timer started from the Watch or another device too
  calOnChange(ch => { if (ch) save(); document.dispatchEvent(new Event('dp:render')); });
  window.addEventListener('dm-foreground', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else flushNow(); });
  window.addEventListener('pagehide', flushNow);
  // The next to-do and the reminders move with the clock, not only with taps.
  // (A timer running always refreshes; an idle, unchanged snapshot isn't sent again.)
  setInterval(() => {
    if (document.hidden) return;
    if (running() || liveTask()) return push(false);
    let s; try { s = sigOf(nativeSnap()); } catch { return; }
    if (s !== lastSig) push(false);
  }, 60e3);
  setTimeout(wake, 1200);
}
