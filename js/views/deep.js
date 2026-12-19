// Every aspect of a habit on its own screen: one day of it, when it happens, what sets it off, what
// goes with it, what it costs you, gaps and chains, progress, and the plan to bring it down. Taps
// stay inside the habit: a day opens that habit's day, never the whole day. Also one Floor item on
// one day, and "what moves it" for anything (habits, the Floor, study, sleep, the day score).
import { S, P, h, today, addDays, fmtDay, dur, clock, rupee, plural, hm, habit, showName, countOn, dayOf, minOfDay, vault, active, withOf, shareTxt, paidOf, spentOn, capStreak, touch, uid, floorDone, day, stampDay, peekDay, sumOn, eventsOn, parseD, DOW } from '../core.js';
import { ICON, haptic, toast } from '../ui.js';
import { ACT, commit } from '../act.js';
import { SCREENS } from '../nav.js';
import { days, avg, pct, go, row, group, related, note, stats, bars, line, hours, card, sec, versus } from './kit.js';
import { dayName } from './day.js';
import { riskWindow, winLabel, windowTrigger, triggerCounts, trig, untagged, baselineOf, studyCost, mondayOf, startExp, expStatus } from '../coach.js';
import { askTrigger } from './tag.js';
import { openShield } from './flows.js';
import { shareCard } from './control.js';
import { fx, score, scoreTone, metricOf, drivers, driverLine, strength, factorOf, factorTone, splitBy, showVal, habitEvents, gaps, chains, doing, doingAt, firstLast, weekly, weekdayAvg, urgeStats, effects, taperPlan, planCap, planWeek, planDue, questions, fmtH, fmtA, visible, median, pctOf, f1, SG } from '../analysis.js';
import { qaBlock } from './self.js';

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
SCREENS.hday = {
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
SCREENS.hwhen = {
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
SCREENS.htrig = {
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
      ${related([['triggers', null, '🎯', 'All triggers'], ['exp', null, '🧪', 'Test a plan for 7 days']])}`;
  },
};

/* ---------- what moves it: any metric, split by every context ---------- */
const CTX_T = { score: 'What makes a good day', duty: 'What makes you miss duty', sink: 'What leads to time sinks' };
// A small tag on each factor that is one of your good habits, bad habits or time sinks (9.20).
const SINKF = new Set(['gang', 'pgang', 'sink', 'psink']);
export const toneTag = F => { const t = factorTone(F); return !t ? '' : ` <span class="tone-tag ${t}">${t === 'good' ? 'good habit' : F.mom || SINKF.has(F.id) ? 'time sink' : 'bad habit'}</span>`; };
SCREENS.ctx = {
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
      ${related([M.hb ? ['heff', { id: M.hb.id }, '📉', 'What it costs you'] : null, M.id !== 'score' ? ['ctx', { m: 'score' }, '⭐', 'What makes a good day'] : ['sa-best', null, '🏆', 'Best days vs worst days'], ['gb', null, '⚖️', 'Good and bad habits', 'Choose which timers are time sinks'], ['exp', null, '🧪', 'Experiments']])}`;
  },
};
SCREENS.factor = {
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
SCREENS.heff = {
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
      ${related([['studylink', null, '📚', 'Habits vs NEET PG study'], ['money', null, '₹', 'Money and time'], ['hreduce', { id: hb.id }, '🛠️', 'Reduce it']])}`;
  },
};

/* ---------- gaps and chains ---------- */
SCREENS.hgaps = {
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
SCREENS.hprog = {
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
      ${group('Week by week', W.slice().reverse().filter(w => w.days).slice(0, 8).map(w => row({ key: `hpw-${w.mon}`, title: `Week of ${fmtDay(w.mon)}`, sub: `${fmtH(hb, w.tot)} in all · ${w.under}/${w.days} days within cap${w.money ? ` · ${rupee(w.money)}` : ''}`, value: fmtA(hb, w.per), chev: false })), 'hp-w')}
      ${card(`<div class="kv small"><span class="muted">Days at zero, 30 days</span><span class="num">${zero}</span><span class="muted">Best week</span><span class="num">${best ? `${fmtA(hb, best.per)} a day · ${fmtDay(best.mon)}` : '–'}</span>${pc != null ? `<span class="muted">Taper, this week</span><span class="num">cap ${fmtH(hb, pc)} · week ${planWeek(hb) + 1} of ${hb.plan.caps.length}</span>` : ''}</div>`, 'hp-k')}
      ${related([['hreduce', { id: hb.id }, '🛠️', 'Reduce it'], ['caps', null, '🎯', 'Under cap, all habits']])}`;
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
SCREENS.hreduce = {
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
      ${related([['hprog', { id: hb.id }, '📈', 'Progress'], ['htrig', { id: hb.id }, '🎯', 'What sets it off'], ['exp', null, '🧪', 'Experiments']])}`;
  },
};
ACT['dp-plan'] = el => { const hb = habit(el.dataset.id); if (!hb) return; const T = taperPlan(hb); hb.plan = { mon: mondayOf(today()), caps: T.caps }; hb.cap = T.caps[0]; touch('lists'); haptic(2); commit(); toast(`Taper on. Cap ${fmtH(hb, hb.cap)} this week.`); };
ACT['dp-plan-step'] = el => { const hb = habit(el.dataset.id), d = hb && planDue(hb); if (!d) return; hb.cap = d.cap; touch('lists'); haptic(2); commit(); toast(`Week ${d.week}: cap ${fmtH(hb, d.cap)}. One step down.`); };
ACT['dp-plan-stop'] = el => { const hb = habit(el.dataset.id); if (!hb || !confirm('Stop the taper? The cap stays where it is.')) return; delete hb.plan; touch('lists'); commit(); };
ACT['dp-goal'] = el => {
  const hb = habit(el.dataset.id); if (!hb) return;
  const v = prompt(`Where should it end up? ${hb.unit === 'min' ? 'Minutes a day' : 'A day'} (0 = none at all)`, String(+(hb.goal ?? 0) || 0)); if (v == null) return;
  const n = Math.max(0, Math.round(+v || 0)); hb.goal = n;
  if (hb.plan) { const T = taperPlan({ ...hb, plan: null, cap: planCap(hb) ?? hb.cap }); hb.plan = { mon: hb.plan.mon, caps: [...hb.plan.caps.slice(0, Math.max(0, planWeek(hb))), ...T.caps] }; }
  touch('lists'); commit();
};
ACT['dp-rule'] = el => { const hb = habit(el.dataset.id); if (!hb) return; const t = (prompt('When ___, I will ___') || '').trim(); if (!t) return; hb.rules = [...(hb.rules || []), { id: uid(), t: t.slice(0, 160) }]; touch('lists'); haptic(); commit(); };
ACT['dp-rule-del'] = el => { const hb = habit(el.dataset.id); if (!hb) return; hb.rules = (hb.rules || []).filter(r => r.id !== el.dataset.r); touch('lists'); commit(); };
ACT['dp-exp'] = el => { if (expStatus()) return toast('An experiment is already running.'); startExp(el.dataset.id, el.dataset.t); haptic(2); commit(); toast('7-day experiment started. Insights tracks it.'); };

/* ---------- one Floor item on one day ---------- */
const item = id => active('floor').find(f => f.id === id);
SCREENS.fday = {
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
