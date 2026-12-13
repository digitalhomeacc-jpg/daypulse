// Insights: 30-day consistency, where the hours go, and correlations from your own data.
// Each one says how many days it's based on, and stays quiet until there's enough.
import { S, h, today, addDays, fmtDay, dur, rupee, DOW, parseD, active, habit, showName, countOn, sumOn, dayPct, floorPct, peekDay, screenMins } from '../core.js';
import { ICON } from '../ui.js';
import { paint } from '../ledger.js';
import { sleepHours, hrvRhr, dutyMins, pgLinked } from '../pg27.js';
import { readiness } from './health.js';
import { reclaimed } from './control.js';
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
  const D = range(45).filter(d => d >= S.settings.start && d < today()), out = [];
  const short = (+S.settings.sleepGoal || 7.5) - 1;
  // 1. Sleep → next-day slips (sleep is filed under the day you woke, so same-day)
  let c = compare(D, d => { const s = sleepHours(d); return s ? s.h < short : null; }, slips);
  out.push(['😴', 'Sleep vs slips', c.need != null ? `Needs ${c.need} more nights with sleep data on both sides of ${f1(short)} h.` : c.a > c.b ? `After nights under ${f1(short)} h you slip <b class="bad-t">${f1(c.a)}×</b> a day, vs <b>${f1(c.b)}×</b> after better sleep. Sleep is your cheapest defence.` : `Short nights haven't raised your slips (${f1(c.a)} vs ${f1(c.b)} a day). Good control.`, c]);
  // 2. Floor → mood
  c = compare(D, d => peekDay(d) ? floorPct(d) >= 0.85 : null, d => peekDay(d)?.mood ?? null);
  out.push(['🧹', 'The Floor vs mood', c.need != null ? `Rate your battery on a few more days (${c.na + c.nb} so far).` : `Days you win The Floor average mood <b class="good-t">${f1(c.a)}/5</b>, vs <b>${f1(c.b)}/5</b> on days you don't. The basics move how you feel.`, c]);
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
export function render() {
  const days = range(30), t = today(), rc = reclaimed(30), urgesAll = S.events.filter(e => e.k === 'urge_resisted').length;
  const week = range(7), tot = {}; let unm = 0;
  for (const d of week) { if (d < S.settings.start) continue; const L = paint(d); for (const [k, v] of Object.entries(L.totals)) tot[k] = (tot[k] || 0) + v; unm += L.unmapped; }
  const cats = active('moments').filter(c => tot[c.id]).sort((a, b) => tot[b.id] - tot[a.id]), maxT = Math.max(1, ...cats.map(c => tot[c.id]));
  const full = days.filter(d => d >= S.settings.start && d <= t && dayPct(d) >= 0.999).length;
  return `${topBar('Insights', 'What your days are telling you')}
  <div class="card" data-key="heat"><h2>30-day consistency <span class="end num">${full} full days</span></h2>
    <div class="heat">${days.map(d => { const p = d <= t ? dayPct(d) : 0; return `<i class="${d === t ? 't' : ''}" style="background:${p ? `rgba(76,201,192,${(0.18 + 0.82 * p).toFixed(2)})` : ''}" title="${fmtDay(d)} ${Math.round(p * 100)}%"></i>`; }).join('')}</div>
    <div class="ticks"><span>${fmtDay(days[0])}</span><span>Today</span></div></div>
  <div class="card" data-key="hours"><h2>Last 7 days · where the hours went</h2>
    <div class="bars">${cats.map(c => `<div class="r"><span>${h(c.icon)} ${h(showName(c))}</span>${`<div class="pbar"><i style="transform:scaleX(${(tot[c.id] / maxT).toFixed(3)});background:${c.color}"></i></div>`}<span class="num">${dur(tot[c.id])}</span></div>`).join('') || '<div class="empty">Map a few moments first.</div>'}
      ${unm ? `<div class="r"><span class="faint">Unmapped</span><div class="pbar"><i style="transform:scaleX(${Math.min(1, unm / maxT).toFixed(3)});background:var(--line-2)"></i></div><span class="num">${dur(unm)}</span></div>` : ''}</div>
    ${pgLinked() ? '<p class="hint">Sleep, duty and study come straight from PG27.</p>' : ''}</div>
  <div class="card" data-key="recl"><h2>Reclaimed · 30 days</h2>
    <div class="hstack" style="gap:22px"><div><div class="big num good-t">${rupee(rc.money)}</div><div class="small muted">money</div></div><div><div class="big num good-t">${dur(rc.mins)}</div><div class="small muted">hours</div></div><div><div class="big num">${urgesAll}</div><div class="small muted">urges beaten</div></div></div></div>
  <div class="card" data-key="corr"><h2>Your patterns</h2>${insights().map(([em, title, text]) => `<div class="insight"><span class="em">${em}</span><div><b>${title}</b><div class="small muted" style="margin-top:3px;line-height:1.45">${text}</div></div></div>`).join('')}</div>
  <div class="card" data-key="caps"><h2>Under cap · 30 days</h2>${active('habits').map(hb => { const n = days.filter(d => d >= S.settings.start && d <= t).length || 1, ok = days.filter(d => d >= S.settings.start && d <= t && countOn(d, hb.id) <= (+hb.cap || 0)).length; return `<div class="hstack small" style="padding:6px 0"><span style="width:26px">${h(hb.icon)}</span><span class="grow">${h(showName(hb))}</span><span class="num">${ok}/${n} days</span></div>`; }).join('')}</div>`;
}
export const _i = { ICON, sumOn, habit, peekDay };
