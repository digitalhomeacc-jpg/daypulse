// Quit plans (9.22): a ladder of stages per habit, every number editable.
//   Cigarettes: not with people → taper alone → gum + cigarettes → gum only → gum down → quit.
//   J's: alone only → darts instead → taper alone → quit.
// A stage has a length in weeks, an allowance that steps from c0 to c1 (per day or per week), whether
// it's allowed with people, a nicotine-gum allowance (g0 → g1 a day) and a lighter one to have instead.
// "Quiet" is for having told people you've quit while you taper on your own: the habit stays off the
// widget, the Watch and the weekly image, and NOW speaks of "your plan" without naming it.
// hb.lad = { tpl, at, since, mon, i, per, dcap, mg, gc, said, stages:[{ id, k, name, weeks, c0, c1, soc, g0, g1, alt, on }] }
import { S, h, today, addDays, fmtDay, parseD, dayStart, touch, uid, habit, active, showName, countOn, eventsOn, addEvent, removeEvent, withOf, tracked, plural, qty, dur, clock, rupee } from '../core.js';
import { haptic, toast as toast0, openSheet, closeSheet, refreshSheet, bar } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, INPUT, CHANGE, commit } from '../act.js';
import { card, sec, note, group, row, go, stats, related } from './kit.js';
import { mondayOf } from '../coach.js';
import { wakeAt } from '../tasks.js';

// Stealth: the plan screens say C's / J instead of the words, like the habit names.
const MASK = [[/\bcigarettes\b/gi, "C's"], [/\bcigarette\b/gi, 'C'], [/\bsmoking\b/gi, 'lighting up'], [/\bsmoke\b/gi, 'light up'], [/\bcannabis\b/gi, 'J'], [/\btobacco\b/gi, 'C']];
export const mk = x => S.settings.stealth ? MASK.reduce((a, [r, w]) => a.replace(r, m => /^[A-Z]/.test(m) ? w[0].toUpperCase() + w.slice(1) : w), String(x ?? '')) : x;
const toast = (m, ...a) => toast0(mk(m), ...a);

export const KIND = {
  prep: ['🗓️', 'Get ready', 'Same as now. Pick the quit day, buy the gum, tell one person, clear the lighters.'],
  social: ['👥', 'Not with people', 'Alone is allowed; with people, no. Smoking with others is the strongest cue, so it goes first.'],
  taper: ['📉', 'Taper alone', 'The allowance steps down every week. Pace spaces them out inside each day.'],
  switch: ['🔁', 'Something lighter instead', 'Each urge goes to the lighter one while the allowance steps down.'],
  gumcig: ['🫧', 'Gum + cigarettes', 'Fewer cigarettes, with nicotine gum standing in for the ones you drop.'],
  gum: ['🫧', 'Gum only', 'No cigarettes. Nicotine gum takes the edge off withdrawal; chew-and-park, at regular times.'],
  gumdown: ['🫧', 'Gum down', 'Gum steps down to none. The habit is gone; this takes away the nicotine.'],
  quit: ['🏁', 'Quit', 'None. A slip is a slip, not a restart: log it and carry on.'],
};
export const ladOf = hb => hb && !hb.vault && !hb.archived && hb.lad && Array.isArray(hb.lad.stages) && hb.lad.stages.length ? hb.lad : null;
const nicotine = hb => hb.id === 'cigs' || /cig|smok|bidi|vape|dart|hookah/i.test(`${hb.name} ${hb.alias || ''}`);
export const eligible = hb => hb && !hb.vault && !hb.archived && hb.unit !== 'min';
const iconOf = s => KIND[s.k]?.[0] || '•';
const stName = s => s.name || KIND[s.k]?.[1] || 'Stage';
const weeksBetween = (a, b) => Math.round((dayStart(mondayOf(b)) - dayStart(mondayOf(a))) / (7 * 864e5));
// A stage's allowance, week by week, in a straight line from c0 to c1.
const line = (a, b, n) => { a = Math.max(0, +a || 0); b = b == null ? a : Math.max(0, +b || 0); if (n <= 1) return [b]; return [...Array(n)].map((_, j) => Math.round(a + (b - a) * j / (n - 1))); };
export const capsOf = s => s.weeks ? line(s.c0, s.c1, s.weeks) : [Math.max(0, +s.c1 || 0)];
const gcapsOf = s => s.g0 == null ? null : s.weeks ? line(s.g0, s.g1 ?? s.g0, s.weeks) : [Math.max(0, +(s.g1 ?? s.g0) || 0)];
const onIdx = (L, from, dir) => { for (let j = from + dir; j >= 0 && j < L.stages.length; j += dir) if (L.stages[j].on !== false) return j; return null; };

// Where the plan is: the stage, the week of it, today's (or this week's) allowance and gum allowance.
export function where(hb, d = today()) {
  const L = ladOf(hb); if (!L) return null;
  const i = Math.min(Math.max(0, L.i || 0), L.stages.length - 1), s = L.stages[i];
  const w = Math.max(0, weeksBetween(L.mon || L.since || d, d)), caps = capsOf(s), gc = gcapsOf(s), wk = s.weeks ? Math.min(w, s.weeks - 1) : 0;
  const ons = L.stages.map((x, j) => [x, j]).filter(([x]) => x.on !== false), pos = ons.findIndex(([, j]) => j === i);
  const nextI = onIdx(L, i, 1), prevI = onIdx(L, i, -1);
  return { L, s, i, w, wk, per: L.per === 'week' ? 'week' : 'day', cap: caps[s.weeks ? wk : 0], gcap: gc ? gc[s.weeks ? wk : 0] : null, nextCap: s.weeks && wk + 1 < s.weeks ? caps[wk + 1] : null,
    done: !!s.weeks && w >= s.weeks, next: nextI != null ? L.stages[nextI] : null, nextI, prevI, n: pos + 1, of: ons.length, since: L.since || d };
}
export const weekCount = (id, mon = mondayOf(today())) => { let n = 0; for (let d = mon, k = 0; k < 7 && d <= today(); d = addDays(d, 1), k++) n += countOn(d, id); return n; };
export const gumsOn = (d, id) => eventsOn(d, 'urge_resisted').filter(e => e.sw === 'nrt' && (!e.on || e.on === id)).reduce((a, e) => a + (+e.v || 1), 0);
const socialOf = (id, from, to = Date.now()) => S.events.filter(e => e.k === id && e.at >= from && e.at < to && withOf(e) >= 2).length;
// Ask "who with?" before a log while the stage says not with people.
export const askWho = hb => where(hb)?.s.soc === 'alone';
// Off every glanceable surface (widget, Watch, weekly image) while quiet.
export const quiet = hb => !!hb?.quiet;

/* ---------- templates ---------- */
function base(hb, per) {
  const v = []; for (let i = 1; i <= 21 && v.length < 14; i++) { const d = addDays(today(), -i); if (S.settings.start && d < S.settings.start) break; if (tracked(d)) v.push(countOn(d, hb.id)); }
  const a = v.length ? v.reduce((x, y) => x + y, 0) / v.length : (+hb.cap || 1);
  return per === 'week' ? Math.max(1, Math.round(a * 7)) : Math.max(1, Math.round(a));
}
const st = (k, weeks, c0, c1, x = {}) => ({ id: uid(), k, weeks, c0, c1, soc: 'any', ...x });
export function templates(hb) {
  const out = [], per = hb.share ? 'week' : 'day', B = base(hb, per), half = Math.max(1, Math.ceil(B / 2)), qtr = Math.max(1, Math.ceil(B / 4)), G = Math.min(12, Math.max(4, B + 1));
  const u = per === 'week' ? 'a week' : 'a day', alt = habit('darts') && habit('darts').id !== hb.id ? 'darts' : hb.share ? 'darts' : '';
  if (hb.share) {
    out.push({ id: 'jquiet', name: 'Stop socially, switch, then taper alone', per, why: `Not with people first (the cue), then ${alt ? 'darts' : 'something lighter'} instead, then down to none. Starts at your ${B} ${u}.`,
      stages: [st('social', 2, B, B, { soc: 'alone' }), st('switch', 3, B, Math.floor(B / 2), { soc: 'alone', alt }), st('taper', 3, Math.max(1, Math.floor(B / 2)), 0, { soc: 'alone' }), st('quit', 0, 0, 0, { soc: 'alone' })] });
    out.push({ id: 'jstop', name: 'One week alone only, then stop', per, why: 'Short and clear. Withdrawal (sleep, irritability, appetite) peaks in the first week and fades over about two.', stages: [st('social', 1, B, B, { soc: 'alone' }), st('quit', 0, 0, 0, {})] });
  }
  if (nicotine(hb)) {
    out.push({ id: 'quiet', name: 'Quiet taper with gum', per, why: `Not with people → taper alone → gum + cigarettes → gum only → gum down → quit. From your ${B} ${u}, about 20 weeks.`,
      stages: [st('social', 2, B, B, { soc: 'alone' }), st('taper', 3, B, half, { soc: 'alone' }), st('gumcig', 2, half, qtr, { soc: 'alone', g0: G, g1: G }), st('gum', 6, 0, 0, { soc: 'alone', g0: G, g1: G }), st('gumdown', 6, 0, 0, { g0: G, g1: 1 }), st('quit', 0, 0, 0, {})] });
    out.push({ id: 'abrupt', name: 'Quit day + gum', per, why: 'One week to get ready, then none, with gum for 12 weeks. In the largest trial, stopping on a set day did a little better than cutting down.',
      stages: [st('prep', 1, B, B, {}), st('gum', 6, 0, 0, { g0: G, g1: G }), st('gumdown', 6, 0, 0, { g0: G, g1: 1 }), st('quit', 0, 0, 0, {})] });
  }
  out.push({ id: 'slow', name: 'Taper alone, no gum', per, why: `Not with people for a week, then ${B} → 0 over ${Math.min(8, Math.max(3, B))} weeks.`,
    stages: [st('social', 1, B, B, { soc: 'alone' }), st('taper', Math.min(8, Math.max(3, B)), B, 0, { soc: 'alone' }), st('quit', 0, 0, 0, {})] });
  return out;
}

/* ---------- changing the plan ---------- */
// Make the habit's cap follow the plan (per-day plans; a per-week plan keeps the daily cap until zero).
function apply(hb) {
  const W = where(hb); if (!W) return;
  delete hb.plan;
  hb.cap = W.per === 'week' ? (W.cap === 0 ? 0 : Math.max(1, +hb.lad.dcap || 1)) : W.cap;
  const s = W.s;
  if (s.alt === 'darts' && !habit('darts')) S.lists.habits.push({ id: 'darts', name: 'Darts', alias: 'Break · D', icon: '🎯', color: '#22c55e', cap: Math.max(1, Math.round(+hb.lad.dcap || 1)), xp: 10, cost: 10, mins: 7, unit: 'stick', step: 1, action: true, swFor: hb.id });
  touch('lists');
}
function start(hb, T) {
  const t = today();
  hb.lad = { tpl: T.id, at: t, since: t, mon: mondayOf(t), i: 0, per: T.per, dcap: +hb.cap || 1, mg: hb.lad?.mg || 2, gc: hb.lad?.gc || 0, ...(hb.lad?.said ? { said: hb.lad.said } : {}), stages: T.stages.map(x => ({ ...x })) };
  delete hb.sw; apply(hb); haptic(2); commit();
  const W = where(hb);
  toast(`Plan started · stage 1: ${stName(W.s)}${W.per === 'day' ? `, ${qty(W.cap)} a day` : `, ${W.cap} a week`}${W.s.soc === 'alone' ? ', not with people' : ''}`);
}
function move(hb, j) {
  const L = ladOf(hb); if (!L || j == null) return;
  L.i = j; L.mon = mondayOf(today()); L.since = today(); apply(hb); haptic(2); commit();
  const W = where(hb);
  toast(`Stage ${W.n} of ${W.of}: ${stName(W.s)} · ${W.per === 'day' ? `${qty(W.cap)} a day` : `${W.cap} a week`}${W.gcap != null ? ` · gum up to ${W.gcap}` : ''}`);
}
const hold = hb => { const L = ladOf(hb); if (!L) return; L.mon = addDays(L.mon, 7); apply(hb); commit(); toast('Held a week. Same allowance until next Monday.'); };
ACT['lad-start'] = el => { const hb = habit(el.dataset.id); if (!eligible(hb)) return; const T = templates(hb).find(x => x.id === el.dataset.t); if (!T) return; if (ladOf(hb) && !confirm('Replace your current plan with this one?')) return; closeSheet(); start(hb, T); push('quitplan', { id: hb.id }); };
ACT['lad-pick'] = el => openPick(el.dataset.id);
ACT['lad-next'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (W) move(hb, W.nextI); };
ACT['lad-prev'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (W) move(hb, W.prevI); };
ACT['lad-hold'] = el => hold(habit(el.dataset.id));
ACT['lad-step'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (!W) return; apply(hb); haptic(2); commit(); toast(`${quiet(hb) ? 'Your plan' : showName(hb)}: ${W.per === 'day' ? `${qty(W.cap)} a day` : `${W.cap} a week`} from now.`); };
ACT['lad-stop'] = el => { const hb = habit(el.dataset.id); if (!ladOf(hb) || !confirm('Stop this plan? Your logs stay; the cap stays where it is now.')) return; delete hb.lad; touch('lists'); commit(); toast('Plan stopped.'); };
ACT['lad-per'] = el => { const hb = habit(el.dataset.id), L = ladOf(hb); if (!L) return; L.per = L.per === 'week' ? 'day' : 'week'; apply(hb); commit(); toast(`Counted per ${L.per}. Check each stage's numbers.`); };
ACT['lad-mg'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; L.mg = +el.dataset.v; touch('lists'); commit(); };
ACT['lad-quiet'] = el => { const hb = habit(el.dataset.id); if (!hb) return; hb.quiet = !hb.quiet; if (hb.quiet && hb.lad && !hb.lad.said) hb.lad.said = today(); touch('lists'); haptic(); commit(); toast(hb.quiet ? 'Quiet: off the widget, the Watch and the weekly image.' : 'Quiet off.'); };
CHANGE['lad-said'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; if (el.value) L.said = el.value; else delete L.said; touch('lists'); commit(); };
CHANGE['lad-gc'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; L.gc = Math.max(0, +el.value || 0); touch('lists'); commit(); };

/* ---------- logging: gum, and the lighter one instead ---------- */
ACT['gum-log'] = el => {
  const hb = habit(el.dataset.id); if (!hb) return; const L = ladOf(hb), W = where(hb), d = today(), n0 = gumsOn(d, hb.id);
  if (n0 >= 24 && !confirm('That would be over 24 pieces today, the most the packet allows. Log it anyway?')) return;
  const e = addEvent('urge_resisted', 1, { on: hb.id, sw: 'nrt', mg: L?.mg || 2, ...(L?.gc ? { gc: L.gc } : {}) }); haptic(2); commit();
  const n = gumsOn(d, hb.id), cap = W?.gcap;
  toast(`🫧 Nicotine gum ${L?.mg || 2} mg · ${n}${cap != null ? ` of ${cap}` : ''} today${cap != null && n > cap ? ' (over the plan)' : ''}`, () => { if (e) removeEvent(e.id); commit(); });
};
ACT['gum-minus'] = el => { const d = today(), e = eventsOn(d, 'urge_resisted').filter(x => x.sw === 'nrt' && (!x.on || x.on === el.dataset.id)).pop(); if (!e) return toast('No gum logged today'); removeEvent(e.id); haptic(); commit(); toast(`Removed the ${clock(e.at)} gum · ${gumsOn(d, el.dataset.id)} today`); };
ACT['lad-alt'] = el => {
  const hb = habit(el.dataset.id), W = where(hb), alt = W && habit(W.s.alt); if (!alt) return;
  const e = addEvent(alt.id, 1, { sw: hb.id, ...(+alt.cost ? { cost: +alt.cost } : {}) }); haptic(2); commit();
  toast(`${showName(alt)} instead of ${showName(hb)} · ${weekCount(alt.id)} this week`, () => { if (e) removeEvent(e.id); commit(); });
};

/* ---------- reading your own logs ---------- */
// Minutes from waking to the first one, the median of the last 14 days that have both.
function firstAfterWake(hb) {
  const v = []; for (let i = 0; i < 21 && v.length < 14; i++) { const d = addDays(today(), -i), w = wakeAt(d), e = eventsOn(d, hb.id)[0]; if (w && e && e.at > w) v.push((e.at - w) / 6e4); }
  if (v.length < 4) return null; v.sort((a, b) => a - b); return Math.round(v[Math.floor(v.length / 2)]);
}
const weeksBack = (id, n) => { const mon = mondayOf(today()), out = []; for (let i = n - 1; i >= 0; i--) { const m = addDays(mon, -7 * i); out.push({ mon: m, n: weekCount(id, m) }); } return out; };

/* ---------- the plan card (Control, and the top of the plan screen) ---------- */
export const planCard = (hb, big = false) => mk(planCard0(hb, big));
function planCard0(hb, big = false) {
  const W = where(hb); if (!W) return '';
  const d = today(), per = W.per, s = W.s, n = per === 'week' ? weekCount(hb.id) : countOn(d, hb.id), cap = W.cap, over = n > cap;
  const alt = s.alt && habit(s.alt), g = W.gcap != null ? gumsOn(d, hb.id) : null, nm = h(showName(hb));
  const mon = mondayOf(d), soc = socialOf(hb.id, per === 'week' ? dayStart(mon) : dayStart(d));
  // Days in a row with none, inside this stage (today counts once it's clean so far).
  const clean = cap === 0 ? (() => { let k = 0; for (let x = d; x >= W.since && k < 999; x = addDays(x, -1)) { if (countOn(x, hb.id)) break; k++; } return k; })() : null;
  const track = `<div class="lad-tr">${W.L.stages.map((x, j) => x.on === false ? '' : `<i class="${j < W.i ? 'dn' : j === W.i ? 'cur' : ''}" title="${h(stName(x))}"></i>`).join('')}</div>`;
  const wkTxt = s.weeks ? `week ${Math.min(W.w, s.weeks - 1) + 1} of ${s.weeks}` : `since ${fmtDay(W.since)}`;
  const head = cap === 0 ? (n ? `<b class="bad-t">${qty(n)} ${per === 'week' ? 'this week' : 'today'}.</b> A slip, not a restart: back to the plan from the next one.` : `<b class="good-t">None ${per === 'week' ? 'this week' : 'today'}.</b>${clean > 1 ? ` ${plural(clean, 'day')} clean in this stage.` : ''}`)
    : over ? `<b class="bad-t">${qty(n)} of ${qty(cap)} ${per === 'week' ? 'this week' : 'today'}</b>, over the plan.` : `<b>${qty(cap - n)} left</b> ${per === 'week' ? 'this week' : 'today'} · ${qty(n)} of ${qty(cap)}`;
  const lines = [
    s.soc === 'alone' ? `<span class="${soc ? 'bad-t' : ''}">👥 Not with people${soc ? ` · ${plural(soc, 'time')} ${per === 'week' ? 'this week' : 'today'}` : ''}</span>` : '',
    g != null ? `<span class="${g > W.gcap ? 'warn-t' : ''}">🫧 Gum ${g} of ${W.gcap} today · ${W.L.mg || 2} mg</span>` : '',
    alt ? `<span>${h(alt.icon)} ${h(showName(alt))} instead · ${weekCount(alt.id)} this week</span>` : '',
    W.done && W.next ? `<span class="warn-t">Stage done · next: ${h(stName(W.next))}</span>` : W.nextCap != null && W.nextCap !== cap ? `<span class="muted">Next week: ${qty(W.nextCap)} ${per === 'week' ? 'a week' : 'a day'}</span>` : '',
    hb.quiet ? `<span class="muted">🤫 Quiet${W.L.said ? ` · told people ${fmtDay(W.L.said)} (${plural(Math.max(0, Math.round((dayStart(d) - dayStart(W.L.said)) / 864e5)), 'day')})` : ''}</span>` : '',
  ].filter(Boolean);
  const pending = per === 'day' && cap !== +hb.cap && !W.done;
  const btns = `<div class="lad-b"><button class="btn sm${cap === 0 ? '' : ' primary'}" data-act="hb-plus" data-id="${hb.id}" aria-label="${h(showName(hb))} +1">＋ ${h(hb.icon)} ${cap === 0 ? 'Log a slip' : 'Log one'}</button>
    ${W.gcap != null || nicotine(hb) ? `<button class="btn sm${W.gcap != null ? ' primary' : ''}" data-act="gum-log" data-id="${hb.id}" aria-label="Gum instead · ${h(showName(hb))}">＋ 🫧 Gum</button>` : ''}
    ${alt ? `<button class="btn sm" data-act="lad-alt" data-id="${hb.id}" aria-label="${h(showName(alt))} instead of ${h(showName(hb))}">${h(alt.icon)} ${h(showName(alt))} instead</button>` : ''}</div>`;
  return `<div class="card lad${big ? ' big' : ''}" data-key="lad-${hb.id}" style="--c:${hb.color}">
    <button class="lad-h" ${big ? 'data-act="lad-st" data-id="' + hb.id + '" data-i="' + W.i + '"' : go('quitplan', { id: hb.id })}><span class="em">${h(iconOf(s))}</span><span class="grow"><small>${nm} · stage ${W.n} of ${W.of} · ${wkTxt}</small><b>${h(stName(s))}</b></span>${big ? '<span class="link small">Edit</span>' : '<span class="faint">›</span>'}</button>
    ${track}<p class="lad-n num">${head}</p>${cap > 0 ? `<span class="wbar">${bar(Math.min(1, n / cap), over ? 'bad' : n >= cap ? 'warn' : '')}</span>` : ''}
    ${lines.length ? `<div class="lad-l">${lines.join('')}</div>` : ''}${btns}
    ${pending ? `<button class="lad-x" data-act="lad-step" data-id="${hb.id}">The plan says ${qty(cap)} ${per === 'week' ? 'a week' : 'a day'} now (cap is ${qty(+hb.cap)}). <u>Set it</u></button>` : ''}
    ${W.done && W.next ? `<div class="lad-b"><button class="btn sm primary" data-act="lad-next" data-id="${hb.id}">Next stage: ${h(stName(W.next))}</button><button class="btn sm" data-act="lad-hold" data-id="${hb.id}">One more week</button></div>` : ''}</div>`;
}
// The watchlist line under a habit with a plan.
export const ladTxt = hb => { const W = where(hb); if (!W) return ''; return ` · <span class="num">${W.per === 'week' ? `${weekCount(hb.id)}/${W.cap} this week · ` : ''}stage ${W.n}/${W.of}</span>`; };
// Control: one card per plan, and a way in for habits without one.
export const ladCards = () => mk(ladCards0());
function ladCards0() {
  const hs = active('habits').filter(eligible), withP = hs.filter(ladOf), without = hs.filter(x => !ladOf(x) && (nicotine(x) || x.share));
  return `${withP.map(hb => planCard(hb)).join('')}
    ${without.length ? `<div class="card lad-start" data-key="lad-new"><b>${withP.length ? 'Another quit plan' : 'A quit plan, your way'}</b><small>Stages you can change: not with people, taper alone, gum, quit. Every number is yours to edit.</small>
      <div class="chips" style="padding:0;margin-top:10px">${without.map(hb => `<button class="chip" data-act="lad-pick" data-id="${hb.id}">${h(hb.icon)} ${h(showName(hb))}</button>`).join('')}<button class="chip" ${go('quitinfo')}>📖 What works</button></div></div>` : ''}`;
}

/* ---------- picking a plan ---------- */
let pickFor = null;
function openPick(id) { pickFor = id; openSheet(() => mk(pickView()), { onClose: () => { pickFor = null; } }); }
function pickView() {
  const hb = habit(pickFor); if (!eligible(hb)) return '';
  const T = templates(hb), u = x => x.per === 'week' ? 'a week' : 'a day';
  return `<h3>A plan for ${h(showName(hb))}</h3><p class="lead" style="margin-top:-4px">Pick a start. After that every stage, week and number can be changed, skipped or added to.</p>
    ${T.map(t => `<button class="card tap lad-t" data-act="lad-start" data-id="${hb.id}" data-t="${t.id}"><b>${h(t.name)}</b><small>${h(t.why)}</small>
      <span class="lad-ts">${t.stages.map(s => `<span>${iconOf(s)} ${h(stName(s))}${s.weeks ? ` · ${s.weeks}w` : ''}${s.c0 !== s.c1 ? ` · ${s.c0}→${s.c1}` : s.k !== 'quit' && s.c0 ? ` · ${s.c0}` : ''}${s.g0 != null ? ` · gum ${s.g0}${s.g1 !== s.g0 ? `→${s.g1}` : ''}` : ''}</span>`).join('')}</span><small class="muted">Numbers are ${u(t)}.</small></button>`).join('')}
    <button class="btn block" ${go('quitinfo')} data-key="pk-info">📖 What the research says</button>`;
}

/* ---------- editing a stage ---------- */
let E = null; // { id, i, s }
function openStage(id, i) { const hb = habit(id), L = ladOf(hb); if (!L) return; const s = L.stages[i]; E = { id, i, s: s ? { ...s } : st('taper', 2, 1, 0, {}), isNew: !s }; openSheet(() => mk(stageView()), { onClose: () => { E = null; } }); }
const stepper = (f, v, lbl, min = 0, max = 99) => `<div class="stp"><span class="grow">${lbl}</span><button class="minus sm" data-act="ls-step" data-f="${f}" data-d="-1" ${v <= min ? 'disabled' : ''} aria-label="Less">−</button><b class="num">${v}</b><button class="plus sm" data-act="ls-step" data-f="${f}" data-d="1" ${v >= max ? 'disabled' : ''} aria-label="More">＋</button></div>`;
function stageView() {
  const hb = habit(E.id), L = ladOf(hb); if (!L) return '';
  const s = E.s, u = L.per === 'week' ? 'a week' : 'a day', alts = active('habits').filter(x => x.id !== hb.id && eligible(x));
  const chip = (on, act, data, txt) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${data}>${txt}</button>`;
  return `<h3>${E.isNew ? 'New stage' : `Stage: ${h(stName(s))}`}</h3><p class="hint" style="margin-top:-4px">${h(KIND[s.k]?.[2] || '')}</p>
    <div class="chips" style="padding:0;margin-bottom:8px">${Object.entries(KIND).map(([k, [ic, nm]]) => chip(s.k === k, 'ls-kind', `data-k="${k}"`, `${ic} ${h(nm)}`)).join('')}</div>
    <label class="fld"><span>Name</span><input data-in="ls-name" value="${h(s.name || '')}" placeholder="${h(KIND[s.k]?.[1] || '')}" maxlength="40"></label>
    ${stepper('weeks', s.weeks, s.weeks ? `Weeks: <b>${s.weeks}</b>` : 'Weeks: until you move on', 0, 26)}
    ${stepper('c0', s.c0, `${h(showName(hb))} allowed ${u}, first week`)}
    ${s.weeks > 1 ? stepper('c1', s.c1, `…stepping down to, last week`) : ''}
    ${s.weeks > 1 && s.c0 !== s.c1 ? `<p class="hint num">${capsOf(s).join(' → ')} ${u}</p>` : ''}
    <div class="gh">With people</div><div class="chips" style="padding:0">${chip(s.soc !== 'alone', 'ls-soc', 'data-v="any"', 'Allowed')}${chip(s.soc === 'alone', 'ls-soc', 'data-v="alone"', 'Alone only')}</div>
    <div class="gh">Nicotine gum (Nicotex)</div><div class="chips" style="padding:0">${chip(s.g0 == null, 'ls-gum', 'data-v="0"', 'No gum')}${chip(s.g0 != null, 'ls-gum', 'data-v="1"', 'Gum in this stage')}</div>
    ${s.g0 != null ? `${stepper('g0', s.g0, 'Pieces a day, first week', 0, 24)}${s.weeks > 1 ? stepper('g1', s.g1 ?? s.g0, '…last week', 0, 24) : ''}` : ''}
    <div class="gh">Something lighter instead</div><div class="chips" style="padding:0">${chip(!s.alt, 'ls-alt', 'data-v=""', 'Nothing')}${alts.map(x => chip(s.alt === x.id, 'ls-alt', `data-v="${x.id}"`, `${h(x.icon)} ${h(showName(x))}`)).join('')}${!habit('darts') ? chip(s.alt === 'darts', 'ls-alt', 'data-v="darts"', '🎯 Darts (new)') : ''}</div>
    <button class="btn primary block" style="margin-top:14px" data-act="ls-save">Save</button>
    ${E.isNew ? '' : `<div class="btns" style="margin-top:8px"><button class="btn sm" data-act="ls-move" data-d="-1">↑ Earlier</button><button class="btn sm" data-act="ls-move" data-d="1">↓ Later</button><button class="btn sm" data-act="ls-on">${s.on === false ? 'Use it again' : 'Skip it'}</button><button class="btn sm" data-act="ls-del">Delete</button></div>`}`;
}
ACT['lad-st'] = el => openStage(el.dataset.id, +el.dataset.i);
ACT['lad-add'] = el => { const L = ladOf(habit(el.dataset.id)); if (L) openStage(el.dataset.id, L.stages.length); };
ACT['ls-kind'] = el => { E.s.k = el.dataset.k; if (E.s.k === 'quit') { E.s.c0 = E.s.c1 = 0; E.s.weeks = 0; } refreshSheet(); };
INPUT['ls-name'] = el => { if (E) E.s.name = el.value.slice(0, 40); };
ACT['ls-step'] = el => { const f = el.dataset.f, max = f[0] === 'g' ? 24 : f === 'weeks' ? 26 : 99; E.s[f] = Math.max(0, Math.min(max, (+(E.s[f] ?? 0) || 0) + +el.dataset.d)); if (f === 'c0' && E.s.weeks <= 1) E.s.c1 = E.s.c0; if (f === 'g0' && E.s.weeks <= 1) E.s.g1 = E.s.g0; refreshSheet(); };
ACT['ls-soc'] = el => { E.s.soc = el.dataset.v; refreshSheet(); };
ACT['ls-gum'] = el => { if (+el.dataset.v) { E.s.g0 = E.s.g0 ?? 8; E.s.g1 = E.s.g1 ?? E.s.g0; } else { E.s.g0 = null; E.s.g1 = null; } refreshSheet(); };
ACT['ls-alt'] = el => { E.s.alt = el.dataset.v; refreshSheet(); };
const editDone = (hb, msg) => { apply(hb); closeSheet(); haptic(2); commit(); toast(msg); };
ACT['ls-save'] = () => {
  const hb = habit(E.id), L = ladOf(hb); if (!L) return closeSheet();
  const s = { ...E.s }; if (s.weeks <= 1) { s.c1 = s.c0; if (s.g0 != null) s.g1 = s.g0; } if (s.g0 == null) { delete s.g0; delete s.g1; } // one week: one allowance, gum too
  if (s.alt === 'darts' && !habit('darts')) S.lists.habits.push({ id: 'darts', name: 'Darts', alias: 'Break · D', icon: '🎯', color: '#22c55e', cap: Math.max(1, Math.round(+L.dcap || 1)), xp: 10, cost: 10, mins: 7, unit: 'stick', step: 1, action: true, swFor: hb.id });
  if (E.isNew) L.stages.push(s); else L.stages[E.i] = s;
  editDone(hb, `Saved: ${stName(s)}`);
};
ACT['ls-move'] = el => { const hb = habit(E.id), L = ladOf(hb), i = E.i, j = i + +el.dataset.d; if (!L || j < 0 || j >= L.stages.length) return; const a = L.stages; [a[i], a[j]] = [a[j], a[i]]; if (L.i === i) L.i = j; else if (L.i === j) L.i = i; E.i = j; touch('lists'); commit(); refreshSheet(); };
ACT['ls-on'] = () => { const hb = habit(E.id), L = ladOf(hb); if (!L) return; const s = L.stages[E.i]; if (s.on === false) delete s.on; else { if (L.stages.filter(x => x.on !== false).length <= 1) return toast('A plan needs one stage.'); s.on = false; if (L.i === E.i) { const j = onIdx(L, E.i, 1) ?? onIdx(L, E.i, -1); L.i = j; L.mon = mondayOf(today()); L.since = today(); } } editDone(hb, s.on === false ? `Skipping ${stName(s)}` : `Using ${stName(s)} again`); };
ACT['ls-del'] = () => { const hb = habit(E.id), L = ladOf(hb); if (!L) return; if (L.stages.length <= 1) return toast('A plan needs one stage. Stop the plan instead.'); if (!confirm('Delete this stage?')) return; const [s] = L.stages.splice(E.i, 1); if (L.i > E.i) L.i--; else if (L.i === E.i) { L.i = Math.min(E.i, L.stages.length - 1); if (L.stages[L.i]?.on === false) L.i = onIdx(L, L.i - 1, 1) ?? onIdx(L, L.i + 1, -1) ?? L.i; /* never onto a skipped stage */ L.mon = mondayOf(today()); L.since = today(); } editDone(hb, `Deleted: ${stName(s)}`); };

/* ---------- the plan screen ---------- */
SCREENS.quitplan = {
  title: p => { const hb = habit(p.id); return hb ? `${h(showName(hb))} · plan` : 'Quit plan'; },
  render(p) { return mk(planScreen(p)); },
};
function planScreen(p) {
  {
    const hb = habit(p.id); if (!eligible(hb)) return '<div class="empty">This habit can\'t have a plan.</div>';
    const L = ladOf(hb);
    if (!L) return `${card(`<p class="small" style="margin:0 0 10px;line-height:1.5">No plan yet. Pick a start below; every stage and number can be changed after.</p><button class="btn primary block" data-act="lad-pick" data-id="${hb.id}">Choose a plan</button>`, 'qp-e')}${related([['quitinfo', null, '📖', 'What the research says']])}`;
    const W = where(hb), u = W.per === 'week' ? 'a week' : 'a day', d = today(), mon = mondayOf(d);
    const wb = weeksBack(hb.id, 8), alt = W.s.alt && habit(W.s.alt), max = Math.max(1, ...wb.map(x => x.n + (alt ? weekCount(alt.id, x.mon) : 0)));
    const g7 = [...Array(7)].map((_, i) => gumsOn(addDays(d, -i), hb.id)), fw = nicotine(hb) ? firstAfterWake(hb) : null;
    const lastW = weekCount(hb.id, addDays(mon, -7)), thisW = weekCount(hb.id), soc30 = socialOf(hb.id, Date.now() - 30 * 864e5), all30 = S.events.filter(e => e.k === hb.id && e.at >= Date.now() - 30 * 864e5).length;
    const stageRows = L.stages.map((s, j) => row({ act: 'lad-st', data: `data-id="${hb.id}" data-i="${j}"`, key: `st-${s.id || j}`, icon: iconOf(s), title: `${j === W.i ? '<b>' : ''}${h(stName(s))}${j === W.i ? '</b>' : ''}`,
      sub: `${s.on === false ? 'Skipped · ' : ''}${s.weeks ? plural(s.weeks, 'week') : 'until you move on'} · ${s.c0 !== s.c1 && s.weeks > 1 ? `${s.c0} → ${s.c1}` : s.c0} ${u}${s.soc === 'alone' ? ' · alone only' : ''}${s.g0 != null ? ` · gum ${s.g0}${(s.g1 ?? s.g0) !== s.g0 ? ` → ${s.g1}` : ''}` : ''}${s.alt && habit(s.alt) ? ` · ${h(showName(habit(s.alt)))} instead` : ''}`,
      value: j === W.i ? '<span class="pill">Now</span>' : j < W.i && s.on !== false ? '<span class="good-t">✓</span>' : '' }));
    const ins = [
      lastW || thisW ? `Last week ${qty(lastW)}, this week so far ${qty(thisW)}.` : '',
      all30 ? `In the last 30 days, ${soc30} of ${all30} (${Math.round(soc30 / all30 * 100)}%) were with people.` : '',
      fw != null ? `Your first one usually comes ${dur(fw)} after waking. ${fw <= 30 ? 'Within 30 minutes: the packet says 4 mg gum suits that.' : 'Later than 30 minutes: the packet says 2 mg suits that.'}` : '',
    ].filter(Boolean);
    return `${planCard(hb, true)}
      ${W.prevI != null || W.nextI != null ? `<div class="btns" data-key="qp-mv">${W.prevI != null ? `<button class="btn sm" data-act="lad-prev" data-id="${hb.id}">‹ Back a stage</button>` : ''}${W.nextI != null ? `<button class="btn sm" data-act="lad-next" data-id="${hb.id}">Next stage ›</button>` : ''}<button class="btn sm" data-act="lad-hold" data-id="${hb.id}">Hold a week</button></div>` : ''}
      ${stats([[`${qty(W.per === 'week' ? thisW : countOn(d, hb.id))}/${qty(W.cap)}`, W.per === 'week' ? 'this week' : 'today'], [qty(lastW), 'last week'], [W.gcap != null || g7.some(Boolean) ? `${g7[0]}${W.gcap != null ? `/${W.gcap}` : ''}` : '–', 'gum today'], [g7.some(Boolean) ? (g7.reduce((a, b) => a + b, 0) / 7).toFixed(1) : '–', 'gum a day, 7d']])}
      ${sec('8 weeks', 'qp-8', alt ? `${h(showName(hb))} and ${h(showName(alt))}` : 'a week')}${card(`<div class="sw-w">${wb.map(x => { const a = alt ? weekCount(alt.id, x.mon) : 0; return `<div class="sw-c"><div class="sw-b"><i class="sw-j" style="height:${(x.n / max * 100).toFixed(0)}%"></i>${alt ? `<i class="sw-d" style="height:${(a / max * 100).toFixed(0)}%"></i>` : ''}</div><small class="num">${x.n}</small></div>`; }).join('')}</div>`, 'qp-w')}
      ${ins.length ? card(`<p class="small" style="margin:0;line-height:1.5">${ins.join(' ')}</p>`, 'qp-ins') : ''}
      ${group('Stages · tap to change', [...stageRows, row({ act: 'lad-add', data: `data-id="${hb.id}"`, key: 'st-add', icon: '＋', title: 'Add a stage' })], 'qp-st')}
      ${group('Settings', [
        row({ act: 'lad-per', data: `data-id="${hb.id}"`, key: 'qs-per', icon: '📏', title: 'Counted', sub: 'Per day suits cigarettes; per week suits J\'s', value: W.per === 'week' ? 'per week' : 'per day', chev: false }),
        nicotine(hb) || W.gcap != null ? `<div class="row" data-key="qs-mg"><span class="em">🫧</span><span class="grow"><div class="t">Gum strength</div><div class="s">${fw != null ? (fw <= 30 ? 'Your data: 4 mg' : 'Your data: 2 mg') : '4 mg if the first one is within 30 min of waking'}</div></span><span class="chips" style="padding:0">${[2, 4].map(v => `<button class="chip${(L.mg || 2) === v ? ' on' : ''}" data-act="lad-mg" data-id="${hb.id}" data-v="${v}">${v} mg</button>`).join('')}</span></div>` : '',
        nicotine(hb) || W.gcap != null ? `<label class="row" data-key="qs-gc"><span class="em">₹</span><span class="grow"><div class="t">Price of one piece</div><div class="s">For the money line; 0 leaves it out</div></span><input type="number" min="0" step="0.5" inputmode="decimal" value="${L.gc || ''}" placeholder="0" data-ch="lad-gc" data-id="${hb.id}" style="width:80px;text-align:right"></label>` : '',
        row({ act: 'lad-quiet', data: `data-id="${hb.id}"`, key: 'qs-q', icon: '🤫', title: 'Quiet', sub: 'Told people you\'ve quit: off the widget, the Watch and the weekly image', value: hb.quiet ? '<b class="good-t">On</b>' : 'Off', chev: false }),
        hb.quiet ? `<label class="row" data-key="qs-said"><span class="em">🗓️</span><span class="grow"><div class="t">Told people on</div></span><input type="date" value="${L.said || ''}" max="${d}" data-ch="lad-said" data-id="${hb.id}"></label>` : '',
      ], 'qp-set')}
      <div class="btns" data-key="qp-act"><button class="btn sm" data-act="lad-pick" data-id="${hb.id}">Start a different plan</button><button class="btn sm" data-act="lad-stop" data-id="${hb.id}">Stop the plan</button></div>
      ${related([['quitinfo', null, '📖', 'What the research says', 'Cutting down vs a quit day, gum, withdrawal'], ['hcal', { id: hb.id }, '📅', 'Clean-days calendar'], ['watch', { id: hb.id }, h(hb.icon), h(showName(hb))]])}`;
  }
}

/* ---------- what the research says (information, not a prescription) ---------- */
const INFO = [
  ['🎯', 'Cutting down first, or a quit day?', 'Both work. A Cochrane review (Lindson and others, 2019) found that cutting down before a quit day and stopping on the day gave similar quit rates. In the largest single trial (Lindson-Hawley, Annals of Internal Medicine, 2016; 697 smokers), stopping on a set day did somewhat better: 22% vs 15.5% not smoking at six months. Cutting down works best when it ends in a date, so every plan here ends in "Quit".'],
  ['👥', 'Why "not with people" goes first', 'Social smoking runs on cues: the same friends, the same chai spot, the same time. Taking away the strongest cue first shrinks the habit without fighting every urge. Alcohol makes any rule harder to keep; plan those nights.'],
  ['🫧', 'Nicotine gum (Nicotex) helps', 'Nicotine replacement raises the chance of quitting by about half to 60% (Cochrane, Hartmann-Boyce and others, 2018). Gum with a patch together works better than either alone. It takes the edge off withdrawal while the habit goes.'],
  ['🔢', '2 mg or 4 mg', 'The packet rule: 4 mg if your first cigarette comes within 30 minutes of waking, 2 mg if later. The plan screen works this out from your own mornings.'],
  ['🦷', 'How to chew it', 'Chew slowly until it tastes peppery or tingles, then park it between cheek and gum. Chew again when the taste fades; one piece lasts about 30 minutes. No coffee, cola or juice 15 minutes before or while chewing: acid stops the nicotine getting in. Swallowed nicotine causes hiccups and heartburn.'],
  ['🗓️', 'The packet\'s 12 weeks', 'Weeks 1 to 6: a piece every 1 to 2 hours. Weeks 7 to 9: every 2 to 4 hours. Weeks 10 to 12: every 4 to 8 hours. No more than 24 pieces a day. Light smokers often need fewer: set the plan to what you actually use.'],
  ['📉', 'Withdrawal, and how long it lasts', 'Nicotine withdrawal (irritability, restlessness, poor focus, hunger) is worst in the first week and mostly fades over 2 to 4 weeks. A craving usually passes within a few minutes if you ride it out: that is what 🛡️ Beat an urge is for.'],
  ['⚖️', 'Weight', 'People who quit gain about 4 to 5 kg on average over the first year (Aubin and others, BMJ, 2012). For you, trying to bulk, that is not a reason to wait.'],
  ['🌫️', 'J\'s', 'Cannabis withdrawal (poor sleep, vivid dreams, irritability, low appetite) usually starts in a day or two, peaks in the first week and settles within about two weeks; sleep can take longer. Stopping socially first breaks the strongest cue. If J\'s are rolled with tobacco, they carry nicotine too, and switching to cigarettes trades one for another: it\'s a step on the way, not the end.'],
  ['💊', 'Medicines', 'Varenicline and cytisine are the most effective single treatments for stopping smoking. They need a prescription; if the plan stalls, talk to a doctor you trust (your medicine or psychiatry posting is a good place to ask).'],
  ['🔁', 'Slips', 'Most people who quit for good took several tries. A slip is one cigarette, not a relapse: log it, don\'t restart the plan, and carry on from the next hour.'],
  ['🤫', 'Telling people', 'Saying you\'ve quit can help you hold to it with friends, and the quiet taper keeps your own record honest while you get there. The record is for you; the plan only works on true numbers.'],
];
SCREENS.quitinfo = {
  title: () => 'What the research says',
  render() {
    return mk(`${note('For information, from published research and the gum packet. It is not a prescription; your plan stays yours to change.')}
      ${INFO.map(([i, t, s], k) => card(`<div class="hstack" style="align-items:flex-start;gap:12px"><span class="em" style="font-size:22px">${i}</span><span class="grow"><b>${t}</b><p class="small" style="margin:6px 0 0;line-height:1.5">${s}</p></span></div>`, `qi-${k}`)).join('')}`);
  },
};

/* ---------- NOW ---------- */
// The weekly step, the end of a stage, and a weekly allowance used up. Quiet plans don't say the name.
export function ladMoves(add0) {
  const add = o => add0({ ...o, tag: mk(o.tag), title: mk(o.title), why: mk(o.why) });
  const d = today(), mon = mondayOf(d), isSnz = k => S.ui.snooze?.[k] > Date.now(), snooze = (k, ms) => () => { S.ui.snooze = { ...(S.ui.snooze || {}), [k]: Date.now() + ms }; commit(); };
  for (const hb of active('habits').filter(eligible)) {
    const W = where(hb); if (!W) continue;
    const nm = hb.quiet ? 'Your plan' : showName(hb), u = W.per === 'week' ? 'a week' : 'a day';
    if (W.done && W.next) {
      const k = `lad-next-${hb.id}-${mon}`;
      if (!isSnz(k)) add({ k, pri: 57, icon: iconOf(W.next), tag: `Stage ${W.n} of ${W.of} done`, title: `${nm}: ready for ${stName(W.next)}?`, why: `${KIND[W.next.k]?.[2] || ''} Last week: ${qty(weekCount(hb.id, addDays(mon, -7)))}.`, go: ['Next stage', () => move(hb, W.nextI)], alt: ['One more week', () => hold(hb)] });
    } else if (W.per === 'day' && W.cap < +hb.cap) {
      const k = `lad-step-${hb.id}-${mon}`, lw = weekCount(hb.id, addDays(mon, -7));
      if (!isSnz(k)) add({ k, pri: 58, icon: '📉', tag: `${stName(W.s)} · week ${W.wk + 1} of ${W.s.weeks}`, title: `${nm}: ${qty(+hb.cap)} → ${qty(W.cap)} ${u}`, why: `Last week ${qty(lw)} in all (${(lw / 7).toFixed(1)} a day). ${lw / 7 > +hb.cap ? 'Above the cap: holding a week to get under it first is fine.' : 'Inside the cap: ready for the step.'}`, go: ['Lower it', () => ACT['lad-step']({ dataset: { id: hb.id } })], alt: ['Hold a week', () => hold(hb)] });
    }
    if (W.per === 'week' && W.cap > 0 && weekCount(hb.id) >= W.cap) {
      const k = `lad-wk-${hb.id}-${d}`, alt = habit(W.s.alt);
      if (!isSnz(k)) add({ k, pri: 46, icon: alt?.icon || '🛡️', tag: 'This week', title: `${nm}: this week's ${W.cap} are used`, why: `Until Monday${alt ? `, ${showName(alt)} instead when the urge comes` : ', ride the urge out'}.`, go: alt ? [`${showName(alt)} instead`, () => ACT['lad-alt']({ dataset: { id: hb.id } })] : ['Open the plan', () => push('quitplan', { id: hb.id })], alt: ['Hide', snooze(k, 12 * 36e5)] });
    }
  }
}

/* ---------- "alone only" stages as rules for today ---------- */
// Shown with Rules for tomorrow: on Today, on the "who with?" sheet, and a log with people asks first.
export function ladRules(d = today()) {
  return active('habits').filter(eligible).map(hb => {
    const W = where(hb, d); if (!W || W.s.soc !== 'alone' || !(W.cap > 0) || d < W.since) return null;
    return { id: `lad-${hb.id}`, virt: 1, hb: hb.id, soc: 1, text: `${hb.quiet ? 'Your plan' : showName(hb)}: alone only, not with people`, from: W.since, to: null, at: 0, why: mk(`Quit plan · ${stName(W.s)}`) };
  }).filter(Boolean);
}
