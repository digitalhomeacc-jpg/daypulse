// Clean: the parts that turn "smoke less" into something you can follow minute by minute.
// • Pace: today's cap spread over the hours you have left. "Next one after 11:40a" is a time to
//   wait for, not a feeling. A + tapped early asks once; every log remembers whether it was on pace.
// • Taper: the weekly step down (built in Reduce it) arrives on Monday as one tap, or "hold a week".
// • Money jar: what you don't spend, against your own baseline, fills a goal you chose (whey, shoes).
// • Window plans: what you'll do instead in your danger window, written ahead; NOW starts it, and
//   after the window says whether it held.
// • Clean-days calendar: a month at a glance per habit (the private one only by its alias, behind
//   the vault).
// • Why I'm stopping: your reasons, written once, shown when a slip is logged and in the Shield.
//   Never on NOW for the private habit, and not on NOW at all under Stealth.
import { S, h, today, addDays, fmtDay, parseD, dayStart, touch, uid, habit, showName, countOn, spentOn, eventsOn, tracked, vault, clock, hm, dur, rupee, plural, active, qty, dayOf, moment, startMoment, addEvent, removeEvent } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SCREENS, push, replace } from '../nav.js';
import { ACT, INPUT, commit } from '../act.js';
import { card, sec, note, related, f1, group, row, stats, bars, go } from './kit.js';
import { bedMin } from './today.js';
import { wakeAt, usualWake } from '../tasks.js';
import { gaps, planCap, planWeek, planDue, taperPlan } from '../analysis.js';
import { windows, winLabel, minsToWindow, mondayOf, insHooks } from '../coach.js';
import { confetti } from '../motion.js';
import { ladMoves, ladOf } from './ladder.js';

const visibleHb = hb => !!hb && !(hb.vault && !vault.open);
// Your words about the private habit stay off every glanceable surface.
const privateOk = hb => !S.settings.stealth && !hb?.vault;

/* ---------- pace ---------- */
// On by default for a counted habit with a cap of 3 or more (cigarettes), never for the vault one.
export const paceOn = hb => !!hb && hb.unit !== 'min' && !hb.vault && !hb.archived && (+hb.cap || 0) > 0 && (hb.pace ?? (+hb.cap || 0) >= 3);
// The end of today's waking day (bedtime; past midnight counts as tonight).
function endMs(d = today()) { const b = bedMin(); return dayStart(d) + (b < 240 ? b + 1440 : b) * 6e4; }
function upMs(d = today()) { const w = wakeAt(d); if (w) return w; const u = usualWake(d); return dayStart(d) + (u != null ? u : 7 * 60) * 6e4; }
// left = what's left of today's cap. The gap spreads it evenly from the last one (or from waking)
// to bedtime, and never below your own usual gap: if you already space them wider, that stays.
export function pace(hb, now = Date.now()) {
  if (!paceOn(hb)) return null;
  const d = today(), n = countOn(d, hb.id), cap = +hb.cap, left = Math.max(0, Math.floor(cap - n)), end = endMs(d);
  const ev = eventsOn(d, hb.id), last = ev.length ? Math.max(...ev.map(e => e.at)) : null, from = last ?? Math.min(upMs(d), now);
  const med = gaps(hb.id, 14).med;
  const even = left ? (end - from) / 6e4 / (left + 1) : null;
  const gap = left ? Math.max(20, Math.round(Math.max(even, Math.min(med || 0, 180)) / 5) * 5) : null;
  const next = left && from + gap * 6e4 < end ? from + gap * 6e4 : null;
  const early = next && now < next ? Math.ceil((next - now) / 6e4) : 0;
  // At your usual gap, the time the cap runs out (only worth saying if it's before bedtime).
  const runOut = left && med ? Math.max(last ?? now, now) + left * med * 6e4 : null;
  return { hb, d, n, cap, left, end, from, last, gap, med, next, early, runOut: runOut && runOut < end - 30 * 6e4 ? runOut : null, over: n >= cap, late: now >= end };
}
// What the widget needs to work pace out by itself between syncs (bedtime, waking, your usual gap).
export const paceParams = hb => paceOn(hb) ? { end: endMs(), up: upMs(), med: gaps(hb.id, 14).med || null } : null;
insHooks.pace = paceParams;
// How the last 7 days went against pace (logs made with pace on carry pe = minutes early).
export function paceStats(hb, n = 7) {
  const from = Date.now() - n * 864e5, ev = S.events.filter(e => e.k === hb.id && e.at >= from && e.pe != null);
  const early = ev.filter(e => e.pe > 0);
  return { of: ev.length, on: ev.length - early.length, early: early.length, avg: early.length ? Math.round(early.reduce((a, e) => a + e.pe, 0) / early.length) : 0 };
}
// The watchlist line: "next 11:40a" while you're waiting.
export const paceTxt = hb => { const p = pace(hb); return p?.early ? ` · next allowed <span class="num" data-until="${p.next}" data-done="now">in ${dur(p.early)}</span>` : ''; };

// A + tapped before the pace time asks once; a second tap within 8 s logs it. Returns true when it asked.
let bump = null;
export function paceBump(hb, openShield) {
  // Only between logs: the first one of the day is never held up here (the gum card handles that).
  const p = pace(hb); if (!p?.last || !p.early || p.early <= 2) { bump = null; return false; }
  if (bump?.id === hb.id && Date.now() - bump.at < 8000) { bump = null; return false; }
  bump = { id: hb.id, at: Date.now() }; haptic();
  toast(`Pace: next ${showName(hb)} after ${clock(p.next)}, ${dur(p.early)} from now. Tap + again to log it anyway.`, () => openShield(hb.id), { label: 'Shield', ms: 8000 });
  return true;
}
// Stamp a fresh log with how early it was against pace (0 = on pace). Called just before it's saved.
export function stampPace(e, p) { if (e && p && p.left) e.pe = p.early; }

/* ---------- taper ---------- */
export function taperLine(hb) {
  if (!hb.plan) return null;
  const caps = hb.plan.caps || [], w = planWeek(hb), i = Math.min(Math.max(w ?? 0, 0), caps.length - 1), nx = caps[i + 1];
  const mon = addDays(mondayOf(today()), 7);
  return { week: i + 1, of: caps.length, cap: +hb.cap, next: nx, mon, done: i >= caps.length - 1 };
}
// Hold the plan one week: every later step moves a week back.
ACT['tp-hold'] = el => { const hb = habit(el.dataset.id); if (!hb?.plan) return; hb.plan.mon = addDays(hb.plan.mon, 7); touch('lists'); commit(); toast('Held for a week. The next step is next Monday.'); };
ACT['tp-step'] = el => { const hb = habit(el.dataset.id), dd = hb && planDue(hb); if (!dd) return; hb.cap = dd.cap; touch('lists'); haptic(2); commit(); toast(`Week ${dd.week}: cap ${dd.cap}. One step down.`); };
ACT['pc-tog'] = el => { const hb = habit(el.dataset.id); if (!hb) return; hb.pace = !paceOn(hb); touch('lists'); commit(); toast(hb.pace ? 'Pace on.' : 'Pace off.'); };

// The pace card on a habit's screen.
export function paceCard(hb) {
  if (hb.unit === 'min' || hb.vault || !(+hb.cap > 0) || (!paceOn(hb) && +hb.cap < 3)) return '';
  const p = pace(hb), st = paceStats(hb), T = taperLine(hb), tp = !hb.plan ? taperPlan(hb) : null;
  if (!p) return `${sec('Pace', 'pc-s')}${card(`<p class="hint" style="margin:0">Pace is off. On, it spreads today's cap over the hours you have left and tells you when the next one is due.</p><button class="btn sm" style="margin-top:10px" data-act="pc-tog" data-id="${hb.id}">Turn pace on</button>`, 'pc')}`;
  const head = p.late ? `<b>Past bedtime.</b> The day's done: the next one is tomorrow's.`
    : p.over ? `<b class="${p.n > p.cap ? 'bad-t' : 'warn-t'}">Cap reached.</b> ${p.n > p.cap ? `${qty(p.n - p.cap)} over.` : 'Every one from here is over.'} The one you skip now counts the most.`
    : p.early ? `Next one after <b class="num">${clock(p.next)}</b> · <span class="num">${dur(p.early)}</span> to go`
    : p.next ? `<b class="good-t">You're on pace.</b> One now is within plan; after it the next is ${dur(p.gap)} later.` : `<b>${p.left} left</b> for the rest of today.`;
  const sub = p.left && !p.late ? `${qty(p.n)} of ${qty(p.cap)} · ${p.left} left until ${hm(bedMin())} · ${dur(p.gap)} apart${p.med && p.gap > p.med ? ` (your usual gap is ${dur(Math.round(p.med))})` : ''}` : '';
  const ins = p.runOut ? `At your usual gap of ${dur(Math.round(p.med))}, the ${qty(p.cap)} run out by <b>${clock(p.runOut)}</b>, with ${dur(Math.round((p.end - p.runOut) / 6e4))} still to go before bed. That evening stretch is where the cap breaks: spacing them out now protects it.`
    : st.of >= 5 ? `Last 7 days: <b>${st.on} of ${st.of}</b> on pace${st.early ? `; the early ones came ${dur(st.avg)} early on average` : ''}.` : '';
  const tl = T ? `Taper week ${T.week} of ${T.of} · cap ${qty(T.cap)}${T.next != null ? `, then ${qty(T.next)} from ${fmtDay(T.mon)}` : ' (the last step)'}`
    : tp && tp.caps.length > 1 ? `No taper yet: ${qty(tp.caps[0])} → ${qty(tp.goal)} over ${plural(tp.caps.length, 'week')}, about 15% less each week.` : '';
  return `${sec('Pace · today', 'pc-s', `<button class="link" data-act="pc-tog" data-id="${hb.id}">Turn off</button>`)}${card(`<p style="margin:0 0 4px;font-size:17px;line-height:1.35">${head}</p>${sub ? `<p class="hint num" style="margin:0">${sub}</p>` : ''}
    ${ins ? `<p class="small" style="margin:10px 0 0;line-height:1.45">${ins}</p>` : ''}
    ${tl ? `<button class="row lnk" style="margin-top:10px;padding:0" ${go('hreduce', { id: hb.id })}><span class="grow small">📉 ${tl}</span><span class="link">${T ? 'Plan' : 'Start'}</span></button>` : ''}`, 'pc')}`;
}

/* ---------- money jar ---------- */
// S.lists.jar = { name, icon, amt, at: first day, base: ₹ a day before it started }; S.lists.jars = goals bought.
const JAR_PRE = [['💪', 'Whey, 1 kg', 2200], ['👟', 'Gym shoes', 2500], ['🏋️', 'Resistance bands', 700], ['📚', 'A NEET PG test series', 3000]];
const dailySpend = d => active('habits').filter(x => x.unit !== 'min').reduce((a, x) => a + spentOn(d, x.id), 0);
// The baseline: what a tracked day cost over the 14 tracked days before the jar started.
// Fewer than 7 days is still a real number: it says so, and it can be edited.
function baseInfo(d0) { const v = []; for (let i = 1; i <= 60 && v.length < 14; i++) { const d = addDays(d0, -i); if (d < S.settings.start) break; if (tracked(d)) v.push(dailySpend(d)); } return v.length ? { v: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null; }
const baseBefore = d0 => baseInfo(d0)?.v ?? null;
export function jar() {
  const J = S.lists.jar; if (!J) return null;
  const t = today(), per = [];
  for (let d = J.at; d < t; d = addDays(d, 1)) if (tracked(d)) per.push({ d, v: J.base - dailySpend(d) });
  const saved = per.reduce((a, x) => a + x.v, 0) + (+J.add || 0), todayV = J.base - dailySpend(t);
  const last7 = per.slice(-7), rate = last7.length ? last7.reduce((a, x) => a + x.v, 0) / last7.length : null;
  const left = Math.max(0, J.amt - saved), eta = rate > 0 && left ? Math.ceil(left / rate) : null;
  return { ...J, per, saved, todayV, rate, left, eta, frac: Math.max(0, Math.min(1, saved / J.amt)), full: saved >= J.amt };
}
export function jarCard(where = 'money') {
  const J = jar();
  if (!J) {
    const bi = baseInfo(today()), b = bi?.v;
    if (b == null || b < 5) return '';
    return `${sec('Money jar', 'jar-s')}${card(`<p class="small" style="margin:0 0 10px;line-height:1.45">A tracked day has been costing you about <b>${rupee(Math.round(b))}</b>${bi.n < 7 ? ` (from ${plural(bi.n, 'day')} so far; you can change it)` : ''}. Pick something for the body and every rupee under that goes toward it.</p>
      <div class="chips" style="padding:0">${JAR_PRE.map(([i, n, a]) => `<button class="chip" data-act="jar-pick" data-n="${h(n)}" data-i="${i}" data-a="${a}">${i} ${h(n)} · ${rupee(a)}</button>`).join('')}<button class="chip" data-act="jar-pick">✏️ Something else</button></div>`, 'jar')}`;
  }
  const cheap = active('habits').filter(x => x.unit !== 'min' && !x.vault && +x.cost).sort((a, b) => +a.cost - +b.cost)[0];
  const line = J.full ? `<b class="good-t">It's full.</b> ${rupee(Math.round(J.saved))} that didn't go up in smoke. Go and buy it.`
    : J.eta ? `At this week's pace (${rupee(Math.round(J.rate))} a day) it's full in <b>${plural(J.eta, 'day')}</b>, around ${fmtDay(addDays(today(), J.eta))}.${cheap ? ` Each ${h(cheap.icon)} you skip puts ${rupee(+cheap.cost)} in.` : ''}`
    : J.per.length ? `Spending is at or above where it was when you started the jar, so it isn't filling yet.${cheap ? ` Each ${h(cheap.icon)} you skip puts ${rupee(+cheap.cost)} in.` : ''}`
    : `It starts filling from today's spending. Your baseline is ${rupee(Math.round(J.base))} a day.`;
  return `${sec('Money jar', 'jar-s', '<button class="link" data-act="jar-edit">Edit</button>')}${card(`<div class="hstack"><span class="em" style="font-size:30px">${h(J.icon || '🎯')}</span><span class="grow"><b>${h(J.name)}</b><small class="muted num" style="display:block">${rupee(Math.max(0, Math.round(J.saved)))} of ${rupee(J.amt)}${J.todayV > 0 ? ` · today so far +${rupee(Math.round(J.todayV))}` : ''}</small></span><b class="num" style="font-size:22px">${Math.round(J.frac * 100)}%</b></div>
    <div class="jar-bar"><i style="transform:scaleX(${J.frac.toFixed(3)})"></i></div>
    <p class="small" style="margin:10px 0 0;line-height:1.45">${line}</p>
    ${J.full ? `<button class="btn primary block" style="margin-top:10px" data-act="jar-bought">Bought it 🎉</button>` : ''}`, `jar-${where}`)}`;
}
let jarDraft = null;
function jarView() {
  const J = jarDraft; if (!J) return '';
  return `<h3>${S.lists.jar ? 'Edit the jar' : 'Money jar'}</h3><p class="lead">What it's for, and how much.</p>
    <div class="card"><label class="fld"><span>For</span><input data-in="jar-n" value="${h(J.name || '')}" placeholder="Whey, 1 kg" maxlength="40"></label>
    <label class="fld"><span>₹</span><input data-in="jar-a" type="number" inputmode="numeric" value="${J.amt || ''}" placeholder="2200"></label>
    <label class="fld"><span>Usual day</span><input data-in="jar-b" type="number" inputmode="numeric" value="${J.base != null ? Math.round(J.base) : ''}" placeholder="₹ a day on habits"></label>
    <p class="hint" style="margin:6px 0 0">Usual day: what habits cost you on a normal day before the jar. Every rupee under it goes in.</p>
    <div class="chips" style="padding:8px 0 0">${['💪', '👟', '🏋️', '📚', '🎧', '👕', '🎯'].map(i => `<button class="chip${J.icon === i ? ' on' : ''}" data-act="jar-icon" data-i="${i}">${i}</button>`).join('')}</div></div>
    <button class="btn primary block" data-act="jar-save">Save</button>${S.lists.jar ? '<button class="btn block" style="margin-top:8px" data-act="jar-del">Empty the jar</button>' : ''}`;
}
ACT['jar-pick'] = el => { jarDraft = { name: el.dataset.n || '', icon: el.dataset.i || '🎯', amt: +el.dataset.a || null, base: baseBefore(today()) }; if (el.dataset.n) return ACT['jar-save'](); openSheet(jarView); };
ACT['jar-edit'] = () => { jarDraft = { ...S.lists.jar }; openSheet(jarView); };
ACT['jar-icon'] = el => { jarDraft.icon = el.dataset.i; refreshSheet(); };
INPUT['jar-n'] = el => { jarDraft.name = el.value; };
INPUT['jar-a'] = el => { jarDraft.amt = +el.value || null; };
INPUT['jar-b'] = el => { jarDraft.base = el.value === '' ? null : Math.max(0, +el.value || 0); };
ACT['jar-save'] = () => {
  const J = jarDraft; if (!J?.name?.trim() || !(J.amt > 0)) return toast('Name it and give it a price.');
  const old = S.lists.jar, t = today();
  S.lists.jar = { name: J.name.trim(), icon: J.icon || '🎯', amt: Math.round(J.amt), at: old?.at || t, base: J.base ?? old?.base ?? baseBefore(t) ?? 0, add: old ? old.add || 0 : S.ui.jarCarry || 0 };
  delete S.ui.jarCarry;
  touch('lists'); closeSheet(); haptic(2); commit(); toast(`Jar: ${S.lists.jar.name}. Every rupee under your usual day goes in.`);
};
ACT['jar-del'] = () => { if (!confirm('Empty the jar? What it held is forgotten.')) return; delete S.lists.jar; touch('lists'); closeSheet(); commit(); };
ACT['jar-bought'] = () => {
  const J = jar(); if (!J) return;
  S.lists.jars = [...(S.lists.jars || []), { name: J.name, icon: J.icon, amt: J.amt, from: J.at, on: today() }];
  // What was saved beyond the goal carries into the next jar.
  const extra = Math.max(0, Math.round(J.saved - J.amt));
  delete S.lists.jar; if (extra) S.ui.jarCarry = extra; touch('lists'); haptic(3); confetti(); commit();
  toast(`${J.name}: bought with money that used to go up in smoke.${extra ? ` ${rupee(extra)} carries into the next jar.` : ''}`);
};

/* ---------- danger-window plans ---------- */
// hb.wplan = { a: kind, t: text, at: day it was written }.
const WP = [['study', '📚', 'A 25-minute study block, phone in the other room'], ['walk', '🚶', 'A 10-minute walk, no wallet'], ['shower', '🚿', 'Cold shower, then food'], ['gym', '🏋️', 'Push-ups and a set of curls'], ['call', '📞', 'Call home or a friend'], ['eat', '🍳', 'Eat a proper meal first']];
const inWin = (w, at) => { const hh = new Date(at).getHours(); return hh === w.from || hh === (w.from + 1) % 24; };
const winCount = (w, d) => eventsOn(d, w.hb.id).filter(e => inWin(w, e.at)).reduce((a, e) => a + (+e.v || 1), 0);
// Logs inside the window, per tracked day: before the plan vs since.
export function winEffect(w) {
  const P = w.hb.wplan, t = today(), B = [], A = [];
  for (let i = 1; i <= 28; i++) { const d = addDays(t, -i); if (!tracked(d)) continue; (P && d >= P.at ? A : B).push(winCount(w, d)); }
  const m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  return { before: m(B.slice(0, 14)), since: m(A), nSince: A.length };
}
export const planText = hb => hb.wplan ? (visibleHb(hb) || !hb.vault ? hb.wplan.t : 'Your plan') : null;
let wpFor = null;
export function openWinPlan(id) { wpFor = { id, t: habit(id)?.wplan?.t || '' }; openSheet(wpView, { onClose: () => { wpFor = null; } }); }
function wpView() {
  const hb = wpFor && habit(wpFor.id), w = hb && windows().find(x => x.hb.id === hb.id); if (!hb) return '';
  return `<h3>${h(showName(hb))}${w ? ` · ${winLabel(w)}` : ''}</h3><p class="lead">What you'll do instead when the window opens. Decided now, while it's easy.</p>
    <div class="chips" style="padding:0 0 12px">${WP.map(([a, i, t]) => `<button class="chip${wpFor.t === t ? ' on' : ''}" data-act="wp-pick" data-a="${a}" data-t="${h(t)}">${i} ${h(t)}</button>`).join('')}</div>
    <div class="card"><label class="fld"><span>Plan</span><input data-in="wp-t" value="${h(wpFor.t)}" placeholder="When it opens, I will…" maxlength="80"></label></div>
    <button class="btn primary block" data-act="wp-save">Save the plan</button>${hb.wplan ? '<button class="btn block" style="margin-top:8px" data-act="wp-del">Remove it</button>' : ''}`;
}
ACT['wp-pick'] = el => { wpFor.t = el.dataset.t; wpFor.a = el.dataset.a; refreshSheet(); };
INPUT['wp-t'] = el => { wpFor.t = el.value; wpFor.a = WP.find(x => x[2] === el.value)?.[0] || 'own'; };
ACT['wp-save'] = () => {
  const hb = habit(wpFor?.id), t = (wpFor?.t || '').trim(); if (!hb || !t) return toast('Write what you\'ll do.');
  hb.wplan = { a: wpFor.a || WP.find(x => x[2] === t)?.[0] || 'own', t, at: hb.wplan?.at || today() };
  touch('lists'); closeSheet(); haptic(2); commit(); toast('Saved. NOW brings it up before the window opens.');
};
ACT['wp-del'] = () => { const hb = habit(wpFor?.id); if (!hb) return; delete hb.wplan; touch('lists'); closeSheet(); commit(); };
ACT['wp-open'] = el => openWinPlan(el.dataset.id);
// Run the plan: a study block starts the timer; anything else is marked as started for today.
export function runWinPlan(hb, startStudy) {
  const P = hb.wplan; if (!P) return;
  S.ui.wpRan = { ...(S.ui.wpRan || {}), [`${hb.id}:${today()}`]: Date.now() };
  if (P.a === 'study' && startStudy) return startStudy();
  if (P.a === 'walk' && moment('walk')) { startMoment('walk'); commit(); }
  haptic(2); commit(); toast(`Go: ${planText(hb)}. I'll check the window when it closes.`);
}
// After a window closes (within 3 hours): did the plan hold? Counted from your logs, nothing to answer.
export function winResult(w, now = new Date()) {
  const M = now.getHours() * 60 + now.getMinutes(), endM = ((w.from + 2) % 24) * 60, since = (M - endM + 1440) % 1440;
  if (since > 180 || minsToWindow(w, now) === 0) return null;
  const d = today(), n = winCount(w, d), E = winEffect(w), usual = E.before;
  if (usual == null) return null;
  return { n, usual, held: n < usual * 0.6 || n === 0, ran: !!S.ui.wpRan?.[`${w.hb.id}:${d}`] };
}
export function winPlansGroup() {
  const ws = windows(); if (!ws.length) return '';
  return group('Your plan for each window', ws.map(w => {
    const E = winEffect(w), P = w.hb.wplan;
    const sub = P ? `${h(planText(w.hb))}${E.nSince >= 3 && E.before != null ? ` · ${f1(E.since)} a day in the window since, from ${f1(E.before)}` : ''}` : 'No plan yet: write one while it\'s easy';
    return `<button class="row lnk" data-key="wp-${w.hb.id}" data-act="wp-open" data-id="${w.hb.id}"><span class="em">${P ? '📝' : '➕'}</span><span class="grow"><div class="t">${h(showName(w.hb))} · ${winLabel(w)}</div><div class="s">${sub}</div></span><span class="faint">›</span></button>`;
  }), 'wpg');
}

/* ---------- reasons ---------- */
// hb.why = [{ id, t }]: up to 6.
const WHY_SUGGEST = { cigs: ['Lungs that keep up in the gym', 'Not smelling of smoke on rounds', 'The money goes to whey', 'Being the doctor I tell patients to be', 'Waking up without the cough'], joints: ['Clear head for NEET PG', 'Remembering what I studied', 'Sleeping on time, up for duty', 'Not hiding anything'], drift: ['Hours back for study', 'Sleep on time'], _: ['Feeling in control again', 'Being proud of my days', 'The person I\'m building'] };
export const reasons = hb => (hb?.why || []).filter(x => x.t);
// One reason, picked by the event id so it changes log to log. '' when it mustn't show here.
export function reasonFor(hb, seed = '') {
  const R = reasons(hb); if (!R.length || !privateOk(hb)) return '';
  let n = 0; for (const c of String(seed)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return R[n % R.length].t;
}
let reveal = false;
export function whyCard(hb) {
  if (hb.unit === 'min' && hb.id !== 'drift') return '';
  const R = reasons(hb), blur = S.settings.stealth && !reveal;
  return `${sec('Why I\'m stopping', 'why-s', `${R.length && S.settings.stealth ? `<button class="link" data-act="why-reveal">${reveal ? 'Hide' : 'Show'}</button> ` : ''}<button class="link" data-act="why-edit" data-id="${hb.id}">${R.length ? 'Edit' : 'Write'}</button>`)}${card(R.length
    ? `<ul class="why-l${blur ? ' jblur' : ''}">${R.map(x => `<li>${h(x.t)}</li>`).join('')}</ul><p class="hint" style="margin:8px 0 0">${hb.vault ? 'Shown in the Shield when the vault is open.' : 'One comes back each time you log one, and all of them in the Shield.'}${S.settings.stealth && !hb.vault ? ' Under Stealth, only in the Shield.' : ''}</p>`
    : `<p class="small" style="margin:0;line-height:1.45">Write your reasons once, on a good day. They come back at the moment it counts: right after you log one, and in the Shield.</p>`, 'why')}`;
}
let whyFor = null;
function whyView() {
  const hb = whyFor && habit(whyFor.id); if (!hb) return '';
  const R = reasons(hb), sug = (WHY_SUGGEST[hb.id] || WHY_SUGGEST._).filter(t => !R.some(x => x.t === t));
  return `<h3>Why I'm stopping</h3><p class="lead">In your own words. Short is better: you'll read these in a hard moment.</p>
    ${R.length ? `<div class="card flush">${R.map(x => `<div class="row" data-key="wy-${x.id}"><span class="grow">${h(x.t)}</span><button class="link bad-t" data-act="why-del" data-id="${x.id}" aria-label="Remove">✕</button></div>`).join('')}</div>` : ''}
    ${R.length < 6 ? `<div class="card"><label class="fld"><span>Add</span><input data-in="why-t" placeholder="Because…" maxlength="90"></label></div>
    ${!hb.vault && sug.length ? `<div class="sec">Ideas</div><div class="chips" style="padding:0 0 12px">${sug.map(t => `<button class="chip" data-act="why-sug" data-t="${h(t)}">+ ${h(t)}</button>`).join('')}</div>` : ''}
    <button class="btn primary block" data-act="why-add">Add</button>` : '<p class="hint">Six is plenty.</p>'}<button class="btn block" style="margin-top:8px" data-act="why-done">Done</button>`;
}
let whyText = '';
const addWhy = t => { const hb = habit(whyFor?.id); t = (t || '').trim(); if (!hb || !t) return; hb.why = [...reasons(hb), { id: uid(), t }].slice(0, 6); touch('lists'); commit(); whyText = ''; refreshSheet(); };
ACT['why-edit'] = el => { whyFor = { id: el.dataset.id }; whyText = ''; openSheet(whyView, { onClose: () => { whyFor = null; } }); };
ACT['why-reveal'] = () => { reveal = !reveal; commit(); };
INPUT['why-t'] = el => { whyText = el.value; };
ACT['why-add'] = () => addWhy(whyText || document.querySelector('[data-in="why-t"]')?.value);
ACT['why-sug'] = el => addWhy(el.dataset.t);
ACT['why-del'] = el => { const hb = habit(whyFor?.id); if (!hb) return; hb.why = reasons(hb).filter(x => x.id !== el.dataset.id); touch('lists'); commit(); refreshSheet(); };
ACT['why-done'] = () => closeSheet();
addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target?.matches?.('[data-in="why-t"]') && whyFor) { e.preventDefault(); ACT['why-add'](); } });
// For the Shield: all of them, for a habit you can see (the vault one only while it's open).
export function shieldReasons(id) {
  const hb = habit(id); if (!hb || !visibleHb(hb)) return '';
  const R = reasons(hb); if (!R.length) return '';
  return `<div class="card glow" data-key="sh-why"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">WHY YOU'RE STOPPING</div><ul class="why-l" style="margin-top:6px">${R.map(x => `<li>${h(x.t)}</li>`).join('')}</ul></div>`;
}

/* ---------- clean-days calendar ---------- */
const capOn = (hb, d) => { const c = hb.plan ? planCap(hb, d) : null; return c != null ? c : +hb.cap || 0; };
// 0 clean · 1 under cap · 2 over · null not tracked.
const dayState = (hb, d) => { if (!tracked(d)) return null; const n = countOn(d, hb.id); return n === 0 ? 0 : n <= capOn(hb, d) ? 1 : 2; };
function streaks(hb) {
  const t = today(), start = S.settings.start;
  let cur = 0, best = 0, run = 0, ucur = 0, ubest = 0, urun = 0, counting = true, ucounting = true;
  // Today only counts once it's clean so far; a slip today ends the current run.
  for (let d = start; d <= t; d = addDays(d, 1)) {
    const s = dayState(hb, d);
    if (s == null) { if (d !== t) { run = 0; urun = 0; } continue; }
    run = s === 0 ? run + 1 : 0; urun = s <= 1 ? urun + 1 : 0;
    best = Math.max(best, run); ubest = Math.max(ubest, urun);
  }
  for (let d = t; d >= start; d = addDays(d, -1)) {
    const s = dayState(hb, d);
    if (s == null) { if (d === t) continue; counting = ucounting = false; break; }
    if (counting) { if (s === 0) cur++; else counting = false; }
    if (ucounting) { if (s <= 1) ucur++; else ucounting = false; }
    if (!counting && !ucounting) break;
  }
  return { cur, best, ucur, ubest };
}
const WD = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
function weekdayLine(hb) {
  const A = WD.map(() => ({ ok: 0, of: 0 })), t = today();
  for (let i = 1; i <= 56; i++) { const d = addDays(t, -i), s = dayState(hb, d); if (s == null) continue; const k = (parseD(d).getDay() + 6) % 7; A[k].of++; if (s <= 1) A[k].ok++; }
  const R = A.map((x, i) => ({ ...x, i, r: x.of >= 2 ? x.ok / x.of : null })).filter(x => x.r != null);
  if (R.length < 4) return '';
  const lo = R.slice().sort((a, b) => a.r - b.r)[0], hi = R.slice().sort((a, b) => b.r - a.r)[0];
  if (hi.r - lo.r < 0.34) return '';
  return `<b>${WD[lo.i]}</b> are the hardest: under cap on ${lo.ok} of ${lo.of}, against ${hi.ok} of ${hi.of} on ${WD[hi.i].toLowerCase()}. Plan ${WD[lo.i].toLowerCase()} the night before.`;
}
SCREENS.hcal = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · calendar`,
  render(p) {
    const hb = habit(p.id);
    if (!hb) return '<div class="empty">This habit is gone.</div>';
    if (!visibleHb(hb)) return card(`<p class="hint" style="margin:0">Locked. Unlock to see the details.</p><button class="btn" style="margin-top:10px" data-act="hb-unlock" data-id="${hb.id}">Unlock</button>`, 'w-lock');
    const t = today(), m = p.m || t.slice(0, 7), [Y, Mo] = m.split('-').map(Number), first = `${m}-01`, nDays = new Date(Y, Mo, 0).getDate(), pad = (parseD(first).getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < pad; i++) cells.push('<span class="hc-c hc-pad"></span>');
    let clean = 0, under = 0, over = 0, tr = 0;
    for (let i = 1; i <= nDays; i++) {
      const d = `${m}-${String(i).padStart(2, '0')}`, fut = d > t, s = fut ? null : dayState(hb, d), n = s == null ? null : countOn(d, hb.id);
      if (s != null) { tr++; if (s === 0) clean++; if (s <= 1) under++; if (s === 2) over++; }
      cells.push(`<button class="hc-c ${fut ? 'hc-fut' : s == null ? 'hc-none' : `hc-${s}`}${s === 1 && n >= capOn(hb, d) ? ' hc-a' : ''}${d === t ? ' hc-t' : ''}" ${s != null ? go('hday', { id: hb.id, d }) : 'disabled'} aria-label="${fmtDay(d)}${n != null ? `: ${n}` : ''}"><span>${i}</span>${n ? `<small class="num">${hb.unit === 'min' ? dur(n) : qty(n)}</small>` : s === 0 ? '<small>✓</small>' : ''}</button>`);
    }
    const st = streaks(hb), prev = `${Mo === 1 ? Y - 1 : Y}-${String(Mo === 1 ? 12 : Mo - 1).padStart(2, '0')}`, next = `${Mo === 12 ? Y + 1 : Y}-${String(Mo === 12 ? 1 : Mo + 1).padStart(2, '0')}`;
    const canPrev = prev >= (S.settings.start || t).slice(0, 7), canNext = next <= t.slice(0, 7);
    const label = parseD(first).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), wl = weekdayLine(hb);
    const zeroHabit = !(+hb.cap > 0);
    return `${stats([[st.cur, zeroHabit ? 'clean days now' : 'clean now'], [st.best, 'best clean run'], [st.ucur, 'under cap now'], [st.ubest, 'best under-cap run']])}
      <div class="hc-nav" data-key="hc-nav"><button class="link" data-act="hc-m" data-id="${hb.id}" data-m="${prev}" ${canPrev ? '' : 'disabled'} aria-label="Previous month">‹</button><b>${label}</b><button class="link" data-act="hc-m" data-id="${hb.id}" data-m="${next}" ${canNext ? '' : 'disabled'} aria-label="Next month">›</button></div>
      ${card(`<div class="hc-g">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span class="hc-h">${x}</span>`).join('')}${cells.join('')}</div>
        <div class="hc-k"><span><i class="hc-0"></i>Clean</span>${zeroHabit ? '' : '<span><i class="hc-1"></i>Under cap</span><span><i class="hc-1 hc-a"></i>At cap</span>'}<span><i class="hc-2"></i>Over</span><span><i class="hc-none"></i>Not tracked</span></div>`, `hc-${m}`)}
      ${tr ? note(`${label.split(' ')[0]}: ${plural(clean, 'clean day')}${zeroHabit ? '' : `, ${under} of ${tr} under cap`}${over ? `, ${over} over` : ''}.${st.cur && st.cur >= st.best && st.best >= 2 ? ' This is your best run yet: keep it going tonight.' : st.best > st.cur && st.cur ? ` ${st.best - st.cur} more to match your best.` : ''}`) : note('No tracked days this month.')}
      ${wl ? card(`<p class="small" style="margin:0;line-height:1.45">${wl}</p>`, 'hc-wd') : ''}
      ${related([['watch', { id: hb.id }, h(hb.icon), h(showName(hb))], ['hprog', { id: hb.id }, '📈', 'Progress'], ['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};
ACT['hc-m'] = el => replace('hcal', { id: el.dataset.id, m: el.dataset.m });

/* ---------- NOW moves ---------- */
// add() is NOW's own; startStudy comes from it too.
export function quitMoves(add, { openShield, startStudy }) {
  switchMoves(add); ladMoves(add);
  const d = today(), now = new Date(), M = now.getHours() * 60 + now.getMinutes(), mon = mondayOf(d), isMon = d === mon;
  for (const hb of active('habits')) {
    if (!visibleHb(hb) || ladOf(hb) || hb.quiet) continue;
    // The weekly taper step, on its week: lower it, or hold a week.
    const due = planDue(hb);
    if (due) {
      const D = [], from = addDays(d, -7); for (let x = from; x < d; x = addDays(x, 1)) if (tracked(x)) D.push(countOn(x, hb.id));
      const a7 = D.length ? D.reduce((a, b) => a + b, 0) / D.length : null, above = a7 != null && a7 > +hb.cap;
      add({ k: `taper-${hb.id}-${mon}`, pri: 58, icon: '📉', tag: `Taper · week ${due.week}`, title: `${showName(hb)}: cap ${qty(+hb.cap)} → ${qty(due.cap)}`,
        why: a7 == null ? 'A new week of your taper. One step down.' : above ? `Last week averaged ${f1(a7)} a day, above the cap of ${qty(+hb.cap)}. Holding a week to get under it first is fine: a cap you keep breaking teaches nothing.` : `Last week averaged ${f1(a7)} a day, inside the cap. You're ready for the next step.`,
        go: [above ? 'Lower it anyway' : 'Lower the cap', () => ACT['tp-step']({ dataset: { id: hb.id } })], alt: ['Hold a week', () => ACT['tp-hold']({ dataset: { id: hb.id } })] });
    }
    // Monday, no plan, still well above zero: offer one.
    if (isMon && !hb.plan && !hb.vault && hb.unit !== 'min' && +hb.cap >= 3) {
      const T = taperPlan(hb);
      if (T.a7 != null && T.a7 >= 3 && T.caps.length > 2) add({ k: `taperstart-${hb.id}-${mon}`, pri: 34, icon: '📉', tag: 'New week', title: `Taper ${showName(hb)} from ${qty(T.caps[0])} a day`,
        why: `You averaged ${f1(T.a7)} a day last week. A taper takes it down about 15% a week, so ${qty(T.caps[0])} → ${qty(T.goal)} in ${plural(T.caps.length, 'week')}, with pace spacing them out inside each day.`,
        go: ['See the plan', () => push('hreduce', { id: hb.id })] });
    }
  }
  // A full jar.
  const J = jar();
  if (J?.full) add({ k: `jar-${J.at}`, pri: 52, icon: J.icon || '🎯', tag: 'Money jar', title: `${J.name}: the jar's full`, why: `${rupee(Math.round(J.saved))} that didn't go on habits since ${fmtDay(J.at)}. Buy it this week: the reward has to land for the next jar to mean anything.`, go: ['Bought it', () => ACT['jar-bought']()], alt: ['Open money', () => push('money')] });
  // After a danger window with a plan: the verdict, from the logs.
  for (const w of windows()) {
    if (!w.hb.wplan || !visibleHb(w.hb)) continue;
    const r = winResult(w, now); if (!r) continue;
    add({ k: `wres-${w.hb.id}-${d}`, pri: r.held ? 31 : 44, icon: r.held ? '✅' : '🔁', tag: `${winLabel(w)} is over`, title: r.held ? `${winLabel(w)}: ${r.n ? qty(r.n) : 'none'} today. The plan held.` : `${winLabel(w)}: ${qty(r.n)} today`,
      why: r.held ? `Usually ${f1(r.usual)} in that window. ${r.ran ? 'You ran the plan and it worked.' : 'It held even without starting the plan.'} Same again tomorrow.` : `About your usual (${f1(r.usual)}). ${r.ran ? 'The plan started but didn\'t carry the window. Something stronger, or somewhere else?' : 'The plan didn\'t get started. Tomorrow, tap Start when NOW brings it up before the window opens.'}`,
      go: r.held ? null : ['Change the plan', () => openWinPlan(w.hb.id)] });
  }
}

/* ---------- switching: J's → darts, to taper out ---------- */
// from.sw = { to: habit id, at: first day, mon: its Monday, caps: per-week J caps }.
// A swap is a log of the lighter one in place of a J: every log of a habit made for the switch
// (to.swFor), or a cigarette you mark "instead of a J" on the bar that follows a log.
const weekDays = (mon, upTo = today()) => { const L = []; for (let d = mon; d <= upTo && L.length < 7; d = addDays(d, 1)) L.push(d); return L; };
const weekCount = (id, mon) => weekDays(mon, addDays(mon, 6) < today() ? addDays(mon, 6) : today()).reduce((a, d) => a + countOn(d, id), 0);
const swapsIn = (from, mon) => { const a = dayStart(mon), b = a + 7 * 864e5; return S.events.filter(e => e.at >= a && e.at < b && (e.sw === from.id || habit(e.k)?.swFor === from.id)).reduce((s, e) => s + (+e.v || 1), 0); };
// Where you are per week: the tracked days before the switch, scaled to 7.
function weeklyBase(hb, before = today()) {
  const v = []; for (let i = 1; i <= 21 && v.length < 14; i++) { const d = addDays(before, -i); if (d < S.settings.start) break; if (tracked(d)) v.push(countOn(d, hb.id)); }
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length * 7 : null;
}
// About a quarter less each week (at least one), down to zero.
function swCaps(base) { const out = []; let c = Math.max(1, Math.ceil(base)); while (out.length < 12) { out.push(c); if (c <= 0) break; c = Math.max(0, c - Math.max(1, Math.round(c * 0.25))); } return out; }
export function swState(hb) {
  const sw = hb?.sw; if (!sw) return null; const to = habit(sw.to); if (!to) return null;
  const mon = mondayOf(today()), w = Math.max(0, Math.floor((parseD(mon) - parseD(sw.mon)) / (7 * 864e5))), caps = sw.caps || [], cap = caps[Math.min(w, caps.length - 1)] ?? 0;
  const n = weekCount(hb.id, mon), sws = swapsIn(hb, mon), weeks = [];
  for (let i = Math.min(w, 5); i >= 0; i--) { const m = addDays(mon, -7 * i); weeks.push({ mon: m, n: weekCount(hb.id, m), sw: swapsIn(hb, m) }); }
  const save1 = Math.max(0, (+hb.cost || 0) - (+to.cost || 0)), allSw = weeks.reduce((a, x) => a + x.sw, 0);
  return { sw, to, w, cap, next: caps[w + 1], n, left: Math.max(0, cap - n), sws, rate: n + sws ? sws / (n + sws) : null, weeks, save1, saved: allSw * save1, base: sw.base, done: cap === 0 && w >= caps.length - 1 };
}
export const swTxt = hb => { const s = swState(hb); return s ? ` · <span class="num${s.n > s.cap ? ' bad-t' : ''}">${s.n}/${s.cap} this week</span>` : ''; };
export function switchCard(hb) {
  if (hb.unit === 'min' || hb.vault || hb.swFor) return '';
  const s = swState(hb);
  if (!s) {
    if (!hb.share && hb.id !== 'joints') return '';
    const others = active('habits').filter(x => x.id !== hb.id && x.unit !== 'min' && !x.vault);
    return `${sec('Switch to something lighter', 'sw-s')}${card(`<p class="small" style="margin:0 0 10px;line-height:1.45">Tapering by switching: each time the urge comes, have the lighter one instead, while the weekly allowance of ${h(showName(hb))} steps down. Pick what you're switching to.</p>
      <div class="chips" style="padding:0">${others.map(x => `<button class="chip" data-act="sw-start" data-id="${hb.id}" data-to="${x.id}">${h(x.icon)} ${h(showName(x))}</button>`).join('')}<button class="chip" data-act="sw-new" data-id="${hb.id}">＋ New habit: Darts</button></div>`, 'sw')}`;
  }
  const max = Math.max(1, ...s.weeks.map(x => x.n + x.sw));
  const head = s.done ? `<b class="good-t">The last step: none this week.</b> Every urge goes to ${h(showName(s.to))}, or rides out.`
    : s.n > s.cap ? `<b class="bad-t">${s.n} this week, over the ${s.cap} allowed.</b> The rest of this week: ${h(showName(s.to))} instead, every time.`
    : `<b>${s.left} of ${s.cap} left this week.</b>${s.next != null ? ` Next week: ${s.next}.` : ''}`;
  const rate = s.rate == null ? '' : `This week ${s.sws} of ${s.sws + s.n} went to ${h(showName(s.to))} (${Math.round(s.rate * 100)}%).`;
  return `${sec(`Switching to ${h(showName(s.to))}`, 'sw-s', '<button class="link" data-act="sw-stop" data-id="' + hb.id + '">Stop</button>')}${card(`<p style="margin:0 0 6px;line-height:1.4">${head}</p>
    <p class="small muted" style="margin:0 0 10px">${rate}${s.saved ? ` ${rupee(s.saved)} less spent since the switch.` : ''}</p>
    <div class="sw-w">${s.weeks.map(x => `<div class="sw-c"><div class="sw-b"><i class="sw-j" style="height:${(x.n / max * 100).toFixed(0)}%"></i><i class="sw-d" style="height:${(x.sw / max * 100).toFixed(0)}%"></i></div><small>${fmtDay(x.mon).replace(/^\w+ /, '')}</small></div>`).join('')}</div>
    <div class="hc-k"><span><i style="background:${hb.color}"></i>${h(showName(hb))}</span><span><i style="background:${s.to.color}"></i>${h(showName(s.to))} instead</span></div>
    <button class="btn primary block" style="margin-top:10px" data-act="sw-log" data-id="${hb.id}">${h(s.to.icon)} Had ${h(showName(s.to))} instead</button>`, 'sw')}`;
}
function startSwitch(hb, to) {
  const t = today(), base = weeklyBase(hb) ?? (+hb.cap || 1) * 7;
  hb.sw = { to: to.id, at: t, mon: mondayOf(t), base: Math.round(base * 10) / 10, caps: swCaps(base) };
  touch('lists'); haptic(2); commit();
  toast(`Switching to ${showName(to)}: ${hb.sw.caps[0]} ${showName(hb)} this week, then ${hb.sw.caps[1] ?? 0}.`);
}
ACT['sw-start'] = el => { const hb = habit(el.dataset.id), to = habit(el.dataset.to); if (hb && to) startSwitch(hb, to); };
ACT['sw-new'] = el => {
  const hb = habit(el.dataset.id); if (!hb) return;
  let to = habit('darts');
  if (!to) { to = { id: 'darts', name: 'Darts', alias: 'Break · D', icon: '🎯', color: '#22c55e', cap: Math.max(1, Math.round(+hb.cap || 1)), xp: 10, cost: 10, mins: 7, unit: 'stick', step: 1, action: true, swFor: hb.id }; S.lists.habits.push(to); }
  else to.swFor = hb.id;
  startSwitch(hb, to);
};
ACT['sw-stop'] = el => { const hb = habit(el.dataset.id); if (!hb?.sw || !confirm('Stop the switch? Logs stay; the weekly allowance goes.')) return; delete hb.sw; touch('lists'); commit(); };
// A swap logged in one tap: the lighter one, marked as in place of the heavier.
ACT['sw-log'] = el => {
  const hb = habit(el.dataset.id), s = swState(hb); if (!s) return;
  const e = addEvent(s.to.id, 1, { sw: hb.id, ...(+s.to.cost ? { cost: +s.to.cost } : {}) }); haptic(2); commit();
  const n = swapsIn(hb, mondayOf(today()));
  toast(`${showName(s.to)} instead · ${plural(n, 'swap')} this week${s.save1 ? ` · ${rupee(s.save1)} less` : ''}`, () => { if (e) removeEvent(e.id); commit(); });
};
// On the bar after a log of the lighter one: "instead of a J".
ACT['sw-mark'] = el => { const e = S.events.find(x => x.id === el.dataset.e); if (!e) return; if (e.sw) delete e.sw; else e.sw = el.dataset.f; e.u = Date.now(); haptic(); commit(); toast(e.sw ? `Counted as a swap for ${showName(habit(el.dataset.f))}` : 'Not a swap'); };
export function swapChip(e) {
  const from = active('habits').find(x => x.sw?.to === e.k); if (!from || habit(e.k)?.swFor) return '';
  return `<button class="chip${e.sw ? ' on' : ''}" data-act="sw-mark" data-e="${e.id}" data-f="${from.id}">🔁 Instead of ${h(showName(from))}</button>`;
}
// NOW: the week's allowance is used up.
export function switchMoves(add) {
  const d = today();
  for (const hb of active('habits')) {
    const s = swState(hb); if (!s || !visibleHb(hb) || ladOf(hb) || hb.quiet || s.n < s.cap) continue;
    add({ k: `swcap-${hb.id}-${d}`, pri: 46, icon: s.to.icon, tag: 'Switching', title: s.n > s.cap ? `${showName(hb)}: ${s.n} this week, ${s.cap} allowed` : `${showName(hb)}: this week's ${s.cap} are used`,
      why: `Until Monday, when the urge comes: ${showName(s.to)} instead${s.save1 ? `, ${rupee(s.save1)} less each time` : ''}. ${s.sws ? `${plural(s.sws, 'swap')} so far this week.` : ''}`,
      go: [`Had ${showName(s.to)} instead`, () => ACT['sw-log']({ dataset: { id: hb.id } })] });
  }
}
