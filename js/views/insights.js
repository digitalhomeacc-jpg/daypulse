// Insights: 30-day consistency, where the hours go, and correlations from your own data.
// Each one says how many days it's based on, and stays quiet until there's enough.
import { S, h, today, addDays, fmtDay, dur, rupee, DOW, parseD, active, habit, showName, countOn, sumOn, dayPct, floorPct, peekDay, screenMins, tracked, plural } from '../core.js';
import { ICON } from '../ui.js';
import { paint } from '../ledger.js';
import { sleepHours, hrvRhr, dutyMins, pgLinked } from '../pg27.js';
import { readiness } from './health.js';
import { reclaimed, calib, windows, winLabel, windowTrigger, suggestExp, startExp, expStatus, endExp, spent, triggerCounts, studyLink, studyLine, mondayOf, focusFor, measureFocus, reviewDue } from '../coach.js';
import { openReview } from './review.js';
import { ACT, commit } from '../act.js';
import { haptic, toast, bar } from '../ui.js';
import { openEditor } from './editor.js';
import { topBar } from './today.js';

const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const range = n => [...Array(n)].map((_, i) => addDays(today(), -(n - 1) + i));
// Slips that count (not minutes of drift): cigarettes, J's, Rest · Z…
const slips = d => active('habits').filter(hb => hb.unit !== 'min').reduce((a, hb) => a + countOn(d, hb.id), 0);
function compare(days, split, val, min = 3) {
  const A = [], B = [];
  for (const d of days) { const s = split(d), v = val(d); if (s == null || v == null) continue; (s ? A : B).push(v); }
  return A.length >= min && B.length >= min ? { a: avg(A), b: avg(B), na: A.length, nb: B.length } : { need: Math.max(0, min - A.length) + Math.max(0, min - B.length), na: A.length, nb: B.length };
}
const f1 = x => (Math.round(x * 10) / 10).toString();
function insights() {
  const D = range(45).filter(d => d < today() && tracked(d)), out = [];
  const short = (+S.settings.sleepGoal || 7.5) - 1;
  // 1. Sleep → next-day slips (sleep is filed under the day you woke, so same-day)
  let c = compare(D, d => { const s = sleepHours(d); return s ? s.h < short : null; }, slips);
  out.push(['😴', 'Sleep vs slips', c.need != null ? `Needs ${c.need} more nights with sleep data on both sides of ${f1(short)} h.` : c.a > c.b ? `After nights under ${f1(short)} h you slip <b class="bad-t">${f1(c.a)}×</b> a day, vs <b>${f1(c.b)}×</b> after better sleep. Sleep is your cheapest defence.` : `Short nights haven't raised your slips (${f1(c.a)} vs ${f1(c.b)} a day). Good control.`, c]);
  // 2. Floor → mood
  c = compare(D, d => peekDay(d) ? floorPct(d) >= 0.85 : null, d => peekDay(d)?.mood ?? null);
  out.push(['🧹', 'The Floor vs mood', c.need != null ? `Rate your battery on a few more days (${c.na + c.nb} so far).`
    : Math.abs(c.a - c.b) < 0.3 ? `No clear difference yet: mood ${f1(c.a)}/5 on Floor days vs ${f1(c.b)}/5 on the rest (${c.na} vs ${c.nb} days).`
    : `Days you win The Floor average mood <b class="${c.a > c.b ? 'good-t' : 'bad-t'}">${f1(c.a)}/5</b>, vs <b>${f1(c.b)}/5</b> on days you don't (${c.na} vs ${c.nb} days).${c.a > c.b ? ' The basics move how you feel.' : ''}`, c]);
  // 3. PG27 duty load → next-day HRV / readiness
  if (pgLinked()) {
    c = compare(D, d => dutyMins(addDays(d, -1)) >= 480, d => hrvRhr(d).hrv);
    out.push(['🩺', 'Duty load vs HRV', c.need != null ? `Needs HRV on more days after long (8h+) and short duty.` : `After 8h+ duty your HRV runs <b class="${c.a < c.b ? 'bad-t' : 'good-t'}">${Math.round(c.a)} ms</b> vs <b>${Math.round(c.b)} ms</b> after lighter days. ${c.a < c.b * 0.92 ? 'Treat post-duty days as Low-Battery days.' : ''}`, c]);
    const r = compare(D, d => dutyMins(addDays(d, -1)) >= 480, d => readiness(d)?.score ?? null);
    if (r.need == null) out.push(['🔋', 'Duty load vs readiness', `Readiness after heavy duty: <b>${Math.round(r.a)}</b> vs <b>${Math.round(r.b)}</b>.`, r]);
  }
  // 4. Gym → slips
  c = compare(D, d => (paint(d).totals.gym || 0) >= 20, slips);
  out.push(['🏋️', 'Lifting vs slips', c.need != null ? `Map a few more gym sessions to see this.` : `On lifting days: <b>${f1(c.a)}</b> slips vs <b>${f1(c.b)}</b> on rest days.`, c]);
  // 5. Screen Time → study
  c = compare(D, d => screenMins(d).total >= 120, d => { const p = paint(d).totals.study; return p ?? 0; });
  if (c.need == null) out.push(['📱', 'Screen Time vs study', `Days with 2h+ scrolling: <b>${dur(c.a)}</b> studied, vs <b>${dur(c.b)}</b> on lighter days.`, c]);
  // 6. Hardest weekday
  const wd = [0, 0, 0, 0, 0, 0, 0], wn = [0, 0, 0, 0, 0, 0, 0];
  for (const d of D) { const i = parseD(d).getDay(); wd[i] += slips(d); wn[i]++; }
  const rates = wd.map((v, i) => wn[i] ? v / wn[i] : 0), worst = rates.indexOf(Math.max(...rates));
  if (D.length >= 14 && rates[worst] > 0) out.push(['📅', 'Hardest day', `<b>${DOW[worst]}days</b> average ${f1(rates[worst])} slips. Pre-plan that evening: gym, the gang, or the guitar.`, {}]);
  return out;
}
function calibCard(c) {
  if (c.done) return '';
  const slips = S.events.filter(e => habit(e.k) && habit(e.k).unit !== 'min').length, tagged = S.events.filter(e => e.tr).length;
  const row = (ok, t, s2) => `<div class="hstack small" style="padding:5px 0"><span style="width:22px">${ok ? '✅' : '⏳'}</span><span class="grow"><b>${t}</b> <span class="muted">${s2}</span></span></div>`;
  return `<div class="card glow" data-key="calib"><h2>Week 1 · calibration <span class="end num">day ${c.days.length} of 7</span></h2>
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
function studyCard() {
  const L = studyLink();
  if (!L.src) return `<div class="card" data-key="study"><h2>Habits vs NEET PG study</h2><p class="hint" style="margin:0">Link PG27 (Settings → Cloud & PG27) or map Study moments, and this shows what each habit costs you in study time.</p></div>`;
  const ok = L.rows.filter(r => r.ok), wait = L.rows.filter(r => !r.ok);
  return `<div class="card" data-key="study"><h2>Habits vs NEET PG study</h2>
    ${ok.map(r => `<div class="insight"><span class="em">${h(r.hb.icon)}</span><div><b>${h(showName(r.hb))}</b><div class="small muted" style="margin-top:3px;line-height:1.45">${Math.abs(r.diff) < 20 ? `No clear difference yet: ${dur(r.a)} vs ${dur(r.b)} of ${r.next ? 'next-day ' : ''}study (${r.na} vs ${r.nb} days).` : `${h(studyLine(r))}${r.diff < 0 ? ` <b class="bad-t">${dur(-r.diff)} less.</b>` : ''}`}</div></div></div>`).join('')}
    ${wait.length ? `<p class="hint">${ok.length ? 'Still waiting: ' : ''}${wait.map(r => `${h(showName(r.hb))} (${r.na} vs ${r.nb} days)`).join(' · ')}. Needs 3+ finished days on each side${wait.some(r => r.next) ? ', with the next day tracked too' : ''}.</p>` : ''}</div>`;
}
// The week review: due on Sunday evening and Monday; any other day it shows the week so far.
function reviewCard() {
  const due = reviewDue(), mon = mondayOf(today()), wf = focusFor(mon), fm = measureFocus(wf, mon);
  if (!due && !wf) return '';
  return `<div class="card${due ? ' glow' : ''}" data-key="review"><h2>🗓️ Week review</h2>
    ${wf ? `<p style="margin:0 0 6px;font-weight:600">This week: ${h(wf.text)}</p>${fm ? `<p class="hint" style="margin-top:0">${fm.got} of ${fm.of} finished days so far, target ${fm.need}.</p>` : ''}` : ''}
    ${due ? '<p class="hint" style="margin-top:0">Five minutes: this week vs last, what worked, one change for next week.</p>' : ''}
    <button class="btn${due ? ' primary' : ''}" data-act="i-review" data-v="${due || mon}">${due ? 'Start the review' : 'The week so far'}</button></div>`;
}
function riskCard() {
  const ws = windows(), tc = triggerCounts(null, 30);
  if (!ws.length && !tc.list.length) return '';
  return `<div class="card" data-key="risk"><h2>Danger hours & triggers</h2>
    ${ws.map(w => { const wt = windowTrigger(w, [w.hb.id]); return `<div class="insight"><span class="em">${h(w.hb.icon)}</span><div><b>${h(showName(w.hb))} · ${winLabel(w)}</b><div class="small muted" style="margin-top:3px;line-height:1.45">${w.n} of ${w.total} logs in 3 weeks.${wt?.t ? ` Mostly "${h(wt.t.name.toLowerCase())}": ${h(wt.t.plan)}` : ''}</div></div></div>`; }).join('')}
    ${tc.list.length ? `<p class="hint">Top trigger overall: <b>${h(tc.list[0].t.icon)} ${h(tc.list[0].t.name)}</b> (${tc.list[0].n} of ${tc.tagged} tagged logs).</p>` : ''}</div>`;
}
export function render() {
  const days = range(30), t = today(), c = calib(), rc = reclaimed(30), sp = spent(30);
  const tdays = days.filter(tracked), full = tdays.filter(d => dayPct(d) >= 0.999).length;
  const done = tdays.filter(d => d < today());
  const urges30 = days.reduce((a, d) => a + sumOn(d, 'urge_resisted'), 0);
  const week = range(7), tot = {}; let unm = 0;
  for (const d of week) { const L = paint(d); for (const [k, v] of Object.entries(L.totals)) tot[k] = (tot[k] || 0) + v; if (tracked(d)) unm += L.unmapped; }
  const cats = active('moments').filter(c2 => tot[c2.id]).sort((a, b) => tot[b.id] - tot[a.id]), maxT = Math.max(1, ...cats.map(c2 => tot[c2.id]));
  const noSleep = !sleepHours(t), total = sp.reduce((a, x) => a + x.money, 0);
  return `${topBar('Insights', 'From your own data only')}
  ${calibCard(c)}
  ${reviewCard()}
  ${expCard()}
  <div class="card" data-key="heat"><h2>30-day consistency <span class="end num">${full} of ${tdays.length} tracked ${tdays.length === 1 ? 'day' : 'days'} full</span></h2>
    <div class="heat">${days.map(d => { const tr = tracked(d), p = tr ? dayPct(d) : 0; return `<i class="${d === t ? 't ' : ''}${tr ? '' : d < S.settings.start ? 'pre' : 'gap'}" style="background:${tr && p ? `rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})` : ''}" title="${fmtDay(d)} ${tr ? `${Math.round(p * 100)}%` : 'no data'}"></i>`; }).join('')}</div>
    <div class="ticks"><span>${fmtDay(days[0])}</span><span>Today</span></div>
    <p class="hint">Striped = before you started. Outlined = no data that day (not counted as a zero).</p></div>
  <div class="card" data-key="hours"><h2>Last 7 days · where the hours went</h2>
    <div class="bars">${cats.map(c2 => `<div class="r"><span>${h(c2.icon)} ${h(showName(c2))}</span><div class="pbar"><i style="transform:scaleX(${(tot[c2.id] / maxT).toFixed(3)});background:${c2.color}"></i></div><span class="num">${dur(tot[c2.id])}</span></div>`).join('') || '<div class="empty">Nothing mapped yet.</div>'}
      ${unm ? `<div class="r"><span class="faint">Unmapped</span><div class="pbar"><i style="transform:scaleX(${Math.min(1, unm / maxT).toFixed(3)});background:var(--line-2)"></i></div><span class="num">${dur(unm)}</span></div>` : ''}</div>
    <p class="hint">${pgLinked() ? 'Sleep, duty and study come straight from PG27. ' : ''}${noSleep ? 'Last night\'s sleep hasn\'t arrived yet: it comes with the Watch Health Shortcut (or PG27\'s), so the early hours count as unmapped until then.' : ''}</p></div>
  <div class="card" data-key="recl"><h2>Money & urges · 30 days</h2>
    <div class="hstack" style="gap:22px"><div><div class="big num">${rupee(total)}</div><div class="small muted">spent (logged)</div></div>
      <div><div class="big num ${rc.calibrating ? '' : rc.money < 0 ? 'bad-t' : 'good-t'}">${rc.calibrating ? '—' : rupee(Math.abs(Math.round(rc.money)))}</div><div class="small muted">${rc.calibrating ? `reclaimed: day ${rc.have}/7` : rc.money < 0 ? 'spent above week 1' : 'saved vs. week 1'}</div></div>
      <div><div class="big num">${urges30}</div><div class="small muted">urges beaten</div></div></div></div>
  ${riskCard()}
  ${studyCard()}
  <div class="card" data-key="corr"><h2>Your patterns</h2>${insights().map(([em, title, text]) => `<div class="insight"><span class="em">${em}</span><div><b>${title}</b><div class="small muted" style="margin-top:3px;line-height:1.45">${text}</div></div></div>`).join('')}</div>
  <div class="card" data-key="caps"><h2>Under cap · finished days</h2>${active('habits').map(hb => { const ok = done.filter(d => countOn(d, hb.id) <= (+hb.cap || 0)).length; return `<div class="hstack small" style="padding:6px 0"><span style="width:26px">${h(hb.icon)}</span><span class="grow">${h(showName(hb))}</span><span class="num">${done.length ? `${ok}/${done.length} days` : '—'}</span></div>`; }).join('')}${done.length ? '' : '<p class="hint">Today only counts once it\'s over.</p>'}</div>`;
}
ACT['i-review'] = el => openReview(el.dataset.v);
ACT['i-exp-start'] = el => { startExp(el.dataset.h, el.dataset.t); haptic(2); commit(); toast('Experiment on. Day 1 of 7.'); };
ACT['i-exp-end'] = el => { endExp(el.dataset.v === '1'); haptic(); commit(); toast(el.dataset.v === '1' ? 'Kept. It\'s part of your plan now.' : 'Experiment ended.'); };
ACT['i-trig-edit'] = () => openEditor('triggers');
export const _i = { ICON, sumOn, habit, peekDay };
