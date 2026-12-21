// Every aspect of a habit on its own screen: one day of it, when it happens, what sets it off, what
// goes with it, what it costs you, gaps and chains, progress, and the plan to bring it down. Taps
// stay inside the habit: a day opens that habit's day, never the whole day. Also one Floor item on
// one day, and "what moves it" for anything (habits, the Floor, study, sleep, the day score).
import { S, P, h, today, addDays, fmtDay, dur, clock, rupee, plural, hm, habit, showName, countOn, dayOf, minOfDay, vault, active, withOf, shareTxt, paidOf, spentOn, capStreak, touch, uid, floorDone, day, stampDay, peekDay, sumOn, eventsOn, parseD, DOW, dayStart, tracked, qty, moment, startMoment, addEvent, removeEvent } from '../core.js';
import { ICON, haptic, toast, openSheet, closeSheet, refreshSheet, toast as toast0, bar, askConfirm, askInput } from '../ui.js';
import { ACT, commit, INPUT, CHANGE } from '../act.js';
import { SECTIONS, push, replace } from '../nav.js';
import { days, avg, pct, go, row, group, related, note, stats, bars, line, hours, card, sec, versus } from './kit.js';
import { dayName } from './day.js';
import { riskWindow, winLabel, windowTrigger, triggerCounts, trig, untagged, baselineOf, studyCost, mondayOf, startExp, expStatus, windows, minsToWindow, insHooks } from '../coach.js';
import { openShield } from './flows.js';
import { shareCard } from './control.js';
import { fx, score, scoreTone, metricOf, drivers, driverLine, strength, factorOf, factorTone, splitBy, showVal, habitEvents, gaps, chains, doing, doingAt, firstLast, weekly, weekdayAvg, urgeStats, effects, taperPlan, planCap, planWeek, planDue, questions, fmtH, fmtA, visible, median, pctOf, f1, SG } from '../analysis.js';
import { qaBlock } from './insights.js';
import { bedMin } from './today.js';
import { wakeAt, usualWake } from '../tasks.js';
import { confetti } from '../motion.js';
import { guessedTags } from '../guess.js';
import { openLog } from './dossier.js';
const WD = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
export const lockedCard = id => card(`<p class="hint" style="margin:0">Locked. Unlock to see the details.</p><button class="btn" style="margin-top:10px" data-act="hb-unlock" data-id="${h(id)}">${ICON.lock} Unlock</button>`, 'lk');
const gate = hb => !hb ? '<div class="empty">This habit is gone.</div>' : hb.vault && !vault.open ? lockedCard(hb.id) : null;
// A duration that fits a stat tile: whole hours from 10 h up.
const short = m => m >= 600 ? `${Math.round(m / 60)}h` : dur(m);
const say = t => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, `say-${t.length}`);
const up = (v, good) => v == null || Math.abs(v) < 1e-9 ? '' : (v > 0) === (good > 0) ? 'good-t' : 'bad-t';

/* ---------- the habit's own tabs: swap between aspects without stacking screens ---------- */
const ASPECTS = [['hday', 'Day'], ['hwhen', 'When'], ['htrig', 'Why'], ['ctx', 'Context'], ['heff', 'Costs'], ['hgaps', 'Gaps'], ['hprog', 'Progress'], ['hcal', 'Calendar'], ['hreduce', 'Reduce']];
const pOf = (s, id) => s === 'hday' ? { id, d: today() } : s === 'ctx' ? { m: `h:${id}` } : { id };
export const aspectNav = (id, cur) => `<div class="tabsx" role="tablist" data-key="anav">${ASPECTS.map(([s, l]) => `<button class="chip${s === cur ? ' on' : ''}" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify(pOf(s, id)))}" aria-pressed="${s === cur}">${l}</button>`).join('')}</div>`;

// A day row that stays in context: a habit's day, a Floor item's day, or the day vs your usual.
export const dayLink = (M, d) => M?.hb ? ['hday', { id: M.hb.id, d }] : M?.fl ? ['fday', { id: M.fl.id, d }] : ['sa-day', { d }];
// Back and forward a day, in place.
function dayNav(s, p, d, key) {
  const prev = addDays(d, -1), next = addDays(d, 1), t = today();
  const b = (x, lab, on) => on ? `<button class="btn sm" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify({ ...p, d: x }))}">${lab}</button>` : `<button class="btn sm" disabled>${lab}</button>`;
  return `<div class="btns" data-key="${key}">${b(prev, `‹ ${dayName(prev)}`, prev >= S.settings.start)}${next <= t ? b(next, `${next === t ? 'Today' : dayName(next)} ›`, true) : ''}</div>`;
}
// What the day was like: the context a habit (or a Floor item) happened in.
export function dayContext(d, key = 'dctx') {
  const x = fx(d), sc = score(d), a = x.att, rows = [];
  const kv = (l, v, cls = '') => `<span class="muted">${l}</span><span class="num ${cls}">${v}</span>`;
  if (x.sleep != null) rows.push(kv('😴 Sleep, the night before', dur(x.sleep * 60), x.sleep < SG() - 1 ? 'bad-t' : ''));
  if (x.wake != null) rows.push(kv('☀️ Got up', `${hm(x.wake)}${x.late != null && x.late >= 30 ? ` · ${dur(x.late)} late` : ''}`, x.late >= 45 ? 'warn-t' : ''));
  if (a || x.planned) rows.push(kv('🩺 Duty', a === 'in' ? `On duty${x.duty ? ` ${dur(x.duty)}` : ''}` : a === 'leave' ? 'On leave' : a ? 'Missed' : 'Planned', a && a !== 'in' && a !== 'leave' ? 'bad-t' : a === 'in' ? 'good-t' : ''));
  rows.push(kv('📚 Study', dur(x.study)));
  rows.push(kv('🏋️ Gym', x.sets ? plural(x.sets, 'set') : x.gymMin ? dur(x.gymMin) : '–'));
  if (x.gang) rows.push(kv('🫂 With the gang', dur(x.gang)));
  if (x.screen) rows.push(kv('📱 Screens', dur(x.screen)));
  if (x.meals) rows.push(kv('🍗 Protein', `${x.protein} g`));
  if (x.mood != null) rows.push(kv('🔋 Battery', `${x.mood}/5`));
  if (sc) rows.push(kv(`⭐ Day score${sc.live ? ' so far' : ''}`, String(sc.v), scoreTone(sc.v)));
  return `${sec('That day', `${key}h`)}${card(`<div class="kv small">${rows.join('')}</div><button class="link small" style="margin-top:10px" ${go('sa-day', { d })}>That day against your usual ›</button>`, key)}`;
}
const trigTxt = e => e.tr && trig(e.tr) ? `${h(trig(e.tr).icon)} ${h(trig(e.tr).name.toLowerCase())}${e.tg ? ' (guessed)' : ''}` : '';
const noteOf = (hb, e) => { const nt = P[e.id] || e.n; if (!nt) return ''; return (hb.vault && !vault.open) || S.settings.stealth ? '•••••• (hidden)' : h(nt); };

/* ---------- one habit on one day ---------- */
SECTIONS.hday = {
  title: p => { const hb = habit(p.id); return hb ? `${h(showName(hb))} · ${dayName(p.d || today())}` : 'Habit'; },
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const d = p.d && p.d <= today() ? p.d : today(), cap = +hb.cap || 0, n = countOn(d, hb.id), ev = eventsOn(d, hb.id).sort((a, b) => a.at - b.at), x = fx(d);
    const wd = parseD(d).getDay(), same = days(57, addDays(d, -1)).filter(y => parseD(y).getDay() === wd && y >= S.settings.start && x && fx(y).tr).map(y => countOn(y, hb.id));
    const usual = same.length >= 3 ? avg(same) : null, money = spentOn(d, hb.id), hs = new Array(24).fill(0);
    for (const e of ev) hs[new Date(e.at).getHours()] += +e.v || 1;
    const urges = eventsOn(d, 'urge_resisted').filter(e => e.on === hb.id);
    const G = []; for (let i = 1; i < ev.length; i++) G.push((ev[i].at - ev[i - 1].at) / 6e4);
    const L = days(14, d < today() ? addDays(d, Math.min(7, Math.round((parseD(today()) - parseD(d)) / 864e5))) : d), v = L.map(y => y > today() ? null : countOn(y, hb.id));
    const head = `<div class="hstack"><span class="big num ${n > cap ? 'bad-t' : ''}">${fmtH(hb, n)}<small class="muted" style="font-size:15px"> / ${fmtH(hb, cap)}</small></span><span class="grow"></span><span class="small muted">${fmtDay(d)}</span></div>
      <p class="small" style="margin:8px 0 0;line-height:1.45">${n > cap ? `<b class="bad-t">Over cap by ${fmtH(hb, n - cap)}.</b>` : n ? 'Within cap.' : '<b class="good-t">None at all.</b>'}${usual != null ? ` Your usual ${WD[wd]}: ${fmtA(hb, usual)}.` : ''}${money ? ` ${rupee(money)} that day.` : ''}</p>`;
    const logRows = ev.map((e, i) => {
      const prev = ev[i - 1], gap = prev ? `${dur((e.at - prev.at) / 6e4)} after the last` : x.wake != null && minOfDay(e.at) >= x.wake ? `first, ${dur(minOfDay(e.at) - x.wake)} after getting up` : 'first of the day';
      const dg = doingAt(e), w = withOf(e), nt = noteOf(hb, e);
      const bits = [gap, trigTxt(e), w ? (w === 1 ? '🧍 alone' : `👥 ${shareTxt(w)}`) : '', paidOf(e) ? rupee(paidOf(e)) : '', dg ? `during ${h(dg.icon || '')} ${h(showName(dg))}` : ''].filter(Boolean).join(' · ');
      return `<div class="row lrow" data-key="hd-${e.id}"><div class="grow"><div class="t num">${clock(e.at)}${(+e.v || 1) !== 1 ? ` · ${fmtH(hb, +e.v)}` : ''}</div><div class="s">${bits}</div>${nt ? `<div class="s">${nt}</div>` : ''}</div>${e.tr ? '' : `<button class="btn sm" data-act="dp-tag" data-id="${h(e.id)}">Why?</button>`}<button class="minus" data-act="hb-del" data-id="${h(e.id)}" aria-label="Delete">${ICON.x}</button></div>`;
    });
    const qs = questions(d).filter(q => q.hb === hb.id);
    return `${aspectNav(hb.id, 'hday')}${dayNav('hday', { id: hb.id }, d, 'hd-nav')}
      ${card(head, 'hd-h')}
      ${stats([[ev.length, plural(ev.length, 'log').replace(/^\d+ /, '')], [ev.length ? clock(ev[0].at) : '–', 'first'], [ev.length ? clock(ev[ev.length - 1].at) : '–', 'last'], [G.length ? dur(Math.max(...G)) : '–', 'longest gap']])}
      ${group('The logs', logRows.length ? logRows : ['<div class="empty">Nothing logged this day.</div>'], 'hd-l')}
      ${ev.length ? `${sec('By hour')}${card(hours(hs, { color: hb.color, tip: y => plural(y, 'log') }), 'hd-hr')}` : ''}
      ${urges.length ? card(`<p class="small" style="margin:0">🛡️ <b>${plural(urges.length, 'urge')} beaten</b> for this that day: ${urges.map(e => clock(e.at)).join(', ')}.</p>`, 'hd-u') : ''}
      ${qs.map(q => qaBlock(d, q)).join('')}
      ${dayContext(d, 'hd-c')}
      ${sec('Around it', 'hd14', '14 days')}${card(bars(v, { goal: cap || null, over: true, dayList: L, color: hb.color, hi: L.indexOf(d), tip: y => fmtH(hb, y), open: i => L[i] <= today() ? ['hday', { id: hb.id, d: L[i] }] : null }), 'hd-b')}
      ${related([['day', { d }, '🗺️', `Everything on ${dayName(d)}`, 'The map, tasks and every habit'], ['sa-day', { d }, '⭐', 'That day against your usual'], ['logs', { id: hb.id }, '📜', 'All logs']])}`;
  },
};
ACT['dp-tag'] = el => { const e = S.events.find(x => x.id === el.dataset.id); if (e) askTrigger(e); };

/* ---------- when it happens ---------- */
SECTIONS.hwhen = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · when`,
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const w = riskWindow([hb.id], 30), wt = w.from != null ? windowTrigger(w, [hb.id]) : null, wk = weekdayAvg(hb.id), FL = firstLast(hb.id, 30), L = FL.map(r => r.d);
    const firsts = FL.map(r => r.first), lasts = FL.map(r => r.last), af = FL.map(r => r.after).filter(v => v != null);
    const mf = median(firsts), ml = median(lasts), recent = median(firsts.slice(-7)), before = median(firsts.slice(0, 10)), worst = wk.v.indexOf(Math.max(...wk.v.map(v => v ?? -1)));
    const wkv = [1, 2, 3, 4, 5, 6, 0].map(i => wk.v[i]);
    const shift = recent != null && before != null && Math.abs(recent - before) >= 30 ? `Your first one now comes around <b>${hm(recent)}</b>, ${recent > before ? 'later' : 'earlier'} than the ${hm(before)} of three weeks ago${recent > before ? ': the morning is getting yours back.' : '.'}` : mf != null ? `The first one usually comes around <b>${hm(mf)}</b>, the last around <b>${hm(ml)}</b>.` : '';
    const wake = af.length >= 3 ? median(af) : null, soon = af.filter(v => v <= 30).length;
    return `${aspectNav(hb.id, 'hwhen')}
      ${stats([[w.from != null ? winLabel(w) : '–', 'danger window'], [mf != null ? hm(mf) : '–', 'first, usually'], [ml != null ? hm(ml) : '–', 'last, usually'], [wk.days >= 14 && worst >= 0 && wk.v[worst] ? DOW[worst] : '–', 'hardest day']])}
      ${w.from != null ? say(`<b>${Math.round(w.share * 100)}%</b> of them land between <b>${winLabel(w)}</b>.${wt?.t ? ` Mostly ${h(wt.t.icon)} ${h(wt.t.name.toLowerCase())} then. ${wt.t.plan ? `Your plan: ${h(wt.t.plan)}` : 'Write a plan for it under Why.'}` : ''} NOW brings it up 45 minutes before it opens.`) : w.need ? say(`${plural(w.need, 'more log')} and the danger window shows.`) : ''}
      ${sec('By hour', 'hwh', '30 days')}${card(hours(w.hours, { color: hb.color, tip: v => plural(v, 'log'), open: i => w.hours[i] ? ['hour', { h: i, id: hb.id }] : null }), 'hw-h')}
      ${wk.days >= 7 ? `${sec('By weekday', 'hwd', 'a day, 8 weeks')}${card(bars(wkv, { color: hb.color, hi: wkv.indexOf(Math.max(...wkv.map(v => v ?? -1))), label: i => WD[[1, 2, 3, 4, 5, 6, 0][i]], tip: v => `${fmtA(hb, v)} a day` }) + `<div class="ch-x" style="--n:7">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div>`, 'hw-w')}` : ''}
      ${firsts.filter(v => v != null).length >= 3 ? `${sec('The first one of the day', 'hwf', '30 days')}${card(line(firsts, { color: hb.color, dayList: L, pad: 20, fmt: hm, tip: v => `first at ${hm(v)}`, open: i => firsts[i] != null ? ['hday', { id: hb.id, d: L[i] }] : null }), 'hw-f')}${shift ? say(shift) : ''}` : ''}
      ${wake != null ? card(`<div class="kv small"><span class="muted">After getting up, the first one comes</span><span class="num ${wake <= 30 ? 'bad-t' : ''}">${dur(wake)} later</span><span class="muted">Within 30 minutes of getting up</span><span class="num">${soon} of ${af.length} days</span></div><p class="hint" style="margin:10px 0 0">The sooner after waking the first one comes, the more the body is driving it rather than the moment. Pushing the first one 15 minutes later each week is a taper that works on both.</p>`, 'hw-wk') : ''}
      ${lasts.filter(v => v != null).length >= 3 ? `${sec('The last one of the day', 'hwl', '30 days')}${card(line(lasts, { color: hb.color, dayList: L, pad: 20, fmt: hm, tip: v => `last at ${hm(v)}`, open: i => lasts[i] != null ? ['hday', { id: hb.id, d: L[i] }] : null }), 'hw-l')}` : ''}
      ${related([['danger', null, '⏰', 'Danger hours, all habits'], ['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};

/* ---------- what sets it off ---------- */
SECTIONS.htrig = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · why`,
  action: () => '<button class="link" data-act="c-trig-edit">Plans</button>',
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const tc = triggerCounts([hb.id], 30), max = Math.max(1, ...tc.list.map(x => x.n)), ut = untagged(7).filter(e => e.k === hb.id).length;
    const ev = habitEvents(hb.id, 30), from = Date.now() - 14 * 864e5, now = {}, then = {}, hrs = {};
    for (const e of ev) if (e.tr && trig(e.tr)) { (e.at >= from ? now : then)[e.tr] = ((e.at >= from ? now : then)[e.tr] || 0) + 1; (hrs[e.tr] = hrs[e.tr] || []).push(minOfDay(e.at)); }
    const beat = S.events.filter(e => e.k === 'urge_resisted' && e.on === hb.id && e.at >= Date.now() - 30 * 864e5 && e.tr), by = {};
    for (const e of beat) by[e.tr] = (by[e.tr] || 0) + 1;
    const dg = doing(hb.id, 30);
    return `${aspectNav(hb.id, 'htrig')}
      ${stats([[tc.total ? `${tc.tagged}/${tc.total}` : '–', 'tagged, 30d'], [tc.list[0] ? `${h(tc.list[0].t.icon)}` : '–', tc.list[0] ? h(tc.list[0].t.name) : 'no tags yet'], [beat.length, 'urges beaten, tagged']])}
      ${ut ? `<button class="btn primary block" data-key="ht-tag" data-act="tg-open" style="margin-bottom:12px">Tag ${ut} recent ${ut === 1 ? 'log' : 'logs'}</button>` : ''}
      ${tc.list.length ? group('What sets it off · 30 days', tc.list.map(x => row({ id: 'trigger', p: { t: x.t.id, id: hb.id }, key: `ht-${x.t.id}`, icon: h(x.t.icon), title: h(x.t.name), sub: `${x.t.plan ? `Plan: ${h(x.t.plan)}` : 'No plan yet: tap Plans'}${hrs[x.t.id]?.length >= 2 ? ` · usually ~${hm(median(hrs[x.t.id]))}` : ''}${by[x.t.id] ? ` · ${by[x.t.id]} beaten` : ''}`, value: `${x.n} <small class="muted">${Math.round(x.n / tc.tagged * 100)}%</small>` })), 'ht-l') : card('<p class="hint" style="margin:0">Tag a few logs (the bar after each one, or Why? on a day) and what sets it off shows here.</p>', 'ht-e')}
      ${tc.list.length ? `${sec('Then and now', 'htn', 'last 14 days vs the 14 before')}${card(`<div class="kv small">${tc.list.slice(0, 6).map(x => { const a = then[x.t.id] || 0, b = now[x.t.id] || 0; return `<span class="muted">${h(x.t.icon)} ${h(x.t.name)}</span><span class="num ${b < a ? 'good-t' : b > a ? 'bad-t' : ''}">${a} → ${b}</span>`; }).join('')}</div>`, 'ht-tn')}` : ''}
      ${dg.list.length ? group('What you were doing', [...dg.list.map(x => row({ id: x.c.id === 'inbed' ? null : 'moment', p: { id: x.c.id }, key: `hdg-${x.c.id}`, icon: h(x.c.icon || '•'), title: `During ${h(showName(x.c))}`, value: x.n, chev: x.c.id !== 'inbed' })), dg.none ? row({ key: 'hdg-none', icon: '◌', title: 'Nothing on the map', sub: 'Unmapped time: the gaps in a day are where most of these live', value: dg.none, chev: false }) : ''], 'ht-dg') : ''}
      ${hb.share ? shareCard(hb) : ''}
      ${related([['triggers', null, '🎯', 'All triggers']])}`;
  },
};

/* ---------- what moves it: any metric, split by every context ---------- */
const CTX_T = { score: 'What makes a good day', duty: 'What makes you miss duty', sink: 'What leads to time sinks' };
// A small tag on each factor that is one of your good habits, bad habits or time sinks (9.20).
const SINKF = new Set(['gang', 'pgang', 'sink', 'psink']);
export const toneTag = F => { const t = factorTone(F); return !t ? '' : ` <span class="tone-tag ${t}">${t === 'good' ? 'good habit' : F.mom || SINKF.has(F.id) ? 'time sink' : 'bad habit'}</span>`; };
SECTIONS.ctx = {
  title: p => { const M = metricOf(p.m); return !M ? 'Context' : M.hb ? `${h(showName(M.hb))} · context` : CTX_T[M.id] || `What moves ${h(M.n.toLowerCase())}`; },
  render(p) {
    const M = metricOf(p.m); if (!M) return '<div class="empty">Nothing to compare.</div>';
    if (M.hb) { const g = gate(M.hb); if (g) return g; }
    const D = drivers(M);
    const r = s => { const st = strength(s.eff); return row({ id: 'factor', p: { m: M.id, f: s.F.id }, key: `cx-${s.F.id}`, icon: s.F.i, title: `${h(s.F.n)}${toneTag(s.F)}`, sub: `${s.F.yes}: ${showVal(M, s.a)} · ${s.F.no.toLowerCase()}: ${showVal(M, s.b)}`, value: st === 'none' ? '<small class="muted">no clear gap</small>' : `<b class="${s.eff < 0 ? 'bad-t' : 'good-t'}">${s.diff > 0 ? '▲' : '▼'}</b> <small class="muted">${st}</small>` }); };
    const bad = D.ok.filter(s => strength(s.eff) !== 'none' && s.eff < 0), good = D.ok.filter(s => strength(s.eff) !== 'none' && s.eff > 0), flat = D.ok.filter(s => strength(s.eff) === 'none');
    return `${M.hb ? aspectNav(M.hb.id, 'ctx') : ''}
      ${say(`${M.i} <b>${h(M.n)}</b>: ${D.days ? `${showVal(M, D.avg)} on average over ${plural(D.days, 'finished day')}.` : 'no finished days yet.'} Each line below splits those days in two and compares them.`)}
      ${bad.length ? group(M.good > 0 ? 'What drags it down' : 'What pushes it up', bad.map(r), 'cx-bad') : ''}
      ${good.length ? group(M.good > 0 ? 'What lifts it' : 'What keeps it down', good.map(r), 'cx-good') : ''}
      ${flat.length ? group('No clear difference', flat.map(r), 'cx-flat') : ''}
      ${D.wait.length ? group('Not enough days yet', D.wait.map(s => row({ id: 'factor', p: { m: M.id, f: s.F.id }, key: `cxw-${s.F.id}`, icon: s.F.i, title: `${h(s.F.n)}${toneTag(s.F)}`, sub: driverLine(M, s) })), 'cx-wait') : ''}
      ${note('From your last 60 finished days. Days in between (a 6½-hour night, say) count on neither side, so each comparison stays clean. A gap here is a lead, not proof: test it with a 7-day experiment.')}
      ${related([M.hb ? ['heff', { id: M.hb.id }, '📉', 'What it costs you'] : null, M.id !== 'score' ? ['ctx', { m: 'score' }, '⭐', 'What makes a good day'] : ['sa-best', null, '🏆', 'Best days vs worst days'], ['gb', null, '⚖️', 'Good and bad habits', 'Choose which timers are time sinks']])}`;
  },
};
SECTIONS.factor = {
  title: p => factorOf(p.f)?.n || 'Factor',
  render(p) {
    const M = metricOf(p.m), F = factorOf(p.f); if (!M || !F) return '<div class="empty">Nothing to compare.</div>';
    if (M.hb) { const g = gate(M.hb); if (g) return g; }
    const s = splitBy(M, F), fmt = v => showVal(M, v), st = strength(drivers(M)?.ok.find(x => x.F.id === F.id)?.eff);
    const rel = s.ok && s.b ? Math.round((s.a - s.b) / Math.abs(s.b) * 100) : null, worse = s.ok && (s.a - s.b) * M.good < 0;
    const verdict = !s.ok ? `Needs at least 3 days on each side: ${s.A.length} with, ${s.B.length} without so far.`
      : Math.abs(s.a - s.b) < 1e-9 ? 'No difference at all.'
      : `${F.yes}: <b class="${worse ? 'bad-t' : 'good-t'}">${fmt(s.a)}</b> ${h(M.n.toLowerCase())}, vs <b>${fmt(s.b)}</b> ${F.no.toLowerCase()}${rel != null && !M.rate ? ` (${rel > 0 ? '+' : ''}${rel}%)` : ''}. ${st === 'strong' ? 'A strong difference for your days.' : st === 'some' ? 'Some difference.' : 'Too small to mean much yet.'}`;
    const dr = (pairs, key) => pairs.slice().reverse().slice(0, 30).map(([d, v]) => { const [id, pp] = dayLink(M, d); return row({ id, p: pp, key: `${key}-${d}`, title: dayName(d), value: fmt(v) }); });
    return `${say(verdict)}
      ${s.ok ? card(versus([F.yes, s.a, plural(s.A.length, 'day')], [F.no, s.b, plural(s.B.length, 'day')], fmt), 'fc-v') : ''}
      ${group(F.yes, dr(s.A, 'fa'), 'fc-a')}
      ${group(F.no, dr(s.B, 'fb'), 'fc-b')}
      ${note(F.prev ? 'This one looks at the day before: what you did one evening, against the next day.' : 'Each day counts once, on the side it belongs to.')}
      ${related([['ctx', { m: M.id }, '🧩', 'Every context'], M.hb ? ['hreduce', { id: M.hb.id }, '🛠️', 'Reduce it'] : null])}`;
  },
};

/* ---------- what it costs you ---------- */
SECTIONS.heff = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · costs`,
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const E = effects(hb.id), ok = E.rows.filter(r => r.ok).sort((a, b) => a.eff - b.eff), wait = E.rows.filter(r => !r.ok);
    const m30 = days(30).reduce((a, d) => a + spentOn(d, hb.id), 0), all = S.events.filter(e => e.k === hb.id).reduce((a, e) => a + paidOf(e), 0), sc = studyCost(hb.id);
    const r = x => { const worse = x.eff < 0, st = strength(x.eff); return row({ id: x.go?.[0], p: x.go?.[1], key: `ef-${x.k}`, icon: x.i, title: x.name, sub: `${E.label[0]}: ${x.fmt(x.a)} · ${E.label[1].toLowerCase()}: ${x.fmt(x.b)}`, value: st === 'none' ? '<small class="muted">same</small>' : `<b class="${worse ? 'bad-t' : 'good-t'}">${worse ? 'worse' : 'better'}</b>`, chev: !!x.go }); };
    const worst = ok.find(x => strength(x.eff) !== 'none' && x.eff < 0);
    return `${aspectNav(hb.id, 'heff')}
      ${say(`${E.label[0]} (${E.yes}) against ${E.label[1].toLowerCase()} (${E.no}), last 60 finished days.${worst ? ` The clearest cost: <b>${h(worst.name.toLowerCase())}</b>, ${worst.fmt(worst.a)} vs ${worst.fmt(worst.b)}.` : ''}`)}
      ${ok.length ? group('What follows', ok.map(r), 'ef-l') : ''}
      ${wait.length ? group('Not enough days yet', wait.map(x => row({ key: `efw-${x.k}`, icon: x.i, title: x.name, sub: `${x.A.length} and ${x.B.length} days so far: needs 3 each side`, chev: false })), 'ef-w') : ''}
      ${m30 || all ? `${sec('Money')}${card(`<div class="kv small"><span class="muted">Last 30 days</span><span class="num">${rupee(m30)}</span><span class="muted">At that rate, a year</span><span class="num">${rupee(m30 * 365 / 30)}</span><span class="muted">Since you started</span><span class="num">${rupee(all)}</span></div>${hb.share ? '<p class="hint" style="margin:10px 0 0">Shared ones count your share of the price.</p>' : ''}`, 'ef-m')}` : ''}
      ${sc ? say(`📚 Study: ${dur(sc.a)} ${sc.next ? 'the next day' : 'that day'} after ${sc.mode === 'any' ? 'days with it' : 'over-cap days'}, vs ${dur(sc.b)} otherwise.`) : ''}
      ${note('Only what your own days show. A row stays in "not enough days" until each side has 3.')}
      ${related([['money', null, '₹', 'Money and time'], ['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};

/* ---------- gaps and chains ---------- */
SECTIONS.hgaps = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · gaps`,
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const G = gaps(hb.id), C = chains(hb.id), U = urgeStats(hb.id), bv = G.buckets.map(b => b.n);
    const lg = G.longest;
    return `${aspectNav(hb.id, 'hgaps')}
      ${stats([[G.since ? short(G.since.m) : '–', 'since the last'], [G.med != null ? short(G.med) : '–', 'usual gap'], [lg ? short(lg.m) : '–', 'longest, 30d'], [G.quick, 'within 30 min']])}
      ${G.g.length ? `${sec('Time between them', 'hgg', '30 days')}${card(bars(bv, { color: hb.color, hi: 0, label: i => G.buckets[i].l, tip: v => plural(v, 'time') }) + `<div class="ch-x" style="--n:4">${['<30m', '30m–2h', '2–6h', '6h+'].map(x => `<span>${x}</span>`).join('')}</div>`, 'hg-b')}` : ''}
      ${G.g.length >= 4 ? say(G.quick ? `<b>${G.quick} of ${G.g.length}</b> came within 30 minutes of the one before. The second one is the easiest one to skip: after each log NOW shows when the next 2 hours are up.` : 'None came back-to-back this month: each one stood alone.') : ''}
      ${lg ? card(`<div class="kv small"><span class="muted">Longest stretch without, 30 days</span><span class="num good-t">${dur(lg.m)}</span><span class="muted">From</span><span class="num">${fmtDay(dayOf(lg.a))} ${clock(lg.a)}</span><span class="muted">To</span><span class="num">${lg.b ? `${fmtDay(dayOf(lg.b))} ${clock(lg.b)}` : 'still going'}</span></div>`, 'hg-l') : ''}
      ${C.self || C.list.length ? group('Chains', [
        C.self && C.self.of >= 3 ? row({ key: 'hc-self', icon: '🔁', title: 'Another within 2 hours', sub: `${C.self.again} of ${C.self.of} (${pct(C.self.again / C.self.of)})`, chev: false }) : '',
        ...C.list.map(x => row({ id: 'watch', p: { id: x.hb.id }, key: `hc-${x.hb.id}`, icon: h(x.hb.icon), title: h(showName(x.hb)), sub: `Within an hour after it: ${x.after} of ${x.of} · within an hour before it: ${x.before} of ${x.of}` }))], 'hg-c') : ''}
      ${sec('Urges ridden out', 'hgu', '30 days')}${card(`<div class="kv small"><span class="muted">🛡️ Urges beaten</span><span class="num">${U.u}${U.gum ? ` · ${U.gum} with gum` : ''}</span><span class="muted">Times it won</span><span class="num">${U.s}</span><span class="muted">You won</span><span class="num ${U.r >= 0.5 ? 'good-t' : ''}">${U.r == null ? '–' : pct(U.r)}</span></div>${bars(U.wk.map(x => x.r == null ? null : Math.round(x.r * 100)), { color: 'var(--accent)', max: 100, label: i => ['3 weeks ago', '2 weeks ago', 'Last week', 'This week'][i], tip: v => `${v}% of urges beaten` })}<div class="ch-x" style="--n:4"><span>−3w</span><span>−2w</span><span>−1w</span><span>now</span></div>
        <button class="btn block" style="margin-top:10px" data-act="dp-shield" data-id="${h(hb.id)}">🛡️ Beat one now · 90 s</button>`, 'hg-u')}
      ${related([['hwhen', { id: hb.id }, '🕐', 'When it happens'], ['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};
ACT['dp-shield'] = el => openShield(el.dataset.id);

/* ---------- progress ---------- */
SECTIONS.hprog = {
  title: p => `${h(showName(habit(p.id)) || 'Habit')} · progress`,
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const W = weekly(hb.id), per = W.map(w => w.per == null ? null : Math.round(w.per * 10) / 10), cap = +hb.cap || 0, base = baselineOf(hb);
    const done = W.filter(w => w.per != null), cur = done[done.length - 1], best = done.slice(0, -1).filter(w => w.days >= 4).sort((a, b) => a.per - b.per)[0];
    const two = days(15).slice(0, -1).filter(d => fx(d).tr).map(d => countOn(d, hb.id)), prev = days(29).slice(0, 14).filter(d => fx(d).tr).map(d => countOn(d, hb.id));
    const a = avg(two), b = avg(prev), ch = a != null && b ? Math.round((a - b) / b * 100) : null, zero = days(31).slice(0, -1).filter(d => fx(d).tr && countOn(d, hb.id) === 0).length;
    const vb = base && a != null ? Math.round((a - base) / base * 100) : null, pc = planCap(hb);
    const verdict = ch == null ? 'Two weeks of days and the trend shows here.' : ch <= -10 ? `<b class="good-t">Down ${-ch}%</b> on the two weeks before: ${fmtA(hb, a)} a day, from ${fmtA(hb, b)}.` : ch >= 10 ? `<b class="bad-t">Up ${ch}%</b> on the two weeks before: ${fmtA(hb, a)} a day, from ${fmtA(hb, b)}. The plan under Reduce is built from your own data.` : `Flat: ${fmtA(hb, a)} a day, about the same as the two weeks before.`;
    return `${aspectNav(hb.id, 'hprog')}
      ${stats([[cur ? fmtA(hb, cur.per) : '–', 'a day, this week'], [base != null ? fmtA(hb, base) : '–', 'a day, week 1'], [vb == null ? '–' : `${vb > 0 ? '+' : vb < 0 ? '−' : ''}${Math.abs(vb)}%`, 'vs week 1', vb < 0 ? 'good-t' : vb > 0 ? 'bad-t' : ''], [capStreak(hb), 'days under cap']])}
      ${say(verdict)}
      ${sec('12 weeks', 'hp12', 'a day on average')}${card(bars(per, { goal: cap || null, over: true, color: hb.color, label: i => `Week of ${fmtDay(W[i].mon)}`, tip: v => `${fmtA(hb, v)} a day` }), 'hp-b')}
      ${card(`<div class="kv small"><span class="muted">Days at zero, 30 days</span><span class="num">${zero}</span><span class="muted">Best week</span><span class="num">${best ? `${fmtA(hb, best.per)} a day · ${fmtDay(best.mon)}` : '–'}</span>${pc != null ? `<span class="muted">Taper, this week</span><span class="num">cap ${fmtH(hb, pc)} · week ${planWeek(hb) + 1} of ${hb.plan.caps.length}</span>` : ''}</div>`, 'hp-k')}
      ${related([['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};

/* ---------- reduce it: the plan, built from your own data ---------- */
// Ranked moves, each with the number behind it and the screen that shows it.
export function moves(hb) {
  const out = [], w = riskWindow([hb.id], 30), tc = triggerCounts([hb.id], 30), top = tc.list[0], C = chains(hb.id), D = drivers(`h:${hb.id}`), U = urgeStats(hb.id);
  if (w.from != null) { const wt = windowTrigger(w, [hb.id]); out.push({ i: '⏰', t: `Own ${winLabel(w)}`, s: `${Math.round(w.share * 100)}% of them land then. Plan the 45 minutes before it opens${wt?.t?.plan ? `: ${h(wt.t.plan)}` : ': gym, a walk, a call, or study somewhere else'}.`, go: ['hwhen', { id: hb.id }] }); }
  if (top) out.push({ i: top.t.icon, t: `Answer ${h(top.t.name.toLowerCase())}`, s: `Behind ${Math.round(top.n / tc.tagged * 100)}% of the tagged ones. ${top.t.plan ? `Your if-then: ${h(top.t.plan)}` : 'No plan for it yet: write the one thing you will do instead.'}`, go: ['trigger', { t: top.t.id, id: hb.id }] });
  const bad = D?.ok.find(s => strength(s.eff) !== 'none' && s.eff < 0);
  if (bad) out.push({ i: bad.F.i, t: `Watch ${h(bad.F.n.toLowerCase())}`, s: `${bad.F.yes}: ${showVal(D.M, bad.a)} a day, vs ${showVal(D.M, bad.b)} ${bad.F.no.toLowerCase()}. Fix that and this moves with it.`, go: ['factor', { m: `h:${hb.id}`, f: bad.F.id }] });
  if (C.self && C.self.of >= 6 && C.self.again / C.self.of >= 0.3) out.push({ i: '🔁', t: 'Break the second one', s: `${pct(C.self.again / C.self.of)} are followed by another within 2 hours. After each one, the next 2 hours are the win.`, go: ['hgaps', { id: hb.id }] });
  const lead = C.list.find(x => x.before / x.of >= 0.4 && x.of >= 5);
  if (lead) out.push({ i: lead.hb.icon, t: `Uncouple it from ${h(showName(lead.hb))}`, s: `${lead.before} of ${lead.of} came within an hour after ${h(showName(lead.hb))}. One sets up the other.`, go: ['hgaps', { id: hb.id }] });
  const af = firstLast(hb.id, 30).map(r => r.after).filter(v => v != null);
  if (af.length >= 5 && median(af) <= 45) out.push({ i: '☀️', t: 'Push back the first one', s: `It usually comes ${dur(median(af))} after you get up. Make the first 15 minutes later each week${hb.id === 'cigs' ? '; gum first thing counts as a win' : ''}.`, go: ['hwhen', { id: hb.id }] });
  if (hb.share) { const ev = habitEvents(hb.id, 30), al = ev.filter(e => withOf(e) === 1).length, sh = ev.filter(e => withOf(e) > 1).length; if (al + sh >= 4 && al / (al + sh) >= 0.4) out.push({ i: '🧍', t: 'Company only', s: `${pct(al / (al + sh))} were alone. Alone is the kind that grows on its own: make it a rule that it only happens with people.`, go: ['htrig', { id: hb.id }] }); }
  if (U.u + U.s >= 5) out.push({ i: '🛡️', t: U.r >= 0.5 ? 'Keep riding out urges' : 'Ride out more urges', s: `You beat ${U.u} and it won ${U.s} times this month (${pct(U.r)}). Every urge ridden out weakens the next one: open the 90-second Shield the moment it hits.`, go: ['hgaps', { id: hb.id }] });
  const m30 = days(30).reduce((a, d) => a + spentOn(d, hb.id), 0);
  if (m30 >= 200) out.push({ i: '₹', t: `${rupee(m30 * 365 / 30)} a year`, s: `${rupee(m30)} in 30 days. Buy one at a time instead of in bulk: every extra trip is a moment to decide.`, go: ['heff', { id: hb.id }] });
  return out;
}
SECTIONS.hreduce = {
  title: p => `Reduce ${h(showName(habit(p.id)) || 'it')}`,
  render(p) {
    const hb = habit(p.id), g = gate(hb); if (g) return g;
    const T = taperPlan(hb), due = planDue(hb), wk = planWeek(hb), x = expStatus(), mv = moves(hb), rules = hb.rules || [];
    const goal = +(hb.goal ?? 0) || 0, cap = +hb.cap || 0, caps = hb.plan?.caps || T.caps;
    const D = days(8).slice(0, -1).filter(d => fx(d).tr), a7 = avg(D.map(d => countOn(d, hb.id)));
    const plan = hb.plan ? `${card(`<div class="kv small"><span class="muted">Week ${Math.min(wk, caps.length - 1) + 1} of ${caps.length}</span><span class="num">cap ${fmtH(hb, planCap(hb))}</span><span class="muted">Last 7 days</span><span class="num ${a7 > planCap(hb) ? 'bad-t' : 'good-t'}">${a7 == null ? '–' : `${fmtA(hb, a7)} a day`}</span><span class="muted">Goal</span><span class="num">${fmtH(hb, goal)}${goal === 0 ? ' (none at all)' : ''}</span></div>
        ${bars(caps, { color: hb.color, hi: Math.min(wk, caps.length - 1), label: i => `Week ${i + 1}`, tip: v => `cap ${fmtH(hb, v)}` })}
        <div class="btns" style="margin-top:10px"><button class="btn sm" data-act="dp-goal" data-id="${h(hb.id)}">Goal: ${fmtH(hb, goal)}</button><button class="btn sm" data-act="dp-plan-stop" data-id="${h(hb.id)}">Stop the taper</button></div>`, 'rd-p')}`
      : card(`<p class="small" style="margin:0 0 10px;line-height:1.45">A taper from where you really are (${a7 == null ? `cap ${fmtH(hb, cap)}` : `${fmtA(hb, a7)} a day`}) to ${goal ? fmtH(hb, goal) : 'none at all'}, about 15% less each week: <b>${T.caps.map(c => fmtH(hb, c)).join(' → ')}</b>, ${plural(T.weeks, 'week')}.${T.caps[0] > cap ? ` Week 1 sets the cap to ${fmtH(hb, T.caps[0])}: a cap you can hold beats one you break every day, and it only comes down from there.` : ''}</p>
        ${bars(T.caps, { color: hb.color, hi: 0, label: i => `Week ${i + 1}`, tip: v => `cap ${fmtH(hb, v)}` })}
        <div class="btns" style="margin-top:10px"><button class="btn primary" data-act="dp-plan" data-id="${h(hb.id)}">Start this taper</button><button class="btn" data-act="dp-goal" data-id="${h(hb.id)}">Goal: ${fmtH(hb, goal)}</button></div>`, 'rd-n');
    return `${aspectNav(hb.id, 'hreduce')}
      ${due ? `<button class="btn primary block" data-key="rd-due" data-act="dp-plan-step" data-id="${h(hb.id)}" style="margin-bottom:12px">Week ${due.week}: lower the cap to ${fmtH(hb, due.cap)}</button>` : ''}
      ${sec('The taper', 'rdt')}${plan}
      ${mv.length ? group('What your data says to do', mv.map((m, i) => row({ id: m.go[0], p: m.go[1], key: `mv-${i}`, icon: h(m.i), title: m.t, sub: m.s })), 'rd-m') : card('<p class="hint" style="margin:0">Log and tag for a week and the moves that fit you show up here, each with the numbers behind it.</p>', 'rd-me')}
      ${sec('Your rules', 'rdr', 'if-then, for this habit')}${card(`${rules.length ? `<div class="rules">${rules.map(r => `<div class="hstack" data-key="rl-${h(r.id)}" style="padding:6px 0"><span class="grow small">${h(r.t)}</span><button class="minus sm" data-act="dp-rule-del" data-id="${h(hb.id)}" data-r="${h(r.id)}" aria-label="Remove">${ICON.x}</button></div>`).join('')}</div>` : '<p class="hint" style="margin:0 0 6px">One line each: "When I finish dinner, I walk for 10 minutes first."</p>'}<button class="btn sm" style="margin-top:8px" data-act="dp-rule" data-id="${h(hb.id)}">+ Add a rule</button>`, 'rd-r')}
      ${!x && (triggerCounts([hb.id], 30).list[0]) ? `<button class="btn block" data-key="rd-x" data-act="dp-exp" data-id="${h(hb.id)}" data-t="${h(triggerCounts([hb.id], 30).list[0].t.id)}">🧪 Test the plan for ${h(triggerCounts([hb.id], 30).list[0].t.name.toLowerCase())} for 7 days</button>` : ''}
      ${note('Three changes, not thirty: a cap that comes down each week, a plan for the hour it hits, and a rule for what sets it off.')}
      ${related([['hprog', { id: hb.id }, '📈', 'Progress'], ['htrig', { id: hb.id }, '🎯', 'What sets it off']])}`;
  },
};
ACT['dp-plan'] = el => { const hb = habit(el.dataset.id); if (!hb) return; const T = taperPlan(hb); hb.plan = { mon: mondayOf(today()), caps: T.caps }; hb.cap = T.caps[0]; touch('lists'); haptic(2); commit(); toast(`Taper on. Cap ${fmtH(hb, hb.cap)} this week.`); };
ACT['dp-plan-step'] = el => { const hb = habit(el.dataset.id), d = hb && planDue(hb); if (!d) return; hb.cap = d.cap; touch('lists'); haptic(2); commit(); toast(`Week ${d.week}: cap ${fmtH(hb, d.cap)}. One step down.`); };
ACT['dp-plan-stop'] = async el => { const hb = habit(el.dataset.id); if (!hb || !(await askConfirm({ title: 'Stop the taper? The cap stays where it is.', confirmLabel: 'Stop', danger: true }))) return; delete hb.plan; touch('lists'); commit(); };
ACT['dp-goal'] = async el => {
  const hb = habit(el.dataset.id); if (!hb) return;
  const v = (await askInput({ title: `Where should it end up? ${hb.unit === 'min' ? 'Minutes a day' : 'A day'} (0 = none at all)`, value: String(+(hb.goal ?? 0) || 0) })); if (v == null) return;
  const n = Math.max(0, Math.round(+v || 0)); hb.goal = n;
  if (hb.plan) { const T = taperPlan({ ...hb, plan: null, cap: planCap(hb) ?? hb.cap }); hb.plan = { mon: hb.plan.mon, caps: [...hb.plan.caps.slice(0, Math.max(0, planWeek(hb))), ...T.caps] }; }
  touch('lists'); commit();
};
ACT['dp-rule'] = async el => { const hb = habit(el.dataset.id); if (!hb) return; const t = ((await askInput({ title: 'When ___, I will ___' })) || '').trim(); if (!t) return; hb.rules = [...(hb.rules || []), { id: uid(), t: t.slice(0, 160) }]; touch('lists'); haptic(); commit(); };
ACT['dp-rule-del'] = el => { const hb = habit(el.dataset.id); if (!hb) return; hb.rules = (hb.rules || []).filter(r => r.id !== el.dataset.r); touch('lists'); commit(); };
ACT['dp-exp'] = el => { if (expStatus()) return toast('An experiment is already running.'); startExp(el.dataset.id, el.dataset.t); haptic(2); commit(); toast('7-day experiment started. Insights tracks it.'); };

/* ---------- one Floor item on one day ---------- */
const item = id => active('floor').find(f => f.id === id);
SECTIONS.fday = {
  title: p => { const f = item(p.id); return f ? `${h(f.name)} · ${dayName(p.d || today())}` : 'Habit'; },
  render(p) {
    const f = item(p.id); if (!f) return '<div class="empty">Not on the Floor any more.</div>';
    const d = p.d && p.d <= today() ? p.d : today(), done = floorDone(d, f), r = peekDay(d), took = +r?.tm?.[`f:${f.id}`] || 0, subs = f.sub ? active(f.sub) : [];
    const L = days(14, d < today() ? addDays(d, Math.min(7, Math.round((parseD(today()) - parseD(d)) / 864e5))) : d), v = L.map(y => y > today() ? null : floorDone(y, f) ? 1 : 0);
    const qs = questions(d).filter(q => q.id === 'floor');
    return `${dayNav('fday', { id: f.id }, d, 'fd-nav')}
      ${card(`<div class="hstack"><span class="em" style="font-size:26px">${h(f.icon || '•')}</span><span class="grow"><b class="${done ? 'good-t' : d < today() ? 'bad-t' : ''}">${done ? 'Done' : d < today() ? 'Missed' : 'Not yet'}</b><small class="muted" style="display:block">${fmtDay(d)}${took ? ` · took ${dur(took)}` : ''}</small></span><button class="btn sm" data-act="fd-tick" data-id="${h(f.id)}" data-d="${d}">${done ? 'Undo' : 'Mark done'}</button></div>`, 'fd-h')}
      ${subs.length ? `${sec('Steps')}<div class="chips flat" data-key="fd-s">${subs.map(s => `<button class="chip${peekDay(d)?.c?.[`${f.sub}:${s.id}`] ? ' on' : ''}" data-act="sub" data-l="${f.sub}" data-id="${s.id}" data-d="${d}">${h(s.name)}</button>`).join('')}</div>` : ''}
      ${qs.map(q => qaBlock(d, q)).join('')}
      ${dayContext(d, 'fd-c')}
      ${sec('Around it', 'fd14', '14 days')}${card(bars(v, { color: 'var(--accent)', max: 1, dayList: L, hi: L.indexOf(d), tip: y => y ? 'done' : 'missed', open: i => L[i] <= today() ? ['fday', { id: f.id, d: L[i] }] : null }), 'fd-b')}
      ${related([['fitem', { id: f.id }, h(f.icon || '•'), h(f.name)], ['ctx', { m: `f:${f.id}` }, '🧩', 'What makes you do it, or skip it'], ['day', { d }, '🗺️', `Everything on ${dayName(d)}`]])}`;
  },
};
ACT['fd-tick'] = el => {
  const f = item(el.dataset.id), d = el.dataset.d; if (!f || !d || d > today()) return;
  const r = day(d), k = `f:${f.id}`, on = !r.c[k];
  if (on) r.c[k] = 1; else delete r.c[k];
  if (f.sub) for (const s of active(f.sub)) { if (on) r.c[`${f.sub}:${s.id}`] = 1; else delete r.c[`${f.sub}:${s.id}`]; }
  stampDay(d); haptic(); commit();
};

/* ---------- the hub's "look deeper" rows, with a one-line answer each ---------- */
export function deepRows() { return []; }
function _unusedDeepRows(hb) {
  const id = hb.id, d = today(), ev = eventsOn(d, id).sort((a, b) => a.at - b.at), w = riskWindow([id], 30), tc = triggerCounts([id], 30), D = drivers(`h:${id}`);
  const top = D?.ok.find(s => strength(s.eff) !== 'none'), G = gaps(id), W = weekly(id, 3), due = planDue(hb), E = effects(id), cost = E?.rows.filter(r => r.ok && strength(r.eff) !== 'none' && r.eff < 0).sort((a, b) => a.eff - b.eff)[0];
  const fm = median(firstLast(id, 14).map(r => r.first)), cur = W[2]?.per, prev = W[1]?.per, ch = cur != null && prev ? Math.round((cur - prev) / prev * 100) : null;
  return [
    row({ id: 'hreduce', p: { id }, key: 'dp-red', icon: '🛠️', title: 'Reduce it', sub: due ? `Week ${due.week}: time to lower the cap to ${fmtH(hb, due.cap)}` : hb.plan ? `Taper on · cap ${fmtH(hb, planCap(hb))} this week` : `The plan from your data · ${plural(moves(hb).length, 'move')}`, value: due ? '<b class="warn-t">●</b>' : '' }),
    row({ id: 'hday', p: { id, d }, key: 'dp-day', icon: '📅', title: 'Today, in detail', sub: ev.length ? `${plural(ev.length, 'log')} · last ${clock(ev[ev.length - 1].at)}` : 'Nothing yet today' }),
    row({ id: 'hwhen', p: { id }, key: 'dp-when', icon: '🕐', title: 'When it happens', sub: w.from != null ? `Mostly ${winLabel(w)}${fm != null ? ` · first ~${hm(fm)}` : ''}` : fm != null ? `First one ~${hm(fm)}` : 'By hour, weekday, first of the day' }),
    row({ id: 'htrig', p: { id }, key: 'dp-why', icon: '🎯', title: 'What sets it off', sub: tc.list[0] ? `${h(tc.list[0].t.icon)} ${h(tc.list[0].t.name)} · ${tc.list[0].n} of ${tc.tagged} tagged` : 'Tag a few logs to see' }),
    row({ id: 'ctx', p: { m: `h:${id}` }, key: 'dp-ctx', icon: '🧩', title: 'What goes with it', sub: top ? `${top.F.yes}: ${showVal(D.M, top.a)} vs ${showVal(D.M, top.b)}` : 'Sleep, duty, gym, screens, the gang…' }),
    row({ id: 'heff', p: { id }, key: 'dp-eff', icon: '📉', title: 'What it costs you', sub: cost ? `${cost.name}: ${cost.fmt(cost.a)} vs ${cost.fmt(cost.b)}` : 'Sleep, study, duty and mood after it' }),
    row({ id: 'hgaps', p: { id }, key: 'dp-gap', icon: '⛓️', title: 'Gaps and chains', sub: G.med != null ? `Usual gap ${dur(G.med)} · ${G.quick} back-to-back` : 'Time between them, and what follows' }),
    row({ id: 'hprog', p: { id }, key: 'dp-prog', icon: '📈', title: 'Progress', sub: ch == null ? '12 weeks, week by week' : `${ch <= 0 ? 'Down' : 'Up'} ${Math.abs(ch)}% on last week`, value: ch == null ? '' : `<b class="${ch <= 0 ? 'good-t' : 'bad-t'}">${ch <= 0 ? '▼' : '▲'}</b>` }),
  ];
}
export const _dp = { f1, pctOf, visible, sumOn };

// ── Merged from views/quit.js (9.80) ──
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
ACT['jar-del'] = async () => { if (!(await askConfirm({ title: 'Empty the jar? What it held is forgotten.', confirmLabel: 'Delete', danger: true }))) return; delete S.lists.jar; touch('lists'); closeSheet(); commit(); };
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
const WDM = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
function weekdayLine(hb) {
  const A = WDM.map(() => ({ ok: 0, of: 0 })), t = today();
  for (let i = 1; i <= 56; i++) { const d = addDays(t, -i), s = dayState(hb, d); if (s == null) continue; const k = (parseD(d).getDay() + 6) % 7; A[k].of++; if (s <= 1) A[k].ok++; }
  const R = A.map((x, i) => ({ ...x, i, r: x.of >= 2 ? x.ok / x.of : null })).filter(x => x.r != null);
  if (R.length < 4) return '';
  const lo = R.slice().sort((a, b) => a.r - b.r)[0], hi = R.slice().sort((a, b) => b.r - a.r)[0];
  if (hi.r - lo.r < 0.34) return '';
  return `<b>${WDM[lo.i]}</b> are the hardest: under cap on ${lo.ok} of ${lo.of}, against ${hi.ok} of ${hi.of} on ${WDM[hi.i].toLowerCase()}. Plan ${WDM[lo.i].toLowerCase()} the night before.`;
}
SECTIONS.hcal = {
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
const quitWeekCount = (id, mon) => weekDays(mon, addDays(mon, 6) < today() ? addDays(mon, 6) : today()).reduce((a, d) => a + countOn(d, id), 0);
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
  const n = quitWeekCount(hb.id, mon), sws = swapsIn(hb, mon), weeks = [];
  for (let i = Math.min(w, 5); i >= 0; i--) { const m = addDays(mon, -7 * i); weeks.push({ mon: m, n: quitWeekCount(hb.id, m), sw: swapsIn(hb, m) }); }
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
ACT['sw-stop'] = async el => { const hb = habit(el.dataset.id); if (!hb?.sw || !(await askConfirm({ title: 'Stop the switch? Logs stay; the weekly allowance goes.', confirmLabel: 'Stop', danger: true }))) return; delete hb.sw; touch('lists'); commit(); };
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

// ── Merged from views/ladder.js (9.80) ──
// Quit plans (9.22): a ladder of stages per habit, every number editable.
//   Cigarettes: not with people → taper alone → gum + cigarettes → gum only → gum down → quit.
//   J's: alone only → darts instead → taper alone → quit.
// A stage has a length in weeks, an allowance that steps from c0 to c1 (per day or per week), whether
// it's allowed with people, a nicotine-gum allowance (g0 → g1 a day) and a lighter one to have instead.
// "Quiet" is for having told people you've quit while you taper on your own: the habit stays off the
// widget, the Watch and the weekly image, and NOW speaks of "your plan" without naming it.
// hb.lad = { tpl, at, since, mon, i, per, dcap, mg, gc, said, stages:[{ id, k, name, weeks, c0, c1, soc, g0, g1, alt, on }] }

// Stealth: the plan screens say C's / J instead of the words, like the habit names.
const MASK = [[/\bcigarettes\b/gi, "C's"], [/\bcigarette\b/gi, 'C'], [/\bsmoking\b/gi, 'lighting up'], [/\bsmoke\b/gi, 'light up'], [/\bcannabis\b/gi, 'J'], [/\btobacco\b/gi, 'C']];
export const mk = x => S.settings.stealth ? MASK.reduce((a, [r, w]) => a.replace(r, m => /^[A-Z]/.test(m) ? w[0].toUpperCase() + w.slice(1) : w), String(x ?? '')) : x;
const ladToast = (m, ...a) => toast0(mk(m), ...a);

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
const ladLine = (a, b, n) => { a = Math.max(0, +a || 0); b = b == null ? a : Math.max(0, +b || 0); if (n <= 1) return [b]; return [...Array(n)].map((_, j) => Math.round(a + (b - a) * j / (n - 1))); };
export const capsOf = s => s.weeks ? ladLine(s.c0, s.c1, s.weeks) : [Math.max(0, +s.c1 || 0)];
const gcapsOf = s => s.g0 == null ? null : s.weeks ? ladLine(s.g0, s.g1 ?? s.g0, s.weeks) : [Math.max(0, +(s.g1 ?? s.g0) || 0)];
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
  ladToast(`Plan started · stage 1: ${stName(W.s)}${W.per === 'day' ? `, ${qty(W.cap)} a day` : `, ${W.cap} a week`}${W.s.soc === 'alone' ? ', not with people' : ''}`);
}
function move(hb, j) {
  const L = ladOf(hb); if (!L || j == null) return;
  L.i = j; L.mon = mondayOf(today()); L.since = today(); apply(hb); haptic(2); commit();
  const W = where(hb);
  ladToast(`Stage ${W.n} of ${W.of}: ${stName(W.s)} · ${W.per === 'day' ? `${qty(W.cap)} a day` : `${W.cap} a week`}${W.gcap != null ? ` · gum up to ${W.gcap}` : ''}`);
}
const hold = hb => { const L = ladOf(hb); if (!L) return; L.mon = addDays(L.mon, 7); apply(hb); commit(); ladToast('Held a week. Same allowance until next Monday.'); };
ACT['lad-start'] = async el => { const hb = habit(el.dataset.id); if (!eligible(hb)) return; const T = templates(hb).find(x => x.id === el.dataset.t); if (!T) return; if (ladOf(hb) && !(await askConfirm({ title: 'Replace your current plan with this one?', confirmLabel: 'Yes' }))) return; closeSheet(); start(hb, T); push('quitplan', { id: hb.id }); };
ACT['lad-pick'] = el => openPick(el.dataset.id);
ACT['lad-next'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (W) move(hb, W.nextI); };
ACT['lad-prev'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (W) move(hb, W.prevI); };
ACT['lad-hold'] = el => hold(habit(el.dataset.id));
ACT['lad-step'] = el => { const hb = habit(el.dataset.id), W = where(hb); if (!W) return; apply(hb); haptic(2); commit(); ladToast(`${quiet(hb) ? 'Your plan' : showName(hb)}: ${W.per === 'day' ? `${qty(W.cap)} a day` : `${W.cap} a week`} from now.`); };
ACT['lad-stop'] = async el => { const hb = habit(el.dataset.id); if (!ladOf(hb) || !(await askConfirm({ title: 'Stop this plan? Your logs stay; the cap stays where it is now.', confirmLabel: 'Stop', danger: true }))) return; delete hb.lad; touch('lists'); commit(); ladToast('Plan stopped.'); };
ACT['lad-per'] = el => { const hb = habit(el.dataset.id), L = ladOf(hb); if (!L) return; L.per = L.per === 'week' ? 'day' : 'week'; apply(hb); commit(); ladToast(`Counted per ${L.per}. Check each stage's numbers.`); };
ACT['lad-mg'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; L.mg = +el.dataset.v; touch('lists'); commit(); };
ACT['lad-quiet'] = el => { const hb = habit(el.dataset.id); if (!hb) return; hb.quiet = !hb.quiet; if (hb.quiet && hb.lad && !hb.lad.said) hb.lad.said = today(); touch('lists'); haptic(); commit(); ladToast(hb.quiet ? 'Quiet: off the widget, the Watch and the weekly image.' : 'Quiet off.'); };
CHANGE['lad-said'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; if (el.value) L.said = el.value; else delete L.said; touch('lists'); commit(); };
CHANGE['lad-gc'] = el => { const L = ladOf(habit(el.dataset.id)); if (!L) return; L.gc = Math.max(0, +el.value || 0); touch('lists'); commit(); };

/* ---------- logging: gum, and the lighter one instead ---------- */
ACT['gum-log'] = async el => {
  const hb = habit(el.dataset.id); if (!hb) return; const L = ladOf(hb), W = where(hb), d = today(), n0 = gumsOn(d, hb.id);
  if (n0 >= 24 && !(await askConfirm({ title: 'That would be over 24 pieces today, the most the packet allows. Log it anyway?', confirmLabel: 'Yes' }))) return;
  const e = addEvent('urge_resisted', 1, { on: hb.id, sw: 'nrt', mg: L?.mg || 2, ...(L?.gc ? { gc: L.gc } : {}) }); haptic(2); commit();
  const n = gumsOn(d, hb.id), cap = W?.gcap;
  ladToast(`🫧 Nicotine gum ${L?.mg || 2} mg · ${n}${cap != null ? ` of ${cap}` : ''} today${cap != null && n > cap ? ' (over the plan)' : ''}`, () => { if (e) removeEvent(e.id); commit(); });
};
ACT['lad-alt'] = el => {
  const hb = habit(el.dataset.id), W = where(hb), alt = W && habit(W.s.alt); if (!alt) return;
  const e = addEvent(alt.id, 1, { sw: hb.id, ...(+alt.cost ? { cost: +alt.cost } : {}) }); haptic(2); commit();
  ladToast(`${showName(alt)} instead of ${showName(hb)} · ${weekCount(alt.id)} this week`, () => { if (e) removeEvent(e.id); commit(); });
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
const editDone = (hb, msg) => { apply(hb); closeSheet(); haptic(2); commit(); ladToast(msg); };
ACT['ls-save'] = () => {
  const hb = habit(E.id), L = ladOf(hb); if (!L) return closeSheet();
  const s = { ...E.s }; if (s.weeks <= 1) { s.c1 = s.c0; if (s.g0 != null) s.g1 = s.g0; } if (s.g0 == null) { delete s.g0; delete s.g1; } // one week: one allowance, gum too
  if (s.alt === 'darts' && !habit('darts')) S.lists.habits.push({ id: 'darts', name: 'Darts', alias: 'Break · D', icon: '🎯', color: '#22c55e', cap: Math.max(1, Math.round(+L.dcap || 1)), xp: 10, cost: 10, mins: 7, unit: 'stick', step: 1, action: true, swFor: hb.id });
  if (E.isNew) L.stages.push(s); else L.stages[E.i] = s;
  editDone(hb, `Saved: ${stName(s)}`);
};
ACT['ls-move'] = el => { const hb = habit(E.id), L = ladOf(hb), i = E.i, j = i + +el.dataset.d; if (!L || j < 0 || j >= L.stages.length) return; const a = L.stages; [a[i], a[j]] = [a[j], a[i]]; if (L.i === i) L.i = j; else if (L.i === j) L.i = i; E.i = j; touch('lists'); commit(); refreshSheet(); };
ACT['ls-on'] = () => { const hb = habit(E.id), L = ladOf(hb); if (!L) return; const s = L.stages[E.i]; if (s.on === false) delete s.on; else { if (L.stages.filter(x => x.on !== false).length <= 1) return ladToast('A plan needs one stage.'); s.on = false; if (L.i === E.i) { const j = onIdx(L, E.i, 1) ?? onIdx(L, E.i, -1); L.i = j; L.mon = mondayOf(today()); L.since = today(); } } editDone(hb, s.on === false ? `Skipping ${stName(s)}` : `Using ${stName(s)} again`); };
ACT['ls-del'] = async () => { const hb = habit(E.id), L = ladOf(hb); if (!L) return; if (L.stages.length <= 1) return ladToast('A plan needs one stage. Stop the plan instead.'); if (!(await askConfirm({ title: 'Delete this stage?', confirmLabel: 'Delete', danger: true }))) return; const [s] = L.stages.splice(E.i, 1); if (L.i > E.i) L.i--; else if (L.i === E.i) { L.i = Math.min(E.i, L.stages.length - 1); if (L.stages[L.i]?.on === false) L.i = onIdx(L, L.i - 1, 1) ?? onIdx(L, L.i + 1, -1) ?? L.i; /* never onto a skipped stage */ L.mon = mondayOf(today()); L.since = today(); } editDone(hb, `Deleted: ${stName(s)}`); };

/* ---------- the plan screen ---------- */
SECTIONS.quitplan = {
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
SECTIONS.quitinfo = {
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

// ── Merged from views/tag.js (9.80) ──
// "What set it off?" One tap after a log turns a count into a pattern you can act on, and shows
// your own if-then plan for that trigger right when you need it.

let tagBar = null, hideT = null, cur = null;
const chips = (id, on = null) => active('triggers').map(t => `<button class="chip${t.id === on ? ' on' : ''}" data-act="tg-set" data-e="${h(id)}" data-t="${h(t.id)}">${h(t.icon)} ${h(t.name)}</button>`).join('');
// A bar above the tab bar for ~12 s after a log. Tapping a trigger tags the log and shows the plan.
export function askTrigger(e, label = 'What set it off?') {
  if (!e || !active('triggers').length) return;
  if (!tagBar) { tagBar = document.createElement('div'); tagBar.className = 'tagbar'; tagBar.setAttribute('role', 'dialog'); tagBar.setAttribute('aria-label', 'Tag the trigger'); document.body.append(tagBar); }
  cur = e.id;
  // Already tagged from context: say so, and let a tap change it. Nothing to do if it's right.
  const g = e.tg && trig(e.tr);
  tagBar.innerHTML = `<div class="tb-h"><b>${g ? `Looks like ${h(g.icon)} ${h(g.name.toLowerCase())}. Wrong? Tap the right one.` : h(label)}</b><span class="hstack" style="gap:10px;flex-shrink:0"><button class="link small" data-act="tg-time" data-e="${h(e.id)}">🕐 Earlier?</button><button class="link small" data-act="tg-close">${g ? 'Right' : 'Skip'}</button></span></div><div class="tb-c">${swapChip(e)}${chips(e.id, g ? e.tr : null)}</div>`;
  requestAnimationFrame(() => tagBar.classList.add('on'));
  clearTimeout(hideT); hideT = setTimeout(hideBar, g ? 7000 : 12000);
}
export function hideBar() { clearTimeout(hideT); tagBar?.classList.remove('on'); cur = null; }
ACT['tg-close'] = () => hideBar();
ACT['tg-time'] = el => { const id = el.dataset.e; hideBar(); if (id) openLog(id); };
ACT['tg-set'] = el => {
  const e = S.events.find(x => x.id === el.dataset.e), t = trig(el.dataset.t); if (!e || !t) return;
  e.tr = t.id; delete e.tg; e.u = Date.now(); haptic();
  commit();
  if (cur === e.id) hideBar();
  if (document.querySelector('.sheet .tagger')) refreshSheet();
  else toast(t.plan ? `${t.icon} Your plan: ${t.plan}` : `Tagged: ${t.name}`, null, 5200);
};

/* ---------- tag the ones that came from Back Tap / widgets ---------- */
export function openTagger() { openSheet(taggerView, { cls: 'tall' }); }
// Untagged logs first, then the ones DayPulse tagged from context (fix any that are wrong).
function taggerView() {
  const list = untagged(7).slice(0, 25), gs = guessedTags(7).slice(0, 25);
  const card = (e, guessed) => { const hb = habit(e.k); return `<div class="card" data-key="tg-${h(e.id)}"><div class="hstack small" style="margin-bottom:8px"><span>${h(hb?.icon || '•')}</span><b class="grow">${h(showName(hb))}</b><span class="muted num">${fmtDay(dayOf(e.at))} · ${clock(e.at)}</span></div>${guessed ? '<div class="small faint" style="margin:-4px 0 8px">Guessed from what was happening</div>' : ''}<div class="chips flat">${chips(e.id, e.tr)}</div></div>`; };
  return `<div class="tagger"><h3>What set them off?</h3><p class="lead">${list.length ? 'One tap each.' : 'Nothing left to tag.'} DayPulse tags what it can from what was happening at the time (a meal, the gang, after duty, late night). Fix any guess that's wrong.</p>
  ${list.map(e => card(e, false)).join('')}
  ${gs.length ? `<div class="sec">Guessed · ${gs.length}</div>${gs.map(e => card(e, true)).join('')}` : ''}
  ${!list.length && !gs.length ? '<div class="empty">All tagged. 👌</div>' : ''}</div>`;
}
ACT['tg-open'] = () => openTagger();
