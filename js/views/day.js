// Every day has a page: what you slept, did, ate, logged and wrote, all on one screen, and each line
// opens the screen that explains it. Plus a calendar of every day, a page per week, a page per hour of
// the day (when slips land) and a page per trigger. Swipe the top of a day sideways for the next one.
import { S, h, today, addDays, fmtDay, parseD, DOW, MON, dur, hm, clock, rupee, plural, peekDay, active, chk, floorDone, floorWhy, floorOn, builtOn, floorPct, repsPct, dayPct, dayXp, modeOf, tracked, eventsOn, sumOn, countOn, habit, showName, vault, water, meals, protein, kcal, screenMins, screenSessions, spentOn, costOf, paidOf, withOf, qty, dayOf, day, stampDay, moment, touch, minOfDay, changeLog, undoEntry, lastUndoable, clearLog, maskV, restoreSync, syncRestorable } from '../core.js';
import { ring, ICON, CHECK, haptic, toast, closeSheet, openSheet, refreshSheet } from '../ui.js';
import { SECTIONS, replace, push } from '../nav.js';
import { go, row, group, card, sec, stats, note, related, bars, hours, avg, pct, days } from './kit.js';
import { paint } from '../ledger.js';
import { pgDay, sleepHours, hrvRhr, pgLinked, dutyAttend, dutyPlanned, pgCache, internBalance } from '../pg27.js';
import { tlCard, runsBlock } from './flow.js';
import { trig, slipEvents, studyWeek, mondayOf } from '../coach.js';
import { night } from './health.js';
import { planGroup } from './plan.js';
import { tookOf, stepsSrc, studyGoalDay, taskIcon } from '../tasks.js';
import { people } from './life.js';
import { MOODS, COACH, edgeFor } from './today.js';
import { promptOf, qaBlock } from './insights.js';
import { ACT, INPUT, app, commit } from '../act.js';
import { score, scoreTone, questions, openQs } from '../analysis.js';
import { debriefDrafts } from '../guess.js';
import { pageOf, setPage, dbOf, written, words, streak, pages, story, themes, themeStats, themeOf, themeLine, lookBack, medianWords, textOf } from '../journal.js';
import { taskStats, dayPlan, history, tid } from '../pva.js';
const FULLMON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayName = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDay(d);
const short = d => { const x = parseD(d); return `${x.getDate()} ${MON[x.getMonth()]}`; };
const hrs = m => m >= 600 ? `${Math.round(m / 60)}h` : dur(m); // fits a stat box
const goalDay = () => studyGoalDay();
const pctTone = p => `rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})`;
const back = ICON.chev.replace('M9 6l6 6-6 6', 'M15 6l-6 6 6 6');
const rep = (id, p) => `data-act="s-rep" data-s="${id}" data-p="${h(JSON.stringify(p))}"`;
const dutyOf = d => pgDay(d)?.duty || null;
const ATT = { in: ['On duty', 'good-t'], leave: ['On leave', 'warn-t'], missed: ['Missed', 'bad-t'] };
const studyOf = d => paint(d).totals.study || 0;
const overCap = d => active('habits').some(hb => countOn(d, hb.id) > (+hb.cap || 0));

// A week as seven days you can tap: weekday, date, and a dot for how the day went.
// push: open a day on top (Today); otherwise swap the day in place (the day page's own strip).
export function weekStrip(d, { push = false, key = 'dstrip' } = {}) {
  const mon = mondayOf(d), t = today(), prev = addDays(d, -7), next = addDays(d, 7) > t ? t : addDays(d, 7);
  const cell = x => {
    const fut = x > t, tr = tracked(x), p = tr ? dayPct(x) : 0, on = !push && x === d;
    const inner = `<small>${DOW[parseD(x).getDay()][0]}</small><b class="num">${parseD(x).getDate()}</b><i style="${tr ? `background:${p ? pctTone(p) : 'var(--surface-3)'}` : ''}"></i>`;
    return fut ? `<span class="dsc fut">${inner}</span>` : `<button class="dsc${on ? ' on' : ''}${x === t ? ' t' : ''}" ${push ? go('day', { d: x }) : rep('day', { d: x })} aria-label="${fmtDay(x)}">${inner}</button>`;
  };
  return `<div class="dstrip" data-key="${key}">${push ? '' : `<button class="dsn" ${rep('day', { d: prev })} aria-label="Week before">${back}</button>`}
    <div class="dsd">${[...Array(7)].map((_, i) => cell(addDays(mon, i))).join('')}</div>
    ${push ? '' : `<button class="dsn" ${mondayOf(d) === mondayOf(t) ? 'disabled' : rep('day', { d: next })} aria-label="Week after">${ICON.chev}</button>`}</div>`;
}

// One line for a day: the Floor, study, sleep, duty.
export function daySummary(d) {
  const fl = floorOn(d), st = studyOf(d), s = sleepHours(d);
  return [`Floor ${fl.filter(f => floorDone(d, f)).length}/${fl.length}`, st ? `study ${dur(st)}` : '', s ? `slept ${s.checkin ? '~' : ''}${dur(s.h * 60)}` : '', dutyOf(d) ? `duty ${dur(dutyOf(d).mins)}` : ''].filter(Boolean).join(' · ');
}

/* ---------- one day ---------- */
function hero(d) {
  const p = dayPct(d), fl = floorOn(d), n = fl.filter(f => floorDone(d, f)).length, mood = peekDay(d)?.mood, tr = tracked(d) || d === today();
  const xp = dayXp(d), mode = modeOf(d);
  return `<div class="card dhero dswipe" data-key="dhero" data-d="${d}">${ring(tr ? p : 0, tr ? `${Math.round(p * 100)}%` : '–', 'of the day', 92, p >= 0.999 ? 'good' : '')}
    <div class="grow"><b class="dh-t">${!tr ? 'App not opened' : p >= 0.999 ? 'A full day' : `Floor ${n}/${fl.length}`}</b>
      <div class="small muted">${mode === 'full' ? '⚡ Full-Build' : '🔋 Low-Battery'}${xp ? ` · +${xp} XP` : ''}</div>
      ${mood ? `<div class="small" style="margin-top:6px">${MOODS[mood - 1][1]} ${COACH[mood][0]}</div>` : ''}</div></div>`;
}
// Eight numbers for the day; each opens its own screen.
function grid(d) {
  const sl = sleepHours(d), st = studyOf(d), du = dutyOf(d), sc = screenMins(d), w = water(d), pr = protein(d);
  const money = active('habits').reduce((a, hb) => a + spentOn(d, hb.id), 0), urges = sumOn(d, 'urge_resisted');
  const cell = (icon, v, l, to, tone = '') => `<button class="dg" ${to ? go(to[0], to[1]) : ''}><span>${icon}</span><b class="num ${tone}">${v}</b><small>${l}</small></button>`;
  return `<div class="dgrid" data-key="dgrid">
    ${cell('🌙', sl ? `${sl.checkin ? '~' : ''}${dur(sl.h * 60)}` : '–', 'slept', ['sleep'])}
    ${cell('📚', st ? dur(st) : '–', 'study', ['study'], st >= goalDay() ? 'good-t' : '')}
    ${(() => { const pl = dutyPlanned(d), at = dutyAttend(d), a = at && ATT[at.s];
      return cell('🩺', a && at.s !== 'in' ? a[0] : du ? dur(du.mins) : at ? '✓' : pl ? (d < today() ? '?' : dur(pl.mins)) : pgLinked() ? 'Off' : '–', 'duty', null, a ? a[1] : pl && d < today() ? 'warn-t' : ''); })()}
    ${cell('📱', sc.total ? `${sc.est ? '~' : ''}${dur(sc.total)}` : '–', 'screens', ['screen', { d }], sc.total > (+S.settings.screenCap || 90) ? 'bad-t' : '')}
    ${cell('💧', w ? `${(w / 1000).toFixed(1)}L` : '–', 'water', ['water'])}
    ${cell('🍳', pr ? `${pr}g` : '–', 'protein', ['fuel'])}
    ${cell('₹', money ? rupee(money) : '₹0', 'spent', ['money'])}
    ${cell('🛡️', urges || '0', 'urges beaten', ['triggers'], urges ? 'good-t' : '')}</div>`;
}
function floorRows(d) {
  const t = today();
  const r = f => {
    const done = floorDone(d, f), subs = f.sub ? active(f.sub) : [], nSub = subs.filter(s => chk(d, `${f.sub}:${s.id}`)).length, why = floorWhy(d, f);
    const hint = why ? `From your day · ${h(why)}` : f.auto === 'fuel' ? `${(water(d) / 1000).toFixed(1)} L · ${plural(meals(d).length, 'meal')}` : subs.length && nSub && !done ? `${nSub}/${subs.length} steps` : !done && d < t && tracked(d) ? '<span class="warn-t">Missed</span>' : done && tookOf(d, `f:${f.id}`) ? `⏱ ${dur(tookOf(d, `f:${f.id}`))}` : '';
    return `<div class="frow" data-key="df-${f.id}" data-menu="f:${h(f.id)}" data-d="${d}"><button class="row${done ? ' on done' : ''}" data-act="floor" data-d="${d}" data-id="${h(f.id)}"><span class="chk">${CHECK}</span><span class="em">${h(f.icon || '•')}</span>
      <span class="grow"><div class="t">${h(f.name)}</div>${hint ? `<div class="s">${hint}</div>` : ''}</span></button><button class="fx" ${go('fitem', { id: f.id })} aria-label="${h(f.name)}: history"><span class="faint">${ICON.chev}</span></button></div>`;
  };
  const fl = floorOn(d), bl = builtOn(d), reps = active('reps'), edge = edgeFor(d);
  return `${sec('The Floor', 'dfl', d < t ? '<span class="small">Tap to fix a missed tick</span>' : '')}<div class="card flush" data-key="dfloor">${fl.map(r).join('')}</div>
    ${bl.length || modeOf(d) === 'full' ? group('', [
      bl.length ? row({ id: 'floor', key: 'dbuilt', icon: '🏛️', title: 'Built habits', value: `${bl.filter(f => floorDone(d, f)).length}/${bl.length}` }) : '',
      modeOf(d) === 'full' ? row({ id: 'reps', key: 'dreps', icon: '🎸', title: 'Personality reps', sub: reps.filter(x => chk(d, `reps:${x.id}`)).map(x => h(x.name)).join(' · ') || 'None ticked', value: pct(repsPct(d)) }) : '',
      modeOf(d) === 'full' && edge ? row({ act: 'edge-done', data: `data-d="${d}"`, key: 'dedge', icon: '💡', title: h(edge.name), value: chk(d, 'edge') ? '✓ Done' : 'Not done', chev: false }) : ''], 'dfl2') : ''}${pplRow(d)}`;
}
// Who you talked to that day (People).
function pplRow(d) {
  const c = peekDay(d)?.c || {}, L = people().filter(p => c[`ppl:${p.id}`]);
  return L.length ? group('', [row({ id: 'people', key: 'dppl', icon: '🤝', title: 'In touch', sub: L.map(p => `${h(p.e)} ${h(p.n)}${c[`ppl:${p.id}`] === 'text' ? ' (text)' : c[`ppl:${p.id}`] === 'meet' ? ' (met)' : ''}`).join(' · ') })], 'dppl') : '';
}
function habitRows(d) {
  const r = hb => {
    const es = eventsOn(d, hb.id), n = countOn(d, hb.id), cap = +hb.cap || 0, isMin = hb.unit === 'min', locked = hb.vault && !vault.open;
    const times = locked ? (n ? 'Locked' : '') : es.slice(0, 8).map(e => `${clock(e.at)}${withOf(e) ? ` ${withOf(e) === 1 ? '🧍' : `👥${withOf(e)}`}` : ''}${e.tr && trig(e.tr) ? ` ${h(trig(e.tr).icon)}` : ''}`).join(' · ') + (es.length > 8 ? ` +${es.length - 8}` : '');
    const money = spentOn(d, hb.id), shown = isMin ? dur(n) : qty(n);
    return row({ id: 'watch', p: { id: hb.id }, key: `dh-${hb.id}`, icon: h(hb.icon), title: h(showName(hb)), sub: [times, money ? rupee(money) : ''].filter(Boolean).join(' · ') || 'None', value: `<span class="${n > cap ? 'bad-t' : n ? '' : 'good-t'}">${shown}</span><small class="faint"> / ${isMin ? dur(cap) : cap}</small>` });
  };
  const urges = eventsOn(d, 'urge_resisted');
  return group('Watchlist', [...active('habits').map(r),
    urges.length ? row({ id: 'triggers', key: 'durges', icon: '🛡️', title: `${plural(urges.length, 'urge')} beaten`, sub: urges.slice(0, 6).map(e => `${habit(e.on)?.icon || ''}${clock(e.at)}${e.sw === 'nrt' ? ' gum' : ''}`).join(' · ') }) : ''], 'dhab');
}
function workRows(d) {
  const L = paint(d), du = dutyOf(d), st = L.totals.study || 0, P = pgDay(d);
  const stRuns = L.runs.filter(x => x.cat?.id === 'study' && !x.future);
  const others = active('moments').filter(m => !['sleep', 'screen', 'duty', 'study'].includes(m.id) && L.totals[m.id]);
  // Every automatic change from a place, with its time: arrived, left (Duty paused), back.
  const PL = { 'start:duty': 'arrived, Duty on', 'away:duty': 'left, Duty paused', 'stop:duty': 'left, Duty off', 'start:gym': 'gym, Strength on', 'stop:gym': 'left gym' };
  const pe = eventsOn(d).filter(e => e.src === 'place' && PL[e.k]).sort((a, b) => a.at - b.at);
  return group('Work & time', [
    dutyRow(d),
    pe.length ? row({ key: 'dplaces', icon: '📍', title: 'Places (automatic)', sub: pe.map(e => `${clock(e.at)} ${PL[e.k]}`).join(' · ') }) : '',
    row({ id: 'study', key: 'dstudy', icon: '📚', title: 'NEET PG study', sub: stRuns.length ? stRuns.slice(0, 4).map(x => `${hm(x.a)}–${hm(x.b)}`).join(', ') + (P?.study?.blocks?.length ? ' · PG27' : '') : 'None', value: `<span class="${st >= goalDay() ? 'good-t' : ''}">${st ? dur(st) : '–'}</span>` }),
    ...others.map(m => row({ id: 'moment', p: { id: m.id }, key: `dm-${m.id}`, icon: h(m.icon), title: h(showName(m)), value: dur(L.totals[m.id]) }))], 'dwork');
}
// Duty: the shift PG27 planned, and your answer there (on duty, part of it, leave or missed).
function dutyRow(d) {
  const pl = dutyPlanned(d), at = dutyAttend(d), a = at && ATT[at.s], B = internBalance();
  const shift = pl ? pl.segs.map(([x, y]) => `${hm(x)}–${hm(y)}`).join(', ') || `${dur(pl.mins)}, untimed` : '';
  if (!pl && !at) return pgLinked() ? row({ key: 'dduty', icon: '🩺', title: 'Duty', sub: 'No shift planned in PG27', value: 'Off', chev: false }) : '';
  const how = at?.src === 'timer' ? `${dur(at.part.mins)} on the Duty timer (no answer in PG27 yet)` : at?.part ? `there ${hm(at.part.a)}–${hm(at.part.b)}, ${dur(at.part.mins)}${pl ? ` of ${dur(pl.mins)}` : ''}` : at ? (at.s === 'in' ? 'full shift, your answer in PG27' : 'your answer in PG27') : d < today() ? 'No answer in PG27 yet' : 'PG27 asks once it starts';
  const balTxt = !B || !at || at.s === 'in' ? '' : at.s === 'leave' ? `${B.leaves} of ${B.limit} allowed leaves` : `${plural(B.missed, 'missed day')}${B.over ? ` (+${B.over}d)` : ''}`;
  const sub = [pl ? shift : 'Not planned in PG27', how, balTxt].filter(Boolean).join(' · ');
  return row({ key: 'dduty', icon: '🩺', title: 'Duty', sub, value: a ? `<span class="${a[1]}">${a[0]}</span>` : pl ? `<span class="${d < today() ? 'warn-t' : ''}">${d < today() ? 'No answer' : dur(pl.mins)}</span>` : '', chev: false });
}
function bodyRows(d) {
  const n = night(d), sl = sleepHours(d), { hrv, rhr } = hrvRhr(d), ms = meals(d), wt = peekDay(d)?.weight ?? S.health[d]?.weight, steps = stepsSrc(d).v || null;
  const wg = +S.settings.waterGoal || 3000, pg = +S.settings.proteinGoal || 140;
  return group('Body', [
    row({ id: 'sleep', key: 'dsleep', icon: '🌙', title: d === today() ? 'Last night' : 'The night before',
      sub: sl ? (sl.checkin ? 'Check-in in PG27, no Watch data' : `${n.from ? `${clock(n.from)} → ${clock(n.to)} · ` : ''}${h(sl.src)}${n.parts > 1 ? ` · ${n.parts} parts` : ''}`) : 'No sleep data for this night',
      value: sl ? `${sl.checkin ? '~' : ''}${dur(sl.h * 60)}` : '–' }),
    hrv != null || rhr != null ? row({ id: 'metric', p: { k: hrv != null ? 'hrv' : 'rhr' }, key: 'dhrv', icon: '〰️', title: 'Recovery', sub: [hrv != null ? `HRV ${hrv} ms` : '', rhr != null ? `resting HR ${rhr}` : ''].filter(Boolean).join(' · ') }) : '',
    row({ id: 'water', key: 'dwater', icon: '💧', title: 'Water', value: `${(water(d) / 1000).toFixed(2)} / ${(wg / 1000).toFixed(1)} L` }),
    row({ id: 'fuel', key: 'dfuel', icon: '🍳', title: 'Protein & meals', sub: ms.length ? ms.map(e => `${clock(e.at)} ${h(e.name || 'Meal')}`).join(' · ') : 'Nothing logged', value: `${protein(d)} / ${pg} g${kcal(d) ? ` · ${kcal(d)} kcal` : ''}` }),
    wt != null ? row({ id: 'weight', key: 'dweight', icon: '⚖️', title: 'Weight', value: `${(+wt).toFixed(1)} kg` }) : '',
    steps != null ? row({ id: 'metric', p: { k: 'steps' }, key: 'dsteps', icon: '👣', title: 'Steps', value: Math.round(+steps).toLocaleString('en-IN') }) : ''], 'dbody');
}
function screenRows(d) {
  const sc = screenMins(d); if (!sc.total) return '';
  const by = {}; for (const x of screenSessions(d)) by[x.app || 'App'] = (by[x.app || 'App'] || 0) + (x.b - x.a) / 6e4;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return group('', [row({ id: 'screen', p: { d }, key: 'dscreen', icon: '📱', title: 'Screen Time', sub: top.map(([a, m]) => `${h(a)} ${dur(m)}`).join(' · ') || (sc.est ? 'Estimated' : ''), value: `${sc.est ? '~' : ''}${dur(sc.total)}` })], 'dscr');
}
function mindRows(d) {
  const x = peekDay(d)?.debrief || {}, mood = peekDay(d)?.mood;
  const rows = [
    mood ? row({ key: 'dmood', icon: MOODS[mood - 1][1], title: COACH[mood][0], sub: 'Battery', chev: false }) : '',
    x.win ? row({ key: 'dwin', icon: '🏆', title: h(x.win), sub: 'Win', chev: false }) : '',
    x.hard ? row({ key: 'dhard', icon: '🪨', title: h(x.hard), sub: 'Hard', chev: false }) : '',
    x.first ? row({ key: 'dfirst', icon: '➡️', title: h(x.first), sub: 'First move for the next morning', chev: false }) : ''];
  return rows.some(Boolean) ? group('Mind', rows, 'dmind') : d < today() ? group('Mind', [row({ key: 'dnodb', icon: '📝', title: 'No debrief that night', sub: 'Tonight\'s takes 60 seconds', chev: false })], 'dmind') : '';
}
SECTIONS.day = {
  title: p => dayName(p.d || today()),
  action: p => `<button class="link" ${go('calendar', { m: (p.d || today()).slice(0, 7) })} aria-label="Calendar">${ICON.cal}</button>`,
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today();
    return `${weekStrip(d)}${hero(d)}${grid(d)}
      <button class="btn block rc-day" data-act="rc-open" data-d="${d}" data-key="rc-day">✍️ Fill in what didn't get logged</button>
      ${sec('24 hours', 'd24')}${tlCard(d).replace('style="margin-top:12px"', '')}
      ${planGroup(d)}${floorRows(d)}${habitRows(d)}${workRows(d)}${bodyRows(d)}${screenRows(d)}${mindRows(d)}
      ${sec('Hour by hour', 'dhh')}${runsBlock(d)}
      ${related([['week', { w: mondayOf(d) }, '📅', mondayOf(d) === mondayOf(today()) ? 'This week' : `Week of ${short(mondayOf(d))}`], ['calendar', { m: d.slice(0, 7) }, '🗓️', 'All your days']])}`;
  },
};

// Swipe the top of a day sideways for the day before or after.
let sw = null;
addEventListener('touchstart', e => { const el = e.target.closest?.('.dswipe'); const t = e.touches[0]; sw = el && e.touches.length === 1 && t.clientX > 24 ? { x: t.clientX, y: t.clientY, d: el.dataset.d } : null; }, { passive: true });
addEventListener('touchend', e => {
  if (!sw) return; const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y, d = sw.d; sw = null;
  if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
  const n = addDays(d, dx < 0 ? 1 : -1); if (n <= today()) replace('day', { d: n });
}, { passive: true });

/* ---------- every day: a calendar ---------- */
const monthOf = m => { const [y, mo] = m.split('-').map(Number); return { y, mo, first: `${m}-01`, n: new Date(y, mo, 0).getDate() }; };
const shiftM = (m, k) => { const { y, mo } = monthOf(m), x = new Date(y, mo - 1 + k, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
SECTIONS.calendar = {
  title: p => { const { y, mo } = monthOf(p.m || today().slice(0, 7)); return `${FULLMON[mo - 1]} ${y}`; },
  render(p) {
    const m = p.m || today().slice(0, 7), { first, n } = monthOf(m), t = today(), thisM = t.slice(0, 7);
    const D = [...Array(n)].map((_, i) => addDays(first, i)), lead = (parseD(first).getDay() + 6) % 7;
    const past = D.filter(d => d <= t), tr = past.filter(d => tracked(d) && d < t), full = tr.filter(d => dayPct(d) >= 0.999).length;
    const studyT = past.reduce((a, d) => a + studyOf(d), 0), duty = past.filter(d => dutyOf(d)).length;
    const nights = past.map(d => sleepHours(d)?.h).filter(x => x != null), spent = past.reduce((a, d) => a + active('habits').reduce((b, hb) => b + spentOn(d, hb.id), 0), 0);
    const gd = goalDay();
    const cell = d => {
      const dd = parseD(d).getDate();
      if (d > t) return `<span class="cd fut"><b>${dd}</b></span>`;
      const trk = tracked(d), pc = trk ? dayPct(d) : 0, st = studyOf(d);
      const dots = [overCap(d) ? '<i class="r"></i>' : '', st >= gd ? '<i class="b"></i>' : '', dutyOf(d) ? '<i class="s"></i>' : ''].join('');
      return `<button class="cd${d === t ? ' t' : ''}${!trk && d < S.settings.start ? ' pre' : ''}" ${go('day', { d })} style="${trk && pc ? `background:${pctTone(pc)}` : ''}" aria-label="${fmtDay(d)}"><b class="num">${dd}</b><span>${dots}</span></button>`;
    };
    const mons = []; for (let w = mondayOf(first); w <= D[n - 1] && w <= t; w = addDays(w, 7)) mons.push(w);
    return `<div class="daynav" data-key="mnav"><button ${rep('calendar', { m: shiftM(m, -1) })} aria-label="Month before">${back}</button><b>${FULLMON[monthOf(m).mo - 1]}</b><button ${m >= thisM ? 'disabled style="opacity:.3"' : rep('calendar', { m: shiftM(m, 1) })} aria-label="Month after">${ICON.chev}</button></div>
      ${card(`<div class="calh">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div><div class="cal">${'<span></span>'.repeat(lead)}${D.map(cell).join('')}</div>
        <div class="hlegend"><span><i style="background:${pctTone(1)}"></i>Full day</span><span><i class="cdl r"></i>Over a cap</span><span><i class="cdl b"></i>Study goal</span><span><i class="cdl s"></i>Duty</span></div>`, `cal-${m}`)}
      ${stats([[tr.length ? `${full}/${tr.length}` : '–', 'full days'], [tr.length ? pct(avg(tr.map(dayPct))) : '–', 'average day'], [studyT ? hrs(studyT) : '–', 'NEET PG study'], [nights.length ? dur(avg(nights) * 60) : '–', 'a night']])}
      ${stats([[pgLinked() ? duty : '–', 'duty days'], [rupee(spent), 'spent']])}
      ${group('Weeks', mons.map(w => { const W = studyWeek(addDays(w, 6) > t ? t : addDays(w, 6)), ds = [...Array(7)].map((_, i) => addDays(w, i)).filter(d => d < t && tracked(d));
        return row({ id: 'week', p: { w }, key: `wk-${w}`, title: `${short(w)} – ${short(addDays(w, 6))}`, sub: `Study ${dur(W.done)}${ds.length ? ` · average day ${pct(avg(ds.map(dayPct)))}` : ''}`, value: W.done >= W.goal ? '<span class="good-t">Target hit</span>' : '' }); }), 'cal-wks')}
      ${note('Colour: how much of the day you did (the Floor, plus the reps on a Full-Build day). Blank: the app wasn\'t opened that day. Tap any day for all of it.')}`;
  },
};

/* ---------- one week ---------- */
SECTIONS.week = {
  title: (p = {}) => !p.w || p.w === mondayOf(today()) ? 'This week' : `Week of ${short(p.w)}`,
  render(p = {}) {
    if (!p.w) p = { ...p, w: mondayOf(today()) };
    const w = p.w || mondayOf(today()), t = today(), D = [...Array(7)].map((_, i) => addDays(w, i)), W = studyWeek(D[6] > t ? t : D[6]);
    const done = D.filter(d => d < t && tracked(d)), sl = D.map(d => d <= t ? sleepHours(d)?.h ?? null : null), sls = sl.filter(x => x != null);
    const spent = D.filter(d => d <= t).reduce((a, d) => a + active('habits').reduce((b, hb) => b + spentOn(d, hb.id), 0), 0), gd = goalDay();
    const focus = S.weeks?.[addDays(w, -7)]?.focus, rev = S.weeks?.[w];
    return `<div class="daynav" data-key="wnav"><button ${rep('week', { w: addDays(w, -7) })} aria-label="Week before">${back}</button><b>${short(w)} – ${short(D[6])}</b><button ${w >= mondayOf(t) ? 'disabled style="opacity:.3"' : rep('week', { w: addDays(w, 7) })} aria-label="Week after">${ICON.chev}</button></div>
      ${stats([[hrs(W.done), `of ${hrs(W.goal)} study`], [done.length ? pct(avg(done.map(dayPct))) : '–', 'average day'], [sls.length ? dur(avg(sls) * 60) : '–', 'a night'], [rupee(spent), 'spent']])}
      ${focus ? card(`<p class="small" style="margin:0"><b>This week's focus:</b> ${h(focus.text || focus)}</p>`, 'wk-f') : ''}
      ${rev?.goals?.length ? card(`<p class="small" style="margin:0 0 4px"><b>Goals</b></p>${rev.goals.map((x, i) => `<p class="small" style="margin:0">${i + 1}. ${h(x)}</p>`).join('')}${rev.gymDays?.length ? `<p class="small muted" style="margin:6px 0 0">Gym: ${rev.gymDays.map(i => DOW[(i + 1) % 7]).join(', ')}</p>` : ''}`, 'wk-g') : ''}
      <div class="hstack wk-act" data-key="wk-act"><button class="btn sm" data-act="wk-img" data-mon="${w}">🖼 Share as an image</button>${w >= mondayOf(t) ? `<button class="btn sm" data-act="wkp-open" data-mon="${w}">🗓 ${rev?.goals ? 'Edit' : 'Plan'} this week</button>` : ''}</div>
      ${sec('NEET PG study', 'wks', `${dur(gd)} a day`)}${card(bars(W.days.map(x => x.m), { goal: gd, dayList: D, color: 'var(--blue)', fmt: dur, hi: D.indexOf(t) }), 'wk-st')}
      ${sec('Sleep', 'wksl', `goal ${S.settings.sleepGoal || 7.5} h`)}${card(bars(sl, { goal: +S.settings.sleepGoal || 7.5, dayList: D, color: 'var(--violet)', fmt: x => `${Math.round(x * 10) / 10}h`, tip: x => dur(x * 60), hi: D.indexOf(t) }), 'wk-sl')}
      ${group('Day by day', D.filter(d => d <= t).map(d => { const tr = tracked(d) || d === t;
        return row({ id: 'day', p: { d }, key: `wd-${d}`, title: dayName(d), sub: tr ? daySummary(d) : 'App not opened', value: tr ? `<span class="${dayPct(d) >= 0.999 ? 'good-t' : ''}">${pct(dayPct(d))}</span>` : '' }); }), 'wk-days')}
      ${rev?.done ? note('You reviewed this week on Sunday.') : ''}
      ${related([['calendar', { m: w.slice(0, 7) }, '🗓️', 'All your days'], ['study', null, '📚', 'NEET PG study']])}`;
  },
};

/* ---------- one hour of the day: when slips land ---------- */
const lockedCard = id => card(`<p class="hint" style="margin:0">Locked. Unlock to see the details.</p><button class="btn" style="margin-top:10px" data-act="hb-unlock" data-id="${id}">${ICON.lock} Unlock</button>`, 'lk');
const hidden = e => habit(e.k)?.vault && !vault.open;
function logsByDay(ev, max = 40, hid = null) {
  const by = new Map(); for (const e of ev.slice().sort((a, b) => b.at - a.at).slice(0, max)) { const d = dayOf(e.at); by.set(d, [...(by.get(d) || []), e]); }
  return [...by].map(([d, es]) => row({ id: hid ? 'hday' : 'day', p: hid ? { id: hid, d } : { d }, key: `ld-${d}`, title: dayName(d), sub: es.map(e => `${clock(e.at)} ${h(habit(e.k)?.icon || '')}${paidOf(e) ? ` ${rupee(paidOf(e))}` : ''}${withOf(e) ? ` ${withOf(e) === 1 ? '🧍' : `👥${withOf(e)}`}` : ''}${e.tr && trig(e.tr) ? ` ${h(trig(e.tr).icon)}` : ''}`).join(' · '), value: es.length }));
}
SECTIONS.hour = {
  title: p => `${hm(p.h * 60)}–${hm((p.h + 1) * 60)}`,
  render(p) {
    const hb = p.id ? habit(p.id) : null; if (hb?.vault && !vault.open) return lockedCard(hb.id);
    const all = slipEvents(30, p.id ? [p.id] : null), ev = all.filter(e => new Date(e.at).getHours() === +p.h), shown = ev.filter(e => !hidden(e));
    const wk = [1, 2, 3, 4, 5, 6, 0].map(i => ev.filter(e => new Date(e.at).getDay() === i).reduce((a, e) => a + (+e.v || 1), 0));
    const tc = {}; for (const e of shown) if (e.tr && trig(e.tr)) tc[e.tr] = (tc[e.tr] || 0) + 1;
    const hbs = p.id ? [] : [...new Set(ev.map(e => e.k))].map(habit).filter(Boolean);
    const n = ev.reduce((a, e) => a + (+e.v || 1), 0), days = new Set(ev.map(e => dayOf(e.at))).size;
    return `${stats([[n, `${hb ? h(showName(hb)) : 'logs'}, 30 days`], [days, 'days with one'], [all.length ? pct(ev.length / all.length) : '–', 'of all logs']])}
      ${n ? `${sec('By weekday')}${card(bars(wk, { color: 'var(--bad)', hi: wk.indexOf(Math.max(...wk)), label: i => ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][i], tip: v => plural(v, 'log') }) + `<div class="ch-x" style="--n:7">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div>`, 'hr-wk')}` : ''}
      ${hbs.length ? group('Which habit', hbs.map(x => { const k = ev.filter(e => e.k === x.id).length; return row({ id: 'watch', p: { id: x.id }, key: `hh-${x.id}`, icon: h(x.icon), title: h(showName(x)), value: k }); }), 'hr-hb') : ''}
      ${Object.keys(tc).length ? group('What set it off', Object.entries(tc).sort((a, b) => b[1] - a[1]).map(([id, k]) => row({ id: 'trigger', p: { t: id }, key: `ht-${id}`, icon: h(trig(id).icon), title: h(trig(id).name), sub: trig(id).plan ? `Plan: ${h(trig(id).plan)}` : '', value: k })), 'hr-tr') : ''}
      ${group('Days', shown.length ? logsByDay(shown, 40, p.id || null) : ['<div class="empty">Nothing logged in this hour in 30 days.</div>'], 'hr-d')}
      ${ev.length > shown.length ? note(`${plural(ev.length - shown.length, 'private log')} not listed while locked.`) : ''}
      ${related([['danger', null, '⏰', 'Danger hours'], ['triggers', null, '🎯', 'Triggers']])}`;
  },
};

/* ---------- one trigger ---------- */
SECTIONS.trigger = {
  title: p => { const t = trig(p.t); return t ? `${h(t.icon)} ${h(t.name)}` : 'Trigger'; },
  action: () => '<button class="link" data-act="c-trig-edit">Plans</button>',
  render(p) {
    const t = trig(p.t); if (!t) return '<div class="empty">This trigger is gone.</div>';
    const one = p.id ? habit(p.id) : null; if (one?.vault && !vault.open) return lockedCard(one.id);
    const all = slipEvents(30, one ? [one.id] : null), tagged = all.filter(e => e.tr && trig(e.tr)), ev = all.filter(e => e.tr === t.id), shown = ev.filter(e => !hidden(e));
    const from = Date.now() - 30 * 864e5, beat = S.events.filter(e => e.k === 'urge_resisted' && e.tr === t.id && e.at >= from && (!one || e.on === one.id));
    const hrs = new Array(24).fill(0); for (const e of ev) hrs[new Date(e.at).getHours()] += +e.v || 1;
    const hbs = [...new Set(ev.map(e => e.k))].map(habit).filter(Boolean);
    return `${stats([[ev.length, 'slips, 30 days'], [beat.length, 'urges beaten'], [tagged.length ? pct(ev.length / tagged.length) : '–', 'of tagged slips']])}
      ${card(`<p class="small" style="margin:0;line-height:1.45">${t.plan ? `<b>Your plan:</b> ${h(t.plan)}` : 'No plan yet. Tap Plans to write the one thing you\'ll do when this hits.'}</p>`, 'tg-plan')}
      ${ev.length ? `${sec('When it hits', 'tgw', '30 days')}${card(hours(hrs, { tip: v => plural(v, 'slip'), open: i => hrs[i] ? ['hour', one ? { h: i, id: one.id } : { h: i }] : null }), 'tg-h')}` : ''}
      ${hbs.length ? group('Which habit', hbs.map(x => row({ id: 'watch', p: { id: x.id }, key: `th-${x.id}`, icon: h(x.icon), title: h(showName(x)), value: ev.filter(e => e.k === x.id).length })), 'tg-hb') : ''}
      ${one ? card(`<p class="small" style="margin:0">Only ${h(showName(one))} here. <button class="link small" data-act="s-rep" data-s="trigger" data-p="${h(JSON.stringify({ t: t.id }))}">Every habit ›</button></p>`, 'tg-one') : ''}
      ${group('Days', shown.length ? logsByDay(shown, 40, one?.id || null) : ['<div class="empty">No slips tagged with this in 30 days.</div>'], 'tg-d')}
      ${ev.length > shown.length ? note(`${plural(ev.length - shown.length, 'private log')} not listed while locked.`) : ''}
      ${related([['triggers', null, '🎯', 'All triggers']])}`;
  },
};

// ── Merged from views/journal.js (9.80) ──
// The Journal (a page a night, written with you by your own numbers) and Plan vs actual in depth:
// one task across every day it was planned, one timer's tasks, and one day's plan against the
// timers that ran. Under Stealth your words are blurred in lists; they show once you open the page.

const say = (t, key) => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, key);
const longDate = d => parseD(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const wdName = d => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][parseD(d).getDay()];
function dayNav(s, d, key, extra = {}) {
  const prev = addDays(d, -1), next = addDays(d, 1), t = today();
  const b = (x, lab) => `<button class="btn sm" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify({ ...extra, d: x }))}">${lab}</button>`;
  return `<div class="btns" data-key="${key}">${prev >= S.settings.start ? b(prev, `‹ ${dayName(prev)}`) : ''}${next <= t ? b(next, `${next === t ? 'Today' : dayName(next)} ›`) : ''}</div>`;
}

/* ---------- your words, blurred under Stealth (open the page to read it) ---------- */
const veil = html => S.settings.stealth ? `<span class="jblur" aria-label="Hidden by Stealth: open the page to read">${html}</span>` : html;
const clip = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/* ---------- the Journal ---------- */
function pageCard(d) {
  const x = dbOf(d), mood = peekDay(d)?.mood, sc = score(d), st = story(d), w = written(d), pg = pageOf(d);
  const mine = [x.win && `🏆 ${h(clip(x.win, 90))}`, x.hard && `🪨 ${h(clip(x.hard, 90))}`, pg && `✍️ ${h(clip(pg, 160))}`].filter(Boolean);
  return `<button class="card jcard${w ? '' : ' jempty'}" data-key="jc-${d}" ${go('jday', { d })}>
    <div class="jc-h"><span class="jc-d"><b>${dayName(d)}</b><small>${d === today() || d === addDays(today(), -1) ? fmtDay(d) : wdName(d)}</small></span>${mood ? `<span class="jc-m">${MOODS[mood - 1][1]}</span>` : ''}${sc ? `<span class="pill ${scoreTone(sc.v)}">${sc.v}</span>` : ''}</div>
    ${st ? `<p class="jstory">${h(st)}</p>` : ''}
    ${mine.length ? `<div class="jmine">${veil(mine.join('<br>'))}</div>` : `<p class="jc-e">${d === today() ? 'Tonight\'s page is still empty · tap to write' : 'Not written · tap to write it now'}</p>`}
  </button>`;
}
SECTIONS.journal = {
  title: () => 'Journal',
  render() {
    const t = today(), y = addDays(t, -1), H = new Date().getHours(), n = streak(), P = pages(120), W = P.filter(written), mw = medianWords(30);
    const due = H >= 18 && !written(t) ? ['Write tonight\'s page', t] : !written(y) && y >= S.settings.start ? ['Yesterday\'s page is empty', y] : null;
    const back = lookBack(), th = themes(90).slice(0, 6), list = P.slice(0, 30);
    return `<div class="card jhero" data-key="jh">
        <div class="jh-n"><b class="num">${n}</b><span>${n === 1 ? 'night' : 'nights'} in a row</span></div>
        <div class="jh-s">${plural(W.length, 'page')} written${mw ? ` · about ${mw} words a night` : ''}</div>
        ${due ? `<button class="btn primary block" style="margin-top:14px" ${go('jday', { d: due[1] })}>✍️ ${due[0]}</button>` : `<p class="hint" style="margin:12px 0 0">${written(t) ? 'Tonight\'s page is written.' : 'Tonight\'s page opens after 6 pm.'} One honest page a night is how the pattern shows.</p>`}
      </div>
      ${back.map(b => `<button class="card jback" data-key="jb-${b.d}" ${go('jday', { d: b.d })}><small class="muted">${b.lab} · ${fmtDay(b.d)}</small>${veil(`<p>${h(clip(textOf(b.d), 200))}</p>`)}</button>`).join('')}
      ${th.length ? group('What your pages keep coming back to', th.map(({ T, s }) => row({ id: 'jtheme', p: { k: T[0] }, key: `jt-${T[0]}`, icon: T[1], title: T[2], sub: s.lead ? h(themeLine(s.lead)) : `${s.yes.length} of ${s.yes.length + s.no.length} pages`, value: `${s.yes.length}` })), 'jthemes') : ''}
      ${sec('Pages', 'jpages', `${W.length} written`)}
      ${list.map(pageCard).join('')}
      ${note(`The first lines of each page come from the day's own numbers. Your words${S.settings.privLocal ? ' stay on this phone (private notes are local)' : ' sync with your account'}${S.settings.stealth ? ', and Stealth blurs them in this list: open a page to read it' : ''}.`)}
      ${related([['jstats', null, '✍️', 'Writing & mood', 'Mood chart, words a night, export'], ['self', null, '🪞', 'Self-analysis'], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

/* ---------- one page ---------- */
SECTIONS.jday = {
  title: p => { const d = p.d || today(); return d === today() ? 'Tonight\'s page' : `${dayName(d)}'s page`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), x = dbOf(d), mood = peekDay(d)?.mood, sc = score(d), st = story(d), DR = debriefDrafts(d), qs = questions(d), dp = dayPlan(d);
    const has = (f, t) => String(x[f] || '').split(/;\s*/).includes(t);
    const drafts = f => DR[f]?.length ? `<div class="chips draft flat" style="margin:8px 0 2px">${DR[f].map((t, i) => `<button class="chip${has(f, t) ? ' on' : ''}" data-act="jd-draft" data-d="${d}" data-f="${f}" data-i="${i}">${h(t)}</button>`).join('')}</div>` : '';
    return `${dayNav('jday', d, 'jd-nav')}
      <div class="jhead" data-key="jd-h"><div class="jh-wd">${wdName(d)}</div><div class="jh-dt">${longDate(d)}</div>
        <div class="mood jmood">${MOODS.map(([v, e]) => `<button data-act="jd-mood" data-d="${d}" data-v="${v}" aria-pressed="${mood === v}" aria-label="Battery ${v}">${e}</button>`).join('')}</div>
        ${mood ? `<p class="hint" style="margin:6px 0 0;text-align:center">${COACH[mood][0]}</p>` : ''}</div>
      ${st ? card(`<div class="kick"><span>THE DAY, IN NUMBERS</span>${sc ? `<button class="pill ${scoreTone(sc.v)}" ${go('sa-day', { d })}>${sc.v} / 100 ›</button>` : ''}</div><p class="jstory big">${h(st)}</p>`, 'jd-st') : ''}
      <div class="card jpage" data-key="jd-pg">
        <label class="field"><span>🏆 One win (even a small one)</span><textarea class="in" data-in="jd" data-d="${d}" data-f="win" rows="2" placeholder="Showered after duty. Didn't text.">${h(x.win || '')}</textarea></label>${drafts('win')}
        <label class="field"><span>🪨 What was hard</span><textarea class="in" data-in="jd" data-d="${d}" data-f="hard" rows="2" placeholder="The evening after duty felt heavy.">${h(x.hard || '')}</textarea></label>${drafts('hard')}
        <label class="field"><span>➡️ ${d === today() ? 'Tomorrow\'s' : 'The next morning\'s'} first 10-minute move</span><input class="in" data-in="jd" data-d="${d}" data-f="first" value="${h(x.first || '')}" placeholder="Feet on the floor, cold water, the Reset"></label>
        <p class="jq" data-key="jq">💭 ${h(promptOf(d))}</p>
        <label class="field" style="margin-bottom:0"><span>✍️ Anything else. Just for you</span><textarea class="in jtext" data-in="jp" data-d="${d}" rows="7" placeholder="What happened, what you felt, what you'd do differently. Nobody reads this but you.">${h(pageOf(d))}</textarea></label>
        <p class="hint" style="margin:8px 0 0">${S.settings.privLocal ? 'This page stays on this phone.' : 'This page syncs with your account.'} ${words(d) ? `${plural(words(d), 'word')}.` : ''}</p>
      </div>
      ${qs.length ? `${sec('Questions this day raised', 'jd-q', `${qs.length - openQs(d).length}/${qs.length} answered`)}${qs.map(q => qaBlock(d, q)).join('')}` : ''}
      ${dp.n || dp.took ? group('Plan vs actual', [row({ id: 'pday', p: { d }, key: 'jd-pv', icon: '⏱', title: dp.n ? `${dp.done} of ${plural(dp.n, 'planned task')} done` : 'Timed tasks', sub: `${dp.est ? `${dur(dp.est)} planned · ` : ''}${dur(dp.took)} on tasks` })], 'jd-pv') : ''}
      ${related([['sa-day', { d }, '🪞', `${dayName(d)} vs your usual`], ['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['journal', null, '📖', 'All pages']])}`;
  },
};
const jdDay = el => { const d = el.dataset.d; return d && d <= today() ? d : null; };
let jdT = null; const soon = () => { clearTimeout(jdT); jdT = setTimeout(() => commit(), 700); };
const mark = d => { const r = day(d); if (!r.debrief?.at) r.debrief = { ...(r.debrief || {}), at: Date.now() }; };
INPUT.jd = el => { const d = jdDay(el); if (!d) return; const r = day(d); r.debrief = { ...(r.debrief || {}), [el.dataset.f]: el.value.slice(0, 400) }; mark(d); stampDay(d); soon(); };
INPUT.jp = el => { const d = jdDay(el); if (!d) return; setPage(d, el.value); mark(d); soon(); };
ACT['jd-draft'] = el => {
  const d = jdDay(el); if (!d) return; const f = el.dataset.f, t = debriefDrafts(d)[f]?.[+el.dataset.i]; if (!t) return;
  const r = day(d), parts = String(r.debrief?.[f] || '').split(/;\s*/).map(s => s.trim()).filter(Boolean), i = parts.indexOf(t);
  if (i >= 0) parts.splice(i, 1); else parts.push(t);
  r.debrief = { ...(r.debrief || {}), [f]: parts.join('; ').slice(0, 400) }; mark(d); stampDay(d); haptic(); commit();
};
ACT['jd-mood'] = el => { const d = jdDay(el); if (!d) return; const r = day(d), v = +el.dataset.v; r.mood = r.mood === v ? undefined : v; stampDay(d); haptic(); commit(); };
// From the Night Debrief sheet: the whole page.
ACT['j-open'] = el => { const d = el.dataset.d || today(); closeSheet(); setTimeout(() => push('jday', { d }), 300); };

/* ---------- one theme ---------- */
SECTIONS.jtheme = {
  title: p => { const T = themeOf(p.k); return T ? `${T[1]} ${T[2]}` : 'Theme'; },
  render(p) {
    const s = themeStats(p.k, 90); if (!s) return say('Nothing here.', 'jt-x');
    const T = s.T, wk = [...Array(12)].map((_, i) => { const end = addDays(today(), -7 * (11 - i)); let n = 0; for (let j = 0; j < 7; j++) if (s.yes.includes(addDays(end, -j))) n++; return n; });
    const line = d => { const t = textOf(d), m = t.split(/(?<=[.!?\n;])\s+/).find(x => T[3].test(x)) || t; return clip(m, 150); };
    return `${stats([[s.yes.length, 'pages'], [s.yes.length + s.no.length ? pct(s.yes.length / (s.yes.length + s.no.length)) : '–', 'of your pages'], [s.yes[0] ? dayName(s.yes[0]) : '–', 'last time']])}
      ${s.cmp.length ? group('Those days, against your other written days', s.cmp.map(c => row({ key: `jtc-${c.m}`, icon: c.M.i, title: c.M.n, sub: `${c.na} vs ${c.nb} days`, value: `<span class="${Math.abs(c.eff) < 0.25 ? '' : c.eff > 0 ? 'good-t' : 'bad-t'}">${themeLine(c).split(': ')[1].replace(' on those days vs ', ' vs ').replace(' on the rest', '')}</span>`, chev: false })), 'jt-c') : say('Two pages on each side and the numbers on those days show up here.', 'jt-w')}
      ${sec('Weeks you wrote about it', 'jt-w12', '12 weeks')}${card(bars(wk, { color: 'var(--violet)', tip: v => plural(v, 'page'), label: i => i === 11 ? 'This week' : `Week to ${fmtDay(addDays(today(), -7 * (11 - i)))}` }), 'jt-b')}
      ${group('The pages', s.yes.slice(0, 30).map(d => row({ id: 'jday', p: { d }, key: `jtd-${d}`, icon: MOODS[(peekDay(d)?.mood || 3) - 1][1], title: dayName(d), sub: veil(h(line(d))) })), 'jt-d')}
      ${note('Read from your own words: the win, what was hard, the page and your answers. Each number is the average on days you wrote about it against the days you wrote about something else.')}`;
  },
};

/* ---------- Plan vs actual: one task ---------- */
const late = m => m == null ? '' : Math.abs(m) <= 10 ? '<span class="good-t">on time</span>' : m > 0 ? `<span class="${m > 30 ? 'bad-t' : 'warn-t'}">${dur(m)} late</span>` : `<span class="good-t">${dur(-m)} early</span>`;
const hhm = s => { const [a, b] = String(s || '0:0').split(':').map(Number); return hm(a * 60 + (b || 0)); };
SECTIONS.task = {
  title: p => h(taskStats(p.id)?.name || 'Task'),
  render(p) {
    const s = taskStats(p.id, 60); if (!s) return say('No days with this task yet.', 'tk-x');
    const R = s.rows.slice(0, 14).reverse(), m = s.m;
    const verdict = [
      s.rate != null ? `Done on <b>${s.done} of ${s.n}</b> days it was on${s.rate < 0.5 ? ': it gets planned more than it gets done.' : '.'}` : '',
      s.ratio != null && s.both >= 2 ? (s.ratio > 1.15 ? `It takes you <b>${s.ratio.toFixed(1)}×</b> what you plan.` : s.ratio < 0.85 ? `You finish it in <b>${Math.round(s.ratio * 100)}%</b> of the time you plan.` : 'Your plan for it is honest.') : '',
      s.suggest ? `Plan it as <b>${dur(s.suggest)}</b> (it usually takes ${dur(s.real)}).` : '',
      s.late != null && s.lates >= 2 ? (s.late > 15 ? `You usually start it about <b>${dur(s.late)} after</b> the time you set. Set its alarm ${dur(Math.round(s.late / 5) * 5)} earlier, or plan it later and keep it.` : `You start it on time ${pct(s.onTime)} of the time${s.nLate >= 2 ? `; the other days you're <b>${dur(s.lateBy)} late</b>. That's the gap an alarm ${dur(Math.round(s.lateBy / 5) * 5)} earlier closes` : ''}.`) : '',
      s.moved >= 2 ? `Moved to another day ${plural(s.moved, 'time')}. Do 10 minutes of it first thing, or drop it.` : '',
    ].filter(Boolean).join(' ');
    const canFix = s.suggest && (s.kind === 'repeat' || s.kind === 'floor' || s.kind === 'rep');
    const wdV = [1, 2, 3, 4, 5, 6, 0].map(i => s.wd[i] ? Math.round(s.wd[i].done / s.wd[i].n * 100) : null);
    return `${stats([[s.rate == null ? '–' : pct(s.rate), 'done'], [s.est ? dur(s.est) : '–', 'planned'], [s.real ? dur(s.real) : '–', 'it takes'], [s.late == null ? '–' : s.late > 10 ? `+${dur(s.late)}` : 'on time', 'usual start', s.late > 15 ? 'bad-t' : s.late != null ? 'good-t' : '']])}
      ${verdict ? say(verdict, 'tk-v') : ''}
      ${canFix ? `<button class="btn block" data-key="tk-fix" data-act="tk-fix" data-id="${h(p.id)}" data-v="${s.suggest}">Plan it as ${dur(s.suggest)} from now on</button>` : ''}
      ${R.some(x => x.took) ? `${sec('Planned vs how long it took', 'tk-b', `last ${R.length}`)}${card(bars(R.map(x => x.took || null), { dayList: R.map(x => x.d), goal: s.est || null, fmt: dur, color: 'var(--violet)', tip: v => dur(v), open: i => ['pday', { d: R[i].d }] }), 'tk-bb')}` : ''}
      ${s.n >= 7 ? `${sec('Done, by weekday', 'tk-wd')}${card(`<div class="tk-wd">${wdV.map((v, i) => `<div style="--a:${v == null ? 0 : (0.15 + v / 100 * 0.85).toFixed(2)}"><b class="num">${v == null ? '–' : `${v}%`}</b><small>${'MTWTFSS'[i]}</small></div>`).join('')}</div>`, 'tk-wdb')}` : ''}
      ${group('Every day it was on', s.rows.slice(0, 30).map(x => row({ id: 'pday', p: { d: x.d }, key: `tkd-${x.d}`, icon: x.done ? '✅' : x.moved ? '↪︎' : x.d === today() ? '⏳' : '✖️', title: dayName(x.d),
        sub: [x.at ? `planned ${hhm(x.at)}` : x.wake ? 'first thing' : '', x.st ? `started ${hm(minOfDay(x.st))}` : '', late(x.late), x.est ? `${dur(x.est)} planned` : '', x.moved ? `moved to ${fmtDay(x.moved)}` : ''].filter(Boolean).join(' · '),
        value: x.took ? dur(x.took) : '' })), 'tk-days')}
      ${related([m ? ['ptimer', { m: m.id }, m.icon || '⏱', `${showName(m)}: every task`] : null, ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};
ACT['tk-fix'] = el => {
  const id = el.dataset.id, v = +el.dataset.v, s = taskStats(id); if (!s || !v) return;
  const L = s.kind === 'repeat' ? S.lists.repeats : s.kind === 'floor' ? S.lists.floor : s.kind === 'rep' ? S.lists.reps : null;
  const it = L?.find(x => x.id === s.it?.id); if (!it) return;
  it.est = v; touch('lists'); haptic(); commit(); toast(`${s.name}: planned as ${dur(v)} from now on`);
};

/* ---------- one timer's tasks ---------- */
SECTIONS.ptimer = {
  title: p => { const m = moment(p.m); return m ? `${h(showName(m))} tasks` : 'Tasks'; },
  render(p) {
    const m = moment(p.m), H = history(60).filter(x => (x.m?.id || '') === p.m); if (!m || !H.length) return say('No tasks on this timer yet.', 'pt-x');
    const ids = [...new Set(H.map(x => x.id))].map(id => taskStats(id)).filter(Boolean).sort((a, b) => b.n - a.n);
    const both = H.filter(x => x.done && x.est && x.took), ratio = both.length ? both.reduce((a, x) => a + x.took, 0) / both.reduce((a, x) => a + x.est, 0) : null;
    const D = days(14), mins = D.map(d => { const v = H.filter(x => x.d === d).reduce((a, x) => a + (x.took || 0), 0); return v || null; });
    return `${stats([[ids.length, 'tasks'], [H.filter(x => x.done).length, 'done'], [ratio == null ? '–' : `${ratio.toFixed(1)}×`, 'plan → real', ratio > 1.3 ? 'bad-t' : ratio && ratio <= 1.1 ? 'good-t' : '']])}
      ${sec('Minutes on these tasks', 'pt-b', '2 weeks')}${card(bars(mins, { dayList: D, color: m.color || 'var(--accent)', tip: v => dur(v), open: i => ['pday', { d: D[i] }] }), 'pt-bb')}
      ${group('Tasks', ids.map(s => row({ id: 'task', p: { id: s.id }, key: `pt-${s.id.replace(/\W/g, '')}`, icon: h(taskIcon({ it: s.it, kind: s.kind })), title: h(s.name), sub: `${s.done} of ${plural(s.n, 'day')}${s.ratio != null ? ` · ${s.ratio.toFixed(1)}× the plan` : ''}${s.late != null ? ` · starts ${s.late > 10 ? `${dur(s.late)} late` : 'on time'}` : ''}`, value: s.real ? dur(s.real) : '' })), 'pt-t')}
      ${related([['moment', { id: m.id }, m.icon || '⏱', `${showName(m)} on the Map`], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

/* ---------- one day: the plan against the timers ---------- */
function lanes(dp) {
  const P = dp.items.filter(x => x.at != null && x.est), A = dp.blocks;
  if (!P.length && !A.length) return '';
  const lo = Math.max(0, Math.floor((Math.min(...P.map(x => x.at), ...A.map(x => x.a)) - 30) / 60) * 60), hi = Math.min(1440, Math.ceil((Math.max(...P.map(x => x.at + x.est), ...A.map(x => x.b)) + 30) / 60) * 60), span = Math.max(60, hi - lo);
  const pos = (a, b) => `left:${((a - lo) / span * 100).toFixed(2)}%;width:${Math.max(1.2, (b - a) / span * 100).toFixed(2)}%`;
  const ticks = []; for (let m = lo; m <= hi; m += span > 600 ? 180 : span > 300 ? 120 : 60) ticks.push(`<span style="left:${((m - lo) / span * 100).toFixed(2)}%">${hm(m % 1440)}</span>`);
  return card(`<div class="pv-l"><span class="muted">Plan</span><div class="pv-lane">${P.map(x => `<i class="pv-p${x.done ? ' done' : ''}" style="${pos(x.at, x.at + x.est)}" title="${h(x.t.name)}"></i>`).join('')}</div></div>
    <div class="pv-l"><span class="muted">Real</span><div class="pv-lane">${A.map(b => `<i class="pv-a" style="${pos(b.a, b.b)}"></i>`).join('')}</div></div>
    <div class="pv-ticks">${ticks.join('')}</div>`, 'pd-lanes');
}
SECTIONS.pday = {
  title: p => { const d = p.d || today(); return `Plan vs actual · ${dayName(d)}`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), dp = dayPlan(d), L = dp.items.filter(x => x.late != null);
    const onT = L.length ? L.filter(x => x.late <= 10).length / L.length : null;
    const rows = dp.items.map(x => row({ id: 'task', p: { id: tid(x.t) }, key: `pd-${x.t.key}`, icon: h(taskIcon(x.t)), title: h(x.t.name),
      sub: [x.at != null ? `planned ${hm(x.at)}` : x.t.wake ? 'first thing' : '', x.st != null ? `started ${hm(x.st)}` : '', late(x.late), x.est ? `${dur(x.est)} planned` : '', x.t.it?.moved ? `moved to ${fmtDay(x.t.it.moved)}` : ''].filter(Boolean).join(' · ') || (x.t.kind === 'floor' ? 'The Floor' : x.t.kind === 'rep' ? 'Personality rep' : 'No time set'),
      value: x.done ? `<span class="good-t">${x.took ? dur(x.took) : '✓'}</span>` : x.took ? dur(x.took) : d < today() ? '<span class="bad-t">✖︎</span>' : '' }));
    return `${dayNav('pday', d, 'pd-nav')}
      ${stats([[dp.n ? `${dp.done}/${dp.n}` : '–', 'planned done'], [dp.est ? dur(dp.est) : '–', 'planned'], [dur(dp.took), 'on tasks'], [onT == null ? '–' : pct(onT), 'on time']])}
      ${lanes(dp)}
      ${rows.length ? group('Tasks', rows, 'pd-t') : say(d === today() ? 'Nothing planned yet today. Add what today needs, with how long each should take.' : 'Nothing was planned this day.', 'pd-e')}
      ${d === today() ? '<button class="btn block" data-act="tk-new" data-key="pd-add">Add a task</button>' : `<button class="btn block" data-act="tk-new" data-d="${d}" data-key="pd-add">Add what you did</button>`}
      ${note('Plan = the time and length you set. Real = the timers that ran for each task (or the minutes you told it when you ticked it).')}
      ${related([['jday', { d }, '📖', `${dayName(d)}'s page`], ['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['plan', null, '⏱', 'Plan vs actual']])}`;
  },
};

// ── Merged from views/undo.js (9.80) ──
// Change history (9.20): every change, newest first, kept on this phone. Taps, Shortcut logs,
// health data, timers that started themselves and syncs from your other device each get an entry:
// what changed, before → after. Any entry you made can be undone, however long ago, as long as
// nothing has changed the same thing since; undoing an undo puts the change back.

const SRC = { tap: ['👆', 'by a tap'], shortcut: ['⚡', 'from a Shortcut'], link: ['🔗', 'from a link'], health: ['❤️', 'from Apple Health'], auto: ['⚙️', 'by the app'], sync: ['🔄', 'from your other device'], undo: ['↶', 'an undo'] };
const FILT = [['all', 'All'], ['tap', 'Taps'], ['shortcut', 'Shortcuts'], ['auto', 'Automatic'], ['sync', 'Other device'], ['undone', 'Undone']];
let filt = 'all', lim = 80, armed = false, openId = null;

/* ---------- each change, in words ---------- */
const LISTN = { floor: 'The Floor', zones: 'Room zones', am: 'AM skincare', pm: 'PM skincare', reps: 'Personality reps', moments: 'Categories', habits: 'Watchlist habits', foods: 'Foods', edge: 'Edge prompts', triggers: 'Triggers', swaps: 'Urge replacements', reset: 'Get-Up Reset', repeats: 'Repeats', people: 'People', routines: 'Routines' };
const FIELD = { name: 'name', alias: 'stealth name', icon: 'icon', color: 'colour', cap: 'daily cap', unit: 'unit', step: '+1 adds', xp: 'XP', cost: 'price', prices: 'prices', mins: 'minutes each', kind: 'good or bad', allow: 'daily allowance', archived: 'archived', plan: 'plan', at: 'time', v: 'amount', tr: 'what set it off', note: 'note', w: 'shared by', a: 'start', b: 'end', c: 'timer', p: 'protein', kcal: 'kcal', mood: 'battery', weight: 'weight', top: 'top 3', debrief: 'debrief', tasks: 'tasks', recap: 'recap', edge: 'edge', meas: 'measurements' };
const SET = { screenCap: 'Screen Time cap', sleepGoal: 'sleep goal', waterGoal: 'water goal', proteinGoal: 'protein goal', kcalGoal: 'kcal goal', weightGoal: 'weight goal', studyWeek: 'study hours a week', stealth: 'Stealth', privLocal: 'private notes stay on this phone', shutdown: 'shutdown time', mode: 'mode', start: 'start date', glass: 'glass size', noiseVol: 'noise volume', backTap2: 'Back Tap ×2', backTap3: 'Back Tap ×3', screenAsDrift: 'screen time counts as drift' };
const EVN = { water: 'Water', meal: 'Meal', urge_resisted: 'Beat an urge', screen_total: 'Screen Time', weight: 'Weight', shutdown: 'Shutdown', reset: 'Get-up reset', mood: 'Battery', app_open: 'App opened', app_close: 'App closed' };
const humanize = k => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
const dayL = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDay(d);
const when = ms => `${dayOf(ms) === today() ? '' : `${fmtDay(dayOf(ms))} `}${clock(ms)}`;
const KINDN = { good: 'good', neutral: 'neutral', bad: 'time sink' };
function val(v, f) {
  if (f === 'kind') return KINDN[v] || 'neutral';
  if (f === 'allow' && typeof v === 'number') return v ? dur(v) : 'none';
  if (v === undefined || v === null || v === '') return '—';
  if (v === true) return 'on'; if (v === false) return 'off';
  if (f === 'at' || f === 'a' || f === 'b') return typeof v === 'number' && v > 1e12 ? clock(v) : String(v);
  if (typeof v === 'number') return String(Math.round(v * 100) / 100);
  if (typeof v === 'string') return `"${v.length > 40 ? `${v.slice(0, 38)}…` : v}"`;
  if (Array.isArray(v)) return v.every(x => typeof x === 'number' || typeof x === 'string') && v.length <= 6 ? v.join(', ') : `${v.length} ${v.length === 1 ? 'item' : 'items'}`;
  return '…';
}
const ba = (b, a, f) => `${val(b, f)} → ${val(a, f)}`;
// An item's name from any list (or that day's tasks), stealth names kept.
function nameOf(id, d) {
  const t = (S.days[d]?.tasks || []).find(x => String(x.id) === id); if (t) return t.name;
  for (const L of Object.values(S.lists)) if (Array.isArray(L)) { const it = L.find(x => x && String(x.id) === id); if (it) return showName(it) || it.name; }
  return null;
}
const evName = e => { const hb = habit(e?.k), on = e?.k === 'urge_resisted' && habit(e.on); return hb ? showName(hb) : on ? `${e.sw === 'nrt' ? 'Gum instead' : 'Beat an urge'} · ${showName(on)}` : EVN[e?.k] || (e?.k ? humanize(e.k) : 'a log'); };
function evAmt(e) {
  const hb = habit(e.k); if (hb) return hb.unit === 'min' ? dur(+e.v || 0) : +e.v && +e.v !== 1 ? `×${e.v}` : '';
  if (e.k === 'water') return `${e.v} ml`; if (e.k === 'meal') return `${e.name ? `${e.name} · ` : ''}${e.p || 0} g protein`;
  if (e.k === 'screen_total') return dur(+e.v || 0); if (e.k === 'weight') return `${e.v} kg`;
  return '';
}
const CHK = { f: ['ticked', 'unticked'], x: ['skipped', 'unskipped'], t: ['done', 'not done'], r: ['done', 'not done'], reps: ['done', 'not done'], ppl: ['talked to', 'not talked to'], kit: ['packed', 'unpacked'] };
function checkLine(d, key, b, a) {
  const [pfx, ...rest] = key.split(':'), id = rest[rest.length - 1], nm = nameOf(id, d) || nameOf(rest.join(':'), d) || humanize(rest.join(':') || key);
  if (CHK[pfx]) return `${nm}: ${a ? CHK[pfx][0] : CHK[pfx][1]}`;
  if (pfx === 'if') return `If-then plan "${nm}": ${a === 1 ? 'followed' : a === 0 ? 'skipped' : 'cleared'}`;
  if (pfx === 'l') return `${nm}: moved ${a ? `to ${a}` : 'back to its own time'}`;
  if (pfx === 'v') return `${nm}: ${a === 'ok' ? 'on time' : a === 'late' ? 'late' : a === 'miss' ? 'missed' : a ? val(a) : 'unmarked'}`;
  if (pfx === 'vm') return `${nm}: started ${a ? `${a} min` : '—'} late`;
  return `${humanize(pfx)} · ${nm}: ${ba(b, a)}`;
}
export function describe(c) {
  const [k, id, f, ...more] = c.p, b = c.b, a = c.a;
  if ((k === 'events' || k === 'blocks') && !id && (Array.isArray(a) || Array.isArray(b))) {
    // The whole list in one change (the first log of an empty list, or the last one gone): name
    // what came and went by id, as a single log would be.
    const A = Array.isArray(a) ? a : [], B = Array.isArray(b) ? b : [], ids = L => new Set(L.map(x => x?.id));
    const add = A.filter(x => !ids(B).has(x?.id)), gone = B.filter(x => !ids(A).has(x?.id));
    const L = [...add.map(x => describe({ p: [k, `@${x.id}`], a: x })), ...gone.map(x => describe({ p: [k, `@${x.id}`], b: x }))];
    return L.length ? L.slice(0, 3).join(' · ') + (L.length > 3 ? ` +${L.length - 3}` : '') : `${k === 'events' ? 'Logs' : 'Timers'}: reordered`;
  }
  if (k === 'ai') return id ? `Coach text saved · ${fmtDay(id)}` : 'Coach text saved';
  if (k === 'events') {
    const e = (f ? null : a || b) || S.events.find(x => `@${x.id}` === id) || {};
    const amt = !f ? evAmt(a || b) : '', hb = habit(e.k);
    if (!f) return `${a ? '+' : '−'} ${evName(e)}${amt ? ` ${amt}` : ''} · ${e.at ? when(e.at) : ''}${a ? '' : ' (removed)'}`;
    if (f === 'note' && hb?.vault) return `${evName(e)} · note changed`;
    if (f === 'tr') { const T = x => (S.lists.triggers || []).find(t => t.id === x)?.name || (x ? humanize(x) : '—'); return `${evName(e)}${e.at ? ` ${clock(e.at)}` : ''}: what set it off ${T(b)} → ${T(a)}`; }
    return `${evName(e)}${e.at ? ` ${clock(e.at)}` : ''}: ${FIELD[f] || humanize(f)} ${ba(b, a, f)}`;
  }
  if (k === 'blocks') {
    const x = (f ? null : a || b) || S.blocks.find(y => `@${y.id}` === id) || {}, m = moment(x.c), nm = m ? showName(m) : 'Timer';
    if (!f) return `${a ? '+' : '−'} ${nm} ${x.a ? clock(x.a) : ''}${x.b ? `–${clock(x.b)}` : ' (running)'}${a ? '' : ' (removed)'}`;
    if (f === 'b') return `${nm} ${x.a ? clock(x.a) : ''}: ${b == null ? `stopped at ${clock(a)}` : a == null ? 'running again' : `ended ${clock(b)} → ${clock(a)}`}`;
    if (f === 'c') { const n2 = v => showName(moment(v)) || '—'; return `Timer ${x.a ? clock(x.a) : ''}: ${n2(b)} → ${n2(a)}`; }
    return `${nm} ${x.a ? clock(x.a) : ''}: ${FIELD[f] || humanize(f)} ${ba(b, a, f)}`;
  }
  if (k === 'days') {
    const d = id, dl = dayL(d);
    if (!f) { const x = a || b || {}, ks = Object.keys(x.c || {}), bits = [...ks.slice(0, 3).map(k => checkLine(d, k, a ? undefined : x.c[k], a ? x.c[k] : undefined)), x.mood != null ? `battery ${x.mood}` : '', (x.tasks || []).length ? `${x.tasks.length} ${x.tasks.length === 1 ? 'task' : 'tasks'}` : ''].filter(Boolean);
      return `${dl}: ${bits.length ? bits.join(' · ') + (ks.length > 3 ? ` +${ks.length - 3}` : '') : a ? 'opened' : 'day cleared'}`; }
    if (f === 'c') { if (!more.length) return `${dl}: checklist ${ba(b, a)}`; return `${dl} · ${checkLine(d, more.join(':'), b, a)}`; }
    if (f === 'tasks') { const tid = more[0]?.slice(1), t = (!more[1] && (a || b)) || (S.days[d]?.tasks || []).find(x => String(x.id) === tid) || {}; return more.length ? `${dl} · task "${t.name || '…'}"${more[1] ? `: ${FIELD[more[1]] || humanize(more[1])} ${ba(b, a, more[1])}` : a ? ' added' : ' removed'}` : `${dl}: tasks changed`; }
    if (f === 'debrief' || f === 'journal' || f === 'recap') return `${dl}: ${FIELD[f] || f}${more[0] ? ` · ${humanize(more[0])}` : ''} ${a == null ? 'cleared' : b == null ? 'written' : 'edited'}`;
    if (f === 'mood') return `${dl}: battery ${ba(b, a)}`;
    return `${dl}: ${FIELD[f] || humanize(f)}${more.length ? ` · ${more.map(humanize).join(' · ')}` : ''} ${ba(b, a)}`;
  }
  if (k === 'settings') return `Settings · ${SET[id] || humanize(id || 'all')}${f ? ` · ${humanize(f)}` : ''}: ${id === 'pinHash' ? (a ? 'PIN set' : 'PIN removed') : ba(b, a)}`;
  if (k === 'lists') {
    const ln = LISTN[id] || humanize(id || 'lists');
    if (!f) return `${ln}: ${a && b ? 'reordered or edited' : a ? 'added' : 'removed'}`;
    const it = (!more.length && (a || b)) || (S.lists[id] || []).find(x => `@${x.id}` === f) || {};
    const nm = showName(it) || it.name || '…';
    if (!more.length) return `${ln}: ${a ? 'added' : 'deleted'} "${nm}"`;
    const fld = more[0], hide = it.vault && fld === 'name';
    return `${ln} · ${nm}: ${FIELD[fld] || humanize(fld)} ${hide ? 'changed' : ba(b, a, fld)}`;
  }
  if (k === 'health') return `Health · ${dayL(id)}: ${f ? `${humanize(f)} ${ba(b, a)}` : a ? 'data added' : 'data removed'}`;
  if (k === 'weeks') return `Week review · ${fmtDay(id)}${f ? `: ${humanize(f)} ${ba(b, a)}` : ''}`;
  if (k === 'exp') return `Experiment ${a && !b ? 'started' : !a ? 'ended' : 'changed'}`;
  if (k === 'exps') return `Experiment results ${a ? 'saved' : 'removed'}`;
  if (k === 'actionMap') return `Action Button menu: ${id ? `${(a || b)?.label || 'item'} ${a && b ? 'edited' : a ? 'added' : 'removed'}` : 'changed'}`;
  return `${humanize(k)}${id ? ` · ${humanize(String(id).replace(/^@/, ''))}` : ''}${f ? ` · ${humanize(f)}` : ''}: ${ba(b, a)}`;
}
const lines = e => e.ch.map(c => { try { return maskV(describe(c)); } catch { return maskV(c.p.join(' · ')); } });

/* ---------- the screen ---------- */
const show = e => filt === 'all' || (filt === 'undone' ? !!e.undone : filt === 'auto' ? ['auto', 'health'].includes(e.src) : filt === 'tap' ? ['tap', 'undo', 'link'].includes(e.src) : e.src === filt);
SECTIONS.undo = {
  title: () => 'Change history',
  render() {
    const L = changeLog(), all = L.slice().reverse(), list = all.filter(show), lu = lastUndoable();
    const have = new Set(all.map(e => e.src === 'health' ? 'auto' : ['undo', 'link'].includes(e.src) ? 'tap' : e.src));
    const chips = FILT.filter(([k]) => k === 'all' || (k === 'undone' ? all.some(e => e.undone) : have.has(k)));
    let lastD = '', cur = []; const out = [];
    const flush = () => { if (cur.length) out.push(group(dayL(lastD), cur, `ch-${lastD}`)); cur = []; };
    for (const e of list.slice(0, lim)) {
      const d = dayOf(e.at); if (d !== lastD) { flush(); lastD = d; }
      const ls = lines(e), [ic] = SRC[e.src] || SRC.auto, n = ls.length + (e.more || 0);
      cur.push(row({ act: 'ch-open', data: `data-v="${e.id}"`, key: `ch-${e.id}`, icon: ic, title: `${h(e.label)}${e.undone ? ' <small class="muted">· undone</small>' : ''}`, sub: `${clock(e.at)} · ${h((ls[0] || '').replace(`${dayL(d)} · `, '').replace(`${dayL(d)}: `, ''))}${n > 1 ? ` <span class="faint">+${n - 1} more</span>` : ''}`, chev: true, cls: e.undone ? 'dim' : '' }));
    }
    flush();
    return `${lu ? `<button class="btn primary block" data-act="undo-last" data-key="un-b" style="margin-bottom:12px">↶ Undo: ${h(lu.label)}</button>` : ''}
      ${all.length ? `<div class="chips flat" data-key="ch-f" style="margin-bottom:6px">${chips.map(([k, n]) => `<button class="chip${filt === k ? ' on' : ''}" data-act="ch-f" data-v="${k}" aria-pressed="${filt === k}">${n}</button>`).join('')}</div>` : ''}
      ${out.join('') || card(`<p class="hint" style="margin:0">${all.length ? 'Nothing here under this filter.' : 'No changes yet. Every change from now on shows up here: what it was, when, and what it changed, with Undo.'}</p>`, 'un-0')}
      ${list.length > lim ? `<button class="btn block" data-act="ch-more" data-key="ch-more" style="margin-top:10px">Show ${Math.min(100, list.length - lim)} more</button>` : ''}
      ${note(`${L.length ? `${L.length.toLocaleString('en-IN')} ${L.length === 1 ? 'change' : 'changes'} kept on this phone` : 'Kept on this phone'}, up to the last 1,500. Undo puts back only what that change did, and leaves alone anything that has changed since. Changes that came from your other device are undone on that device.`)}
      ${all.length ? `<button class="btn block danger" data-act="ch-clear" data-key="ch-clear" style="margin-top:6px">${armed ? 'Tap again to clear the history' : 'Clear history'}</button>` : ''}`;
  },
};

/* ---------- one change ---------- */
function sheet() {
  const e = changeLog().find(x => x.id === openId); if (!e) return '<div class="empty">This change is gone.</div>';
  const [ic, by] = SRC[e.src] || SRC.auto, ls = lines(e), u = e.undone ? changeLog().find(x => x.of === e.id && !x.undone) : null;
  return `<div class="shead"><h3>${ic} ${h(e.label)}</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
    <p class="lead">${dayL(dayOf(e.at))} · ${clock(e.at)} · ${by}${e.undone ? ` · undone ${when(e.undone)}` : ''}</p>
    <div class="card flush lst" data-key="chl">${ls.map((l, i) => `<div class="row lrow" data-key="chl-${i}"><span class="grow"><div class="t" style="font-weight:500">${h(l)}</div></span></div>`).join('')}${e.more ? `<div class="row lrow"><span class="grow muted">…and ${e.more} more</span></div>` : ''}</div>
    ${syncRestorable(e) ? `<p class="hint">This came from your other device. If it replaced your caps, foods, Floor or goals with old ones, put back what this phone had before it: only settings and lists, and only what hasn't changed since.</p><button class="btn primary block" data-act="ch-restore" data-v="${e.id}" data-key="ch-rs" style="margin-top:8px">↶ Put back this phone's settings and lists</button>`
      : e.big ? `<p class="hint">${e.src === 'sync' ? (e.restored ? 'Its settings and lists were put back.' : 'This came from your other device. Undo it there.') : 'Too big a change to undo from here.'}</p>`
      : e.undone ? (u ? `<button class="btn block" data-act="ch-undo" data-v="${u.id}" data-key="ch-redo" style="margin-top:12px">↷ Put it back</button>` : '')
      : `<button class="btn primary block" data-act="ch-undo" data-v="${e.id}" data-key="ch-un" style="margin-top:12px">↶ Undo this change</button>`}`;
}
ACT['undo-open'] = () => { filt = 'all'; lim = 80; armed = false; push('undo'); };
ACT['undo-last'] = () => import('../main.js').then(m => m.undoNow());
ACT['ch-f'] = el => { filt = el.dataset.v; lim = 80; haptic(); app.render(); };
ACT['ch-more'] = () => { lim += 100; app.render(); };
ACT['ch-open'] = el => { openId = el.dataset.v; armed = false; openSheet(sheet, { cls: 'tall' }); };
ACT['ch-restore'] = el => {
  const e = changeLog().find(x => x.id === el.dataset.v), r = restoreSync(e); haptic(1, 'undo');
  app.render(); refreshSheet();
  toast(!r ? 'Nothing to put back.' : r.n ? `Put back ${r.n} ${r.n === 1 ? 'thing' : 'things'}${r.skip ? ` · ${r.skip} changed since, left alone` : ''}. It syncs to your other devices.` : 'Everything here has changed since: nothing put back.');
};
ACT['ch-undo'] = el => {
  const e = changeLog().find(x => x.id === el.dataset.v), r = undoEntry(e); haptic(1, 'undo');
  if (!r) return toast('That one can\'t be undone.');
  const redo = e.src === 'undo';
  if (redo) { const o = changeLog().find(x => x.id === e.of); if (o) openId = o.id; }
  app.render(); refreshSheet();
  const what = redo ? e.label.replace(/^Undid: /, '') : e.label;
  toast(!r.n ? 'Everything it changed has changed again since: nothing undone.' : r.skip ? `${redo ? 'Put back' : 'Undone'}, except ${r.skip} ${r.skip === 1 ? 'part' : 'parts'} changed since: ${what}` : `${redo ? 'Put back' : 'Undone'}: ${what}`);
};
ACT['ch-clear'] = () => { if (!armed) { armed = true; app.render(); return; } armed = false; clearLog(); closeSheet(); app.render(); toast('Change history cleared'); };
