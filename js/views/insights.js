// Insights: 30-day consistency, where the hours go, and correlations from your own data.
// Each one says how many days it's based on, and stays quiet until there's enough.
import { briefAll } from '../brief.js';
import { daysBack, spanLabel, S, screenOn, h, today, addDays, fmtDay, dur, rupee, DOW, parseD, active, habit, showName, countOn, sumOn, dayPct, floorPct, peekDay, screenMins, tracked, plural, capStreak, dayOf, minOfDay, hm, removeBlock, moment } from '../core.js';
import { ICON } from '../ui.js';
import { SCREENS } from '../nav.js';
import { days, pct, go, tile, tiles, row, group, related, note, stats, bars, card, sec, versus, xrange } from './kit.js';
import { paint } from '../ledger.js';
import { sleepHours, hrvRhr, dutyMins, pgLinked } from '../pg27.js';
import { readiness } from './health.js';
import { reclaimed, calib, windows, winLabel, windowTrigger, suggestExp, startExp, expStatus, endExp, spent, triggerCounts, studyLink, studyLine, mondayOf, focusFor, measureFocus, reviewDue } from '../coach.js';
import { openReview } from './review.js';
import { ACT, commit, app } from '../act.js';
import { haptic, toast, bar } from '../ui.js';
import { openEditor } from './editor.js';
import { openBlockEdit } from './map.js';
import { topBar } from './today.js';
import { score, scoreTone, openQs, fx, drivers, strength, showVal, SD } from '../analysis.js';
import { dayParts } from '../tasks.js';
import { streak as jStreak } from '../journal.js';
import { cleanCard } from '../clean.js';
import { peopleDue } from './life.js';
import { rulesOn } from './rules.js';
import { energyBudget } from '../replan.js';
import { renderScoreRing, renderBatWeekStrip, renderScrubChart, renderHeatmap90 } from '../charts.js';
const WDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const range = n => daysBack(n);
// Slips that count (not minutes of drift): cigarettes, J's, Rest · Z…
const slips = d => active('habits').filter(hb => hb.unit !== 'min').reduce((a, hb) => a + countOn(d, hb.id), 0);
function compare(days, split, val, min = 3) {
  const A = [], B = [];
  for (const d of days) { const s = split(d), v = val(d); if (s == null || v == null) continue; (s ? A : B).push(v); }
  return A.length >= min && B.length >= min ? { a: avg(A), b: avg(B), na: A.length, nb: B.length } : { need: Math.max(0, min - A.length) + Math.max(0, min - B.length), na: A.length, nb: B.length };
}
const f1 = x => (Math.round(x * 10) / 10).toString();
// Each pattern: { k, em, title, short (one line for the list), text (full), c (the comparison), go (related) }
export function insights() {
  const D = range(45).filter(d => d < today() && tracked(d)), out = [];
  const short = (+S.settings.sleepGoal || 7.5) - 1, wait = c => `Needs ${c.need} more ${c.need === 1 ? 'day' : 'days'}`;
  let c = compare(D, d => { const s = sleepHours(d); return s ? s.h < short : null; }, slips);
  out.push({ k: 'sleep', em: '😴', title: 'Sleep vs slips', c, A: `Nights under ${f1(short)} h`, B: 'Better nights', unit: 'slips a day', go: ['sleep', null, '🌙', 'Sleep'],
    short: c.need != null ? wait(c) : `${f1(c.a)} vs ${f1(c.b)} slips a day`,
    text: c.need != null ? `Needs ${c.need} more nights with sleep data on both sides of ${f1(short)} h.` : c.a > c.b ? `After nights under ${f1(short)} h you slip <b class="bad-t">${f1(c.a)}×</b> a day, vs <b>${f1(c.b)}×</b> after better sleep. Sleep is your cheapest defence.` : `Short nights haven't raised your slips (${f1(c.a)} vs ${f1(c.b)} a day). Good control.` });
  c = compare(D, d => peekDay(d) ? floorPct(d) >= 0.85 : null, d => peekDay(d)?.mood ?? null);
  out.push({ k: 'floor', em: '🧹', title: 'The Floor vs mood', c, A: 'Floor days', B: 'Other days', unit: 'mood out of 5', go: ['floor', null, '🧱', 'The Floor'],
    short: c.need != null ? `Rate your battery on more days` : `${f1(c.a)} vs ${f1(c.b)} mood`,
    text: c.need != null ? `Rate your battery on a few more days (${c.na + c.nb} so far).` : Math.abs(c.a - c.b) < 0.3 ? `No clear difference yet: mood ${f1(c.a)}/5 on Floor days vs ${f1(c.b)}/5 on the rest (${c.na} vs ${c.nb} days).` : `Days you win The Floor average mood <b class="${c.a > c.b ? 'good-t' : 'bad-t'}">${f1(c.a)}/5</b>, vs <b>${f1(c.b)}/5</b> on days you don't (${c.na} vs ${c.nb} days).${c.a > c.b ? ' The basics move how you feel.' : ''}` });
  if (pgLinked()) {
    c = compare(D, d => dutyMins(addDays(d, -1)) >= 480, d => hrvRhr(d).hrv);
    out.push({ k: 'duty', em: '🩺', title: 'Duty load vs HRV', c, A: 'After 8h+ duty', B: 'After lighter days', unit: 'ms HRV', fmt: v => Math.round(v), go: ['metric', { k: 'hrv' }, '〰️', 'HRV'],
      short: c.need != null ? wait(c) : `${Math.round(c.a)} vs ${Math.round(c.b)} ms`,
      text: c.need != null ? 'Needs HRV on more days after long (8h+) and short duty.' : `After 8h+ duty your HRV runs <b class="${c.a < c.b ? 'bad-t' : 'good-t'}">${Math.round(c.a)} ms</b> vs <b>${Math.round(c.b)} ms</b> after lighter days. ${c.a < c.b * 0.92 ? 'Treat post-duty days as Low-Battery days.' : ''}` });
  }
  c = compare(D, d => (paint(d).totals.gym || 0) >= 20, slips);
  out.push({ k: 'gym', em: '🏋️', title: 'Lifting vs slips', c, A: 'Lifting days', B: 'Rest days', unit: 'slips a day', go: ['moment', { id: 'gym' }, '🏋️', 'Gym time'],
    short: c.need != null ? 'Map a few more gym sessions' : `${f1(c.a)} vs ${f1(c.b)} slips a day`,
    text: c.need != null ? 'Map a few more gym sessions to see this.' : `On lifting days: <b>${f1(c.a)}</b> slips vs <b>${f1(c.b)}</b> on rest days.` });
  c = compare(D, d => screenMins(d).total >= 120, d => paint(d).totals.study ?? 0);
  if (screenOn()) out.push({ k: 'screen', em: '📱', title: 'Screen Time vs study', c, A: 'Days with 2h+ scrolling', B: 'Lighter days', unit: 'studied', fmt: dur, go: ['screen', null, '📱', 'Screen Time'],
    short: c.need != null ? wait(c) : `${dur(c.a)} vs ${dur(c.b)} study`,
    text: c.need != null ? 'Needs a few more days on both sides of 2 hours of Screen Time.' : `Days with 2h+ scrolling: <b>${dur(c.a)}</b> studied, vs <b>${dur(c.b)}</b> on lighter days.` });
  const wd = [0, 0, 0, 0, 0, 0, 0], wn = [0, 0, 0, 0, 0, 0, 0];
  for (const d of D) { const i = parseD(d).getDay(); wd[i] += slips(d); wn[i]++; }
  const rates = wd.map((v, i) => wn[i] ? v / wn[i] : 0), worst = rates.indexOf(Math.max(...rates));
  out.push({ k: 'weekday', em: '📅', title: 'Hardest day', rates, wn, go: ['danger', null, '⏰', 'Danger hours'],
    short: D.length >= 14 && rates[worst] > 0 ? `${WDAYS[worst]} · ${f1(rates[worst])} slips` : `Needs ${Math.max(1, 14 - D.length)} more days`,
    text: D.length >= 14 && rates[worst] > 0 ? `<b>${WDAYS[worst]}</b> average ${f1(rates[worst])} slips. Pre-plan that evening: gym, the gang, or the guitar.` : 'Two weeks of tracked days show which weekday is hardest.' });
  return out;
}
function calibCard(c) {
  if (c.done) return '';
  const slips = S.events.filter(e => habit(e.k) && habit(e.k).unit !== 'min').length, tagged = S.events.filter(e => e.tr).length;
  const row = (ok, t, s2) => `<div class="hstack small" style="padding:5px 0"><span style="width:22px">${ok ? '✅' : '⏳'}</span><span class="grow"><b>${t}</b> <span class="muted">${s2}</span></span></div>`;
  return `<div class="card glow" data-key="calib"><h2>Week 1 · calibration <span class="end num">${c.days.length} of 7 days done</span></h2>
    ${bar(c.days.length / 7)}
    <p class="hint">Every number on this screen comes from your own logs. Nothing is estimated, so some cards wait for data:</p>
    ${row(c.done, 'Your baseline', '7 tracked days. Then "reclaimed" counts against your own average.')}
    ${row(windows().length > 0, 'Danger hours', `5+ logs in 3 weeks (${slips} so far).`)}
    ${row(!!suggestExp() || !!S.exp, 'First experiment', `4+ tagged logs with the same trigger (${tagged} tagged so far).`)}
    ${row(false, 'Patterns', 'about 3 days on each side of a comparison.')}</div>`;
}
function expCard() {
  const x = expStatus();
  if (x) {
    const b = x.before, d = x.during, per = (r, k) => r.days ? (r[k] / r.days) : null;
    const pb = per(b, 'total'), pd = per(d, 'total'), f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toString();
    return `<div class="card glow" data-key="exp"><h2>🧪 Experiment · day ${Math.min(7, x.day)} of 7</h2>
      <div style="font-weight:650;font-size:16px;line-height:1.4">When it's "${h(x.t?.name?.toLowerCase() || '')}": ${h(S.exp.plan)}</div>
      <div class="kv small" style="margin-top:12px"><span class="muted">${h(showName(x.hb))} per day, 7 days before</span><span class="num">${f1(pb)}${b.days ? ` (${b.days} days)` : ' (no data)'}</span>
        <span class="muted">Per day since</span><span class="num">${f1(pd)}${d.days ? ` (${d.days} days)` : ''}</span>
        <span class="muted">Logs tagged "${h(x.t?.name?.toLowerCase() || '')}"</span><span class="num">${b.trig} before · ${d.trig} since</span>
        <span class="muted">Tagging rate</span><span class="num">${b.logs ? Math.round(b.tagged / b.logs * 100) : 0}% · ${d.logs ? Math.round(d.tagged / d.logs * 100) : 0}%</span></div>
      ${x.done ? `<p class="hint"><b>7 days done.</b> ${pb != null && pd != null ? (pd < pb ? `Down ${Math.round((1 - pd / pb) * 100)}% per day. Worth keeping.` : pd > pb ? 'Not lower. Try a different plan for this trigger.' : 'No change.') : 'Not enough tracked days to compare.'}</p>
        <div class="btns"><button class="btn primary" data-act="i-exp-end" data-v="1">Keep it as a rule</button><button class="btn" data-act="i-exp-end" data-v="0">Drop it</button></div>`
        : `<p class="hint">Do the plan every time the trigger hits, and tag your logs so the result can be measured.</p><button class="link small" data-act="i-exp-end" data-v="0">Stop the experiment</button>`}</div>`;
  }
  const sx = suggestExp(), past = (S.exps || []).slice(-3).reverse();
  return `<div class="card" data-key="exp"><h2>🧪 Experiments</h2>
    ${sx ? `<p style="margin:0 0 8px;font-weight:600">${sx.n} of your ${h(showName(sx.hb))} logs in 2 weeks came "${h(sx.t.name.toLowerCase())}".</p><p class="hint" style="margin-top:0">For 7 days, every time: <b>${h(sx.t.plan.replace(/[.\s]+$/, ''))}</b>. DayPulse compares the week before with the week of.</p><div class="btns"><button class="btn primary" data-act="i-exp-start" data-h="${h(sx.hb.id)}" data-t="${h(sx.t.id)}">Start the 7 days</button><button class="btn" data-act="i-trig-edit">Edit the plan</button></div>`
      : `<p class="hint" style="margin:0">One change at a time, measured. The first one appears once 4 tagged logs share a trigger (tag them after each log).</p>`}
    ${past.length ? `<div class="divider"></div>${past.map(p => { const hb = habit(p.hb), a = p.before?.days ? p.before.total / p.before.days : null, b = p.during?.days ? p.during.total / p.during.days : null; return `<div class="small" style="padding:4px 0">${p.keep ? '✅' : '✖️'} ${h(p.plan)} <span class="muted">· ${h(showName(hb))} ${a == null ? '—' : a.toFixed(1)} → ${b == null ? '—' : b.toFixed(1)}/day</span></div>`; }).join('')}` : ''}</div>`;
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
      <div><b class="num ${scoreTone(Math.round(avg(vs)))}">${Math.round(avg(vs))}</b><span>Avg score</span></div>
      <div><b class="num good-t">${best.b.v}</b><span>Best · ${h(fmtDay(best.d))}</span></div>
      <div><b class="num bad-t">${low.b.v}</b><span>Lowest · ${h(fmtDay(low.d))}</span></div></div>
    ${top && top.pts > 0 ? `<div class="in-bd-pills"><span class="in-bd-pill bad">#1 recurring drag · ${h(top.i)} ${h(top.n)} (−${f1(top.pts / n)} pts/day avg)</span></div>` : ''}
    <p class="hint small" style="margin:6px 0 0">${n} tracked ${n === 1 ? 'day' : 'days'}, last 60.</p></div>
  <div class="chips flat in-filters" data-key="in-filters">${FILTERS.map(([k, l]) => `<button type="button" class="chip${F === k ? ' on' : ''}" data-act="in-filter" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="in-days" data-key="in-days">${shown.length ? shown.map(({ d, b }) => {
    const x = fx(d), isOpen = open === d, bat = Math.round(dayParts(d).pct || 0);
    return `<div class="in-day${isOpen ? ' open' : ''}" data-key="in-day-${d}"><button type="button" class="in-day-h" data-act="in-day-tog" data-d="${d}" aria-expanded="${isOpen}">
        <span class="in-day-d"><b>${d === t ? 'Today' : h(fmtDay(d))}</b>${dutyTag(d)}</span>
        <b class="num in-day-s ${b.v >= 85 ? 'gold-t' : scoreTone(b.v)}">${b.v}</b>
        <span class="in-day-q num">Bat ${bat}% · ${dur(x.study || 0)} study${x.sleep != null ? ` · ${f1(x.sleep)}h sleep` : ''}${x.meals ? ` · ${x.protein}g P` : ''}</span>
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
    b: { label: 'Sleep', values: D14.map(d => fx(d).sleep), color: '#E5B84B', fmt: v => `${f1(v)}h`, axisFmt: v => `${f1(v)}h`, min: 0 },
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
SCREENS.insights = { title: () => 'Insights', render: () => insightsBody() };
SCREENS.pattern = { title: p => insights().find(x => x.k === p.k)?.title || 'Pattern', render(p) {
  const x = insights().find(y => y.k === p.k); if (!x) return '<div class="empty">Not enough data for this one yet.</div>';
  const fmt = x.fmt || f1;
  const pic = x.rates ? card(bars(x.rates, { color: 'var(--bad)', hi: x.rates.indexOf(Math.max(...x.rates)), label: i => WDAYS[i], tip: v => `${f1(v)} slips a day` }) + `<div class="ch-x" style="--n:7">${DOW.map(dw => `<span>${dw[0]}</span>`).join('')}</div>`, 'pt-w')
    : x.c && x.c.need == null ? card(versus([x.A, x.c.a, `${x.c.na} days`], [x.B, x.c.b, `${x.c.nb} days`], fmt) + `<div class="small muted" style="margin-top:8px">${x.unit}</div>`, 'pt-v')
    : x.c ? card(`<div class="kv small"><span class="muted">${x.A}</span><span class="num">${x.c.na} days</span><span class="muted">${x.B}</span><span class="num">${x.c.nb} days</span></div>`, 'pt-n') : '';
  return `${card(`<p style="margin:0;line-height:1.5">${x.text}</p>`, 'pt-t')}${pic}
    ${note('From your last 45 tracked days. Each side needs 3+ days before DayPulse says anything.')}
    ${related([x.go, ...insights().filter(y => y.k !== x.k).slice(0, 2).map(y => ['pattern', { k: y.k }, y.em, y.title, y.short])])}`;
} };

SCREENS.consistency = { title: () => 'Consistency', render() {
  const t = today(), D = range(30), tdays = D.filter(tracked), full = tdays.filter(d => dayPct(d) >= 0.999).length, a = avg(tdays.map(dayPct));
  let run = 0, best = 0; for (const d of D) { if (tracked(d) && dayPct(d) >= 0.999) best = Math.max(best, ++run); else if (d !== t) run = 0; }
  const wk = [0, 0, 0, 0, 0, 0, 0].map((_, i) => avg(tdays.filter(d => parseD(d).getDay() === i).map(dayPct)));
  return `${stats([[`${full}/${tdays.length}`, 'full days'], [pct(a), 'average day'], [best, 'best run']])}
    ${sec(spanLabel(30) === '30d' ? '30 days' : spanLabel(30))}${card(`<div class="heat">${D.map(d => { const tr = tracked(d), p = tr ? dayPct(d) : 0; return `<i class="${d === t ? 't ' : ''}${tr ? '' : d < S.settings.start ? 'pre' : 'gap'}" style="background:${tr && p ? `rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})` : ''}" title="${fmtDay(d)} ${tr ? `${Math.round(p * 100)}%` : 'no data'}" ${go('day', { d })}></i>`; }).join('')}</div>${xrange(D)}`, 'heat')}
    ${sec('By weekday')}${card(bars(wk.map(v => v == null ? null : Math.round(v * 100)), { color: 'var(--accent)', hi: wk.indexOf(Math.min(...wk.filter(v => v != null))), max: 100, label: i => WDAYS[i], tip: v => `${v}% average` }) + `<div class="ch-x" style="--n:7">${DOW.map(dw => `<span>${dw[0]}</span>`).join('')}</div>`, 'cwk')}
    ${note('A Low-Battery day is full when the Floor is done; a Full-Build day also counts the reps. Days the app was never opened are left out, not counted as zero.')}
    ${related([['calendar', { m: t.slice(0, 7) }, '🗓️', 'All your days', 'A calendar of every day'], ['floor', null, '🧱', 'The Floor'], ['pattern', { k: 'floor' }, '🧹', 'The Floor vs mood']])}`;
} };

SCREENS.hours = { title: () => 'Your week', render() {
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

SCREENS.moment = { title: p => { const m = active('moments').find(x => x.id === p.id); return m ? h(showName(m)) : 'Group'; }, render(p) {
  const m = active('moments').find(x => x.id === p.id); if (!m) return '<div class="empty">Not a group any more.</div>';
  const L = days(14), v = L.map(d => tracked(d) || d === today() ? paint(d).totals[m.id] || 0 : null), a = avg(v.slice(0, -1).filter(x => x != null));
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
