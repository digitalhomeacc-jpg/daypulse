// Insights: 30-day consistency, where the hours go, and correlations from your own data.
// Each one says how many days it's based on, and stays quiet until there's enough.
import { briefAll } from '../brief.js';
import { daysBack, spanLabel, S, screenOn, h, today, addDays, fmtDay, dur, rupee, DOW, parseD, active, habit, showName, countOn, sumOn, dayPct, floorPct, peekDay, screenMins, tracked, plural, capStreak, dayOf, minOfDay, hm, removeBlock, moment, P, day, stampDay, savePriv, touch, save } from '../core.js';
import { ICON, haptic, toast, bar, closeSheet, openSheet, sheetOpen, toastBusy } from '../ui.js';
import { SECTIONS, goTo, routeOk, push } from '../nav.js';
import { days, pct, go, tile, tiles, row, group, related, note, stats, bars, card, sec, versus, xrange, avg, mini, line, hours } from './kit.js';
import { paint } from '../ledger.js';
import { sleepHours, hrvRhr, dutyMins, pgLinked, pgUrl, internBalance, pgDay } from '../pg27.js';
import { readiness } from './health.js';
import { reclaimed, calib, windows, winLabel, windowTrigger, suggestExp, startExp, expStatus, endExp, spent, triggerCounts, studyLink, studyLine, mondayOf, focusFor, measureFocus, reviewDue } from '../coach.js';
import { openReview } from './review.js';
import { ACT, commit, app, INPUT } from '../act.js';
import { openEditor } from './editor.js';
import { openBlockEdit } from './flow.js';
import { topBar } from './today.js';
import { score, scoreTone, openQs, fx, drivers, strength, showVal, SD, PARTS, pastDays, ROWS, usualOf, bestWorst, weeks12, dutyLog, questions, answerOf, answered, qaText, reasons, topReason, QL, PG_WHY, visible, f1, pctOf, SG } from '../analysis.js';
import { dayParts, tasksOn, isDone } from '../tasks.js';
import { streak as jStreak, pageOf, textOf, written, words, story } from '../journal.js';
import { cleanCard } from '../clean.js';
import { peopleDue } from './life.js';
import { rulesOn } from './rules.js';
import { energyBudget } from '../replan.js';
import { renderScoreRing, renderBatWeekStrip, renderScrubChart, renderHeatmap90 } from '../charts.js';
import { dayName } from './day.js';
import { countCard, shiftsCard, rotLine } from './duty.js';
import { norm } from '../pva.js';
import { blocksOf } from './blocks.js';
import { confetti } from '../motion.js';
import { APP_VERSION } from '../version.js';
const WDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

const insAvg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const range = n => daysBack(n);
// Slips that count (not minutes of drift): cigarettes, J's, Rest · Z…
const slips = d => active('habits').filter(hb => hb.unit !== 'min').reduce((a, hb) => a + countOn(d, hb.id), 0);
function compare(days, split, val, min = 3) {
  const A = [], B = [];
  for (const d of days) { const s = split(d), v = val(d); if (s == null || v == null) continue; (s ? A : B).push(v); }
  return A.length >= min && B.length >= min ? { a: insAvg(A), b: insAvg(B), na: A.length, nb: B.length } : { need: Math.max(0, min - A.length) + Math.max(0, min - B.length), na: A.length, nb: B.length };
}
const insF1 = x => (Math.round(x * 10) / 10).toString();
// Each pattern: { k, em, title, short (one line for the list), text (full), c (the comparison), go (related) }
export function insights() {
  const D = range(45).filter(d => d < today() && tracked(d)), out = [];
  const short = (+S.settings.sleepGoal || 7.5) - 1, wait = c => `Needs ${c.need} more ${c.need === 1 ? 'day' : 'days'}`;
  let c = compare(D, d => { const s = sleepHours(d); return s ? s.h < short : null; }, slips);
  out.push({ k: 'sleep', em: '😴', title: 'Sleep vs slips', c, A: `Nights under ${insF1(short)} h`, B: 'Better nights', unit: 'slips a day', go: ['sleep', null, '🌙', 'Sleep'],
    short: c.need != null ? wait(c) : `${insF1(c.a)} vs ${insF1(c.b)} slips a day`,
    text: c.need != null ? `Needs ${c.need} more nights with sleep data on both sides of ${insF1(short)} h.` : c.a > c.b ? `After nights under ${insF1(short)} h you slip <b class="bad-t">${insF1(c.a)}×</b> a day, vs <b>${insF1(c.b)}×</b> after better sleep. Sleep is your cheapest defence.` : `Short nights haven't raised your slips (${insF1(c.a)} vs ${insF1(c.b)} a day). Good control.` });
  c = compare(D, d => peekDay(d) ? floorPct(d) >= 0.85 : null, d => peekDay(d)?.mood ?? null);
  out.push({ k: 'floor', em: '🧹', title: 'The Floor vs mood', c, A: 'Floor days', B: 'Other days', unit: 'mood out of 5', go: ['floor', null, '🧱', 'The Floor'],
    short: c.need != null ? `Rate your battery on more days` : `${insF1(c.a)} vs ${insF1(c.b)} mood`,
    text: c.need != null ? `Rate your battery on a few more days (${c.na + c.nb} so far).` : Math.abs(c.a - c.b) < 0.3 ? `No clear difference yet: mood ${insF1(c.a)}/5 on Floor days vs ${insF1(c.b)}/5 on the rest (${c.na} vs ${c.nb} days).` : `Days you win The Floor average mood <b class="${c.a > c.b ? 'good-t' : 'bad-t'}">${insF1(c.a)}/5</b>, vs <b>${insF1(c.b)}/5</b> on days you don't (${c.na} vs ${c.nb} days).${c.a > c.b ? ' The basics move how you feel.' : ''}` });
  if (pgLinked()) {
    c = compare(D, d => dutyMins(addDays(d, -1)) >= 480, d => hrvRhr(d).hrv);
    out.push({ k: 'duty', em: '🩺', title: 'Duty load vs HRV', c, A: 'After 8h+ duty', B: 'After lighter days', unit: 'ms HRV', fmt: v => Math.round(v), go: ['metric', { k: 'hrv' }, '〰️', 'HRV'],
      short: c.need != null ? wait(c) : `${Math.round(c.a)} vs ${Math.round(c.b)} ms`,
      text: c.need != null ? 'Needs HRV on more days after long (8h+) and short duty.' : `After 8h+ duty your HRV runs <b class="${c.a < c.b ? 'bad-t' : 'good-t'}">${Math.round(c.a)} ms</b> vs <b>${Math.round(c.b)} ms</b> after lighter days. ${c.a < c.b * 0.92 ? 'Treat post-duty days as Low-Battery days.' : ''}` });
  }
  c = compare(D, d => (paint(d).totals.gym || 0) >= 20, slips);
  out.push({ k: 'gym', em: '🏋️', title: 'Lifting vs slips', c, A: 'Lifting days', B: 'Rest days', unit: 'slips a day', go: ['moment', { id: 'gym' }, '🏋️', 'Gym time'],
    short: c.need != null ? 'Map a few more gym sessions' : `${insF1(c.a)} vs ${insF1(c.b)} slips a day`,
    text: c.need != null ? 'Map a few more gym sessions to see this.' : `On lifting days: <b>${insF1(c.a)}</b> slips vs <b>${insF1(c.b)}</b> on rest days.` });
  c = compare(D, d => screenMins(d).total >= 120, d => paint(d).totals.study ?? 0);
  if (screenOn()) out.push({ k: 'screen', em: '📱', title: 'Screen Time vs study', c, A: 'Days with 2h+ scrolling', B: 'Lighter days', unit: 'studied', fmt: dur, go: ['screen', null, '📱', 'Screen Time'],
    short: c.need != null ? wait(c) : `${dur(c.a)} vs ${dur(c.b)} study`,
    text: c.need != null ? 'Needs a few more days on both sides of 2 hours of Screen Time.' : `Days with 2h+ scrolling: <b>${dur(c.a)}</b> studied, vs <b>${dur(c.b)}</b> on lighter days.` });
  const wd = [0, 0, 0, 0, 0, 0, 0], wn = [0, 0, 0, 0, 0, 0, 0];
  for (const d of D) { const i = parseD(d).getDay(); wd[i] += slips(d); wn[i]++; }
  const rates = wd.map((v, i) => wn[i] ? v / wn[i] : 0), worst = rates.indexOf(Math.max(...rates));
  out.push({ k: 'weekday', em: '📅', title: 'Hardest day', rates, wn, go: ['danger', null, '⏰', 'Danger hours'],
    short: D.length >= 14 && rates[worst] > 0 ? `${WDAYS[worst]} · ${insF1(rates[worst])} slips` : `Needs ${Math.max(1, 14 - D.length)} more days`,
    text: D.length >= 14 && rates[worst] > 0 ? `<b>${WDAYS[worst]}</b> average ${insF1(rates[worst])} slips. Pre-plan that evening: gym, the gang, or the guitar.` : 'Two weeks of tracked days show which weekday is hardest.' });
  return out;
}
// Does each habit cost you study? Next-day study (same day for drift), days with vs without.
// The week review: due on Sunday evening and Monday; any other day it shows the week so far.
function insightsDriversCard(t) {
  const D = drivers('score', 60);
  const items = (D?.ok || []).filter(x => strength(x.eff) !== 'none'
    && !(x.F.mom && moment(x.F.mom)?.vault)
    && !(x.F.id === 'gang' && moment('gang')?.vault)).slice(0, 4);
  const rc = reclaimed(30, hb => !hb.vault);
  const hasRc = !rc.calibrating && rc.days > 0 && (Math.abs(rc.money) >= 1 || Math.abs(rc.mins) >= 1);
  if (!items.length && !hasRc) return '';
  return `<div class="card in-drv" data-key="in-drv">
    <div class="kick"><span>DRIVERS &amp; RECLAIMED · 30–60D</span>${hasRc ? `<span class="end num pill ${rc.money >= 0 && rc.mins >= 0 ? 'good' : ''}">${rc.money ? `${rc.money >= 0 ? '+' : '−'}${rupee(Math.abs(Math.round(rc.money)))}` : ''}${rc.money && rc.mins ? ' · ' : ''}${rc.mins ? `${rc.mins >= 0 ? '+' : '−'}${dur(Math.abs(Math.round(rc.mins)))}` : ''}</span>` : ''}</div>
    ${items.length ? `<div class="in-drv-list">${items.map(x => {
      const up = x.eff > 0;
      return `<button type="button" class="dr-row" ${go('factor', { m: 'score', f: x.F.id })}>
        <span class="em">${h(x.F.i)}</span>
        <span class="grow"><b>${h(x.F.yes)}</b><small>${Math.round(x.a)} vs ${Math.round(x.b)} Day Score</small></span>
        <span class="num in-pts ${up ? 'good-t' : 'bad-t'}">${(sw => sw === 0 ? '±0' : `${sw > 0 ? '+' : '−'}${Math.abs(sw)}`)(Math.round(x.a - x.b))} pts</span>
      </button>`;
    }).join('')}</div>` : ''}
  </div>`;
}

/* ---------- the Day Score, in points ---------- */
// score(d) parts are { k, i, n, w, v, txt }. Each is worth its share of 100 points: weight over total weight.
export function scoreBreakdown(d) {
  const st = score(d); if (!st?.parts?.length) return null;
  const W = st.parts.reduce((a, p) => a + p.w, 0) || 1;
  const rows = st.parts.map(p => {
    const maxPts = Math.round((p.w / W) * 100), gotPts = Math.round(((p.w * p.v) / W) * 100);
    return { ...p, maxPts, gotPts, lostPts: Math.max(0, maxPts - gotPts) };
  }).sort((a, b) => b.lostPts - a.lostPts || b.maxPts - a.maxPts);
  const drag = rows.find(r => r.lostPts > 0) || null;
  const win = rows.filter(r => r.v >= 0.9).sort((a, b) => b.w - a.w)[0] || null;
  return { v: st.v, live: st.live, rows, drag, win, W };
}
const tone = v => v >= 0.75 ? 'good' : v >= 0.5 ? 'warn' : 'bad';
const LIVE_NOTE = 'Today is still open: Study, Gym, Fuel and the Floor ramp up from 8 am to 9 pm, so the score reflects your pace fairly.';
const bdRow = r => `<div class="in-bd-r" data-key="in-bd-${h(r.k)}"><span class="em">${h(r.i)}</span><div class="grow"><div class="in-bd-h"><b>${h(r.n)}</b><span class="num in-bd-pts">${r.gotPts}<small>/${r.maxPts} pts</small></span>${r.lostPts ? `<em class="in-bd-lost num">−${r.lostPts}</em>` : ''}</div>
  <div class="in-bd-bar ${tone(r.v)}"><i style="width:${Math.round(r.v * 100)}%"></i></div><small class="in-bd-t">${h(r.txt || '')}</small></div></div>`;
const dragPill = b => b?.drag ? `<span class="in-bd-pill bad">${h(b.drag.n)} −${b.drag.lostPts} pts</span>` : '';
const winPill = b => b?.win ? `<span class="in-bd-pill good">${h(b.win.n)} +${b.win.gotPts} pts</span>` : '';
const dutyTag = d => fx(d).att === 'in' ? '<span class="in-tag duty">Duty</span>' : '<span class="in-tag">Off</span>';
const insDay = () => { const d = S.ui.insDay; return d && d <= today() && d >= S.settings.start ? d : today(); };

function breakdownCard(d) {
  const b = scoreBreakdown(d);
  if (!b) return `<div class="card in-bd" data-key="in-bd"><div class="kick"><span>SCORE BREAKDOWN</span><span class="end muted">${h(fmtDay(d))}</span></div><p class="hint" style="margin:0">Nothing tracked on ${d === today() ? 'today' : h(fmtDay(d))} yet, so there is nothing to score.</p></div>`;
  return `<div class="card in-bd" data-key="in-bd"><div class="kick"><span>SCORE BREAKDOWN</span><span class="end num">${b.v} / 100</span></div>
    ${b.drag || b.win ? `<div class="in-bd-pills">${dragPill(b)}${winPill(b)}</div>` : ''}
    ${b.live ? `<p class="hint small" style="margin:6px 0 4px">${LIVE_NOTE}</p>` : ''}
    <div class="in-bd-list">${b.rows.map(bdRow).join('')}</div>
    <div class="in-bd-foot"><button type="button" class="link small" ${go('day', { d })}>Open Map ›</button><button type="button" class="link small" ${go('sa-day', { d })}>Self-analysis ›</button></div></div>`;
}
function inspector(d) {
  const t = today(), strip = range(7), first = S.settings.start;
  const prev = addDays(d, -1), next = addDays(d, 1);
  return `<div class="card in-insp" data-key="in-insp">
    <div class="in-nav"><button type="button" class="btn sm" data-act="in-day" data-d="${prev}"${prev < first ? ' disabled' : ''}>‹ Prev</button>
      <div class="in-nav-l"><b>${d === t ? 'Today' : h(fmtDay(d))}</b>${dutyTag(d)}</div>
      <button type="button" class="btn sm" data-act="in-day" data-d="${next}"${next > t ? ' disabled' : ''}>Next ›</button></div>
    <div class="in-strip">${strip.map(x => { const s = score(x)?.v; return `<button type="button" class="in-sd${x === d ? ' on' : ''}${x === t ? ' tod' : ''}" data-act="in-day" data-d="${x}" aria-label="${h(fmtDay(x))}${s != null ? `, score ${s}` : ''}"><span>${DOW[parseD(x).getDay()][0]}</span><b class="num ${scoreTone(s)}">${s ?? '–'}</b></button>`; }).join('')}</div></div>`;
}

/* ---------- Days: every tracked day as a ledger ---------- */
const FILTERS = [['all', 'All'], ['strong', 'Strong ≥75'], ['low', 'Low <60'], ['duty', 'Duty days']];
function ledger() {
  const t = today(), first = S.settings.start;
  const all = range(60).filter(d => d >= first).map(d => ({ d, b: scoreBreakdown(d) })).filter(x => x.b).reverse();
  if (!all.length) return `<div class="card" data-key="in-empty"><p class="hint" style="margin:0">Track a few days and each one will be scored here, point by point.</p></div>`;
  const vs = all.map(x => x.b.v), n = all.length, best = all.reduce((a, x) => x.b.v > a.b.v ? x : a), low = all.reduce((a, x) => x.b.v < a.b.v ? x : a);
  const lost = {}; for (const x of all) for (const r of x.b.rows) { const o = lost[r.k] ||= { n: r.n, i: r.i, pts: 0 }; o.pts += r.lostPts; }
  const top = Object.values(lost).sort((a, b) => b.pts - a.pts)[0];
  const F = S.ui.insFilter || 'all';
  const keep = x => F === 'strong' ? x.b.v >= 75 : F === 'low' ? x.b.v < 60 : F === 'duty' ? fx(x.d).att === 'in' : true;
  const shown = all.filter(keep), open = S.ui.insOpen;
  return `<div class="card in-sum" data-key="in-sum"><div class="in-sum-g">
      <div><b class="num ${scoreTone(Math.round(insAvg(vs)))}">${Math.round(insAvg(vs))}</b><span>Avg score</span></div>
      <div><b class="num good-t">${best.b.v}</b><span>Best · ${h(fmtDay(best.d))}</span></div>
      <div><b class="num bad-t">${low.b.v}</b><span>Lowest · ${h(fmtDay(low.d))}</span></div></div>
    ${top && top.pts > 0 ? `<div class="in-bd-pills"><span class="in-bd-pill bad">#1 recurring drag · ${h(top.i)} ${h(top.n)} (−${insF1(top.pts / n)} pts/day insAvg)</span></div>` : ''}
    <p class="hint small" style="margin:6px 0 0">${n} tracked ${n === 1 ? 'day' : 'days'}, last 60.</p></div>
  <div class="chips flat in-filters" data-key="in-filters">${FILTERS.map(([k, l]) => `<button type="button" class="chip${F === k ? ' on' : ''}" data-act="in-filter" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="in-days" data-key="in-days">${shown.length ? shown.map(({ d, b }) => {
    const x = fx(d), isOpen = open === d, bat = Math.round(dayParts(d).pct || 0);
    return `<div class="in-day${isOpen ? ' open' : ''}" data-key="in-day-${d}"><button type="button" class="in-day-h" data-act="in-day-tog" data-d="${d}" aria-expanded="${isOpen}">
        <span class="in-day-d"><b>${d === t ? 'Today' : h(fmtDay(d))}</b>${dutyTag(d)}</span>
        <b class="num in-day-s ${b.v >= 85 ? 'gold-t' : scoreTone(b.v)}">${b.v}</b>
        <span class="in-day-q num">Bat ${bat}% · ${dur(x.study || 0)} study${x.sleep != null ? ` · ${insF1(x.sleep)}h sleep` : ''}${x.meals ? ` · ${x.protein}g P` : ''}</span>
        ${b.drag ? `<span class="in-bd-pill bad">${h(b.drag.n)} −${b.drag.lostPts}</span>` : '<span class="in-bd-pill good">No drag</span>'}</button>
      ${isOpen ? `<div class="in-day-x">${b.live ? `<p class="hint small" style="margin:0 0 4px">${LIVE_NOTE}</p>` : ''}<div class="in-bd-list">${b.rows.map(bdRow).join('')}</div>
        <div class="in-bd-foot"><button type="button" class="btn sm" data-act="in-inspect" data-d="${d}">Inspect on Overview</button><button type="button" class="link small" ${go('day', { d })}>Open Map ›</button></div></div>` : ''}</div>`;
  }).join('') : `<p class="hint" style="padding:8px 2px">No days match this filter.</p>`}</div>`;
}
ACT['in-tab'] = el => { S.ui.insTab = el.dataset.v; haptic(); app.render(); };
ACT['in-day'] = el => { const d = el.dataset.d; if (!d || d > today() || d < S.settings.start) return; S.ui.insDay = d; haptic(); app.render(); };
ACT['in-filter'] = el => { S.ui.insFilter = el.dataset.v; haptic(); app.render(); };
ACT['in-day-tog'] = el => { S.ui.insOpen = S.ui.insOpen === el.dataset.d ? null : el.dataset.d; haptic(); app.render(); };
ACT['in-inspect'] = el => { S.ui.insDay = el.dataset.d; S.ui.insTab = 'overview'; haptic(); app.render(); window.scrollTo?.(0, 0); };
ACT['in-hm-pick'] = el => { const d = el.dataset.d; if (!d || d > today()) return; S.ui.hmDay = d; S.ui.insDay = d; S.ui.insTab = 'overview'; haptic(); app.render(); window.scrollTo?.(0, 0); };

function insightsBody() {
  const t = today(), D30 = range(30), D14 = days(14, t), c = calib(), sp = spent(30), tdays = D30.filter(tracked), full = tdays.filter(d => dayPct(d) >= 0.999).length;
  const week = range(7), tot = {};
  for (const d of week) { const L = paint(d); for (const [k, v] of Object.entries(L.totals)) tot[k] = (tot[k] || 0) + v; }
  const topCat = active('moments').filter(m => tot[m.id] && m.id !== 'sleep').sort((a, b) => tot[b.id] - tot[a.id])[0];
  const L = studyLink(), sl = L.rows?.filter(r => r.ok) || [], done = tdays.filter(d => d < t);
  const caps = active('habits').map(hb => ({ hb, ok: done.filter(d => countOn(d, hb.id) <= (+hb.cap || 0)).length })), capsOk = caps.reduce((a, x) => a + x.ok, 0), capsAll = caps.length * done.length;
  const x = expStatus(), sx = !x && suggestExp(), due = reviewDue();
  const st = score(t), nq = openQs(t).length + openQs(addDays(t, -1)).length;
  const rd = briefAll();

  const studySleepCfg = {
    days: D14,
    height: 164,
    ariaLabel: 'Study versus Sleep 14-day trend',
    a: { label: 'Study', values: D14.map(d => { const v = fx(d).study; return v || (tracked(d) || d === t ? 0 : null); }), color: '#4CC9C0', fmt: v => dur(v), axisFmt: v => v >= 60 ? `${Math.round(v / 60 * 10) / 10}h` : `${Math.round(v)}m`, goal: SD(), min: 0 },
    b: { label: 'Sleep', values: D14.map(d => fx(d).sleep), color: '#E5B84B', fmt: v => `${insF1(v)}h`, axisFmt: v => `${insF1(v)}h`, min: 0 },
  };
  const scoreEnergyCfg = {
    days: D14,
    height: 164,
    ariaLabel: 'Day Score versus Energy 14-day trend',
    a: { label: 'Score', values: D14.map(d => score(d)?.v ?? null), color: '#4CC9C0', fmt: v => `${Math.round(v)}%`, axisFmt: v => `${Math.round(v)}`, goal: 80, min: 0, max: 100 },
    b: { label: 'Energy', values: D14.map(d => (tracked(d) || d === t) ? energyBudget(d).pct : null), color: '#E5B84B', fmt: v => `${Math.round(v)}%`, axisFmt: v => `${Math.round(v)}%`, min: 0, max: 100 },
  };

  const tab = ['overview', 'days', 'trends'].includes(S.ui.insTab) ? S.ui.insTab : 'overview', d = insDay();
  const tabs = `<div class="in-tabs" data-key="in-tabs" role="tablist">${[['overview', 'Overview'], ['days', 'Days'], ['trends', 'Trends']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-act="in-tab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (tab === 'days') return `${tabs}${ledger()}`;
  if (tab === 'trends') return `${tabs}
  <div class="ins-tel-grid in-trends" data-key="ins-tel-grid">
    <div class="ins-tel-cell ins-ch1" data-key="ins-ch1"><div class="card tel-card" data-key="in-c1"><div class="kick"><span>STUDY × SLEEP · 14 DAYS</span></div>${renderScrubChart('ins-study-sleep', studySleepCfg)}</div></div>
    <div class="ins-tel-cell ins-ch2" data-key="ins-ch2"><div class="card tel-card" data-key="in-c2"><div class="kick"><span>SCORE × ENERGY · 14 DAYS</span></div>${renderScrubChart('ins-score-energy', scoreEnergyCfg)}</div></div>
    <div class="ins-tel-cell ins-bat" data-key="ins-bat">${renderBatWeekStrip(t, 'in-bw')}</div>
    <div class="ins-tel-cell ins-hm" data-key="ins-hm">${renderHeatmap90(null, S.ui.hmDay || t, 'in-hm').replace(/data-act="hm-pick"/g, 'data-act="in-hm-pick"')}</div>
  </div>
  ${tiles('i-tiles', [
    tile({ id: 'consistency', icon: '🗓️', title: 'Consistency', value: `${full}/${tdays.length}`, sub: `full days, ${spanLabel(30)}`, viz: heatStrip(range(14)) }),
    tile({ id: 'hours', icon: '⏱️', title: 'Your week', value: topCat ? dur(tot[topCat.id]) : '–', sub: topCat ? `${h(showName(topCat))}, 7 days` : 'Nothing mapped', c: topCat?.color || 'var(--accent)', viz: weekStack(tot) }),
    tile({ id: 'ctx', p: { m: 'study' }, icon: '📚', title: 'Habits vs study', value: sl.length || '–', sub: sl.length ? `${sl.length === 1 ? 'habit' : 'habits'} measured` : 'Collecting days', c: 'var(--blue)' }),
    tile({ id: 'gb', icon: '🎯', title: 'Under cap', value: capsAll ? pct(capsOk / capsAll) : '–', sub: `finished days, ${spanLabel(30)}`, c: 'var(--accent-2)' })])}
  ${group('Your patterns', insights().map(p => row(p.need != null ? { icon: p.em, title: p.title, sub: p.short, chev: false } : { id: 'pattern', p: { k: p.k }, icon: p.em, title: p.title, sub: p.short })), 'pat')}
  <button class="card tap cal-s" data-key="i-pdf" data-act="wk-pdf"><span class="em">📄</span><span class="grow small"><b>Weekly report</b> <span class="faint">the last 7 days as a PDF to keep or send</span></span></button>
  ${group('Analysis & Review', [row({ id: 'self', icon: '🪞', title: 'Self-analysis', sub: `${st ? `Today ${st.v}${st.live ? ' so far' : ''}` : 'Your day, scored'}${nq ? ` · ${plural(nq, 'question')} waiting` : ' · best vs worst days, duty, your reasons'}`, value: nq ? `<span class="pill-n">${nq}</span>` : '' }),
    row({ id: 'plan', key: 'ins-plan', icon: '⏱', title: 'Plan vs actual', sub: 'How long things really take, and how late they start', value: '' }),
    row({ id: 'year', key: 'ins-year', icon: '📅', title: 'Your year', sub: 'Every day\'s score, trends, your best study hour', value: '' }),
    row({ id: 'journal', key: 'ins-journal', icon: '📖', title: 'Journal', sub: (n => `${n ? `${n} ${n === 1 ? 'night' : 'nights'} in a row` : 'A page a night'} · what your pages keep coming back to`)(jStreak()), value: '' }),
    row({ id: 'ach', key: 'ins-ach', icon: '🏆', title: 'Achievements', sub: 'What you\'ve earned, and what\'s close', value: '' })], 'in-g1')}
  ${group('Systems & Habits', [row({ id: 'flow', key: 'ins-blocks', icon: '🌊', title: 'Flow', sub: 'Today as it moves: on time, late or missed', value: '' }),
    row({ id: 'gb', key: 'ins-gb', icon: '⚖️', title: 'Good and bad habits', sub: (x => x.sinkN ? `Time sinks today ${dur(x.sink)}${x.sinkOver > 0 ? `, ${dur(x.sinkOver)} past the allowance` : ''} · choose what counts` : 'Choose which groups build you and which are time sinks')(fx(today())), value: '' }),
    row({ id: 'rules', key: 'ins-rules', icon: '📌', title: 'Rules for tomorrow', sub: (L => L.length ? `Today: ${h(L[0].text)}${L.length > 1 ? ` +${L.length - 1}` : ''}` : 'Decide at night, see it first thing, kept or broken counted')(rulesOn()), value: '' }),
    row({ id: 'home', key: 'ins-home', icon: '🧺', title: 'Room, laundry & nights', sub: 'Chores as a rhythm, and a wind-down before shutdown', value: '' }),
    row({ id: 'people', key: 'ins-people', icon: '🤝', title: 'People', sub: (n => n ? `${plural(n, 'person', 'people')} due a call` : 'Who you keep in touch with, and how often')(peopleDue()), value: '' })], 'in-g2')}`;
  return `${tabs}
  ${due ? group('', [row({ act: 'i-review', data: `data-v="${due}"`, icon: '🗓️', title: 'Week review', sub: 'Five minutes: this week vs last, one change', chev: true })], 'rev') : ''}
  ${inspector(d)}
  <div class="ins-tel-cell ins-ring" data-key="ins-ring">${renderScoreRing(d, 'in-sr')}</div>
  ${breakdownCard(d)}
  ${rd.length ? `<div class="card brief" data-key="i-brief"><div class="br-h"><b>What your data says</b><span class="faint small">${rd.length} ${rd.length === 1 ? 'thing' : 'things'}, clearest first</span></div>${rd.map((x, i) => `<div class="br-r" data-key="ib-${i}"><span class="em">${x.i}</span><p class="small">${x.t}</p>${x.go ? `<button class="iconbtn sm br-go" ${go(x.go, x.p)} aria-label="More">›</button>` : ''}</div>`).join('')}</div>` : ''}
  ${insightsDriversCard(t)}
  ${cleanCard()}`;
}
export function render() { return `${topBar('Insights', 'From your own data only')}${insightsBody()}`; }
// The last 14 days as squares, for a tile.
const heatStrip = list => `<span class="hstrip">${list.map(d => { const tr = tracked(d), p = tr ? dayPct(d) : 0; return `<i style="${tr && p ? `background:rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})` : ''}"></i>`; }).join('')}</span>`;
const weekStack = tot => { const cats = active('moments').filter(m => tot[m.id]), all = cats.reduce((a, m) => a + tot[m.id], 0) || 1; return `<span class="stack">${cats.map(m => `<i style="width:${(tot[m.id] / all * 100).toFixed(1)}%;background:${m.color}"></i>`).join('')}</span>`; };

/* ---------- screens ---------- */
SECTIONS.insights = { title: () => 'Insights', render: () => insightsBody() };
SECTIONS.pattern = { title: p => insights().find(x => x.k === p.k)?.title || 'Pattern', render(p) {
  const x = insights().find(y => y.k === p.k); if (!x) return '<div class="empty">Not enough data for this one yet.</div>';
  const fmt = x.fmt || insF1;
  const pic = x.rates ? card(bars(x.rates, { color: 'var(--bad)', hi: x.rates.indexOf(Math.max(...x.rates)), label: i => WDAYS[i], tip: v => `${insF1(v)} slips a day` }) + `<div class="ch-x" style="--n:7">${DOW.map(dw => `<span>${dw[0]}</span>`).join('')}</div>`, 'pt-w')
    : x.c && x.c.need == null ? card(versus([x.A, x.c.a, `${x.c.na} days`], [x.B, x.c.b, `${x.c.nb} days`], fmt) + `<div class="small muted" style="margin-top:8px">${x.unit}</div>`, 'pt-v')
    : x.c ? card(`<div class="kv small"><span class="muted">${x.A}</span><span class="num">${x.c.na} days</span><span class="muted">${x.B}</span><span class="num">${x.c.nb} days</span></div>`, 'pt-n') : '';
  return `${card(`<p style="margin:0;line-height:1.5">${x.text}</p>`, 'pt-t')}${pic}
    ${note('From your last 45 tracked days. Each side needs 3+ days before DayPulse says anything.')}
    ${related([x.go, ...insights().filter(y => y.k !== x.k).slice(0, 2).map(y => ['pattern', { k: y.k }, y.em, y.title, y.short])])}`;
} };

SECTIONS.consistency = { title: () => 'Consistency', render() {
  const t = today(), D = range(30), tdays = D.filter(tracked), full = tdays.filter(d => dayPct(d) >= 0.999).length, a = insAvg(tdays.map(dayPct));
  let run = 0, best = 0; for (const d of D) { if (tracked(d) && dayPct(d) >= 0.999) best = Math.max(best, ++run); else if (d !== t) run = 0; }
  const wk = [0, 0, 0, 0, 0, 0, 0].map((_, i) => insAvg(tdays.filter(d => parseD(d).getDay() === i).map(dayPct)));
  return `${stats([[`${full}/${tdays.length}`, 'full days'], [pct(a), 'average day'], [best, 'best run']])}
    ${sec(spanLabel(30) === '30d' ? '30 days' : spanLabel(30))}${card(`<div class="heat">${D.map(d => { const tr = tracked(d), p = tr ? dayPct(d) : 0; return `<i class="${d === t ? 't ' : ''}${tr ? '' : d < S.settings.start ? 'pre' : 'gap'}" style="background:${tr && p ? `rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})` : ''}" title="${fmtDay(d)} ${tr ? `${Math.round(p * 100)}%` : 'no data'}" ${go('day', { d })}></i>`; }).join('')}</div>${xrange(D)}`, 'heat')}
    ${sec('By weekday')}${card(bars(wk.map(v => v == null ? null : Math.round(v * 100)), { color: 'var(--accent)', hi: wk.indexOf(Math.min(...wk.filter(v => v != null))), max: 100, label: i => WDAYS[i], tip: v => `${v}% average` }) + `<div class="ch-x" style="--n:7">${DOW.map(dw => `<span>${dw[0]}</span>`).join('')}</div>`, 'cwk')}
    ${note('A Low-Battery day is full when the Floor is done; a Full-Build day also counts the reps. Days the app was never opened are left out, not counted as zero.')}
    ${related([['calendar', { m: t.slice(0, 7) }, '🗓️', 'All your days', 'A calendar of every day'], ['floor', null, '🧱', 'The Floor'], ['pattern', { k: 'floor' }, '🧹', 'The Floor vs mood']])}`;
} };

SECTIONS.hours = { title: () => 'Your week', render() {
  const D = range(7), tot = {}; let unm = 0;
  for (const d of D) { const L = paint(d); for (const [k, v] of Object.entries(L.totals)) tot[k] = (tot[k] || 0) + v; if (tracked(d)) unm += L.unmapped; }
  const cats = active('moments').filter(m => tot[m.id]).sort((a, b) => tot[b.id] - tot[a.id]);
  // Sleep as the Health app counts it: each night's total, not minutes per calendar day.
  const nights7 = D.reduce((a, d) => { const s = sleepHours(d); return s ? { sum: a.sum + s.h * 60, n: a.n + 1 } : a; }, { sum: 0, n: 0 });
  return `${card(weekStack(tot).replace('class="stack"', 'class="stack lg"'), 'hw-s')}
    ${group('Time by group · Last 7 days', cats.map(m => m.id === 'sleep' && nights7.n ? row({ id: 'sleep', key: 'r-sleep7', icon: h(m.icon), title: h(showName(m)), sub: `${dur(nights7.sum / nights7.n)} a night, ${nights7.n} ${nights7.n === 1 ? 'night' : 'nights'}`, value: dur(nights7.sum) })
      : row({ id: 'moment', p: { id: m.id }, icon: h(m.icon), title: h(showName(m)), sub: `${dur(tot[m.id] / 7)} a day`, value: dur(tot[m.id]) })).concat(tot.inbed ? [row({ id: 'sleep', key: 'inbed', icon: '🛏️', title: 'In bed, awake', sub: `${dur(tot.inbed / 7)} a day, beyond Watch sleep`, value: dur(tot.inbed) })] : [], unm ? [row({ key: 'unm', icon: '·', title: 'Unmapped', value: dur(unm), chev: false })] : []), 'hw-l')}
    ${note(pgLinked() ? 'Sleep, duty and study come straight from PG27.' : '')}
    ${related([['day', { d: today() }, '🗺️', 'Today on the Map'], ['study', null, '📚', 'NEET PG study']])}`;
} };

SECTIONS.moment = { title: p => { const m = active('moments').find(x => x.id === p.id); return m ? h(showName(m)) : 'Category'; }, render(p) {
  const m = active('moments').find(x => x.id === p.id); if (!m) return '<div class="empty">Not a group any more.</div>';
  const L = days(14), v = L.map(d => tracked(d) || d === today() ? paint(d).totals[m.id] || 0 : null), a = insAvg(v.slice(0, -1).filter(x => x != null));
  const entries = m.vault ? [] : S.blocks.filter(b => b.c === m.id).sort((x, y) => y.a - x.a).slice(0, 30);
  const entCard = entries.length ? `${sec('Today & recent entries', 'mo-eh')}<div class="card flush" data-key="mo-ent">${entries.map(b => {
    const d = dayOf(b.a), mins = Math.max(1, Math.round(((b.b ?? Date.now()) - b.a) / 6e4)), dLab = d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDay(d);
    const span = `${hm(minOfDay(b.a))}–${b.b == null ? 'now' : hm(minOfDay(b.b))}`;
    return `<div class="frow" data-key="mo-e-${h(b.id)}"><button class="row" data-act="mo-bedit" data-id="${h(b.id)}" data-d="${d}"><span class="em">${h(m.icon || '⏱')}</span><span class="grow"><div class="t">${h(dLab)} · ${span}</div>${b.note ? `<div class="s">${h(b.note)}</div>` : ''}</span><span class="rv num">${b.b == null ? 'running' : dur(mins)}</span></button><button class="fx" data-act="mo-bdel" data-id="${h(b.id)}" aria-label="Delete entry">×</button></div>`;
  }).join('')}</div>` : '';
  return `${stats([[dur(v[v.length - 1] || 0), 'today'], [a == null ? '–' : dur(a), 'a day, 2 weeks'], [v.filter(x => x).length, 'days with it']])}
    ${sec('14 days')}${card(bars(v, { dayList: L, color: m.color, fmt: dur }), 'mo-b')}
    ${entCard}
    ${related([['hours', null, '⏱️', 'Your week'], ['day', { d: today() }, '🗓️', 'Today on the Map']])}`;
} };

ACT['i-review'] = el => openReview(el.dataset.v);
ACT['i-exp-start'] = el => { startExp(el.dataset.h, el.dataset.t); haptic(2); commit(); toast('Experiment on. Day 1 of 7.'); };
ACT['i-exp-end'] = el => { endExp(el.dataset.v === '1'); haptic(); commit(); toast(el.dataset.v === '1' ? 'Kept. It\'s part of your plan now.' : 'Experiment ended.'); };
ACT['i-trig-edit'] = () => openEditor('triggers');
ACT['mo-bedit'] = el => openBlockEdit(el.dataset.id, el.dataset.d);
ACT['mo-bdel'] = el => {
  const b = S.blocks.find(x => x.id === el.dataset.id); if (!b) return;
  const copy = { ...b }; removeBlock(b.id); haptic(); commit();
  toast('Entry deleted', () => { delete S.gone[copy.id]; S.blocks.push(copy); S.blocks.sort((p, q) => p.a - q.a); commit(); });
};
export const _i = { ICON, sumOn, habit, peekDay };
ACT['wk-pdf'] = () => import('../report.js').then(m => { haptic(); if (!m.shareReport()) toast('Allow pop-ups to print the report'); });

// ── Merged from views/self.js (9.80) ──
// Self-analysis: the day scored against the doctor you're building, today against your usual, best
// days against worst, what makes a good day, duty attendance, the questions each day raises (and
// the reasons that keep coming back), and twelve weeks side by side. Your own data only.

const ord = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const say = (t, key) => card(`<p class="small" style="margin:0;line-height:1.5">${t}</p>`, key);
const PART_GO = { duty: ['sa-duty', null], study: ['study', null], habits: ['gb', null], sleep: ['sleep', null], gym: ['gym', null], fuel: ['fuel', null], clean: ['floor', null], screen: ['screen', null], sink: ['gb', null] };
const PART_M = { duty: 'duty', study: 'study', habits: 'slips', sleep: 'sleep', gym: 'gym', fuel: 'protein', clean: 'floor', screen: 'screen', sink: 'sink' };
function dayNav(s, d, key) {
  const prev = addDays(d, -1), next = addDays(d, 1), t = today();
  const b = (x, lab, on) => on ? `<button class="btn sm" data-act="s-rep" data-s="${s}" data-p="${h(JSON.stringify({ d: x }))}">${lab}</button>` : `<button class="btn sm" disabled>${lab}</button>`;
  return `<div class="btns" data-key="${key}">${b(prev, `‹ ${dayName(prev)}`, prev >= S.settings.start)}${next <= t ? b(next, `${next === t ? 'Today' : dayName(next)} ›`, true) : ''}</div>`;
}
// The score and what it's made of, each part a bar and a link to its own screen.
function partsCard(s, key) {
  if (!s) return say('Nothing to score yet for this day.', key);
  return card(`<div class="hstack"><span class="big num ${scoreTone(s.v)}">${s.v}<small class="muted" style="font-size:15px"> / 100${s.live ? ' so far' : ''}</small></span></div>
    <div class="sx-parts">${s.parts.map(x => `<button class="sx-p" ${go(...PART_GO[x.k])}><span>${x.i} ${x.n}</span><small class="muted">${x.txt}</small>${bar(x.v, x.v >= 0.9 ? '' : x.v >= 0.5 ? 'warn' : 'bad')}</button>`).join('')}</div>`, key);
}

/* ---------- a question and its answer ---------- */
// Tap the reasons that are true (as many as you like), add a line if you want.
export function qaBlock(d, q) {
  const a = answerOf(d, q.id) || { c: [] }, on = new Set(a.c || []), done = answered(a);
  return card(`<p class="small" style="margin:0 0 10px;line-height:1.45"><b>${h(q.i)} ${h(q.q)}</b>${done ? ' <span class="good-t">✓</span>' : ''}</p>
    <div class="chips flat draft" style="margin-bottom:10px">${q.c.map((c, i) => `<button class="chip${on.has(c) ? ' on' : ''}" data-act="qa-c" data-d="${d}" data-q="${h(q.id)}" data-i="${i}">${h(c)}</button>`).join('')}</div>
    <input class="in" data-in="qa-t" data-d="${d}" data-q="${h(q.id)}" value="${h(qaText(d, q.id))}" placeholder="In your own words (optional)" maxlength="300">`, `qa-${q.id}-${d}`);
}
ACT['qa-c'] = el => {
  const d = el.dataset.d, q = questions(d).find(x => x.id === el.dataset.q), c = q?.c[+el.dataset.i]; if (!c || d > today()) return;
  const r = day(d), cur = r.qa?.[q.id] || { c: [] }, set = new Set(cur.c || []);
  if (set.has(c)) set.delete(c); else set.add(c);
  r.qa = { ...(r.qa || {}), [q.id]: { ...cur, c: [...set], at: Date.now() } }; stampDay(d); haptic(); commit();
};
let qaT = null;
INPUT['qa-t'] = el => {
  const d = el.dataset.d, id = el.dataset.q, v = el.value.slice(0, 300); if (!d || d > today()) return;
  if (S.settings.privLocal) { P.qa = { ...(P.qa || {}) }; P.qa[d] = { ...(P.qa[d] || {}), [id]: v }; savePriv(); const r = day(d); r.qa = { ...(r.qa || {}), [id]: { ...(r.qa?.[id] || { c: [] }), at: Date.now() } }; }
  else { const r = day(d); r.qa = { ...(r.qa || {}), [id]: { ...(r.qa?.[id] || { c: [] }), t: v, at: Date.now() } }; }
  stampDay(d); clearTimeout(qaT); qaT = setTimeout(() => commit(), 700);
};

/* ---------- the hub ---------- */
SECTIONS.self = {
  title: () => 'Self-analysis',
  render() {
    const t = today(), y = addDays(t, -1), s = score(t), sy = score(y), past = pastDays(30).map(d => ({ d, v: score(d)?.v })).filter(x => x.v != null);
    const a30 = avg(past.map(x => x.v)), best = past.slice().sort((a, b) => b.v - a.v)[0], rank = sy ? past.filter(x => x.v > sy.v).length + 1 : null;
    const qT = openQs(t), qY = openQs(y), W = dutyLog(30), R = reasons(90), rk = Object.entries(R).filter(([k]) => QL[k]).sort((a, b) => b[1].n - a[1].n)[0]; // only reasons this version knows (an old or newer answer is skipped)
    const hd = drivers('score'), top = hd?.ok.find(x => strength(x.eff) !== 'none');
    const line = sy && a30 != null ? `Yesterday scored <b class="${scoreTone(sy.v)}">${sy.v}</b>, ${past.length < 5 ? `${plural(past.length, 'finished day')} so far` : rank === 1 ? 'your best day of the month' : `${ord(rank)} best of ${past.length}`}. Your usual is ${Math.round(a30)}.` : 'Each finished day gets a score out of 100: duty, study, the caps, sleep, gym, fuel, the Floor and screens.';
    return `${stats([[s ? s.v : '–', 'today so far', scoreTone(s?.v)], [sy ? sy.v : '–', 'yesterday', scoreTone(sy?.v)], [a30 == null ? '–' : Math.round(a30), 'usual, 30 days'], [best ? best.v : '–', 'best, 30 days']])}
      ${say(line, 'sa-l')}
      ${qT.length || qY.length ? group('', [qT.length ? row({ id: 'sa-q', p: { d: t }, key: 'sa-qt', icon: '💬', title: `${plural(qT.length, 'question')} about today`, sub: h(qT[0].q) }) : '', qY.length ? row({ id: 'sa-q', p: { d: y }, key: 'sa-qy', icon: '💬', title: `${plural(qY.length, 'question')} about yesterday`, sub: h(qY[0].q) }) : ''], 'sa-qs') : ''}
      ${sec('Today so far')}${partsCard(s, 'sa-t')}
      ${group('Look at yourself', [
        row({ id: 'sa-day', p: { d: t }, key: 'sa-1', icon: '🪞', title: 'Today against your usual', sub: 'Every number, next to what\'s normal for you' }),
        row({ id: 'sa-score', key: 'sa-2', icon: '📊', title: 'Your score, 60 days', sub: 'Which part pulls it down most' }),
        bestWorst(30).need ? '' : row({ id: 'sa-best', key: 'sa-3', icon: '🏆', title: 'Best days vs worst days', sub: 'What your best days have that your worst don\'t' }),
        row({ id: 'ctx', p: { m: 'score' }, key: 'sa-4', icon: '🧩', title: 'What makes a good day', sub: top ? `${top.F.yes}: ${Math.round(top.a)} vs ${Math.round(top.b)}` : 'Sleep, duty, gym, screens, the night before…' }),
        row({ id: 'sa-duty', key: 'sa-5', icon: '🩺', title: 'Duty attendance', sub: W.rows.length ? `${W.rate == null ? 'No answers yet' : `${pct(W.rate)} attended`} · ${plural(W.missed, 'missed day')}, 30 days` : 'Plan duty in PG27 and answer after it', value: W.missed ? `<b class="bad-t">${W.missed}</b>` : '' }),
        row({ id: 'sa-why', key: 'sa-6', icon: '💬', title: 'Your reasons', sub: rk ? `${QL[rk[0]][1]}: ${topReason(rk[1]) ? `${h(topReason(rk[1])[0])} ×${topReason(rk[1])[1]}` : `${rk[1].n} answers`}` : 'Answer the day\'s questions and the patterns show here' }),
        row({ id: 'sa-trend', key: 'sa-7', icon: '📈', title: '12 weeks', sub: 'Score, duty, study, gym, sleep, fuel, screens, slips' }),
      ], 'sa-look')}
      ${group('Every habit, in depth', [
        ...active('habits').filter(visible).map(hb => row({ id: 'watch', p: { id: hb.id }, key: `sa-h-${hb.id}`, icon: h(hb.icon), title: h(showName(hb)), sub: 'Day, when, why, context, costs, gaps, progress, reduce' })),
        row({ id: 'study', key: 'sa-g-s', icon: '📚', title: 'NEET PG study' }), row({ id: 'gym', key: 'sa-g-g', icon: '🏋️', title: 'Gym' }), row({ id: 'fuel', key: 'sa-g-f', icon: '🍗', title: 'Fuel' }),
        row({ id: 'sleep', key: 'sa-g-sl', icon: '😴', title: 'Sleep' }), row({ id: 'floor', key: 'sa-g-fl', icon: '🧼', title: 'The Floor', sub: 'Each item has its own screen' }),
      ], 'sa-all')}
      ${note('The score counts duty double: a missed duty day can extend the internship. Study and the caps count one and a half; sleep, gym, fuel and the Floor one each; screens half. Only what applies to the day counts.')}`;
  },
};

/* ---------- one day against your usual ---------- */
SECTIONS['sa-day'] = {
  title: p => { const d = p.d || today(); return d === today() ? 'Today vs your usual' : `${dayName(d)} vs your usual`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), s = score(d), db = peekDay(d)?.debrief, qs = questions(d);
    const rows = ROWS().map(([id, i, name, val, fmt, good, link]) => {
      const v = val(d), u = usualOf(val, d); if (v == null && u == null) return '';
      const diff = v != null && u != null ? v - u : null, tone = diff == null || Math.abs(diff) < 1e-9 || !good ? '' : (diff > 0) === (good > 0) ? 'good-t' : 'bad-t';
      const lk = link ? (link[0] === 'hday' ? ['hday', { ...link[1], d }] : link) : null;
      return row({ id: lk?.[0], p: lk?.[1], key: `sd-${id}`, icon: h(i), title: h(name), sub: u == null ? 'Not enough days for a usual yet' : `Usual ${fmt(u)}`, value: `<b class="num ${tone}">${v == null ? '–' : fmt(v)}</b>`, chev: !!lk });
    });
    return `${dayNav('sa-day', d, 'sd-nav')}
      ${partsCard(s, 'sd-s')}
      ${group('Against your usual', rows, 'sd-r')}
      ${db && (db.win || db.hard || db.first) ? `${sec('Night Debrief')}${card(`<div class="kv small">${db.win ? `<span class="muted">Win</span><span>${h(db.win)}</span>` : ''}${db.hard ? `<span class="muted">Hard</span><span>${h(db.hard)}</span>` : ''}${db.first ? `<span class="muted">Next move</span><span>${h(db.first)}</span>` : ''}</div>`, 'sd-db')}` : ''}
      ${qs.length ? `${sec('Questions this day raised')}${qs.map(q => qaBlock(d, q)).join('')}` : ''}
      ${note('Usual = the middle value of the 28 days before it that have one, so one wild day can\'t move it.')}
      ${related([['day', { d }, '🗺️', `Everything on ${dayName(d)}`], ['sa-best', null, '🏆', 'Best days vs worst days']])}`;
  },
};

/* ---------- the score over time ---------- */
SECTIONS['sa-score'] = {
  title: () => 'Your score',
  render() {
    const t = today(), L = daysBack(60, t), v = L.map(d => score(d)?.v ?? null), past = pastDays(30), parts = {};
    for (const d of past) for (const x of score(d)?.parts || []) (parts[x.k] = parts[x.k] || []).push(x.v);
    const pr = PARTS.filter(([k]) => parts[k]?.length).map(([k, i, n]) => ({ k, i, n, v: avg(parts[k]), days: parts[k].length })).sort((a, b) => a.v - b.v);
    const wd = [0, 1, 2, 3, 4, 5, 6].map(i => { const x = past.filter(d => parseD(d).getDay() === i).map(d => score(d)?.v).filter(y => y != null); return x.length ? Math.round(avg(x)) : null; });
    const wk = [1, 2, 3, 4, 5, 6, 0].map(i => wd[i]), lo = pr[0];
    return `${sec('60 days', 'ss60', 'out of 100')}${card(bars(v, { goal: 75, dayList: L, color: 'var(--accent)', max: 100, tip: y => `${y} / 100`, open: i => v[i] != null ? ['sa-day', { d: L[i] }] : null }), 'ss-b')}
      ${lo ? say(`The part that pulls your days down most: <b>${lo.i} ${lo.n}</b>, ${pct(lo.v)} on average over ${plural(lo.days, 'day')}.`, 'ss-lo') : ''}
      ${group('Each part, 30 days', pr.map(x => row({ id: 'ctx', p: { m: PART_M[x.k] }, key: `sp-${x.k}`, icon: x.i, title: x.n, sub: `${bar(x.v, x.v >= 0.8 ? '' : x.v >= 0.5 ? 'warn' : 'bad')}`, value: pct(x.v) })), 'ss-p')}
      ${past.length >= 14 ? `${sec('By weekday')}${card(bars(wk, { color: 'var(--accent)', max: 100, hi: wk.indexOf(Math.min(...wk.filter(y => y != null))), label: i => ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][i], tip: y => `${y} on average` }) + `<div class="ch-x" style="--n:7">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div>`, 'ss-w')}` : ''}
      ${note('75 and up is a strong day. Tap a bar for that day against your usual; tap a part for what moves it.')}`;
  },
};

/* ---------- best days vs worst days ---------- */
SECTIONS['sa-best'] = {
  title: () => 'Best vs worst days',
  render() {
    const B = bestWorst(30); if (B.need) return say(`Needs ${plural(B.need, 'more finished day')} with a score.`, 'sb-n');
    const big = B.rows.filter(r => Math.abs(r.eff) >= 0.5).slice(0, 3);
    const line = big.length ? `On your best days: ${big.map(r => `${r.name.toLowerCase()} <b>${r.fmt(r.a)}</b> (vs ${r.fmt(r.b)})`).join(', ')}.` : 'Your best and worst days look alike on most counts so far.';
    const dr = (list, key) => list.map(x => row({ id: 'sa-day', p: { d: x.d }, key: `${key}-${x.d}`, title: dayName(x.d), value: `<b class="${scoreTone(x.s)}">${x.s}</b>` }));
    return `${stats([[Math.round(avg(B.best.map(x => x.s))), `your best ${B.k}`, 'good-t'], [Math.round(avg(B.worst.map(x => x.s))), `your worst ${B.k}`, 'bad-t'], [B.days, 'days scored']])}
      ${say(line, 'sb-l')}
      ${group('Best vs worst', B.rows.slice(0, 12).map(r => row({ id: r.go?.[0] === 'hday' ? 'watch' : r.go?.[0], p: r.go?.[0] === 'hday' ? { id: r.go[1].id } : r.go?.[1], key: `sbr-${r.id}`, icon: h(r.i), title: h(r.name), sub: `Best: ${r.fmt(r.a)} · worst: ${r.fmt(r.b)}`, value: strength(r.eff) === 'none' ? '<small class="muted">same</small>' : `<small class="${r.eff > 0 ? 'good-t' : 'bad-t'}">${strength(r.eff)}</small>`, chev: !!r.go })), 'sb-r')}
      ${group(`Your best ${B.k}`, dr(B.best, 'sbb'), 'sb-b')}
      ${group(`Your worst ${B.k}`, dr(B.worst, 'sbw'), 'sb-w')}
      ${note('From your last 30 finished days. "Strong" means the gap is large next to how much that number usually moves.')}
      ${related([['ctx', { m: 'score' }, '🧩', 'What makes a good day'], ['sa-score', null, '📊', 'Your score, 60 days']])}`;
  },
};

/* ---------- the day's questions ---------- */
SECTIONS['sa-q'] = {
  title: p => { const d = p.d || today(); return d === today() ? 'About today' : `About ${dayName(d)}`; },
  render(p) {
    const d = p.d && p.d <= today() ? p.d : today(), qs = questions(d), open = qs.filter(q => !answered(answerOf(d, q.id))).length;
    return `${dayNav('sa-q', d, 'sq-nav')}
      ${qs.length ? say(open ? `${plural(open, 'question')} from what the day's numbers show. Tap what's true; it takes a minute.` : 'All answered. They add up under Your reasons.', 'sq-l') : say('Nothing stood out. A steady day raises no questions.', 'sq-0')}
      ${qs.map(q => qaBlock(d, q)).join('')}
      ${note('Never about the private habit. The words you type stay on this phone while "private notes" is on in Settings.')}
      ${related([['sa-why', null, '💬', 'Your reasons'], ['sa-day', { d }, '🪞', `${dayName(d)} against your usual`]])}`;
  },
};

/* ---------- the reasons that keep coming back ---------- */
SECTIONS['sa-why'] = {
  title: () => 'Your reasons',
  render() {
    const R = reasons(90), ks = Object.keys(QL).filter(k => R[k]);
    if (!ks.length) return `${say('Each day raises a few questions from its own numbers: a missed duty, a short night, a habit over cap. Answer them (a tap is enough) and the reasons that keep coming back show up here.', 'sw-e')}${related([['sa-q', { d: today() }, '💬', 'Questions about today']])}`;
    return `${group('90 days', ks.map(k => { const top = Object.entries(R[k].c).sort((a, b) => b[1] - a[1]).slice(0, 3); return row({ id: 'sa-reason', p: { k }, key: `sw-${k}`, icon: QL[k][0], title: QL[k][1], sub: top.length ? top.map(([c, n]) => `${h(c)} ×${n}`).join(' · ') : 'Only your own words so far', value: plural(R[k].n, 'day') }); }), 'sw-l')}
      ${note('The reason that keeps coming back is the one to plan for. Write its fix as a rule under the habit\'s Reduce screen, or as the plan for a trigger.')}`;
  },
};
SECTIONS['sa-reason'] = {
  title: p => QL[p.k]?.[1] || 'Reasons',
  render(p) {
    const R = reasons(90)[p.k]; if (!R) return '<div class="empty">No answers yet.</div>';
    const list = Object.entries(R.c).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...list.map(x => x[1])), stealth = S.settings.stealth;
    const hbs = Object.entries(R.hb || {}).map(([id, n]) => [active('habits').find(x => x.id === id), n]).filter(([x]) => visible(x));
    return `${list.length ? card(`<div class="bars">${list.map(([c, n]) => `<div class="r"><span>${h(c)}</span><div class="pbar"><i style="transform:scaleX(${(n / max).toFixed(3)})"></i></div><b class="num">${n}</b></div>`).join('')}</div>`, 'sr-b') : ''}
      ${hbs.length ? group('Which habit', hbs.map(([x, n]) => row({ id: 'watch', p: { id: x.id }, key: `srh-${x.id}`, icon: h(x.icon), title: h(showName(x)), value: n })), 'sr-h') : ''}
      ${group('The days', R.days.map(d => { const ids = Object.keys(peekDay(d)?.qa || {}).filter(id => id.split(':')[0] === p.k); const c = ids.flatMap(id => answerOf(d, id)?.c || []), t = ids.map(id => qaText(d, id)).filter(Boolean).join(' · '); return row({ id: 'sa-day', p: { d }, key: `srd-${d}`, title: dayName(d), sub: [c.map(h).join(', '), t ? (stealth ? '“•••” (open the day to read)' : `“${h(t)}”`) : ''].filter(Boolean).join(' — ') }); }), 'sr-d')}
      ${related([['sa-why', null, '💬', 'All your reasons']])}`;
  },
};

/* ---------- twelve weeks side by side ---------- */
SECTIONS['sa-trend'] = {
  title: () => '12 weeks',
  render() {
    const W = weeks12(), cur = W[W.length - 1], old = W[W.length - 5];
    const M = [
      ['score', '⭐', 'Day score', w => w.score, v => String(Math.round(v)), 1, ['sa-score', null]],
      ['duty', '🩺', 'Duty attended', w => w.duty, pctOf, 1, ['sa-duty', null]],
      ['study', '📚', 'Study, the week', w => w.study, dur, 1, ['study', null]],
      ['gym', '🏋️', 'Gym days', w => w.gym, v => String(Math.round(v)), 1, ['gym', null]],
      ['sleep', '😴', 'Sleep a night', w => w.sleep, v => dur(v * 60), 1, ['sleep', null]],
      ['protein', '🍗', 'Protein a day', w => w.protein, v => `${Math.round(v)} g`, 1, ['fuel', null]],
      ['floor', '🧼', 'The Floor', w => w.floor, pctOf, 1, ['floor', null]],
      ['screen', '📱', 'Screens a day', w => w.screen, dur, -1, ['screen', null]],
      ['slips', '🎯', 'Slips a day', w => w.slips, f1, -1, ['triggers', null]],
      ['weight', '⚖️', 'Weight', w => w.weight, v => `${f1(v)} kg`, 1, ['weight', null]],
    ];
    const rows = M.map(([k, i, n, val, fmt, good, link]) => {
      const vals = W.map(val), a = cur && cur.n ? val(cur) : null, b = old && old.n ? val(old) : null; if (vals.every(v => v == null)) return '';
      const tone = a == null || b == null || Math.abs(a - b) < 1e-9 ? '' : (a > b) === (good > 0) ? 'good-t' : 'bad-t';
      return row({ id: link[0], p: link[1], key: `st-${k}`, icon: i, title: n, sub: `${mini(vals.map(v => v == null ? 0 : v), good > 0 ? 'var(--accent)' : 'var(--bad)')} ${b == null ? '' : `4 weeks ago ${fmt(b)}`}`, value: `<b class="num ${tone}">${a == null ? '–' : fmt(a)}</b>` });
    });
    return `${say('This week (so far, finished days only) in bold, four weeks ago beside it, and twelve weeks of bars. Green is the right way.', 'st-l')}
      ${group('', rows, 'st-r')}
      ${related([['hours', null, '⏱️', 'Your week, hour by hour'], ['consistency', null, '🗓️', 'Consistency']])}`;
  },
};

/* ---------- duty attendance ---------- */
SECTIONS['sa-duty'] = {
  title: () => 'Duty attendance',
  render() {
    const W = dutyLog(90), D = drivers('duty'), bad = D?.ok.filter(s => s.eff < 0 && strength(s.eff) !== 'none') || [], R = reasons(90).duty;
    if (!pgLinked() && !W.rows.length) return card('<p class="small" style="margin:0 0 10px">Duty comes from PG27: plan it there and answer after it.</p><button class="btn sm primary" data-act="s-cloud">Open Settings → Cloud & PG27</button>', 'du-e');
    const L = W.rows.filter(r => r.d <= today()).slice(-42);
    const ctx = r => { const x = fx(r.d), y = fx(addDays(r.d, -1)), bits = []; if (x.sleep != null) bits.push(`${dur(x.sleep * 60)} sleep`); if (x.late >= 30) bits.push(`up ${dur(x.late)} late`); if (y.over) bits.push('over a cap the day before'); if (y.screen >= 120) bits.push(`${dur(y.screen)} screens the day before`); const a = answerOf(r.d, 'duty'); if (a?.c?.length) bits.push(`“${a.c.join(', ')}”`); else if (r.why) bits.push(`PG27: ${PG_WHY[r.why] || r.why}`); return bits.join(' · '); };
    const B = internBalance(), bf = B ? (B.limit ? Math.min(1, B.leaves / B.limit) : B.leaves ? 1 : 0) : 0;
    const lvTxt = B ? (B.leave0 ? `${B.leave0} before + ${B.postLeave} since (counted as present up to ${B.limit}). ` : B.leaves ? `Counted as present up to ${B.limit}. ` : '') : '';
    const mBreak = B?.missed0 ? ` (${B.missed0} before + ${B.postMissed} since)` : '';
    const extTxt = B ? (B.over
      ? B.missed && B.leaveOver
        ? `<b class="bad-t">+${plural(B.over, 'day')} extension</b> (${plural(B.missed, 'missed day')}${mBreak} + ${plural(B.leaveOver, 'extra leave')} over ${B.limit}): ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}.`
        : B.missed
          ? `<b class="bad-t">+${plural(B.over, 'day')} extension</b> from ${plural(B.missed, 'missed day')}${mBreak} (ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}). ${plural(B.left, 'allowed leave')} left.`
          : `<b class="bad-t">+${plural(B.over, 'day')} extension</b> (${plural(B.leaveOver, 'leave')} over ${B.limit}): ends later than ${B.end0 ? fmtDay(B.end0) : 'scheduled'}.`
      : `<b>${plural(B.left, 'allowed leave')} left</b>. No missed days.`) : '';
    const bal = B ? card(`<div class="ib ${B.over ? 'bad' : B.left <= 3 ? 'warn' : 'good'}"><div class="ib-n"><b class="num">${B.leaves}</b><span> of ${B.limit} allowed leaves</span>${B.end && !B.end0 ? `<span class="ib-end">🎓 ends ${fmtDay(B.end)}</span>` : ''}</div>
      <div class="ib-bar"><i style="width:${(bf * 100).toFixed(1)}%"></i>${B.leave0 && B.limit ? `<i class="b0" style="width:${(Math.min(1, B.leave0 / B.limit) * 100).toFixed(1)}%"></i>` : ''}</div>
      <p class="small" style="margin:8px 0 0">${lvTxt}${extTxt}${B.finishBy && B.end ? ` ${B.end <= B.finishBy ? `${plural(Math.round((parseD(B.finishBy) - parseD(B.end)) / 864e5), 'day')} to spare before ${fmtDay(B.finishBy)}.` : `<b class="bad-t">Past your ${fmtDay(B.finishBy)} cut-off.</b>`}` : ''}</p></div>`, 'du-ib') : '';
    return `${countCard()}${bal}${shiftsCard()}${stats([[W.rate == null ? '–' : pct(W.rate), 'attended, 90 days', W.rate >= 0.95 ? 'good-t' : W.rate < 0.85 ? 'bad-t' : 'warn-t'], [W.in, 'on duty'], [W.missed, 'missed', W.missed ? 'bad-t' : ''], [W.streak, 'in a row now']])}
      ${W.missed ? say(`<b class="bad-t">${plural(W.missed, 'missed day')}</b> in 90 days. Each one can extend the internship, so this screen is about the evening before as much as the morning.`, 'du-w') : W.in ? say('No missed duty in 90 days. Keep the evenings before duty the way they are.', 'du-g') : ''}
      ${W.open ? card(`<p class="small" style="margin:0">${plural(W.open, 'duty day')} still without an answer. <a class="link small" href="${pgUrl()}">Answer in PG27 ›</a></p>`, 'du-o') : ''}
      ${L.length ? `${sec('Duty days', 'dud', `last ${L.length}`)}${card(`<div class="du-cells">${L.map(r => `<i class="a-${r.a || 'open'}" title="${fmtDay(r.d)}" ${go('sa-day', { d: r.d })}></i>`).join('')}</div><div class="du-l"><span><i class="a-in"></i>On duty</span><span><i class="a-missed"></i>Missed</span><span><i class="a-leave"></i>Leave</span><span><i class="a-open"></i>No answer</span></div>`, 'du-b')}` : ''}
      ${W.miss.length ? group('The days you missed', W.miss.slice().reverse().map(r => row({ id: 'sa-day', p: { d: r.d }, key: `dm-${r.d}`, icon: '✕', title: dayName(r.d), sub: ctx(r) || 'Tap to see the day' })), 'du-m') : ''}
      ${bad.length ? group('What comes before a missed day', bad.map(s => row({ id: 'factor', p: { m: 'duty', f: s.F.id }, key: `dd-${s.F.id}`, icon: s.F.i, title: s.F.n, sub: `${s.F.yes}: ${pctOf(s.a)} attended · ${s.F.no.toLowerCase()}: ${pctOf(s.b)}` })), 'du-f') : ''}
      ${R ? group('Your reasons', Object.entries(R.c).sort((a, b) => b[1] - a[1]).map(([c, n]) => row({ id: 'sa-reason', p: { k: 'duty' }, key: `dr-${c}`, title: h(c), value: n })), 'du-r') : ''}
      ${note(`Attendance = days on duty out of days answered "on duty" or "missed" in PG27. Leave doesn't count against you. Sleep under ${f1(SG() - 1)} h the night before is the commonest thing to watch.`)}
      ${related([['rot', null, '🗂️', 'Rotations', rotLine() || 'Your postings and dates'], ['ctx', { m: 'duty' }, '🧩', 'Everything against attendance'], ['sa-why', null, '💬', 'Your reasons']])}`;
  },
};
// From the Night Debrief: straight to the day's questions.
ACT['db-qs'] = el => { closeSheet(); goTo('insights', 'sa-q', { d: el.dataset.d || today() }); };
export const _s = { DOW, toast };

// ── Merged from views/extra.js (9.80) ──
// 9.8: search across the app, achievements, your year (score heatmap, trends), journal stats and
// export, one-time tips, the app badge, accent colour and "what's new". Stealth rules hold
// everywhere: names come from showName (the vault habit stays an alias), journal words stay blurred
// in lists while Stealth is on.

const veil = s => S.settings.stealth ? `<span class="jblur">${s}</span>` : s;
const since = () => { const out = []; for (let d = today(); d >= S.settings.start && out.length < 400; d = addDays(d, -1)) out.push(d); return out; };
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/* ---------- search ---------- */
// Screens by name, every task you've planned (90 days), repeats, Floor items, habits and timers by
// the name you see, templates, and your journal pages.
const PLACES = [['journal', '📖', 'Journal'], ['flow', '🌊', 'Flow'], ['plan', '⏱', 'Plan vs actual'], ['repeats', '🔁', 'Repeats & chores'], ['self', '🪞', 'Self-analysis'], ['sa-duty', '🩺', 'Duty attendance'], ['ifs', '🔀', 'If-then plans'], ['rules', '📌', 'Rules for tomorrow'], ['fscore', '🎯', 'Focus score'], ['people', '🤝', 'People'], ['home', '🧺', 'Room, laundry & nights'], ['floor', '🧱', 'The Floor'], ['study', '📚', 'NEET PG study'], ['ach', '🏆', 'Achievements'], ['year', '📅', 'Your year'], ['jstats', '✍️', 'Writing & mood']];
let Q = '';
function results(q) {
  q = norm(q); if (q.length < 2) return '';
  const hit = s => norm(s).includes(q), out = [];
  const pl = PLACES.filter(x => routeOk(x[0]) && hit(x[2])).map(([id, i, t]) => row({ id, icon: i, title: h(t), key: `sq-p-${id}` }));
  const seen = new Map();
  for (let i = 0; i < 90; i++) { const d = addDays(today(), -i); for (const t of peekDay(d)?.tasks || []) if (hit(t.name) && !seen.has(norm(t.name))) seen.set(norm(t.name), { t, d }); }
  for (let i = 1; i <= 14; i++) { const d = addDays(today(), i); for (const t of peekDay(d)?.tasks || []) if (hit(t.name) && !seen.has(norm(t.name))) seen.set(norm(t.name), { t, d }); }
  const tk = [...seen.values()].slice(0, 12).map(({ t, d }) => row({ id: 'task', p: { id: `n:${norm(t.name)}` }, icon: h(t.icon || '🗒️'), title: h(t.name), sub: `${d === today() ? 'Today' : d > today() ? fmtDay(d) : `Last: ${fmtDay(d)}`}${t.est ? ` · ${dur(t.est)}` : ''}${t.note ? ` · ${h(clip(t.note, 40))}` : ''}`, key: `sq-t-${norm(t.name)}` }));
  const rp = (S.lists.repeats || []).filter(r => !r.archived && hit(r.name)).map(r => row({ act: 'rp-edit', data: `data-id="${r.id}"`, icon: h(r.icon || '🔁'), title: h(r.name), sub: 'Routine', key: `sq-r-${r.id}` }));
  const fl = active('floor').filter(f => hit(f.name)).map(f => row({ id: 'fitem', p: { id: f.id }, icon: h(f.icon || '🧱'), title: h(f.name), sub: 'The Floor', key: `sq-f-${f.id}` }));
  // habits and groups: matched and shown only by the name you see
  const hb = [...active('habits'), ...active('moments')].filter(x => hit(showName(x))).map(x => row({ act: 'sq-tab', data: `data-tab="${x.c != null || S.lists.moments.includes(x) ? 'flow' : 'control'}"`, icon: h(x.icon || '•'), title: h(showName(x)), sub: S.lists.moments.includes(x) ? 'Group' : 'Habit', key: `sq-h-${x.id}` }));
  const tp = (S.lists.tpl || []).filter(x => hit(x.name)).map(x => row({ act: 'tpl-open', data: `data-d="${today()}"`, icon: h(x.icon || '📋'), title: h(x.name), sub: `Template · ${plural(x.tasks.length, 'task')}`, key: `sq-tp-${x.id}` }));
  const jp = []; for (let i = 0; i < 400 && jp.length < 15; i++) { const d = addDays(today(), -i); if (d < S.settings.start) break; if (!written(d)) continue; const tx = textOf(d), k = norm(tx).indexOf(q); if (k < 0) continue; const raw = tx.replace(/\s+/g, ' '), j = Math.max(0, raw.toLowerCase().indexOf(Q.trim().toLowerCase().split(/\s+/)[0]) - 30); jp.push(row({ id: 'jday', p: { d }, icon: '📖', title: fmtDay(d), sub: veil(h(`${j > 0 ? '…' : ''}${clip(raw.slice(j), 90)}`)), key: `sq-j-${d}` })); }
  out.push(group('Screens', pl, 'sq-pl'), group('Tasks', tk, 'sq-tk'), group('Routines', rp, 'sq-rp'), group('The Floor', fl, 'sq-fl'), group('Habits & Categories', hb, 'sq-hb'), group('Templates', tp, 'sq-tp'), group('Journal', jp, 'sq-jp'));
  const r = out.filter(Boolean).join('');
  return r || `<p class="hint sq-none">Nothing for “${h(Q.trim())}”.</p>`;
}
SECTIONS.search = {
  title: () => 'Search',
  render() {
    setTimeout(() => { const i = document.querySelector('#view [data-in="sq"]'); if (i && document.activeElement !== i && !Q) i.focus(); }, 120);
    const recent = (S.ui.sq || []).slice(0, 6);
    return `<div class="sq-box" data-key="sq-box"><input class="in" type="search" data-in="sq" value="${h(Q)}" placeholder="Tasks, pages, habits, screens" autocomplete="off" enterkeyhint="search"></div>
      ${!Q && recent.length ? `<div class="chips flat" data-key="sq-rec" style="margin:0 0 12px">${recent.map(x => `<button class="chip" data-act="sq-q" data-v="${h(x)}">${h(x)}</button>`).join('')}</div>` : ''}
      <div data-key="sq-res" class="sq-res">${results(Q) || group('Go to', PLACES.filter(x => routeOk(x[0])).map(([id, i, t]) => row({ id, icon: i, title: h(t), key: `sq-g-${id}` })), 'sq-go')}</div>
      ${note(S.settings.stealth ? 'Stealth is on: journal lines stay blurred here, and private names show only as their alias.' : '')}`;
  },
};
let sqT = 0;
// Cleared: the Go to list and recent searches come back (a full redraw, as on open).
INPUT.sq = el => { Q = el.value; clearTimeout(sqT); sqT = setTimeout(() => { const r = document.querySelector('#view [data-key="sq-res"]'), hit = results(Q); if (!hit) { app.render(); return; } if (r) r.innerHTML = hit; }, 120); };
ACT['sq-q'] = el => { Q = el.dataset.v; app.render(); };
ACT['sq-tab'] = el => app.go(el.dataset.tab);
document.addEventListener('click', e => { if (Q.trim().length >= 2 && e.target.closest?.('#view [data-key="sq-res"] [data-act]')) { S.ui.sq = [Q.trim(), ...(S.ui.sq || []).filter(x => x !== Q.trim())].slice(0, 8); save({ quiet: true }); } }, true);

/* ---------- achievements ---------- */
// Earned from what really happened. Each has a goal; the first time it's met: confetti, once.
function counts() {
  const D = since(); let tasks = 0, gym = 0, study = 0, onTime = 0, pages = 0, wordsN = 0;
  const run = { floor: [0, 0], sleep: [0, 0], protein: [0, 0], duty: [0, 0], score: [0, 0], journal: [0, 0] };
  const bump = (k, ok) => { const r = run[k]; r[0] = ok ? r[0] + 1 : 0; r[1] = Math.max(r[1], r[0]); };
  for (const d of [...D].reverse()) {
    const x = fx(d), r = peekDay(d);
    tasks += (r?.tasks || []).filter(t => r.c?.[`t:${t.id}`]).length;
    if (x.gym) gym++; study += x.study || 0;
    if (d < today()) { bump('floor', floorPct(d) >= 1); bump('sleep', x.sleep != null && x.sleep >= 7); bump('protein', x.protein >= (+S.settings.proteinGoal || 140)); bump('score', (score(d)?.v || 0) >= 75); }
    if (x.att === 'in' || x.att === 'missed') bump('duty', x.att === 'in');
    bump('journal', written(d)); if (written(d)) { pages++; wordsN += words(d); }
    if (r?.c) onTime += Object.values(r.c).filter(v => v === 'ok').length;
  }
  return { tasks, gym, study: Math.round(study / 60), onTime, pages, words: wordsN, run };
}
const ACH = [
  ['t1', '✅', 'First one down', 'Tick a planned task', c => [c.tasks, 1]],
  ['t50', '🗂', 'Fifty done', '50 planned tasks ticked', c => [c.tasks, 50]],
  ['t250', '🏗', 'The builder', '250 planned tasks ticked', c => [c.tasks, 250]],
  ['ot10', '⏰', 'On the clock', '10 blocks started on time', c => [c.onTime, 10]],
  ['fl7', '🧱', 'Floor week', 'The whole Floor, 7 days in a row', c => [c.run.floor[1], 7]],
  ['fl30', '🏛', 'Foundation', 'The whole Floor, 30 days in a row', c => [c.run.floor[1], 30]],
  ['sl7', '😴', 'Slept like a doctor', '7 h or more, 7 nights in a row', c => [c.run.sleep[1], 7]],
  ['pr7', '🥩', 'Protein week', 'Protein goal 7 days in a row', c => [c.run.protein[1], 7]],
  ['gy10', '🏋️', 'Gym regular', '10 gym sessions', c => [c.gym, 10]],
  ['gy50', '🦍', 'Gym rat', '50 gym sessions', c => [c.gym, 50]],
  ['du20', '🩺', 'Showing up', '20 duty days in a row, none missed', c => [c.run.duty[1], 20]],
  ['st50', '📚', 'Fifty hours', '50 hours of NEET PG study', c => [c.study, 50]],
  ['st300', '🎯', 'Three hundred', '300 hours of NEET PG study', c => [c.study, 300]],
  ['jn7', '✍️', 'Seven pages', 'Write 7 nights in a row', c => [c.run.journal[1], 7]],
  ['jw10k', '📖', 'Ten thousand words', '10,000 words in your journal', c => [c.words, 10000]],
  ['sc5', '🔥', 'High-functioning', 'Day score 75+ five days in a row', c => [c.run.score[1], 5]],
];
let achMemo = { at: 0, v: null };
export function achievements(force) {
  if (!force && achMemo.v && Date.now() - achMemo.at < 6e4) return achMemo.v;
  const c = counts(), got = S.ui.ach || {};
  const v = ACH.map(([id, icon, name, desc, f]) => { const [n, goal] = f(c); return { id, icon, name, desc, n: Math.min(n, goal), goal, done: n >= goal, at: got[id] || null }; });
  achMemo = { at: Date.now(), v }; return v;
}
// Called after renders (throttled): a newly met one is stored, celebrated once.
let lastChk = 0;
export function checkAch() {
  if (Date.now() - lastChk < 9e4) return; lastChk = Date.now();
  setTimeout(() => {
    if (sheetOpen() || toastBusy()) { lastChk = Date.now() - 8e4; return; } // celebrate after, never over a sheet or another message
    const L = achievements(true), got = S.ui.ach ||= {}, first = !Object.keys(got).length, fresh = L.filter(a => a.done && !got[a.id]);
    if (!fresh.length) return;
    for (const a of fresh) got[a.id] = today(); commit();
    if (first && fresh.length > 2) return; // earned before this version: recorded quietly
    confetti(); haptic(2); toast(`🏆 ${fresh[0].name}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`);
  }, 1500);
}
SECTIONS.ach = {
  title: () => 'Achievements',
  render() {
    const L = achievements(), n = L.filter(a => a.done).length;
    return `${stats([[`${n}/${L.length}`, 'earned'], [L.filter(a => !a.done && a.n / a.goal >= 0.5).length, 'over halfway']])}
      <div class="ach-g" data-key="ach-g">${L.map(a => `<div class="ach${a.done ? ' on' : ''}" data-key="ach-${a.id}"><span class="ach-i">${a.icon}</span><b>${h(a.name)}</b><small>${h(a.desc)}</small>${a.done ? `<em>${a.at ? fmtDay(a.at) : 'Earned'}</em>` : `<i class="ach-bar"><i style="width:${(a.n / a.goal * 100).toFixed(1)}%"></i></i><em class="num">${a.n.toLocaleString('en-IN')}/${a.goal.toLocaleString('en-IN')}</em>`}</div>`).join('')}</div>
      ${note('Counted from your own days since you started: ticks, timers, PG27 duty and study, sleep, meals, the Floor and your pages.')}
      ${related([['year', null, '📅', 'Your year'], ['self', null, '🪞', 'Self-analysis']])}`;
  },
};

/* ---------- your year ---------- */
// Every day's score as a square (Monday rows down, weeks across), then the trends behind it.
SECTIONS.year = {
  title: () => 'Your year',
  render() {
    const T = today(), start = addDays(T, -363 - ((parseD(T).getDay() + 6) % 7)), cells = [];
    setTimeout(() => { const y = document.querySelector('#view .yr'); if (y) y.scrollLeft = y.scrollWidth; }, 30); // newest weeks in view
    const sc = []; for (let d = start; d <= T; d = addDays(d, 1)) { const v = d >= S.settings.start ? score(d)?.v ?? null : null; sc.push(v); cells.push(`<i class="y${v == null ? 'n' : v >= 85 ? 4 : v >= 70 ? 3 : v >= 50 ? 2 : 1}"${v != null ? ` ${go('sa-day', { d })} title="${fmtDay(d)}: ${v}"` : ''}></i>`); }
    const got = sc.filter(v => v != null), avgV = got.length ? Math.round(got.reduce((a, b) => a + b, 0) / got.length) : null;
    const months = []; for (let i = 0; i < cells.length; i += 7) { const d = addDays(start, i); if (parseD(d).getDate() <= 7) months.push(`<span style="grid-column:${i / 7 + 1}">${parseD(d).toLocaleString('en', { month: 'short' })}</span>`); }
    // weekly Doctor-score trend, 12 weeks
    const W = [...Array(12)].map((_, i) => { const L = days(7, addDays(T, -7 * (11 - i))).map(d => score(d)?.v).filter(v => v != null); return L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : null; });
    // protein streak, best study hours
    let pr = 0, prBest = 0, run = 0; const PG = +S.settings.proteinGoal || 140;
    for (const d of [...since()].reverse()) { if (d === T) break; run = fx(d).protein >= PG ? run + 1 : 0; prBest = Math.max(prBest, run); } pr = run;
    const hs = Array(24).fill(0);
    for (const d of days(42)) { for (const [a, b] of pgDay(d)?.study?.blocks || []) for (let m = a; m < b; m += 15) hs[Math.floor(m / 60) % 24] += Math.min(15, b - m); } // the last piece only as long as it is
    const best = hs.indexOf(Math.max(...hs));
    return `${stats([[avgV ?? '–', 'average score', scoreTone(avgV)], [got.filter(v => v >= 75).length, 'days 75+', 'good-t'], [pr, `protein days in a row · best ${prBest}`], [Math.max(...hs) ? `${best % 12 || 12}${best < 12 ? 'a' : 'p'}` : '–', 'best study hour']])}
      ${card(`<div class="yr" data-key="yr"><div class="yr-m">${months.join('')}</div><div class="yr-g">${cells.join('')}</div></div><div class="yr-k"><span>Less</span><i class="y1"></i><i class="y2"></i><i class="y3"></i><i class="y4"></i><span>More</span></div>`, 'yr-c')}
      ${sec('Day score, week by week', 'yr-w', '12 weeks')}${card(line(W, { color: 'var(--accent)', fmt: v => v, label: i => i === 11 ? 'This week' : `Week to ${fmtDay(addDays(T, -7 * (11 - i)))}` }), 'yr-wl')}
      ${note(`Each square is a day's score. Tap one for the day.`)}
      ${related([['ach', null, '🏆', 'Achievements'], ['self', null, '🪞', 'Self-analysis']])}`;
  },
};

/* ---------- journal: writing, mood, export ---------- */
SECTIONS.jstats = {
  title: () => 'Writing & mood',
  render() {
    const D = days(30), mood = D.map(d => peekDay(d)?.mood ?? null), W = D.map(d => written(d) ? words(d) : null);
    const all = since().filter(written), total = all.reduce((a, d) => a + words(d), 0), longest = all.reduce((b, d) => words(d) > (b ? words(b) : 0) ? d : b, null);
    const byMood = [1, 2, 3, 4, 5].map(m => { const L = since().filter(d => peekDay(d)?.mood === m).map(d => score(d)?.v).filter(v => v != null); return L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : null; });
    return `${stats([[jStreak(), 'nights in a row'], [all.length, 'pages'], [total.toLocaleString('en-IN'), 'words'], [all.length ? Math.round(total / all.length) : '–', 'words a page']])}
      ${sec('Mood', 'js-m', '30 days · 1 drained to 5 locked in')}${card(line(mood, { dayList: D, color: 'var(--violet)', fmt: v => ['', '😩', '😔', '😐', '🙂', '🔥'][v] || v }), 'js-ml')}
      ${byMood.some(v => v != null) ? card(`<p class="small" style="margin:0 0 8px">Your day score by the mood you logged:</p><div class="js-bm">${byMood.map((v, i) => `<span><b class="num ${scoreTone(v)}">${v ?? '–'}</b><small>${['😩', '😔', '😐', '🙂', '🔥'][i]}</small></span>`).join('')}</div>`, 'js-bm') : ''}
      ${sec('Words a night', 'js-w', '30 days')}${card(bars(W, { dayList: D, color: 'var(--accent)', tip: v => `${v} words` }), 'js-wb')}
      ${longest ? group('', [row({ id: 'jday', p: { d: longest }, icon: '🏔', title: 'Your longest page', sub: `${fmtDay(longest)} · ${words(longest)} words`, key: 'js-long' })], 'js-l') : ''}
      <button class="btn block" data-act="j-export" data-key="js-x">⬇︎ Export your journal (text file)</button>
      ${note(`The export stays on this phone until you share it: every page, with the day's own lines and your answers.${S.settings.privLocal ? ' Private notes are local, so they are included from this phone only.' : ''}`)}`;
  },
};
ACT['j-export'] = async () => {
  const L = since().filter(written).reverse();
  if (!L.length) { toast('Nothing written yet'); return; }
  const txt = `DayPulse journal · exported ${fmtDay(today())}\n\n` + L.map(d => `${DOW[parseD(d).getDay()]} ${fmtDay(d)}${peekDay(d)?.mood ? ` · mood ${peekDay(d).mood}/5` : ''}\n${'-'.repeat(30)}\n${story(d) ? `${story(d)}\n\n` : ''}${textOf(d)}\n`).join('\n');
  const name = `journal-${today()}.txt`, file = new File([txt], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Journal' }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${plural(L.length, 'page')} exported`);
};
// Tonight's question: rotates by date, aimed at the person you're building.
export const PROMPTS = ['What did you do today that the doctor you want to be would also have done?', 'Where did the day slip, and what was the minute before it?', 'What are you avoiding, and what is the smallest first step?', 'What did your body need today, and did it get it?', 'Who did you show up for today?', 'What will make tomorrow\'s first hour easy?', 'What did you learn on the ward today that you\'ll want in the exam?', 'When did you feel most like yourself today?', 'What drained you, and what refilled you?', 'If tomorrow goes perfectly, what happens at 7 am?', 'What are you proud of that nobody saw?', 'What would you tell a friend who had your day?'];
export const promptOf = d => PROMPTS[Math.floor(parseD(d).getTime() / 864e5) % PROMPTS.length];

/* ---------- one-time tips ---------- */
const TIPS = { swipe: 'Swipe a task right to tick it, left for later. Hold it (or tap ⋯) for everything else: focus, checklist, move, duplicate.', type: 'Type it in one line: “Gym 6:30pm 75m tomorrow” fills the time, length and day for you.', blocks: 'The 🗓 button shows today as time blocks: tap any block to mark it on time, late or missed.' };
export const tipCard = id => TIPS[id] && !S.ui.tips?.[id] ? `<div class="card tip" data-key="tip-${id}"><span class="em">💡</span><p class="small">${TIPS[id]}</p><button class="link small" data-act="tip-ok" data-id="${id}">Got it</button></div>` : '';
export const nextTip = () => Object.keys(TIPS).find(k => !S.ui.tips?.[k]) || null;
ACT['tip-ok'] = el => { S.ui.tips = { ...(S.ui.tips || {}), [el.dataset.id]: 1 }; haptic(); commit(); };

/* ---------- app badge: what's left today ---------- */
let badgeN = -1;
export function badge() {
  if (!('setAppBadge' in navigator)) return;
  const d = today(), n = tasksOn(d).filter(t => (t.kind === 'plan' || t.kind === 'repeat') && !isDone(d, t.key) && !peekDay(d)?.c?.[`x:${t.key}`]).length;
  const v = S.settings.badge === false ? 0 : n; if (v === badgeN) return; badgeN = v;
  (v ? navigator.setAppBadge(v) : navigator.clearAppBadge?.())?.catch?.(() => {});
}

/* ---------- accent colour ---------- */
export const ACCENTS = [['teal', '#4fd1c5'], ['blue', '#4c9aff'], ['violet', '#a78bfa'], ['pink', '#ff6fa8'], ['orange', '#ff9f43'], ['green', '#34d399']];
export function applyAccent() {
  const c = ACCENTS.find(x => x[0] === S.settings.accent)?.[1], st = document.documentElement.style;
  if (!c || S.settings.accent === 'teal') { st.removeProperty('--accent'); st.removeProperty('--accent-2'); st.removeProperty('--accent-soft'); return; }
  st.setProperty('--accent', c); st.setProperty('--accent-2', c); st.setProperty('--accent-soft', `color-mix(in srgb, ${c} 18%, transparent)`);
}
ACT['accent'] = el => { S.settings.accent = el.dataset.v; touch('settings'); applyAccent(); haptic(2); commit(); };
export const accentRow = () => `<div class="acc-row" data-key="acc">${ACCENTS.map(([k, c]) => `<button class="acc${(S.settings.accent || 'teal') === k ? ' on' : ''}" data-act="accent" data-v="${k}" style="--c:${c}" aria-label="${k}"></button>`).join('')}</div>`;

/* ---------- what's new ---------- */
const NEW = [['🔍', 'Zoom the Flow, planned vs took', 'Flow has − and ＋ (or pinch): Compact, Normal, Detailed, Hour by hour; from Detailed up everything is drawn to scale. Each pill is the time you planned; the colour fills to how long it really took, and a red tail hangs below for minutes over. Took on plan is green, a little over amber, well over red.'],
  ['🛵', 'Order dinner on time', 'Give Dinner (or any meal) a time and turn on "I order it in": an alarm and a NOW card say "Order dinner now" that many minutes early, and Ordered stops the asking. The Dinner preset in Repeats sets it up in one tap.'],
  ['🔗', 'One day in both apps', 'PG27\'s Flow now shows your DayPulse day (routines, brush, shower, gym, dinner) with their colours, and its study blocks show here in Flow, with what\'s in them and how much got done. Tick or order in either app; the other catches up on its next sync. Plan it for me in PG27 keeps clear of your dinner and gym.'],
  ['📉', 'Quit plans, your way', 'Control → a quit plan for cigarettes or J\'s. Stages you can change, skip, reorder or add: not with people → taper alone → gum + cigarettes → gum only → gum down → quit; for J\'s, alone only → darts instead → taper → quit. Each stage has its weeks, its allowance stepping down, gum pieces a day and "alone only".'],
  ['🫧', 'Nicotine gum, logged', 'A Gum button on the plan card logs a piece (2 or 4 mg; the plan screen works out which suits your mornings) against the stage\'s allowance.'],
  ['🤫', 'Quiet', 'Told people you\'ve quit while you taper on your own? Quiet keeps that habit off the widget, the Watch and the weekly image, and NOW says "your plan" without naming it.'],
  ['📖', 'What works, in plain words', 'Control → What works for quitting: cutting down vs a quit day, gum strength and timing, withdrawal, weight, J\'s, medicines, slips. Information, not a prescription.'],
  ['📊', 'A deeper Control', 'Plan cards on top, This week vs last week by the same day for every habit, and Go deeper links to triggers, danger hours and money.'],
  ['📌', 'Rules for tomorrow', 'Decided something at night ("from tomorrow, no J\'s with people, only darts")? Write it in Shutdown or on Today after 8 pm. Next morning it opens Today and NOW, sits on the "who with?" sheet, and a log that breaks it asks you first, with Undo. Insights → Rules keeps the record.'],
  ['↩️', 'Back goes one step', 'A screen opened from Settings (Change history, Good and bad habits, Data check, What\'s new) now opens on top, and Back returns you to Settings, not all the way to Today.'],
  ['🕘', 'The whole change history', 'Settings → Change history keeps every change, not just the last few: taps, Shortcut logs, health data, timers that started themselves and syncs from your iPad, each with when and exactly what changed (before → after). Undo any change you made, even days later and after closing the app; undo the undo to put it back. Kept on this phone, up to the last 1,500.'],
  ['⚡', 'Undo that answers at once', 'The toast\'s Undo now goes the moment you tap it, and saving no longer copies all your data twice on every tap.'],
  ['⚖️', 'Good and bad habits', 'Insights → Good and bad habits. Every timer is good, neutral or a time sink, your choice: the gang and poker start as time sinks (1h and 30 min a day are fine). Past the allowance, the day score drops; What makes a good day tags each line good habit, bad habit or time sink, and the Map shows good time against time sinks.'],
  ['📊', 'A widget that tells you something', 'The large widget now shows you against your own usual by this time of day (▲ more / ▼ fewer than your normal by now), when the next one fits your pace with a countdown, screens and study today, and your main habit\'s last 7 days with the money. Copy the widget script once more (Settings → Widgets & Shortcuts → 6): from then on it updates itself.'],
  ['🔁', 'Shortcut taps and the widget agree', 'A log you delete or move here no longer stays counted on the widget. If this phone is signed out or can\'t sync, a banner at the top says so, since Shortcut taps can\'t reach it until then.'],
  ['⌚', 'Apple Watch: one-tap timers', 'Add DP Watch to your watch face (Settings → Widgets & Shortcuts). One tap shows today\'s list; pick one and its timer starts in DayPulse from that moment, with an Apple countdown on the Watch for its planned minutes. Done and Stop on the Watch stop it here too.'],
  ['↩️', 'Every action can be undone', 'Start, Done, Tomorrow, Focus and the rest from a task\'s menu are in Undo now, and "Tomorrow" / "Skipped" keep their Undo button.'],
  ['🕑', 'Later · in 30 min fixed', 'It saved the new time in a way that read as 2 am. Now it comes back when you said.'],
  ['🚀', 'Starts cleanly, updates on your tap', 'A start screen until the page is ready, so no more black screen. A new version now waits and shows "New version ready · Update" at the top (or Settings → Check for updates); it also updates itself while the app is in the background. If a start ever fails, DayPulse repairs itself; your data stays put.'], ['🎙️', 'Siri: start a routine', 'Settings → Widgets & Shortcuts → Siri: "Hey Siri, start morning routine" opens DayPulse with the player running. "Start wind-down" at night. The live widget shows the step you\'re on and its countdown.'], ['🌱', 'What helped', 'Insights → What helped: of what you do on purpose (a top 3, a call, the shutdown, the gym, study), which your better days had. Your own days only.'], ['💾', 'Backups', 'Settings → Data: save everything to Files in one tap. Now reminds you when the last copy is a week old.'], ['🔠', 'Text size', 'Settings → Large or Larger, for every page and sheet.'], ['🤝', 'People', 'Who you want to hear from, and how often (Mom every 2 days, a friend weekly). When it has been too long, NOW says Call Mom; one tap logs it. Insights → People: who is due, talked, texted or met, today or yesterday, and a one-tap call.'], ['🧺', 'Room & laundry', 'Insights → Room, laundry & nights: laundry every 4 days, sheets weekly and a 10-minute room reset at night, each with when it was last done and how often it really happens. Your room Floor items over 14 days.'], ['🌙', 'Wind-down', 'Half an hour before your shutdown: night Floor items, brush, phone on the charger, lights down. The player runs it step by step and logs your shutdown at the end. Shows whether nights with it end on time more often.'], ['🥇', 'Top 3', 'Each morning NOW asks for today\'s three that matter, in 60 seconds. They sit at the top of To do with a 2-minute Start, and NOW keeps the next one in front of you all afternoon.'], ['🔀', 'If-then plans', '"If duty ends, then shower, eat, one sprint." Write it once; when the moment comes NOW shows it, and Insights › If-then plans counts how often it holds.'], ['🛟', 'Two-minute rescue', 'A repeat missed twice in a row comes back as "just 2 minutes of it". Stopping after two minutes is fine.'], ['🎯', 'Focus score', 'The day\'s follow-through out of 100: done, the top 3, on time and the phone. On To do from noon, with 14 days in Insights.'], ['🗓️', 'Sunday plan', 'Three goals and your gym days for next week; a gym day with no gym by 4 pm gets a reminder.'], ['🖼', 'Your week as an image', 'A week\'s screen › Share as an image: one picture of the week to keep or send. Habits only by their alias; the private one never.']];
// A quiet card on Today until opened or dismissed; never a pop-up over what you're tapping.
const NEWK = '9.24';
const isNewUser = () => !S.settings.start || S.settings.start >= today(); // brand-new: nothing is "new" yet
export const newCard = () => S.ui.seenNew === NEWK || isNewUser() ? '' : `<div class="card tip wn-card" data-key="wn-card"><span class="em">✨</span><p class="small"><b>New in ${h(APP_VERSION.v)}</b> · one day shared by DayPulse's and PG27's Flow, zoom, planned vs took in colour, and a reminder to order dinner on time.</p><button class="link small" data-act="wn-open">See what's new</button><button class="link small dim" data-act="wn-x" aria-label="Dismiss">✕</button></div>`;
ACT['wn-x'] = () => { S.ui.seenNew = NEWK; commit(); };
export function whatsNew(force, o = {}) {
  if (!force && (S.ui.seenNew === NEWK || isNewUser())) return;
  S.ui.seenNew = NEWK; commit();
  openSheet(() => `<h3>New in ${h(APP_VERSION.v)}</h3><div class="wn" data-key="wn">${NEW.map(([i, t, s]) => `<div class="wn-r"><span>${i}</span><div><b>${t}</b><p>${s}</p></div></div>`).join('')}</div><button class="btn primary block" data-act="wn-ok">Let's go</button>`, o);
}
ACT['wn-ok'] = () => closeSheet();
ACT['wn-open'] = () => whatsNew(true);
