// One place that applies a quick event, wherever it came from: a tap in the app, a deep link
// (#quick?kind=cigs&val=1, works offline), or the Shortcut inbox (Back Tap / Action Button).
import { S, P, savePriv, habit, moment, showName, addEvent, toggleMoment, startMoment, stopMoment, running, day, stampDay, dayOf, clock, clamp, uid, DEVICES, pricesOf, qty, paidOf, shareTxt } from './core.js';
import { num, nums, hours, sleepDays } from './hparse.js';
import { tagGuess } from './guess.js';
import { urgeGuess } from './coach.js';
import { startTask, finishTask, liveTask, runOf, pauseOwn, runner, taskBy, startedAt, cancelTask, undoDone } from './tasks.js';
import { libFood, mealFields } from './body.js';
import { workoutsFrom } from './sensed.js';

const ALIAS = { study_toggle: 'toggle:study', gang_toggle: 'toggle:gang', urge: 'urge_resisted', beat: 'urge_resisted', resist: 'urge_resisted', c: 'cigs', cig: 'cigs', j: 'joints', z: 'restz', drift: 'drift', idle: 'drift', gum: 'urge_resisted:nrt', nrt: 'urge_resisted:nrt' };
export function applyQuick({ kind, val, note = '', at = Date.now(), id, src = 'app' }) {
  kind = String(kind || '').toLowerCase().trim();
  kind = ALIAS[kind] || kind;
  let v = val == null || val === '' ? 1 : +val; if (!Number.isFinite(v)) v = 1;
  note = String(note || '').slice(0, 280);
  if (kind === 'menu') {
    const item = S.actionMap.find(a => a.label.trim().toLowerCase() === note.trim().toLowerCase());
    return item ? applyQuick({ kind: item.kind, val: item.val ?? 1, at, id, src }) : `"${note}" isn't in your Action Button menu`;
  }
  const opt = { id: id || uid(), at, src };
  // "cigs:25" = one cigarette at ₹25; plain "cigs" uses the habit's default price.
  let [hk, price] = kind.split(':'); const hb = habit(hk);
  // "joints:w3" = with 3 of you; "joints:w1" = alone. Each counts as one.
  const wm = /^w(\d{1,2})$/.exec(price || ''); let w = null;
  if (hb && wm) { w = Math.max(1, +wm[1]); price = undefined; }
  if (hb && (price == null || /^\d+(\.\d+)?$/.test(price))) {
    kind = hk;
    // For a minutes habit (drift) the number after ":" is minutes; otherwise it's the price.
    if (hb.unit === 'min') { if (price != null) v = +price; else if (v === 1) v = +hb.step || 15; w = null; }
    // Alone or shared, it's one session: the group size is mapped with it (and splits the price).
    if (w) v = 1;
    let cost = hb.unit === 'min' ? null : price != null ? +price : pricesOf(hb).length ? +hb.cost || pricesOf(hb)[0] : w > 1 && +hb.cost ? +hb.cost : null;
    if (cost != null && w > 1) cost = Math.round(cost / w * 100) / 100;
    const e = addEvent(kind, v, { ...opt, ...(cost != null ? { cost } : {}), ...(w ? { w } : {}) }); if (!e) return null;
    // What set it off, from what was happening (after a meal, with the gang, late night…).
    if (hb.unit !== 'min') tagGuess(e);
    if (note && note !== 'test') { if (S.settings.privLocal) { P[e.id] = note; savePriv(); } else e.n = note; }
    return `${showName(hb)} +${hb.unit === 'min' ? `${v}m` : qty(v)}${w ? ` · ${w === 1 ? 'alone' : shareTxt(w)}` : ''}${!w && paidOf(e) ? ` · ₹${Math.round(paidOf(e))}` : ''} · ${clock(at)}`;
  }
  const d = dayOf(at);
  const [verb, arg] = kind.split(':');
  if (verb === 'water') { const ml = /^\d+$/.test(arg || '') ? +arg : v === 1 ? +S.settings.glass || 250 : v; return addEvent('water', ml, opt) ? `+${ml} ml water` : null; }
  if (verb === 'urge_resisted') {
    // "urge_resisted:nrt" = nicotine gum instead of a cigarette; "urge_resisted:cigs" = an urge for that habit.
    // A bare "urge_resisted" (an old Shortcut or button) goes to the likeliest habit, never left blank.
    const sw = arg === 'nrt' ? (S.lists.swaps || []).find(x => x.id === 'nrt') : null;
    const on = sw ? sw.on || 'cigs' : habit(arg) ? arg : urgeGuess()?.id || null, hb = habit(on);
    if (!addEvent('urge_resisted', 1, { ...opt, ...(on ? { on } : {}), ...(arg === 'nrt' ? { sw: 'nrt' } : {}) })) return null;
    return arg === 'nrt' ? 'Gum instead of a cigarette. That counts as a win.' : `Urge beaten${hb ? `: ${showName(hb)}` : ''}. +10 XP`;
  }
  // Shutdown: the phone goes on the charger. Logs the time and starts mapping Sleep.
  if (kind === 'shutdown') {
    if (!addEvent('shutdown', 1, opt)) return null;
    if (moment('sleep')) { const r = startMoment('sleep', at); if (r) r.u = Date.now(); }
    return `Shutdown · ${clock(at)}. Phone on the charger, across the room.`;
  }
  if (verb === 'toggle' || verb === 'start' || verb === 'stop') {
    // "stop:sleep" only stops Sleep: never whatever else happens to be running.
    if (verb === 'stop' && arg && running()?.c !== arg) return null;
    if (!addEvent(kind, 1, opt)) return null;
    const m = moment(arg);
    if (verb === 'stop' || (verb === 'toggle' && !m)) { const tk0 = running()?.task; if (tk0) running().pause = 1; const r = stopMoment(at, { resume: true }); if (tk0) runner.stop?.(); if (r) r.u = Date.now(); return r ? `Stopped ${showName(moment(r.c))}` : 'Nothing was running'; }
    if (!m) return `No moment called "${arg}"`;
    const tk0 = running()?.task;
    const r = verb === 'start' ? startMoment(arg, at) : toggleMoment(arg, at);
    /* The routine's own timer stopped from outside: the player stops too (nothing ticked). */
    if (tk0 && !r && !running()?.task) runner.stop?.();
    for (const b of S.blocks) if (b.b != null && b.b >= at - 1000) b.u = Date.now();
    if (r) r.u = Date.now();
    const back = !r ? running() : null;
    return r ? `${showName(m)} started · ${clock(at)}` : `${showName(m)} stopped · ${clock(at)}${back?.back ? ` · ${showName(moment(back.c))} back on` : ''}`;
  }
  // The widget's ▶ and ✓ on a to-do: "task" + note "<task key>" starts its timer at the tap,
  // "task_done" finishes it (or ticks it). Only on the day it was tapped.
  // From the Watch: "*" = whatever is running now. task_stop pauses it (not done), at the time of the tap.
  if ((kind === 'task_done' || kind === 'task_stop') && note.split('@')[0] === '*') {
    const lt = liveTask(); if (!lt || lt.a > at || dayOf(at) !== dayOf(Date.now())) return 'Nothing was running';
    note = lt.key;
  }
  // Started by mistake: gone without a trace. Done by mistake: open again.
  if (kind === 'task_cancel') { const t = cancelTask(note.split('@')[0] || '*'); return t ? `${t.name} · cancelled, nothing logged` : null; }
  if (kind === 'task_undo') { const t = undoDone(note.split('@')[0], at); return t ? `${t.name} · open again` : null; }
  if (kind === 'task_stop') {
    const r = running(), key = note.split('@')[0];
    // A task on its own timer (no Map timer fits it): paused the same way.
    const own = runOf(); if ((!r?.task || r.task !== key) && own?.k === key && own.a <= at) { if (!addEvent(kind, 1, { ...opt, key })) return null; pauseOwn(at); return 'Timer stopped'; }
    if (!r?.task || r.task !== key || r.a > at) return null;
    if (!addEvent(kind, 1, { ...opt, key })) return null;
    r.pause = 1; const x = stopMoment(Math.max(at, r.a + 6e4)); if (x) x.u = Date.now(); r.u = Date.now();
    return 'Timer stopped';
  }
  if (kind === 'task' || kind === 'task_done') {
    // "r:abc@10" = I started it 10 minutes before the tap.
    const [key, back] = note.split('@'), t0 = at - Math.min(180, Math.max(0, +back || 0)) * 6e4;
    if (!key || dayOf(at) !== dayOf(Date.now())) return null;
    if (!addEvent(kind, 1, { ...opt, key })) return null;
    // Started from a widget or Siri: it runs in the player, in its mini plan (no to-do timer of its own).
    const t = kind === 'task' ? (runner.run ? (runner.run(key, { quiet: true, since: t0 < Date.now() - 6e4 ? t0 : 0 }), taskBy(dayOf(at), key)) : startTask(key, t0)) : finishTask(key, at);
    if (kind === 'task' && runner.run && t0 < Date.now() - 6e4) startedAt(t0);
    for (const b of S.blocks) if (b.b != null && b.b >= at - 1000) b.u = Date.now();
    const r = running(); if (r) r.u = Date.now();
    return t ? `${t.name} · ${kind === 'task' ? `started ${clock(t0)}` : 'done ✓'}` : null;
  }
  if (verb === 'meal') {
    // "meal:shake" = one of your foods; "meal:lib:roti" = one from the Indian food library.
    const fid = kind.slice(5), f = S.lists.foods.find(x => x.id === fid) || libFood(fid); if (!f) return `No food called "${fid}"`;
    return addEvent('meal', 1, { ...opt, ...mealFields(f) }) ? `${f.name} · ${f.p}g protein` : null;
  }
  if (verb === 'floor') { if (!addEvent(kind, 1, opt)) return null; day(d).c[`f:${arg}`] = 1; stampDay(d); return 'Floor item ticked'; }
  if (verb === 'app_open' || verb === 'app_close') { // "app_open:2" = on the iPad
    const dev = arg === '2' || v === 2 ? 2 : 1;
    addEvent(verb, dev, { ...opt, app: note.slice(0, 40) || 'App' }); return null; // silent: no toast per app switch
  }
  if (kind === 'screen_total') { // typed total for a device: note "ipad" or val > 0 minutes
    const dev = /ipad/i.test(note) ? 2 : 1;
    return addEvent('screen_total', Math.round(v), { ...opt, dev }) ? `${DEVICES[dev]} Screen Time ${Math.round(v)}m` : null;
  }
  // "mood:4" (the Battery widget's buttons) = val 4.
  if (verb === 'mood') { if (/^[1-5]$/.test(arg || '')) v = +arg; if (!addEvent('mood', v, opt)) return null; day(d).mood = clamp(Math.round(v), 1, 5); stampDay(d); return `Battery ${day(d).mood}/5`; }
  if (kind === 'weight') { if (v < 30 || v > 250) return 'Weight looks off'; if (!addEvent('weight', v, opt)) return null; day(d).weight = v; stampDay(d); return `Weight ${v} kg`; }
  if (!/^[a-z0-9_:\-]{1,40}$/.test(kind)) return null;
  return addEvent(kind, v, opt) ? `Logged ${kind.replace(/_/g, ' ')}` : null;
}

// A Health delivery (daypulse_health_push, a deep link, or a file import) for one day.
export function applyHealthPayload(p, at = Date.now()) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : dayOf(at);
  const r = { ...(S.health[d] || {}) }, set = (k, x) => { if (x != null) r[k] = x; };
  set('move', num(p.move, 0, 8000, 'sum')); set('exercise', num(p.exercise, 0, 1440, 'sum')); set('stand', num(p.stand, 0, 24, 'sum'));
  set('steps', num(p.steps, 0, 150000, 'sum'));
  set('hrv', num(p.hrv, 1, 300, 'avg')); set('rhr', num(p.rhr, 20, 200, 'avg'));
  set('vo2', num(p.vo2, 10, 95, 'last'));
  // SpO2 as a fraction (0.97) or a percent (97): scaled before rounding, so 0.97 stays 97%.
  const spa = nums(p.spo2).map(x => x > 0 && x <= 1 ? x * 100 : x).filter(x => x >= 50 && x <= 100); set('spo2', spa.length ? Math.round(spa.reduce((a, x) => a + x, 0) / spa.length * 10) / 10 : null);
  set('weight', num(p.weight, 30, 250, 'last'));
  // Food and water from Apple Health (what Google Health and other apps write there): the day's
  // totals. Water in litres (under 20) is taken as litres. x: the totals already leave out what
  // DayPulse itself saved to Health (read by DoctorMe straight from Health).
  { const f = { ...(r.food || {}) }, put = (k, x) => { if (x != null) f[k] = x; };
    put('kc', num(p.kcal ?? p.energy, 0, 20000, 'sum')); put('p', num(p.protein, 0, 1000, 'sum'));
    put('cb', num(p.carbs, 0, 2000, 'sum')); put('ft', num(p.fat, 0, 1000, 'sum'));
    const w = num(p.water, 0, 20000, 'sum'); put('w', w != null && w > 0 && w < 20 ? Math.round(w * 1000) : w);
    if (['kcal', 'energy', 'protein', 'carbs', 'fat', 'water'].some(k => p[k] != null && p[k] !== '')) { f.x = p.x ? 1 : 0; f.at = Date.now(); r.food = f; } }
  if (p.workouts != null && p.workouts !== '') { const w = String(Array.isArray(p.workouts) ? p.workouts.join('\n') : p.workouts).trim(); r.workouts = w.slice(0, 300); r.wcount = w ? w.split(/\n+/).filter(Boolean).length : 0; }
  // Workouts with their times ("wk"): each lands on the day it started, on its sport's timer.
  if (p.wk != null && p.wk !== '') { const W = workoutsFrom(p.wk); if (W.length) { const by = {}; for (const x of W) (by[dayOf(x.a)] ||= []).push(x); for (const [dd, L] of Object.entries(by)) { const o = dd === d ? r : { ...(S.health[dd] || {}) }; o.wk = L; if (dd !== d) { o.at = Date.now(); S.health[dd] = o; } } } }
  if (p.ss || p.se) {
    const sl = sleepDays(p.ss, p.se, at);
    if (sl) for (const [dd, x] of Object.entries(sl)) {
      const o = dd === d ? r : { ...(S.health[dd] || {}) };
      if (x.segs.length) o.slp = x.segs;
      if (x.complete && x.night) o.sleep = x.night / 60; // to the minute, as Health shows it
      o.at = Date.now(); o.src = 'watch';
      if (dd !== d) S.health[dd] = o;
    }
  } else { const sh = hours(p.sleep); if (sh != null && sh >= 0.5 && sh <= 16) r.sleep = Math.round(sh * 10) / 10; }
  r.at = Date.now(); r.src = 'watch';
  S.health[d] = r;
  if (r.weight != null && !S.days[d]?.weight) { day(d).weight = r.weight; stampDay(d); }
  return r.food && !(p.steps || p.ss || p.sleep || p.wk) ? 'Apple Health food in' : 'Apple Health data in';
}
