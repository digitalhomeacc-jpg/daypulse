// Every day has a page: what you slept, did, ate, logged and wrote, all on one screen, and each line
// opens the screen that explains it. Plus a calendar of every day, a page per week, a page per hour of
// the day (when slips land) and a page per trigger. Swipe the top of a day sideways for the next one.
import { S, h, today, addDays, fmtDay, parseD, DOW, MON, dur, hm, clock, rupee, plural, peekDay, active, chk, floorDone, floorWhy, floorOn, builtOn, floorPct, repsPct, dayPct, dayXp, modeOf, tracked, eventsOn, sumOn, countOn, habit, showName, vault, water, meals, protein, kcal, screenMins, screenSessions, spentOn, costOf, paidOf, withOf, qty, dayOf } from '../core.js';
import { ring, ICON, CHECK } from '../ui.js';
import { SCREENS, replace } from '../nav.js';
import { go, row, group, card, sec, stats, note, related, bars, hours, avg, pct } from './kit.js';
import { paint } from '../ledger.js';
import { pgDay, sleepHours, hrvRhr, pgLinked, dutyAttend, dutyPlanned, pgCache, internBalance } from '../pg27.js';
import { tlCard, runsBlock } from './map.js';
import { trig, slipEvents, studyWeek, mondayOf } from '../coach.js';
import { night } from './health.js';
import { planGroup } from './plan.js';
import { tookOf, stepsSrc } from '../tasks.js';
import { people } from './life.js';
import { MOODS, COACH, edgeFor } from './today.js';

const FULLMON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayName = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDay(d);
const short = d => { const x = parseD(d); return `${x.getDate()} ${MON[x.getMonth()]}`; };
const hrs = m => m >= 600 ? `${Math.round(m / 60)}h` : dur(m); // fits a stat box
const goalDay = () => Math.max(1, +S.settings.studyWeek || 14) * 60 / 7;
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
    return `<div class="frow" data-key="df-${f.id}"><button class="row${done ? ' on done' : ''}" data-act="floor" data-d="${d}" data-id="${h(f.id)}"><span class="chk">${CHECK}</span><span class="em">${h(f.icon || '•')}</span>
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
// Everything else about a day, under Flow's timeline (Flow and the day's page are one page now):
// how it scored, the 24 hours, the Floor, habits, work, body, screens, mind, and hour by hour.
export function dayMore(d) {
  if (d > today()) return '';
  return `${sec(d === today() ? 'The day so far' : 'The day', 'dmore')}${hero(d)}${grid(d)}
      <button class="btn block rc-day" data-act="rc-open" data-d="${d}" data-key="rc-day">✍️ Fill in what didn't get logged</button>
      ${sec('24 hours', 'd24')}${tlCard(d).replace('style="margin-top:12px"', '')}
      ${floorRows(d)}${habitRows(d)}${workRows(d)}${bodyRows(d)}${screenRows(d)}${mindRows(d)}
      ${sec('Hour by hour', 'dhh')}${runsBlock(d)}
      ${related([['plan', null, '⏱', 'How long things really take'], ['week', { w: mondayOf(d) }, '📅', mondayOf(d) === mondayOf(today()) ? 'This week' : `Week of ${short(mondayOf(d))}`], ['calendar', { m: d.slice(0, 7) }, '🗓️', 'All your days']])}`;
}
SCREENS.day = {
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
  const n = addDays(d, dx < 0 ? 1 : -1); if (n <= today()) replace('flow', { d: n });
}, { passive: true });

/* ---------- every day: a calendar ---------- */
const monthOf = m => { const [y, mo] = m.split('-').map(Number); return { y, mo, first: `${m}-01`, n: new Date(y, mo, 0).getDate() }; };
const shiftM = (m, k) => { const { y, mo } = monthOf(m), x = new Date(y, mo - 1 + k, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
SCREENS.calendar = {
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
SCREENS.week = {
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
SCREENS.hour = {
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
SCREENS.trigger = {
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
      ${related([['triggers', null, '🎯', 'All triggers'], ['exp', null, '🧪', 'Test this plan for 7 days']])}`;
  },
};
