// NOW: the one thing to do next, picked from your real data (time, PG27 duty, the Floor, your own
// danger hours, the last slip), with the reason shown and a button that does it.
import { stopRoutine, routineOwns, routineProgress, firstStartOf } from '../player.js';
import { slot, day, stampDay, eventsOn, minOfDay, tracked, dayStart, S, P, savePriv, h, today, addDays, active, habit, moment, showName, countOn, floorDone, floorPct, floorOn, missedYesterday, touch, chk, peekDay, water, meals, protein, running, startMoment, stopMoment, removeBlock, screenMins, dur, hm, clock, clamp, plural, addEvent, dayOf, ended, fmtDay, iso } from '../core.js';
import { pgDay, sleepHours, sleepSegs, pgLinked, pgLive, pgCache, dutyAttend, internBalance } from '../pg27.js';
import { paint } from '../ledger.js';
import { blocksOf } from './blocks.js';
import { taskBy, liveTask, tookOf, stopTask, tasksOn, isDone, startTask, openAdd, dueNow, lateBy, shortOf, openLater, taskIcon, addTask, orderDue, repeats, autoOf } from '../tasks.js';
import { liveTaskCard, autoAskRef } from './plan.js';
import { slipEvents, windows, minsToWindow, winLabel, windowTrigger, chainRate, untagged, trig, suggestExp, startExp, expStatus, studyCost, shutdownMin, shutdownEv, shutdownStats, sinceNoon, tonight, reviewDue, focusFor, measureFocus, mondayOf } from '../coach.js';
import { haptic, toast, ICON } from '../ui.js';
import { ACT, app, commit } from '../act.js';
import * as audio from '../audio.js';
import { openShield, openReset, openDebrief, openShutdown, openSOS } from './flows.js';
import { openReview } from './review.js';
import { openRecap, recapped, gaps } from '../recap.js';
import { fx } from '../analysis.js';
import { nextPlan, startPlan, setsOn, proteinPlan } from '../body.js';
import { push } from '../nav.js';
import { supps, suppStreak, shopPlan, measHist } from './build.js';
import { chainFrom, playing, startRun, startRoutine } from '../player.js';
import { streak as jStreak } from '../journal.js';
import { askTrigger, openTagger } from './tag.js';
import { setup, persist, needsCoreUpdate, CORE_AT } from '../install.js';
import { openSetup } from './setup.js';
import { dutyMoves, callFilter } from './duty.js';
import { neetMoves } from './neet.js';
import { driveMoves } from './drive.js';
import { lifeMoves } from './life.js';
import { polishMoves } from './polish.js';
import { quitMoves, planText, runWinPlan, openWinPlan, reasonFor, pace } from './quit.js';
import { easyDay, smallOf, anchorOf, anchorMet } from '../floorx.js';
import { confetti } from '../motion.js';
import { vault, rupee, typicalCost, qty } from '../core.js';
import { overrun, dayGuesses, guessedMins, guessLine, fillDay, usualNow, tagGuess, gradReady, graduate } from '../guess.js';

const REG = new Map();
const SGh = () => +S.settings.sleepGoal || 7.5;
const tickFloor = id => ACT.floor?.({ dataset: { id } });
const logWater = () => ACT.water?.();
const startStudy = () => { if (pgLive()) return toast('Already studying in PG27. It counts here by itself.'); const m = moment('study'); if (!m) return; startMoment('study'); commit(); haptic(2); toast(`${showName(m)} started. 25 minutes, phone in the other room.${pgLinked() ? ' Start PG27 too and this one ends by itself.' : ''}`); };
// With PG27 linked, study starts there (a Focus session or a video) and shows up here live.
const IN_PG = 'Hit Start on a Focus session or a video in PG27: it shows up here by itself, nothing to log.';
const sleepNow = () => { audio.play('brown', +S.settings.noiseVol || 0.5); if (moment('sleep')) startMoment('sleep'); commit(); haptic(2); toast('Brown noise on. Sleep is being mapped. Good night.'); };
// Nicotine gum in place of this habit, if it's on your swap list.
const gumFor = hid => { const g = active('swaps').find(x => x.id === 'nrt'); return g && (g.on || 'cigs') === hid ? g : null; };
const gumWin = hid => { const e = addEvent('urge_resisted', 1, { on: hid, sw: 'nrt' }); tagGuess(e); commit(); haptic(2); toast('Gum instead. That counts as a win.'); setTimeout(() => askTrigger(e, 'Beaten. What set the urge off?'), 400); };
// One tap fills a day's unmapped hours from your usual day; the toast undoes it.
export function fillNow(d) {
  const gs = dayGuesses(d); if (!gs.length) return toast('Nothing left to fill');
  const ids = fillDay(d, gs); commit(); haptic(2);
  toast(`${dur(guessedMins(gs))} filled from your usual day`, () => { for (const id of ids) removeBlock(id); commit(); });
}
// Letting the held message go: deleted from this phone, and counted.
export function letGo() { delete P.sosDraft; delete P.sosAt; P.held = (P.held || 0) + 1; savePriv(); haptic(2); app.render(); toast(`Let go. ${P.held === 1 ? 'The first one you held a full day.' : `${P.held} held a full day so far.`}`); }
const endAt = (o, at) => { o.r.b = Math.max(o.r.a + 6e4, Math.min(Date.now(), at)); o.r.u = Date.now(); ended(o.r); commit(); haptic(2); toast(`${showName(o.m)} ended at ${clock(o.r.b)} · ${dur((o.r.b - o.r.a) / 6e4)}`); };
// "Days with it: next-day study 50m vs 2h 10m without." Only when the cost is clear.
const costLine = hid => { const r = studyCost(hid); return r ? ` ${r.next ? 'Next-day study' : 'Study'} ${r.mode === 'any' ? 'after days with it' : 'after over-cap days'}: ${dur(r.a)}, vs ${dur(r.b)} ${r.mode === 'any' ? 'without' : 'within cap'}.` : ''; };
function wakeMin(d) {
  const segs = sleepSegs(d) || [];
  const ends = segs.filter(([a]) => a < 720).map(([, b]) => b);
  return ends.length ? Math.max(...ends) : 7 * 60;
}
let studyCache = { key: '', v: 0 };
function studyAvg(d) {
  const key = `${d}|${S.blocks.length}`;
  if (studyCache.key !== key) { let s = 0; for (let i = 1; i <= 7; i++) s += paint(addDays(d, -i)).totals.study || 0; studyCache = { key, v: s / 7 }; }
  return studyCache.v;
}

export function moves(now = new Date()) {
  const d = today(), H = now.getHours(), M = H * 60 + now.getMinutes(), out = [];
  const add = m => out.push(m);
  const floor = floorOn(d), fd = f => floorDone(d, f), nDone = floor.filter(fd).length;
  // By the clock's date (a night shift's hours after midnight are that date's), or the Duty timer on.
  const onDuty = (pgDay(iso(now))?.duty?.segs || []).some(([a, b]) => a <= M && b > M) || running()?.c === 'duty';

  // The next things back to back (or a routine that's due): one Start, and Next does the rest.
  if (!playing() && !liveTask()) {
    const L = chainFrom(d), f0 = L[0], rt = f0 && f0.kind === 'repeat' && (f0.it.steps?.length || f0.it.items?.length);
    const a0 = f0 ? (peekDay(d)?.c?.[`l:${f0.key}`] || f0.at) : null, am = a0 ? slot(+a0.slice(0, 2) * 60 + +a0.slice(3)) : null;
    const Mw = M + (iso(now) === d ? 0 : 1440); // past midnight the waking day goes on: a 12:30 am routine is due at 12:30 am
    const due = f0 && (am != null ? am - Mw <= 15 && Mw - am <= 90 : f0.wake && H >= 4 && H < 13) && !dueNow(now.getTime()).some(x => x.t.key === f0.key && x.how !== 'missed');
    // In the morning, a planned start beats the generic Get-Up Reset (78).
    const rp0 = rt ? routineProgress(d, f0) : null;
    if (due && (L.length >= 2 || rt)) add({ k: `run-${d}`, pri: H < 12 ? 80 : 72, icon: '▶️', tap: rt ? { k: 'routine_start', n: f0.key, l: 'Start', live: 1 } : { k: 'task', n: f0.key, l: 'Start', live: 1 }, tag: rt ? (rp0?.done ? `${rp0.done}/${rp0.total} steps done` : `${(f0.it.steps || f0.it.items).length} steps`) : `${L.length} in a row`,
      title: rt ? `${rp0?.done ? 'Continue' : 'Start'} ${f0.name}` : `Start: ${L.slice(0, 3).map(t => t.name).join(' → ')}${L.length > 3 ? ' …' : ''}`,
      why: 'One Start. Each step counts down; Next ticks it, its Floor item too, and starts the next. Your time blocks mark themselves on time or late.',
      go: ['Start', () => rt ? startRoutine(f0.key) : startRun()], alt: ['Not now', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`run-${d}`]: Date.now() + 30 * 6e4 }; commit(); }] });
  }

  // A slip in the last 30 minutes: the next ten decide whether it's one or three.
  const lastS = slipEvents(1).sort((a, b) => b.at - a.at)[0];
  if (lastS && Date.now() - lastS.at < 30 * 6e4) {
    const hb = habit(lastS.k), cr = chainRate(lastS.k) || chainRate(), t = trig(lastS.tr), risky = cr && cr.chained / cr.of >= 0.3;
    // With pace on, "not before" is the pace time when that's later than 2 hours; your reason comes with it.
    const pc = pace(hb), until = Math.max(lastS.at + 2 * 36e5, pc?.next || 0), why1 = reasonFor(hb, lastS.id);
    add({ k: `slip-${lastS.id}`, pri: 95, icon: '🧯', tag: 'Right after a slip', vault: !!hb?.vault, tap: { k: `urge_resisted:${lastS.k}`, l: `Urge beaten · ${showName(hb)}` }, title: `No second one before ${clock(until)}`, ...(why1 ? { quote: why1 } : {}),
      why: `${showName(hb)} logged at ${clock(lastS.at)}. ${until > lastS.at + 2 * 36e5 + 6e4 ? `Your pace for today puts the next one at ${clock(until)}. ` : ''}${risky ? `${cr.chained} of your last ${cr.of} were followed by another within 2 hours, so the next 2 hours are when one turns into three. ` : cr ? `You usually stop at one: only ${cr.chained} of your last ${cr.of} led to another within 2 hours. Keep it that way. ` : 'The next 2 hours are when one usually turns into more. '}${t?.plan ? `Your plan for "${t.name.toLowerCase()}": ${t.plan}` : 'Get out of the spot where it happened.'}`,
      go: t ? ['90-s Shield', () => openShield(lastS.k)] : ['What set it off?', () => askTrigger(lastS)],
      alt: gumFor(lastS.k) ? ['Gum for the next one', () => gumWin(lastS.k)] : ['+250 ml water', logWater] });
  }
  // A moment left running far past its usual length: probably forgot to stop it.
  const ov = overrun();
  if (ov) add({ k: `over-${ov.r.id}`, pri: 92, icon: '⏱️', tap: { k: 'stop', l: 'Stop timer', live: 1 }, tag: `Running ${dur(ov.el)}`, title: `Still on ${showName(ov.m)}?`,
    why: ov.end ? `Started ${clock(ov.r.a)}. It usually lasts about ${dur(ov.med)}, so it may have been left running.` : `Started ${clock(ov.r.a)}. That's a long stretch: it may have been left running.`,
    go: ov.end ? [`End it at ${clock(ov.end)}`, () => endAt(ov, ov.end)] : ['Stop it now', () => endAt(ov, Date.now())],
    alt: ['Still going', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`over-${ov.r.id}`]: Date.now() + 3 * 36e5 }; commit(); toast('OK. Asking again in 3 hours.'); }] });
  // Your own danger window, from 45 minutes before it opens.
  const sd = shieldDue(now);
  for (const w of windows()) {
    const m = minsToWindow(w, now); if (m > 45 || sd?.hb === w.hb) continue; // the If–Then card has it, quietly
    const wt = windowTrigger(w, [w.hb.id]);
    add({ k: `win-${w.hb.id}-${d}`, pri: 90, icon: '⚠️', vault: !!w.hb.vault, tap: { k: `urge_resisted:${w.hb.id}`, l: 'Rode it out' }, tag: m ? `Opens in ${m} min` : 'Danger window', title: `${showName(w.hb)} · ${winLabel(w)}`,
      why: `${w.n} of your ${w.total} logs in 3 weeks landed in this window.${wt?.t ? ` Most came "${wt.t.name.toLowerCase()}". Your plan: ${wt.t.plan}` : ' Tag your logs to see what sets it off here.'}${costLine(w.hb.id)}`,
      ...(w.hb.wplan ? { title: `${winLabel(w)}: ${planText(w.hb)}`, go: [m ? 'Start it now' : 'Start the plan', () => runWinPlan(w.hb, startStudy)], alt: ['90-s Shield', () => openShield(w.hb.id)] }
        : { go: ['90-s Shield', () => openShield(w.hb.id)], alt: ['Plan this window', () => openWinPlan(w.hb.id)] }) });
    break;
  }
  // Duty paused because you left the hospital (lunch, another block): it carries on when you're back.
  const aw = peekDay(d)?.away;
  if (aw?.c === 'duty' && running()?.c !== 'duty' && !S.blocks.some(b => b.c === 'duty' && b.a > aw.at)) {
    const gone = Math.round((Date.now() - aw.at) / 6e4);
    add({ k: `away-${d}-${aw.at}`, pri: 93, icon: '⏸️', tag: `Paused ${dur(gone)} ago`, title: `Duty paused at ${clock(aw.at)}`, tap: { k: 'start:duty', l: 'Back on duty', live: 1 },
      why: 'You left the hospital, so Duty paused rather than ended. It carries on by itself when you arrive back. Back already, or done for the day?',
      go: ['Back on duty', () => { const r = startMoment('duty'); if (r) r.u = Date.now(); delete day(d).away; stampDay(d); commit(); toast('Back on duty'); }],
      alt: ['Done for the day', () => { delete day(d).away; stampDay(d); commit(); toast('Duty ended at ' + clock(aw.at)); }] });
  }
  quitMoves(add, { openShield, startStudy });
  // A planned shift has started, it's unanswered in PG27 and there's no Duty moment here.
  // Missing duty is what extends the internship, so this sits near the top.
  const started = (pgDay(d)?.duty?.segs || []).find(([a, b]) => a + 10 <= M && b > M), snz = `duty-late-${d}`;
  if (started && !dutyAttend(d) && !S.blocks.some(b => b.c === 'duty' && dayOf(b.a) === d) && running()?.c !== 'duty' && !(S.ui.snooze?.[snz] > Date.now())) {
    const B = internBalance();
    add({ k: snz, pri: 94, icon: '🩺', tap: { k: 'start:duty', l: 'Start duty', live: 1 }, tag: `Duty started ${dur(M - started[0])} ago`, title: 'Get to duty',
      why: `PG27 has duty from ${hm(started[0])} to ${hm(started[1])}.${B ? ` ${B.leaves} of ${B.limit} allowed leaves used${B.missed ? ` · ${plural(B.missed, 'missed day')}` : ''}.` : ''} ${B?.end ? `Missing today moves your last day of internship from ${fmtDay(B.end)} to ${fmtDay(addDays(B.end, 1))}.` : 'Every unapproved missed day adds a day to your internship.'}`,
      go: ['I\'m at the hospital', () => { startMoment('duty'); commit(); haptic(2); toast('Duty started. Say yes in PG27 so it counts.'); }],
      alt: ['On my way', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [snz]: Date.now() + 30 * 6e4 }; commit(); toast('Go. Asking again in 30 minutes.'); }] });
  }
  // A task running past what you planned for it.
  const lt = liveTask(), ltk = lt && taskBy(lt.d, lt.key);
  if (ltk?.est) { const took = tookOf(lt.d, lt.key); if (took >= ltk.est + 10 && !(S.ui.snooze?.[`tk-over-${lt.key}`] > Date.now()))
    add({ k: `tk-over-${lt.key}`, pri: 70, icon: '⏱️', tap: { k: 'task_done', n: lt.key, l: 'Done', live: 1 }, tag: `${dur(took - ltk.est)} over`, title: `${ltk.name}: planned ${dur(ltk.est)}, now ${dur(took)}`,
      why: 'Finish it, or keep going on purpose. Either way the plan learns how long this really takes you.',
      go: ['Done', () => { stopTask(true); commit(); haptic(2); }], alt: ['Keep going', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`tk-over-${lt.key}`]: Date.now() + 30 * 6e4 }; commit(); }] }); }
  // Food you order: time to order it, so it's here when it's due.
  for (const { t, a, o, from, late } of orderDue(now.getTime())) {
    const k = `order-${t.key}-${d}`; if (S.ui.snooze?.[k] > Date.now()) continue;
    const eta = Math.max(a, M + o), lateBy = eta - a;
    add({ k, pri: 93, icon: '🛵', tap: { k: 'ordered', n: t.key, l: 'Ordered' }, tag: `${t.name} at ${hm(a)}`, title: `Order ${t.name.toLowerCase()} now`,
      why: M < from ? `In ${dur(from - M)}: it takes about ${dur(o)} to come.` : lateBy >= 5 ? `Ordered now it comes around ${hm(eta % 1440)}, ${dur(lateBy)} after the plan. Still worth it: eat before you study.` : `It takes about ${dur(o)} to come, so ordered now it's here by ${hm(a)}.`,
      go: ['Ordered', () => ACT['tk-ordered']({ dataset: { d, k: t.key } })], alt: ['In 10 min', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + 10 * 6e4 }; commit(); }] });
  }
  // Planned for a time or for first thing after waking: due now, or it didn't happen (yet).
  if (!lt) for (const { t, how, a } of dueNow(now.getTime())) {
    if (routineProgress(d, t)?.settled) continue;
    const sh = shortOf(t), atMs = dayStart(d) + a * 6e4, ic = taskIcon(t), est = t.est ? dur(t.est) : '';
    // The first of a run, or a routine: Start opens the player (one step at a time).
    const ch = chainFrom(d), rt = t.kind === 'repeat' && (t.it.steps?.length || t.it.items?.length), play = ch[0]?.key === t.key && (rt || ch.length >= 2);
    const goNow = (o = {}) => () => play && !o.since && !o.short ? (rt ? startRoutine(t.key) : startRun(t.key)) : ACT['tk-go']({ dataset: { k: t.key, ...o } });
    const then = play ? (rt ? ` Plays its ${(t.it.steps || t.it.items).length} steps one at a time.` : ` Then ${ch.slice(1, 3).map(x => x.name).join(', ')}, one Start.`) : '';
    if (how === 'wake') {
      const late = lateBy(d);
      add({ k: `wake-${t.key}-${d}`, pri: 89, icon: ic, tap: { k: 'task', n: t.key, l: 'Start now', live: 1 }, tag: late >= 45 ? `Up ${dur(late)} later than usual` : 'First thing', title: t.name,
        why: late >= 45 ? `Slept in? It still counts. The short version is ${dur(sh)}${est ? `, or all ${est} now` : ''}.` : `${t.it.made ? 'You planned it last night. ' : ''}Do it before the phone gets a vote.${est ? ` ${est}.` : ''}${then}`,
        go: late >= 45 ? [`Short version · ${dur(sh)}`, goNow({ short: sh })] : ['Start now', goNow()],
        alt: late >= 45 ? [`All of it${est ? ` · ${est}` : ''}`, goNow()] : ['Not now', () => openLater(t.key)] });
    } else if (how === 'at') {
      add({ k: `at-${t.key}-${d}-${a}`, pri: 88, icon: ic, tap: { k: 'task', n: t.key, l: 'Start', live: 1 }, tag: M >= a ? `${hm(a)} · now` : `At ${hm(a)}`, title: t.name,
        why: `${est ? `${est}. ` : ''}${M - a >= 5 ? 'Already on it? It counts from when you started.' : 'Its timer starts the moment you say go.'}${then}`,
        go: M - a >= 5 ? [`Yes, since ${hm(a)}`, goNow({ since: atMs })] : ['Start', goNow()],
        alt: M - a >= 5 ? ['Starting now', goNow()] : ['Not now', () => openLater(t.key)] });
    } else if ((routineProgress(d, t)?.done || 0) > 0 || tookOf(d, t.key) > 0) {
      // Started (a step ticked, or its timer ran): in progress, not "didn't happen".
      const rp = routineProgress(d, t), s0 = firstStartOf(d, t.key), tk = tookOf(d, t.key);
      add({ k: `part-${t.key}-${d}`, pri: 63, icon: '◐', tap: { k: 'task', n: t.key, l: 'Continue', live: 1 }, tag: rp?.done ? `In progress · ${rp.done}/${rp.total} steps` : 'In progress', title: t.name,
        why: `Planned ${t.wake ? 'for first thing' : `for ${hm(a)}`}${s0 != null ? `, started ${hm(s0)}` : ''}${tk ? `, ${dur(tk)} so far` : ''}. Finish the rest, or tick it when it's done.`,
        go: ['Continue', goNow()], alt: ['New time', () => openLater(t.key)] });
    } else {
      add({ k: `miss-${t.key}-${d}`, pri: 63, icon: '↩️', tap: { k: 'task', n: t.key, l: 'Start', live: 1 }, tag: "Didn't happen yet", title: t.name,
        why: `Planned ${t.wake ? 'for first thing' : `for ${hm(a)}`}. Today still counts: ${dur(sh)} is enough, or give it a new time.`,
        go: [`${dur(sh)} now`, goNow({ short: sh })], alt: ['New time', () => openLater(t.key)] });
    }
  }
  // Morning with nothing planned: two minutes now saves the day from drifting.
  if (H >= 6 && H < 12 && !(peekDay(d)?.tasks || []).length && !(S.ui.snooze?.[`plan-${d}`] > Date.now()))
    add({ k: `plan-${d}`, pri: 52, icon: '🗒️', tag: 'Morning', title: 'Plan today: 3 things, with times', why: 'Write what today needs and how long each should take. Start a timer when you begin one; tonight you\'ll see planned vs real.', go: ['Plan now', () => openAdd(d)], alt: ['Later', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`plan-${d}`]: Date.now() + 3 * 36e5 }; commit(); }] });
  // PG27 duty within 2 hours and you're not ready.
  const duty = (pgDay(d)?.duty?.segs || []).find(([a]) => a > M && a - M <= 120);
  if (duty) {
    const todo = ['shower', 'am'].map(id => floor.find(f => f.id === id)).filter(f => f && !fd(f));
    if (todo.length) add({ k: `duty-${d}-${duty[0]}`, pri: 85, icon: '🩺', tap: { k: `floor:${todo[0].id}`, l: 'Done' }, tag: `Duty in ${dur(duty[0] - M)}`, title: `${todo[0].name}, before duty`,
      why: `PG27 has you on duty at ${hm(duty[0])}.${todo[1] ? ` Then ${todo[1].name}.` : ''}`, go: [`Done: ${todo[0].name}`, () => tickFloor(todo[0].id)] });
  }
  // Shutdown: 30 minutes before your time, then "past shutdown" until 4 am.
  const T = shutdownMin(), tn = tonight();
  if (T != null && !onDuty && running()?.c !== 'sleep' && !shutdownEv(tn)) {
    const nn = sinceNoon(M), at = sinceNoon(T), ss = shutdownStats(7), rate = ss.nights ? ` ${ss.ok} of your last ${ss.nights} nights on time.` : '';
    const next = (pgDay(H < 12 ? d : addDays(d, 1))?.duty?.segs || [])[0];
    const dbAlt = peekDay(H < 5 ? addDays(d, -1) : d)?.debrief?.at ? null : ['Night Debrief first', openDebrief];
    if (nn >= at - 30 && nn < at) add({ k: `sd-${tn}`, pri: 72, icon: '🌙', tap: { k: 'shutdown', l: 'Shut down', live: 1 }, tag: `In ${at - nn} min`, title: `Shutdown at ${hm(T)}`, why: `Alarm set, phone on the charger across the room, lights down.${rate}`, go: ['Shut down', openShutdown], alt: dbAlt });
    else if (nn >= at && nn < 16 * 60) add({ k: `late-${tn}`, pri: 75, icon: '😴', tap: { k: 'shutdown', l: 'Shut down', live: 1 }, tag: `${dur(nn - at)} past shutdown`, title: 'Phone down. Bed.',
      why: next && H < 12 ? `PG27 has duty at ${hm(next[0])}: bed now still leaves at most ${dur(Math.max(0, next[0] - M - 20))} of sleep.${rate}` : `Every minute now comes out of tomorrow.${rate}`,
      go: ['Shut down now', openShutdown], alt: dbAlt });
  }
  // Late night (no shutdown time set): every minute up now comes out of tomorrow.
  if (T == null && H < 4 && !onDuty && running()?.c !== 'sleep') {
    const next = (pgDay(d)?.duty?.segs || []).find(([a]) => a > M);
    add({ k: `late-${d}`, pri: 75, icon: '😴', tap: { k: 'start:sleep', l: 'Start sleep', live: 1 }, tag: `It's ${clock(Date.now())}`, title: 'Phone down. Bed.',
      why: next ? `PG27 has duty at ${hm(next[0])}: bed now still leaves at most ${dur(next[0] - M - 20)} of sleep.` : `Your sleep goal is ${S.settings.sleepGoal} h. Brown noise helps you drop off.`,
      go: ['Brown noise + map Sleep', sleepNow], alt: peekDay(addDays(d, -1))?.debrief?.at ? null : ['Night Debrief first', openDebrief] });
  }
  // The move you pinned last night.
  const pin = peekDay(addDays(d, -1))?.debrief?.first;
  if (pin && !chk(d, 'pin') && H >= 4 && H < 13) add({ k: `pin-${d}`, pri: 80, icon: '📌', tag: 'You pinned this', title: pin, why: 'Chosen in last night\'s debrief. Do it before the phone gets a vote.', go: ['Done', () => ACT['pin-done']?.()] });
  // Get up.
  const up = floor.find(f => f.id === 'up');
  if (up && !fd(up) && !onDuty && H >= 4 && H < 14) {
    const sl = sleepHours(d), short = sl && sl.h < (+S.settings.sleepGoal || 7.5) - 1;
    add({ k: `up-${d}`, pri: 78, icon: '🌅', tap: { k: 'floor:up', l: "I'm up" }, tag: 'Start here', title: '5-Min Get-Up Reset',
      why: sl ? `Last night: ${dur(sl.h * 60)} of sleep (${sl.src}).${short ? ' Short night: today is a Low-Battery day. Floor only.' : ''}` : 'One prompt a minute for five minutes. Out of bed is ticked when it ends.',
      go: ['Start the Reset', openReset] });
  }
  // Night Debrief.
  const dd = H < 5 ? addDays(d, -1) : d;
  // The 20-second recap: tonight for today, tomorrow morning for yesterday, when the logs are thin.
  const snoozed = k => S.ui.snooze?.[k] > Date.now(), later6 = k => () => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + 6 * 36e5 }; commit(); };
  const gapWords = g => g.length > 2 ? `${g.slice(0, -1).join(', ')} or ${g[g.length - 1]}` : g.join(' or ');
  if ((H >= 20 || H < 3) && dd >= (S.settings.start || dd) && !recapped(dd) && !snoozed(`recap-${dd}`)) { const g = gaps(dd); if (g.length >= 2)
    add({ k: `recap-${dd}`, pri: 66, icon: '✍️', tag: '20 seconds', title: `Fill in ${dd === d ? 'today' : 'yesterday'}`, why: `No ${gapWords(g)} logged. Whatever you did, tap it in so the day counts what really happened.`, go: ['Fill in', () => openRecap(dd)], alt: ['Not now', later6(`recap-${dd}`)] }); }
  const ryd = addDays(d, -1);
  if (H >= 5 && H < 13 && ryd >= (S.settings.start || ryd) && !recapped(ryd) && !snoozed(`recapy-${ryd}`)) { const g = gaps(ryd); if (g.length >= 2)
    add({ k: `recapy-${ryd}`, pri: 62, icon: '✍️', tag: 'Yesterday · 20 seconds', title: 'Anything yesterday you didn\'t log?', why: `No ${gapWords(g)} on record for yesterday. Tap in what happened; it only adds.`, go: ['Fill in yesterday', () => openRecap(ryd)], alt: ['Not now', later6(`recapy-${ryd}`)] }); }
  if ((H >= 21 || H < 3) && !peekDay(dd)?.debrief?.at) {
    let n = 0; for (let i = 1; i <= 7; i++) if (peekDay(addDays(dd, -i))?.debrief?.at) n++;
    add({ k: `debrief-${dd}`, pri: 65, icon: '🌙', tag: 'Tonight\'s page', title: '60-second Night Debrief', why: `It pins tomorrow's first move to the top of Today. Written ${n} of the last 7 nights${jStreak(addDays(dd, -1)) >= 2 ? `, ${jStreak(addDays(dd, -1))} in a row: keep it going` : ''}.`, go: ['Start', openDebrief] });
  }
  // Duty tomorrow: the evening before is where a missed shift is decided. When to be up, so when to
  // be asleep, and one tap puts "Up for duty" on tomorrow with an alarm at that time.
  const dtm = addDays(d, 1), ptm = pgDay(dtm), seg = ptm?.att === 'leave' || ptm?.att === 'missed' ? null : (ptm?.duty?.segs || [])[0];
  if (seg && H >= 19 && !(peekDay(dtm)?.tasks || []).some(x => x.duty) && !(S.ui.snooze?.[`duty-tmr-${dtm}`] > Date.now())) {
    const prep = +S.settings.dutyPrep || 75, up = ((seg[0] - prep) % 1440 + 1440) % 1440, bed = ((up - Math.round(SGh() * 60)) % 1440 + 1440) % 1440, B = internBalance();
    add({ k: `duty-tmr-${dtm}`, pri: 72, icon: '🩺', tag: 'Duty tomorrow', title: `Duty at ${hm(seg[0])} tomorrow`,
      why: `Up by ${hm(up)} (${prep} min to get ready and get there), so asleep by ${hm(bed)} for ${SGh()} h.${B ? ` ${B.leaves}/${B.limit} allowed leaves used${B.end ? `; a miss moves your last day to ${fmtDay(addDays(B.end, 1))}` : ''}.` : ''}`,
      go: [`Alarm ${hm(up)}`, () => { const t = addTask(dtm, 'Up for duty', 15, 'none', { at: `${String(Math.floor(up / 60)).padStart(2, '0')}:${String(up % 60).padStart(2, '0')}`, icon: '🩺' }); t.alarm = 0; t.duty = 1; commit(); haptic(2); toast(`Tomorrow ${hm(up)}: Up for duty, alarm at the time. Asleep by ${hm(bed)}.`); }],
      alt: ['Got it', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`duty-tmr-${dtm}`]: Date.now() + 12 * 36e5 }; commit(); }] });
  }
  // Evening: the day's blocks that went by without an answer. One tap each; the pattern is the point.
  if (H >= 20 && !(S.ui.snooze?.[`blk-${d}`] > Date.now())) {
    const B = blocksOf(d);
    if (B.ask >= 2) add({ k: `blk-${d}`, pri: 58, icon: '🗓', tag: 'Time blocks', title: `How did ${B.ask} blocks go?`, why: `${B.ok} on time${B.late ? `, ${B.late} late` : ''}${B.miss ? `, ${B.miss} missed` : ''} so far. On time, late or missed: one tap each.`,
      go: ['Mark them', () => push('flow')], alt: ['Later', () => { S.ui.snooze = { ...(S.ui.snooze || {}), [`blk-${d}`]: Date.now() + 3 * 36e5 }; commit(); }] });
  }
  // The morning after an unwritten night: the page stays open until it's written (30 seconds).
  const jy = addDays(d, -1);
  if (H >= 4 && H < 14 && jy >= S.settings.start && tracked(jy) && !peekDay(jy)?.debrief?.at && !(S.ui.snooze?.[`jy-${jy}`] > Date.now())) {
    const n = jStreak(addDays(jy, -1));
    add({ k: `jy-${jy}`, pri: 64, icon: '📖', tag: 'Yesterday\'s page', title: 'Yesterday is still unwritten', why: `30 seconds while it's fresh: one win, what was hard. The numbers already wrote the first lines.${n ? ` ${n} ${n === 1 ? 'night' : 'nights'} before it were written.` : ''}`, go: ['Write it', () => push('jday', { d: jy })] });
  }
  // The Sunday review.
  const rw = reviewDue(now);
  if (rw) add({ k: `review-${rw}`, pri: 62, icon: '🗓️', tag: now.getDay() === 1 ? 'Last week' : 'Sunday', title: 'Your 5-minute week review', why: 'This week vs last from your own logs, what worked, and one change for next week.', go: ['Start', () => openReview(rw)] });
  // Drift over your cap (Screen Time included).
  const dh = habit('drift');
  if (dh && !dh.archived && +dh.cap) {
    const n = countOn(d, 'drift');
    if (n > +dh.cap && !pgLive()) { const sc = screenMins(d); add({ k: `drift-${d}`, pri: 70, icon: '⏳', tag: 'Over your cap', title: `${showName(dh)}: ${dur(n)} today, cap ${dur(+dh.cap)}`, why: `${sc.total ? `Screens ${dur(sc.total)}: iPhone ${dur(sc.iphone)} + iPad ${dur(sc.ipad)}. ` : ''}The fastest way back: one 25-minute block of something real, phone in the other room.${pgLinked() ? ` ${IN_PG}` : ''}`, ...(pgLinked() ? { go: null, alt: ['Time it here instead', startStudy] } : { go: ['Start a 25-min study block', startStudy] }) }); }
  }
  const isSnz = k => S.ui.snooze?.[k] > Date.now(), snoozeFor = (k, ms) => () => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; commit(); };
  // Gum before the first cigarette: when it usually comes within half an hour of getting up.
  { const hb = habit('cigs'), gm = gumFor('cigs');
    const cigsAt = x => eventsOn(x).filter(e => e.k === 'cigs').map(e => minOfDay(e.at)), sinceUp = cigsAt(d).filter(m => m >= 240);
    if (hb && gm && H >= 4 && H < 12 && !sinceUp.length && !isSnz(`gum-${d}`)) {
      // Minutes from getting up to the first one after it (one at 1 am belongs to the night before).
      const af = []; for (let i = 1; i <= 14; i++) { const x = addDays(d, -i), w = fx(x).wake; if (w == null) continue; const f = cigsAt(x).filter(m => m >= w).sort((a, b) => a - b)[0]; if (f != null) af.push(f - w); }
      af.sort((a, b) => a - b); const med = af.length >= 1 ? af[af.length >> 1] : null;
      const opens = eventsOn(d).filter(e => (e.k === 'app_open' || e.k === 'app_seen') && minOfDay(e.at) >= 240).map(e => minOfDay(e.at)), wk = fx(d).wake ?? (opens.length ? Math.min(...opens) : null);
      if (med != null && med <= 30 && wk != null && M - wk <= 90)
        add({ k: `gum-${d}`, pri: 91, icon: '🫧', tap: { k: 'urge_resisted:nrt', l: 'Had the gum' }, tag: `First one ~${med} min after waking`, title: 'Gum before the first one', why: `On your mornings the first one comes ${med <= 5 ? 'within minutes' : `about ${med} minutes`} after you get up. Gum or a lozenge now takes the edge off before the urge peaks; then the shower.`, go: ['Gum instead', () => gumWin('cigs')], alt: ['Not now', snoozeFor(`gum-${d}`, 2 * 36e5)] });
    } }
  // Opens piling up: the phone is winning this half hour.
  { const r = running(), busy = r && ['study', 'gym', 'duty'].includes(r.c), n30 = eventsOn(d).filter(e => e.k === 'app_open' && (+e.v === 2 ? 2 : 1) === 1 && e.at > now.getTime() - 30 * 6e4 && e.at <= now.getTime()).length;
    if (!busy && !pgLive() && H >= 9 && n30 >= 12 && !isSnz(`opens-${d}`))
      add({ k: `opens-${d}-${H}`, pri: 68, icon: '📱', tag: `${n30} opens in 30 min`, title: 'The phone is winning this half hour', why: 'Each open is a small decision, and they\'re stacking up. One 25-minute block, phone in the other room, breaks the loop.', go: ['Start a 25-min block', startStudy], alt: ['Not now', snoozeFor(`opens-${d}`, 45 * 6e4)] }); }
  // The gym: how many this week against your gym days, and today's routine, in the evening hours.
  { const mon = mondayOf(d), G = repeats().find(rp => autoOf(rp)?.k === 'gym')?.days?.length || 4; let n = 0; for (let x = mon; x <= d; x = addDays(x, 1)) if (fx(x).gym) n++;
    const r = running(), left = 7 - Math.round((Date.parse(d) - Date.parse(mon)) / 864e5), NP = nextPlan(d);
    if (moment('gym') && H >= 16 && H < 22 && !fx(d).gym && !setsOn(d) && r?.c !== 'gym' && n < G && left >= 1 && !isSnz(`gym-${d}`))
      add({ k: `gym-${d}`, pri: 54 + (G - n === left ? 8 : 0), icon: '🏋️', tap: { k: 'toggle:gym', l: 'Start gym', live: 1 }, tag: `${n} of ${G} this week`, title: `Gym: ${NP[1]}`, why: `${G - n > left ? `One today makes it ${n + 1} this week. ` : G - n === left ? `${G - n} to go, ${plural(left, 'day')} left: today counts. ` : ''}${NP[3] ? NP[3].items.map(i => `${i.sets}×${i.reps}`).length + ' exercises, ' + NP[3].items.reduce((a, i) => a + i.sets, 0) + ' sets.' : `${NP[2].length} exercises.`} The timer starts when you do.`,
        go: [`Start ${NP[1]}`, () => { startPlan(NP[0]); if (running()?.c !== 'gym') startMoment('gym'); commit(); haptic(2); push('gym'); }], alt: ['Not today', snoozeFor(`gym-${d}`, 12 * 36e5)] }); }
  // Protein: what's left and exactly what closes it.
  { const pp = H >= 15 && H < 22 && meals(d).length ? proteinPlan(d, now) : null;
    if (pp && pp.gap >= 40 && !isSnz(`prot-${d}`)) { const first = pp.items.find(x => !x.when) || pp.items[0];
      add({ k: `prot-${d}`, pri: 52, icon: '🍗', ...(first?.f?.id && !first.when ? { tap: { k: `meal:${first.f.id}`, l: `Log ${first.f.name}` } } : {}), tag: `${pp.have} of ${pp.goal} g`, title: `${pp.gap} g protein to go`, why: `${pp.items.map(x => `${x.when ? `mess ${x.when}` : x.f.name} (${x.f.p} g)`).join(' + ')} gets you to ${pp.total} g.`, go: first ? [`Log ${first.f.name}`, () => ACT['h-food']?.({ dataset: { id: first.f.id } })] : null, alt: ['Not now', snoozeFor(`prot-${d}`, 3 * 36e5)] }); } }
  // No real meal by the afternoon.
  if (H >= 13 && H < 23 && !meals(d).some(m => m.meal || (+m.kcal || 0) >= 350)) {
    const f = active('foods'), mess = f.find(x => x.meal) || f[0];
    add({ k: `meal-${d}`, pri: 60, icon: '🍛', ...(mess ? { tap: { k: `meal:${mess.id}`, l: `Log ${mess.name}` } } : {}), tag: 'Fuel', title: 'No real meal logged yet', why: `Protein ${protein(d)} of ${S.settings.proteinGoal} g so far.`, go: mess ? [`Log ${mess.name}`, () => ACT['h-food']?.({ dataset: { id: mess.id } })] : null, alt: ['Other food', () => app.go('health')] });
  }
  // Building: creatine keeps working only daily; the week's protein stock; the tape on Sundays.
  { const cr = supps().find(x => x.id === 'creatine'), r0 = peekDay(d);
    if (cr && H >= 18 && !r0?.c?.['sp:creatine'] && suppStreak('creatine', addDays(d, -1)) >= 2) add({ k: `cre-${d}`, pri: 47, icon: '⚡', tag: `${suppStreak('creatine', addDays(d, -1))} days in a row`, title: 'Creatine not in yet today', why: 'It works by staying topped up: every day, any time. Don\'t break the streak for a 5-second scoop.', go: ['Took it', () => ACT['sp-tick']({ dataset: { id: 'creatine' } })] });
    const dw = now.getDay();
    if ((dw === 6 || dw === 0) && H >= 9 && H < 21) { const sp = shopPlan(d); if (sp.gap >= 70 && sp.items.length) add({ k: `shop-${d}`, pri: 41, icon: '🛒', tag: 'Weekend', title: `Protein stock: ${sp.items.slice(0, 3).map(x => x.unit === 'egg' ? `${x.n} eggs` : x.name.toLowerCase()).join(', ')}`, why: `You're ${sp.gap} g short over a week. About ₹${sp.cost} covers it.`, go: ['See the list', () => push('shop')] }); }
    const mh = measHist(60), lastM = mh[mh.length - 1]?.d;
    if (dw === 0 && H >= 7 && H < 13 && (S.settings.weightGoal || mh.length) && (!lastM || lastM < addDays(d, -6))) add({ k: `meas-${d}`, pri: 39, icon: '📏', tag: 'Sunday', title: 'Tape and a photo', why: 'Arm, chest, waist, thigh: 2 minutes. The scale can\'t tell muscle from fat; the tape can.', go: ['Measure', () => push('weight')] });
  }
  // Water behind pace (from when you woke).
  if (H >= 9 && H < 22) {
    const goal = +S.settings.waterGoal || 3000, w = water(d), wk = wakeMin(d), pace = goal * clamp((M - wk) / (22 * 60 - wk), 0, 1);
    if (pace - w >= 500) add({ k: `water-${d}-${H}`, pri: 55, icon: '💧', tap: { k: 'water', l: `+${S.settings.glass || 250} ml` }, tag: 'Behind pace', title: `Drink ${S.settings.glass} ml now`, why: `${(w / 1000).toFixed(2)} L so far. On pace for ${(goal / 1000).toFixed(1)} L by 10pm would be ${(pace / 1000).toFixed(1)} L by now.`, go: [`+${S.settings.glass} ml`, logWater] });
  }
  // Next Floor item that fits the time of day.
  const timeOk = f => f.id === 'pm' ? H >= 19 || H < 3 : f.id === 'am' ? H < 15 : true;
  // Don't miss twice: a Floor item missed yesterday comes before the rest of the Floor.
  // On a hard day an item's Low-Battery version is what's asked for, and it counts in full.
  const ez = easyDay(d), small = f => smallOf(f, d), fTitle = f => small(f) ? `${f.name}: just ${small(f)}` : f.name;
  const fWhy = (f, w) => small(f) ? `${ez}: the small version counts today. ${w}` : w;
  // An anchored item waits for its anchor (until 9 pm), then comes up while the cue is fresh.
  const anc = floor.find(f => !fd(f) && anchorOf(f) && f.auto !== 'fuel' && anchorMet(d, f.anchor));
  if (anc) add({ k: `anc-${anc.id}-${d}`, pri: 62, icon: anc.icon || '•', tap: { k: `floor:${anc.id}`, l: 'Done' }, tag: `After ${anchorOf(anc)[2].toLowerCase()}`, title: fTitle(anc),
    why: fWhy(anc, `${anchorOf(anc)[2]} is done: that's your cue. Do it now, before the evening takes the slot.`), go: ['Done', () => tickFloor(anc.id)] });
  const waits = f => anchorOf(f) && !anchorMet(d, f.anchor) && H < 21;
  const tw = floor.find(f => f !== anc && !fd(f) && f.id !== 'up' && f.auto !== 'fuel' && timeOk(f) && !waits(f) && missedYesterday(f, d));
  if (tw) add({ k: `twice-${tw.id}-${d}`, pri: 53, icon: tw.icon || '•', tap: { k: `floor:${tw.id}`, l: 'Done' }, tag: "Don't miss twice", title: fTitle(tw), why: fWhy(tw, 'Missed yesterday. One miss is nothing; two in a row is how habits fade. The smallest version counts.'), go: ['Done', () => tickFloor(tw.id)] });
  const nf = floor.filter(f => f !== tw && f !== anc && !fd(f) && f.id !== 'up' && f.auto !== 'fuel' && !waits(f)).find(timeOk);
  if (nf) add({ k: `floor-${nf.id}-${d}`, pri: 50 - floor.indexOf(nf), icon: nf.icon || '•', tap: { k: `floor:${nf.id}`, l: 'Done' }, tag: small(nf) ? `Floor ${nDone}/${floor.length} · small version` : `Floor ${nDone}/${floor.length}`, title: fTitle(nf), why: fWhy(nf, nf.sub ? active(nf.sub).map(s => s.name).join(' → ') : `${floor.length - nDone} left for a 100% day.`), go: ['Done', () => tickFloor(nf.id)] });
  // Study (PG27 + DayPulse), evenings when duty is over.
  if (pgLinked() && H >= 17 && H < 23 && !(pgDay(d)?.duty?.segs || []).some(([, b]) => b > M) && running()?.c !== 'study' && !pgLive()) {
    const st = paint(d).totals.study || 0;
    if (st < 60) add({ k: `study-${d}`, pri: 45, icon: '📚', tap: { k: 'toggle:study', l: 'Start study', live: 1 }, tag: 'NEET PG', title: st ? `${dur(st)} studied today` : 'No study logged today', why: `Your last 7 days averaged ${dur(studyAvg(d))} a day (PG27 + DayPulse). ${IN_PG}`, go: null, alt: ['Time it here instead', startStudy] });
  }
  // The unmapped hours, filled from your usual day in one tap. Yesterday's first, in the morning.
  const yd = addDays(d, -1), yg = H < 12 ? dayGuesses(yd) : [], ym = guessedMins(yg);
  if (ym >= 60) add({ k: `fill-${yd}`, pri: 58, icon: '🪄', tag: 'Yesterday · one tap', title: `Fill ${dur(ym)} of yesterday`, why: `From your usual days: ${guessLine(yg)}.`, go: ['Fill it in', () => fillNow(yd)], alt: ['Check first', () => push('map24', { d: yd })] });
  const tg = dayGuesses(d), tm = guessedMins(tg);
  if (tm >= 60) add({ k: `fill-${d}-${Math.floor(M / 120)}`, pri: H >= 17 && tm >= 120 ? 64 : 48, icon: '🪄', tag: 'One tap', title: `Fill ${dur(tm)} from your usual day`, why: `${guessLine(tg)}. Fix any on the 24h Map.`, go: ['Fill it in', () => fillNow(d)], alt: ['Check first', () => push('map24', { d })] });
  // The moment you're usually in right now, if nothing is running.
  const un = usualNow(now);
  if (un) add({ k: `usual-${un.c}-${d}-${H}`, pri: 44, icon: un.m.icon || '•', tap: { k: `start:${un.c}`, l: `Start ${showName(un.m)}`, live: 1 }, tag: 'Usual now', title: `${showName(un.m)} now?`, why: `You're usually on ${showName(un.m)} at this time. One tap maps it from here.`, go: [`Start ${showName(un.m)}`, () => { startMoment(un.c); commit(); haptic(2); toast(`${showName(un.m)} started`); }] });
  // The 24-hour rule: a message written in SOS gets one honest look a day later.
  if (P.sosDraft && P.sosAt && Date.now() - P.sosAt >= 24 * 36e5) add({ k: `held-${P.sosAt}`, pri: 66, icon: '✉️', tag: '24 hours later', title: S.settings.stealth ? 'A 24-hour check-in' : 'The message you wrote yesterday',
    why: S.settings.stealth ? 'One small thing to decide. It takes a minute.' : 'You held it a full day. Read it once more: does it still need sending? Most of the time, the answer has changed.',
    go: ['Let it go', () => letGo()], alt: ['Read it first', openSOS] });
  // The old DP Core pops a banner on every app switch: swap it once for the silent one.
  if (needsCoreUpdate()) add({ k: 'core-upd', pri: 57, icon: '🔕', tag: '1 minute', title: 'Update DP Core', why: 'The new one stays silent when you open or close an app. Copy your key, tap Update, paste the key, then tap Replace.',
    go: ['Update it', () => openSetup('core')], alt: ['Already did', () => { setup.coreOk = CORE_AT; persist(); app.render(); toast('OK. DayPulse won\'t ask again.'); }] });
  // New: hands-free logging, until it's set up (or skipped in the Setup Assistant).
  if (setup.complete && !setup.done?.free && !setup.skipFree) add({ k: 'free-intro', pri: 33, icon: '📍', tag: 'New · 2 minutes', title: 'Log Duty and the gym without tapping', why: 'Arriving at the hospital starts Duty and leaving ends it; the same for the gym. The charger at night runs your Shutdown.', go: ['Set it up', () => openSetup('free')], alt: ['Not for me', () => { setup.skipFree = 1; persist(); app.render(); }] });
  // Logs from Back Tap / widgets waiting for a trigger.
  const ut = untagged(3);
  if (ut.length) add({ k: `tag-${ut[0].id}`, pri: 40, icon: '🏷️', tag: '10 seconds', title: `Tag ${plural(ut.length, 'log')}`, why: 'What set them off? A week of tags shows which situations to plan for.', go: ['Tag them', openTagger] });
  // An experiment, once the data points to one.
  if (!S.exp) { const sx = suggestExp(); if (sx) add({ k: `exp-${sx.hb.id}-${sx.t.id}`, pri: 35, icon: '🧪', tag: '7-day experiment', title: sx.t.plan, why: `${sx.n} of your ${showName(sx.hb)} logs in 2 weeks came "${sx.t.name.toLowerCase()}". Do this every time it happens, and DayPulse measures the result.`, go: ['Start the 7 days', () => { startExp(sx.hb.id, sx.t.id); commit(); haptic(2); toast('Experiment on. Day 1 of 7.'); }] }); }

  dutyMoves(add, d, H, M);
  neetMoves(add, d, H, M, ['study', 'gym', 'duty'].includes(running()?.c));
  driveMoves(add, d, H, M);
  lifeMoves(add, d, H, M, ['study', 'gym', 'duty'].includes(running()?.c));
  polishMoves(add, d, H);
  const snooze = S.ui.snooze || {}, t = Date.now();
  const list = callFilter(out.filter(m => !(snooze[m.k] > t)), M).sort((a, b) => b.pri - a.pri);
  if (!list.length) {
    const fp = floorPct(d), nw = windows()[0];
    list.push({ k: 'clear', pri: 0, icon: fp >= 1 ? '🏁' : '✅', tag: 'All clear', title: fp >= 1 ? 'The Floor is won today' : 'Nothing urgent right now',
      why: nw ? `Your next danger window: ${winLabel(nw)} (${showName(nw.hb)}). DayPulse will bring it up 45 minutes before.` : 'Log as things happen. The patterns build from your own data.',
      go: ['Beat an urge · 90 s', () => openShield()] });
  }
  return list;
}

// A timer that started by itself at a task's time (or when you got up): are you on it?
export function autoAsk(tk, a, mo) {
  const d = today(), at = peekDay(d)?.c?.[`l:${tk.key}`] || tk.at, am = at ? dayStart(d) + (+at.slice(0, 2) * 60 + +at.slice(3)) * 6e4 : null;
  return `<div class="card live ask" data-key="live" style="--c:${mo?.color || 'var(--accent)'}"><span class="em">${h(taskIcon(tk))}</span><span class="grow"><b>${h(tk.name)}</b><small>Timer started by itself · <span class="num" data-since="${a}"></span>${tk.est ? ` of ${dur(tk.est)}` : ''}${am && a - am > 5 * 6e4 ? ` · <button class="link small" data-act="tk-since" data-v="${am}">I started at ${hm((am - dayStart(d)) / 6e4)}</button>` : ''}</small><small class="muted">Are you on it?</small></span><button class="btn sm" data-act="tk-no">Not now</button><button class="btn sm primary" data-act="tk-yes">Yes, on it</button></div>`;
}
autoAskRef.fn = autoAsk;
// A tapped "then" row comes to the top with its own buttons: a row never acts by itself.
let pick = null;
export function nowCard() {
  let list = moves(); REG.clear();
  if (pick && Date.now() - pick.at < 3 * 6e4) { const i = list.findIndex(m => m.k === pick.k); if (i > 0) list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)]; else if (i < 0) pick = null; } else pick = null;
  for (const m of list) REG.set(m.k, m);
  const [top, ...rest0] = list, r = running(),
    // A two-minute rescue for the thing already on top says the same twice: one is enough.
    rest = rest0.filter(m => !(m.k.startsWith('rescue-') && top && String(top.title || '').includes(String(m.title).replace('Just 2 minutes of ', '')))), x = expStatus(), mon = mondayOf(today()), wf = focusFor(mon), fm = measureFocus(wf, mon);
  const btn = (m, w, cls) => m[w] ? `<button class="btn ${cls}" data-act="mv" data-k="${h(m.k)}" data-w="${w}">${h(m[w][0])}</button>` : '';
  const lt = liveTask(), tk = r?.task ? taskBy(dayOf(r.a), r.task) : lt?.auto ? taskBy(lt.d, lt.key) : null;
  const live = r && tk && r.auto ? autoAsk(tk, r.a, moment(r.c))
    : lt?.auto && tk ? autoAsk(tk, lt.a, null) : '';
  return `${live}${milestoneCard()}<div class="card now" data-key="now">
    <div class="kick"><span>NOW</span><span class="dotsep">·</span><span>${h(top.tag)}</span>${top.k !== 'clear' ? `<button class="link small end" data-act="mv-later" data-k="${h(top.k)}">Later</button>` : ''}</div>
    <div class="now-t"><span class="em">${h(top.icon)}</span><span>${h(top.title)}</span></div>
    ${top.why ? `<p class="now-why">${h(top.why)}</p>` : ''}
    ${top.quote ? `<p class="now-quote">“${h(top.quote)}”<small>your reason</small></p>` : ''}
    <div class="btns">${btn(top, 'go', 'primary')}${btn(top, 'alt', '')}</div>
    ${rest.length ? `<div class="then">${rest.slice(0, 2).map(m => `<button class="row" data-act="mv-pick" data-k="${h(m.k)}"><span class="em">${h(m.icon)}</span><span class="grow"><div class="t">${h(m.title)}</div><div class="s">${h(m.tag)}</div></span><span class="faint">${ICON.chev}</span></button>`).join('')}</div>` : ''}
    ${wf ? `<div class="expline" data-act="rv-open"><span>🎯</span><span class="grow">This week: ${h(wf.text)}${fm ? ` · <b>${fm.got}/${fm.need}</b> so far` : ''}</span></div>` : ''}
    ${x ? `<div class="expline"><span>🧪</span><span class="grow">Experiment day ${Math.min(7, x.day)}/7: ${h(x.t?.name?.toLowerCase() || '')} → ${h(S.exp.plan)}</span></div>` : ''}
  </div>${shieldCard()}`;
}

/* ---------- If–Then Shield: quietly, 30 minutes before your peak danger hour ---------- */
// The peak hour of the habit's 2-hour window (the busier of its two hours). Shown from 30 minutes
// before it until the hour is over, once a day, with the preset swap. Never for the vault habit.
const SWAP = '💧 a full glass of water + 📇 5 Anki cards';
export function shieldDue(now = new Date()) {
  const d = today(), M = now.getHours() * 60 + now.getMinutes(), sn = S.ui.snooze || {};
  // An hour you set an If–Then swap for (from a habit's 24-hour radar) comes first.
  for (const hb of active('habits')) {
    if (hb.vault || !hb.hourPlan) continue;
    for (const [hr, sw] of Object.entries(hb.hourPlan)) {
      const a = +hr * 60, until = (a - M + 1440) % 1440, inside = (M - a + 1440) % 1440 < 60;
      if (!(inside || until <= 30)) continue;
      const k = `ifthen-${hb.id}-${d}-${hr}`; if (sn[k] > Date.now()) continue;
      return { hb, pk: +hr, k, until: inside ? 0 : until, own: sw };
    }
  }
  for (const w of windows()) {
    if (w.hb.vault) continue;
    const pk = (w.hours[w.from] || 0) >= (w.hours[(w.from + 1) % 24] || 0) ? w.from : (w.from + 1) % 24, a = pk * 60;
    const until = (a - M + 1440) % 1440, inside = (M - a + 1440) % 1440 < 60;
    if (!(inside || until <= 30)) continue;
    const k = `ifthen-${w.hb.id}-${d}-${pk}`; if (sn[k] > Date.now()) continue;
    return { w, hb: w.hb, pk, k, until: inside ? 0 : until, wt: windowTrigger(w, [w.hb.id]) };
  }
  return null;
}
function shieldCard() {
  const x = shieldDue(); if (!x) return '';
  const plan = x.own || (x.hb.wplan ? planText(x.hb) : x.wt?.t?.plan || null);
  return `<div class="card ifthen" data-key="ifthen"><div class="kick"><span>🛡️ IF–THEN SHIELD</span><span class="dotsep">·</span><span>${x.until ? `peak in ${x.until} min` : 'your peak hour'}</span><button class="link small end" data-act="if-hide" data-k="${h(x.k)}">Hide</button></div>
    <p class="ift"><b>If</b> the ${h(showName(x.hb))} urge comes around ${hm(x.pk * 60)}, <b>then</b> ${plan ? h(plan.replace(/\.$/, '').replace(/^./, c => c.toLowerCase())) : SWAP}.</p>
    <div class="btns"><button class="btn sm primary" data-act="if-swap" data-k="${h(x.k)}" data-id="${h(x.hb.id)}">Did the swap</button><button class="btn sm" data-act="if-wave" data-id="${h(x.hb.id)}">Ride the wave · 90 s</button></div></div>`;
}
ACT['if-hide'] = el => { S.ui.snooze = { ...(S.ui.snooze || {}), [el.dataset.k]: Date.now() + 3 * 36e5 }; haptic(); commit(); };
ACT['if-wave'] = el => openShield(el.dataset.id);
ACT['if-swap'] = el => {
  const hb = habit(el.dataset.id), e = addEvent('urge_resisted', 1, { on: el.dataset.id, sw: 'pre' });
  S.ui.snooze = { ...(S.ui.snooze || {}), [el.dataset.k]: Date.now() + 3 * 36e5 };
  commit(); haptic(2); const pr = hb && !hb.vault ? typicalCost(hb) : 0;
  tagGuess(e); toast(`Shield up before the peak${pr ? ` · ${rupee(pr)} kept` : ''}. That one counts.`);
};

/* ---------- Earned milestones: 21 days on the Floor, 7 / 14 / 30 days under cap ---------- */
// One card at a time, on the day it's earned, with a celebration the first time it shows.
function underStreak(hb) { // complete days, ending yesterday
  let n = 0; for (let i = 1; i < 400; i++) { const x = addDays(today(), -i); if (x < S.settings.start || countOn(x, hb.id) > (+hb.cap || 0)) break; n++; }
  return n;
}
export function milestone() {
  const d = today(), seen = S.ui.ms || {}, gr = gradReady(d);
  if (gr && !seen[`grad-${gr.id}`]) return { k: `grad-${gr.id}`, grad: gr, icon: '🎓', title: `${gr.name}: 21 days straight`, sub: 'It can leave the Floor as a built habit, so the Floor shows only what is still hard. Miss it 3 times in a week and it comes back.' };
  if (!tracked(addDays(d, -1))) return null;
  for (const hb of active('habits')) {
    if (hb.vault && (!vault.open || S.settings.stealth)) continue;
    const n = underStreak(hb); if (![7, 14, 30].includes(n)) continue;
    const k = `cap-${hb.id}-${n}-${d}`; if (seen[k]) continue;
    return { k, icon: n >= 30 ? '🏆' : n >= 14 ? '🥈' : '🏅', title: `${n} days under cap · ${showName(hb)}`, sub: n >= 30 ? 'A month. This is who you are now, not a streak.' : n >= 14 ? 'Two weeks. The urges are already shorter than they were.' : `A full week at or under ${hb.unit === 'min' ? dur(+hb.cap || 0) : qty(+hb.cap || 0)} a day.` };
  }
  return null;
}
const cheered = new Set();
function milestoneCard() {
  const m = milestone(); if (!m) return '';
  if (!cheered.has(m.k) && !(P.msCheer || {})[m.k]) { cheered.add(m.k); P.msCheer = { ...(P.msCheer || {}), [m.k]: Date.now() }; savePriv(); setTimeout(() => { haptic(3); confetti(); }, 300); }
  return `<div class="card milestone" data-key="ms-${h(m.k)}"><div class="ms-i">${m.icon}</div><div class="grow"><b>${h(m.title)}</b><p class="small muted">${h(m.sub)}</p>
    <div class="btns">${m.grad ? `<button class="btn sm primary" data-act="ms-grad" data-k="${h(m.k)}">Make it built</button><button class="btn sm" data-act="ms-keep" data-k="${h(m.k)}">Keep it on the Floor</button>` : `<button class="btn sm primary" data-act="ms-ok" data-k="${h(m.k)}">Nice</button>`}</div></div></div>`;
}
const msSeen = k => { S.ui.ms = { ...(S.ui.ms || {}), [k]: Date.now() }; for (const [x, v] of Object.entries(S.ui.ms)) if (v < Date.now() - 60 * 864e5) delete S.ui.ms[x]; };
ACT['ms-ok'] = el => { msSeen(el.dataset.k); haptic(); commit(); };
ACT['ms-grad'] = el => { const gr = gradReady(today()); msSeen(el.dataset.k); if (gr) { graduate(gr); haptic(2); toast(`${gr.name} is a built habit now`, () => { delete gr.grad; touch('lists'); commit(); }); } commit(); };
ACT['ms-keep'] = el => { const gr = gradReady(today()); msSeen(el.dataset.k); if (gr) { gr.keep = Date.now() + 30 * 864e5; touch('lists'); } haptic(); commit(); };
export const topMoveTitle = () => { try { const m = moves()[0]; return m ? `${m.icon} ${m.title}` : null; } catch { return null; } };
// The first few moves for the widget: title, tag ("Right now", "Opens in 20 min") and why.
// For the Next move widget: the top moves with the one tap each can take from the widget (water, a
// food, the next Floor item, start a task, beat the next urge…). Never one about a private habit.
// Never a move about the private habit: flagged ones, and any whose words or key name it.
const vaultWords = () => active('habits').filter(hb => hb.vault).flatMap(hb => [hb.id, hb.name, hb.alias, showName(hb)]).filter(x => x && String(x).length > 2).map(x => String(x).toLowerCase());
const private_ = (m, V) => m.vault || V.some(v => `${m.k} ${m.title} ${m.tag} ${m.why} ${m.tap?.k || ''} ${m.tap?.l || ''}`.toLowerCase().includes(v));
export const widgetMoves = (n = 3) => { try { const V = vaultWords(); return moves().filter(m => !private_(m, V)).slice(0, n).map(m => ({ k: m.k, i: m.icon, t: m.title, tag: m.tag || '', why: String(m.why || '').replace(/<[^>]+>/g, '').slice(0, 160), ...(m.tap ? { tap: m.tap } : {}) })); } catch { return []; } };
export const topMoves = (n = 4) => { try { return moves().slice(0, n).map(m => ({ t: `${m.icon} ${m.title}`, tag: m.tag || '', why: m.why || '' })); } catch { return []; } };

ACT['rv-open'] = () => openReview(mondayOf(today()));
ACT.mv = el => { const m = REG.get(el.dataset.k); const a = m?.[el.dataset.w || 'go']; if (!a) return; if (pick?.k === m.k) pick = null; haptic(); a[1](); };
ACT['mv-pick'] = el => { if (!REG.has(el.dataset.k)) return; pick = { k: el.dataset.k, at: Date.now() }; haptic(); app.render(); requestAnimationFrame(() => document.querySelector('[data-key="now"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); };
ACT['mv-later'] = el => { S.ui.snooze = { ...(S.ui.snooze || {}), [el.dataset.k]: Date.now() + 45 * 6e4 }; for (const [k, v] of Object.entries(S.ui.snooze)) if (v < Date.now()) delete S.ui.snooze[k]; haptic(); commit(); toast('Hidden for 45 minutes'); };
ACT['mv-stop'] = () => { const lt0 = running(); if (lt0?.task && routineOwns(lt0.task) && stopRoutine()) { haptic(); return; } const r = stopMoment(Date.now(), { resume: true }); if (r) r.u = Date.now(); haptic(); commit(); if (r) toast(`${showName(moment(r.c))} · ${dur((r.b - r.a) / 6e4)} mapped`); };
