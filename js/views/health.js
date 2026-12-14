// Health & Fuel: a 0–100 Recovery Readiness score from the Watch + PG27, Apple Watch metrics,
// hydration, a 1-tap high-protein food logger, and a 14-day weight trend.
import { S, h, today, addDays, fmtDay, dur, clock, dayStart, parseD, DOW, MON, water, meals, protein, kcal, addEvent, removeEvent, day, stampDay, active, floorPct, peekDay, touch } from '../core.js';
import { ring, bar, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SCREENS } from '../nav.js';
import { days, avg, f1, go, tile, tiles, row, group, related, note, stats, bars, mini, line, xrange, card, sec } from './kit.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import { sleepHours, sleepSegs, hrvRhr, dutyMins, pgLinked, shortcutCheck } from '../pg27.js';
import { applyHealthPayload } from '../quick.js';
import { topBar } from './today.js';
import { openEditor } from './editor.js';
import { openStudio } from './settings.js';

/* ---------- readiness ---------- */
function baseline(d, f) { const v = []; for (let i = 1; i <= 14; i++) { const x = f(addDays(d, -i)); if (x != null) v.push(x); } return v.length >= 3 ? avg(v) : null; }
export function readiness(d = today()) {
  // A score only when last night's sleep is known, and HRV / resting HR count only once there are
  // 3+ days to compare them against. Missing parts are listed, never filled with a guess.
  const parts = [], wait = [], goal = +S.settings.sleepGoal || 7.5;
  const sl = sleepHours(d);
  const { hrv, rhr } = hrvRhr(d);
  const bh = baseline(d, x => hrvRhr(x).hrv), br = baseline(d, x => hrvRhr(x).rhr);
  if (hrv != null) { if (bh) parts.push(['HRV', 0.25, Math.max(0, Math.min(100, 60 + (hrv / bh - 1) * 250)), `${hrv} ms · your base ${Math.round(bh)}`]); else wait.push(`HRV ${hrv} ms (needs 3 days for a baseline)`); }
  if (rhr != null) { if (br) parts.push(['Resting HR', 0.15, Math.max(0, Math.min(100, 75 - (rhr - br) * 8)), `${rhr} bpm · your base ${Math.round(br)}`]); else wait.push(`Resting HR ${rhr} bpm (needs 3 days for a baseline)`); }
  if (pgLinked()) { const dm = dutyMins(addDays(d, -1)); parts.push(['Duty load', 0.1, Math.max(10, Math.min(100, 100 - dm / 60 * 3.75)), dm ? `${dur(dm)} yesterday (PG27)` : 'Off yesterday (PG27)']); }
  const y = addDays(d, -1); if (peekDay(y)) parts.push(['Yesterday\'s Floor', 0.1, floorPct(y) * 100, `${Math.round(floorPct(y) * 100)}%`]);
  if (!sl) return null;
  parts.unshift(['Sleep', 0.4, Math.max(0, Math.min(100, (sl.h - 4) / (goal - 4) * 100)), `${dur(sl.h * 60)} · ${sl.src}`]);
  const w = parts.reduce((a, p) => a + p[1], 0), score = Math.round(parts.reduce((a, p) => a + p[1] * p[2], 0) / w);
  const label = score >= 80 ? ['Ready', 'Train heavy, take the hard study block.'] : score >= 62 ? ['Steady', 'Normal day. Lift if planned, keep the evening easy.'] : score >= 45 ? ['Go easy', 'Low-Battery day. Floor first, light movement, early night.'] : ['Recover', 'Protect sleep tonight. Hydrate, eat protein, no heroics.'];
  return { score, parts, label, wait };
}

/* ---------- the Health page: one tile per measure; each opens its own screen ---------- */
const WM = { steps: ['Steps', '', 'var(--accent-2)', '👣'], hrv: ['HRV', 'ms', 'var(--violet)', '〰️'], rhr: ['Resting HR', 'bpm', 'var(--bad)', '❤️'], move: ['Move', 'kcal', '#ff375f', '🔥'], exercise: ['Exercise', 'min', 'var(--accent-2)', '🏃'], stand: ['Stand', 'h', 'var(--sky)', '🧍'], vo2: ['VO₂ max', '', 'var(--sky)', '🫁'], spo2: ['SpO₂', '%', 'var(--sky)', '🩸'] };
// A number for any day: null when there's nothing that day.
export function hval(d, k) {
  if (k === 'sleep') return sleepHours(d)?.h ?? null;
  if (k === 'hrv' || k === 'rhr') return hrvRhr(d)[k] ?? null;
  if (k === 'weight') return peekDay(d)?.weight ?? S.health[d]?.weight ?? null;
  if (k === 'ready') return readiness(d)?.score ?? null;
  const v = S.health[d]?.[k]; return v == null || v === '' ? null : +v;
}
const fmtV = (k, v) => v == null ? '–' : k === 'sleep' ? dur(v * 60) : k === 'steps' ? Math.round(v).toLocaleString('en-IN') : k === 'weight' ? (+v).toFixed(1) : Math.round(v);
const latest = (k, n = 3) => { for (let i = 0; i < n; i++) { const d = addDays(today(), -i), v = hval(d, k); if (v != null) return { d, v }; } return null; };
const has = k => days(14).some(d => hval(d, k) != null);
const tone = s => s == null ? '' : s < 45 ? 'bad' : s < 62 ? 'warn' : '';

export function render() {
  const d = today(), R = readiness(d), wl = water(d), wg = +S.settings.waterGoal || 3000, pr = protein(d), pg = +S.settings.proteinGoal || 140;
  const w7 = days(7), sl = latest('sleep', 2), wt = latest('weight', 14);
  const watchTile = k => { const [t, u, c, ic] = WM[k], L = latest(k); return tile({ id: 'metric', p: { k }, icon: ic, title: t, value: L ? fmtV(k, L.v) : '–', unit: u, c, viz: mini(w7.map(x => hval(x, k)), c) }); };
  const shown = ['steps', 'hrv', 'rhr'].filter(has), more = Object.keys(WM).filter(k => !shown.includes(k) && has(k));
  const last = S.health[d]?.at || S.health[addDays(d, -1)]?.at;
  return `${topBar('Health', 'Recovery · fuel · body')}
  ${tiles('h-top', [
    R ? tile({ id: 'ready', icon: '🔋', title: 'Readiness', value: R.score, sub: R.label[0], wide: true, c: R.score < 45 ? 'var(--bad)' : R.score < 62 ? 'var(--warn)' : 'var(--accent)', viz: ring(R.score / 100, '', '', 54, tone(R.score)) })
      : tile({ id: 'ready', icon: '🔋', title: 'Readiness', value: '–', sub: 'Waiting for last night\'s sleep', wide: true }),
    tile({ id: 'sleep', icon: '🌙', title: 'Sleep', value: sl ? dur(sl.v * 60) : '–', c: 'var(--violet)', sub: sleepSub(sl, d), viz: mini(w7.map(x => hval(x, 'sleep')), 'var(--violet)') }),
    tile({ id: 'water', icon: '💧', title: 'Water', value: (wl / 1000).toFixed(2), unit: `/ ${(wg / 1000).toFixed(1)} L`, c: 'var(--sky)', viz: bar(wl / wg, 'sky'), extra: `<button class="t2-x" data-act="h-water" data-v="${+S.settings.glass || 250}" aria-label="Add ${+S.settings.glass || 250} ml">+${+S.settings.glass || 250}</button>` }),
    tile({ id: 'fuel', icon: '🍳', title: 'Protein', value: pr, unit: `/ ${pg} g`, c: 'var(--warn)', viz: bar(pr / pg, 'warn') }),
    tile({ id: 'weight', icon: '⚖️', title: 'Weight', value: wt ? fmtV('weight', wt.v) : '–', unit: wt ? 'kg' : '', c: 'var(--accent)', viz: mini(days(14).map(x => hval(x, 'weight')).slice(-7), 'var(--accent)') }),
    ...shown.map(watchTile)])}
  ${group(more.length ? 'More from the Watch' : '', more.map(k => row({ id: 'metric', p: { k }, icon: WM[k][3], title: WM[k][0], value: `${fmtV(k, latest(k)?.v)}${WM[k][1] ? ` ${WM[k][1]}` : ''}` })), 'h-more')}
  ${group('Apple Watch data', [row({ act: 'h-studio', icon: '⌚', title: 'Silent Health automation', sub: last ? `Last delivery ${clock(last)}` : 'No delivery yet', chev: true }), row({ act: 'h-import', icon: '📥', title: 'Import a Health export', chev: true })], 'h-data')}`;
}

/* ---------- screens ---------- */
SCREENS.ready = { title: () => 'Readiness', render() {
  const d = today(), R = readiness(d), L = days(14);
  if (!R) return `${card(`<div class="mid">Waiting for last night's sleep</div>`, 'rd-w')}${note('It comes from PG27 or the Watch Health Shortcut. DayPulse never guesses it.')}${related([['sleep', null, '🌙', 'Sleep']])}`;
  return `${card(`<div class="heroline">${ring(R.score / 100, R.score, 'Readiness', 112, tone(R.score))}<div class="grow"><div class="mid">${R.label[0]}</div><p class="hint" style="margin-top:4px">${R.label[1]}</p></div></div>`, 'rd-h', 'hero')}
    ${sec('What it\'s made of')}${card(`<div class="comp">${R.parts.map(p => `<span class="muted">${p[0]}</span>${bar(p[2] / 100, p[2] < 45 ? 'bad' : p[2] < 62 ? 'warn' : '')}<span class="small num">${h(p[3])}</span>`).join('')}</div>`, 'rd-p')}
    ${sec('14 days')}${card(line(L.map(x => readiness(x)?.score ?? null), { color: 'var(--accent)', pad: 4, dayList: L, tip: v => `${v} readiness` }) + xrange(L), 'rd-l')}
    ${R.wait.length ? note(`Not counted yet: ${h(R.wait.join('; '))}.`) : ''}
    ${related([['sleep', null, '🌙', 'Sleep', sleepHours(d) ? dur(sleepHours(d).h * 60) : ''], ['metric', { k: 'hrv' }, '〰️', 'HRV'], ['metric', { k: 'rhr' }, '❤️', 'Resting HR'], ['pattern', { k: 'duty' }, '🩺', 'Duty load vs HRV']])}`;
} };

const sleepSub = (sl, d) => { if (!sl) return 'No Watch data yet'; const x = sleepHours(sl.d);
  return sl.d !== d ? 'last known' : x?.checkin ? 'check-in' : x?.bed ? `${clock(x.bed)}–${clock(x.wake)}` : ''; };
/* ---------- sleep, night by night ---------- */
// A night is filed under the morning you woke (6 pm the day before → 6 pm), as Health shows it.
const H16 = 16 * 36e5, ws = w => dayStart(w) - 4 * 36e5; // the schedule chart runs 8 pm → noon
// Asleep parts of night w (ms), from the calendar-day segments of the evening before and that day.
function nightParts(w) {
  const out = [];
  for (const x of [addDays(w, -1), w]) { const x0 = dayStart(x); for (const [a, b] of sleepSegs(x) || []) out.push([x0 + a * 6e4, x0 + b * 6e4]); }
  const n0 = dayStart(w) - 6 * 36e5, n1 = dayStart(w) + 18 * 36e5;
  return out.filter(([a, b]) => b > n0 && a < n1).sort((x, y) => x[0] - y[0]);
}
// The Sleep moment (Shutdown → the wake brief) that ended that morning: time in bed.
const inBed = w => { const n0 = dayStart(w) - 6 * 36e5, n1 = dayStart(w) + 14 * 36e5;
  return S.blocks.filter(b => b.c === 'sleep' && b.b && b.b > n0 && b.b <= n1 && b.b - b.a >= 2 * 36e5).map(b => [b.a, b.b]); };
export function night(w) {
  const s = sleepHours(w), parts = nightParts(w), bed = inBed(w);
  const from = s?.bed || parts[0]?.[0] || null, to = s?.wake || parts[parts.length - 1]?.[1] || null;
  // A night saved with its times but not its segments still draws, from falling asleep to waking.
  const segs = parts.length ? parts : s && !s.checkin && s.bed && s.wake ? [[s.bed, s.wake]] : [];
  return { d: w, h: s?.h ?? null, src: s?.src || null, checkin: !!s?.checkin, from, to, parts: s?.parts || parts.length, segs, bed };
}
function nightRow(n) {
  const t = today(), title = n.d === t ? 'Last night' : fmtDay(n.d);
  const sub = n.h != null && n.from && !n.checkin ? `${clock(n.from)} → ${clock(n.to)}${n.parts > 1 ? ` · ${n.parts} parts` : ''}`
    : n.checkin ? 'Check-in in PG27, no Watch data'
    : n.bed.length ? `In bed ${clock(n.bed[0][0])} → ${clock(n.bed[n.bed.length - 1][1])} · no Watch data, not counted`
    : 'Not recorded';
  return row({ id: 'day', p: { d: n.d }, key: `nt-${n.d}`, icon: n.h == null ? '·' : n.h < (+S.settings.sleepGoal || 7.5) - 1 ? '🟠' : '🌙', title, sub, value: n.h != null ? `${n.checkin ? '~' : ''}${dur(n.h * 60)}` : '–' });
}
// Bed → wake for each night, 8 pm at the top to noon at the bottom: asleep solid, in bed faint.
function schedule(L) {
  const pos = (w, a, b) => { const o = ws(w), top = Math.max(0, (a - o) / H16), bot = Math.min(1, (b - o) / H16); return bot > top ? `top:${(top * 100).toFixed(1)}%;height:${((bot - top) * 100).toFixed(1)}%` : ''; };
  const cols = L.map(w => { const n = night(w); return `<div ${go('day', { d: w })}>${n.bed.map(([a, b]) => pos(w, a, b)).filter(Boolean).map(st => `<i class="bd" style="${st}"></i>`).join('')}${n.checkin ? '' : n.segs.map(([a, b]) => pos(w, a, b)).filter(Boolean).map(st => `<i style="${st}"></i>`).join('')}</div>`; }).join('');
  const lab = i => L.length <= 7 ? DOW[parseD(L[i]).getDay()][0] : i % 2 === (L.length - 1) % 2 ? `${parseD(L[i]).getDate()}` : '';
  return `<div class="sch" style="--n:${L.length}"><div class="sch-y"><span>8p</span><span>12a</span><span>4a</span><span>8a</span><span>12p</span></div><div class="sch-p">${cols}</div></div>
    <div class="ch-x sch-x" style="--n:${L.length}">${L.map((_, i) => `<span>${lab(i)}</span>`).join('')}</div>
    <div class="hlegend"><span><i style="background:var(--violet)"></i>Asleep (Watch)</span><span><i style="background:color-mix(in srgb, var(--violet) 25%, transparent)"></i>In bed, awake</span></div>`;
}
// Average time of falling asleep / waking, and how much bedtime moves night to night.
function timing(ns) {
  const off = (n, k) => (n[k] - dayStart(n.d)) / 6e4, ok = ns.filter(n => n.h != null && n.from && !n.checkin);
  if (ok.length < 3) return null;
  const b = ok.map(n => off(n, 'from')), wv = ok.map(n => off(n, 'to')), mb = avg(b), mw = avg(wv);
  const sd = Math.sqrt(avg(b.map(x => (x - mb) ** 2)));
  return { bed: clock(dayStart(today()) + mb * 6e4), wake: clock(dayStart(today()) + mw * 6e4), sd: Math.round(sd), n: ok.length };
}

// When the Health Shortcut is set up so the nights can't match the Health app, say what to change.
function fixCard() {
  const c = shortcutCheck(), out = [];
  if (c.oneBlock) out.push('Your last nights each arrived as one unbroken block, so awake time is probably counted as sleep. In the Health Shortcut, <b>Find Health Samples</b> needs two filters: <b>Value is not In Bed</b> and <b>Value is not Awake</b>.');
  if (c.short) out.push(`The Health Shortcut looks back only ${Math.max(1, Math.round(c.span))} ${Math.round(c.span) === 1 ? 'day' : 'days'}. Set <b>Find Health Samples</b> → Start Date <b>is in the last 14 days</b>, so a night either app missed is filled in next run.`);
  return out.length ? `<div class="card warn" data-key="sl-fix"><p class="small" style="margin:0">⚠️ ${out.join('</p><p class="small" style="margin:8px 0 0">')}</p><p class="hint" style="margin:8px 0 0">The Shortcut is in the Shortcuts app; its steps are in PG27 → Settings → Apple Health.</p></div>` : '';
}
SCREENS.sleep = { title: () => 'Sleep', render() {
  const t = today(), L = days(14), L30 = days(30), goal = +S.settings.sleepGoal || 7.5, v = L.map(d => hval(d, 'sleep'));
  const a7 = avg(days(7).map(d => hval(d, 'sleep'))), a30 = avg(L30.map(d => hval(d, 'sleep')));
  const short = L30.filter(d => { const x = hval(d, 'sleep'); return x != null && x < goal - 1; }).length, nights = L30.filter(d => hval(d, 'sleep') != null).length;
  const last = latest('sleep', 2), N = L.slice().reverse().map(night).filter(n => n.h != null || n.bed.length || n.d >= (S.settings.start || n.d)), tm = timing(N);
  return `${fixCard()}${stats([[last ? dur(last.v * 60) : '–', last?.d === t ? 'last night' : 'last known'], [a7 == null ? '–' : dur(a7 * 60), '7-day average'], [a30 == null ? '–' : dur(a30 * 60), '30-day average'], [`${short}/${nights}`, `nights under ${f1(goal - 1)} h`, short > nights / 3 ? 'warn-t' : '']])}
    ${sec('14 nights', 'sl14', `goal ${f1(goal)} h`)}${card(bars(v, { goal, dayList: L, color: 'var(--violet)', tip: x => dur(x * 60), fmt: x => `${f1(x)}h` }), 'sl-b')}
    ${sec('When you slept', 'slw', 'bed → wake')}${card(schedule(L), 'sl-s')}
    ${tm ? stats([[tm.bed, 'asleep, average'], [tm.wake, 'awake, average'], [`±${dur(tm.sd)}`, 'bedtime moves', tm.sd > 60 ? 'warn-t' : '']]) : ''}
    ${group('Night by night', [...N.map(nightRow), row({ id: 'nights', title: 'All nights', key: 'all-n' })], 'nights')}
    ${note('Time asleep from your Watch, 6 pm to 6 pm, under the morning you woke: the Health app\'s Sleep → Time Asleep, and the same number PG27 shows (both apps read each delivery the same way, and the newest one wins). Your Sleep moment is time in bed; the part the Watch didn\'t count as asleep shows on the Map as In bed, awake. A PG27 check-in counts only on a night with no Watch data. Goal in Settings → Goals.')}
    ${related([['ready', null, '🔋', 'Readiness'], ['pattern', { k: 'sleep' }, '😴', 'Sleep vs slips'], ['study', null, '📚', 'NEET PG study', 'Short nights vs study'], ['day', { d: t }, '🗺️', 'Last night on the Map']])}`;
} };
// Every night since you started (up to 180), newest first, a group per month.
SCREENS.nights = { title: () => 'All nights', render() {
  const t = today(), start = S.settings.start || addDays(t, -30), out = new Map();
  for (let i = 0; i < 180; i++) { const d = addDays(t, -i); const n = night(d); if (d < start && n.h == null) break; const k = `${MON[parseD(d).getMonth()]} ${parseD(d).getFullYear()}`; out.set(k, [...(out.get(k) || []), n]); }
  return [...out].map(([m, ns]) => { const ok = ns.filter(n => n.h != null && !n.checkin); return group(`${m} · ${ok.length ? `${dur(avg(ok.map(n => n.h)) * 60)} average` : 'no Watch data'}`, ns.map(nightRow), `nm-${m}`); }).join('') || '<div class="empty">No nights yet.</div>';
} };

const kfmt = (k, x) => x >= 1000 ? `${(x / 1000).toFixed(x >= 1e4 ? 0 : 1)}k` : fmtV(k, x); // 4.0k–10k fits a stat box
SCREENS.metric = { title: p => (WM[p.k] || ['Metric'])[0], render(p) {
  const k = p.k, [t, u, c] = WM[k] || ['', '', 'var(--accent)'], L = days(14), v = L.map(d => hval(d, k)), L30 = days(30).map(d => hval(d, k));
  const last = latest(k, 14), a7 = avg(days(7).map(d => hval(d, k))), a30 = avg(L30), lo = Math.min(...L30.filter(x => x != null)), hi = Math.max(...L30.filter(x => x != null));
  const trend = ['hrv', 'rhr', 'vo2', 'spo2'].includes(k);
  return `${stats([[last ? fmtV(k, last.v) : '–', last?.d === today() ? 'today' : last ? fmtDay(last.d) : 'no data'], [fmtV(k, a7), '7-day average'], [fmtV(k, a30), '30-day average'], [Number.isFinite(lo) ? `${kfmt(k, lo)}–${kfmt(k, hi)}` : '–', '30-day range']])}
    ${sec('14 days', `m14${k}`, u)}${card((trend ? line(v, { color: c, pad: 2, dayList: L, tip: x => `${fmtV(k, x)}${u ? ` ${u}` : ''}` }) + xrange(L) : bars(v, { dayList: L, color: c, tip: x => `${fmtV(k, x)}${u ? ` ${u}` : ''}` })), `m-${k}`)}
    ${k === 'hrv' ? note('Higher than your own average means you have recovered. Compare it with yourself, never with others.') : k === 'rhr' ? note('Lower than your own average is better. A jump of 5+ bpm often means poor sleep, illness or a heavy duty.') : ''}
    ${related([['ready', null, '🔋', 'Readiness'], k === 'steps' || k === 'exercise' || k === 'move' ? ['pattern', { k: 'gym' }, '🏋️', 'Lifting vs slips'] : ['sleep', null, '🌙', 'Sleep'], ['metrics', null, '⌚', 'Everything from the Watch']])}`;
} };
SCREENS.metrics = { title: () => 'Apple Watch', render() {
  return `${group('', Object.keys(WM).map(k => row({ id: 'metric', p: { k }, icon: WM[k][3], title: WM[k][0], value: `${fmtV(k, latest(k, 3)?.v)}${WM[k][1] ? ` ${WM[k][1]}` : ''}` })), 'all-m')}
    ${group('', [row({ act: 'h-studio', icon: '⌚', title: 'Silent Health automation', chev: true }), row({ act: 'h-import', icon: '📥', title: 'Import a Health export', chev: true })], 'm-set')}`;
} };

SCREENS.water = { title: () => 'Water', render() {
  const d = today(), wl = water(d), wg = +S.settings.waterGoal || 3000, L = days(14), v = L.map(x => water(x) / 1000), hit = L.slice(0, -1).filter(x => water(x) >= wg).length;
  return `${card(`<div class="hstack"><span class="big num">${(wl / 1000).toFixed(2)}<small class="muted" style="font-size:15px"> / ${(wg / 1000).toFixed(1)} L</small></span><span class="grow"></span><span class="num muted">${Math.round(wl / wg * 100)}%</span></div>
      <div style="margin:12px 0">${bar(wl / wg, 'sky')}</div>
      <div class="btns"><button class="btn" data-act="h-water" data-v="250">+250</button><button class="btn" data-act="h-water" data-v="500">+500</button><button class="btn" data-act="h-water" data-v="1000">+1 L</button><button class="btn" data-act="h-water-undo" aria-label="Undo last">${ICON.minus}</button></div>`, 'w-now')}
    ${stats([[f1(avg(v.slice(0, -1))), 'L a day, 2 weeks'], [`${hit}/13`, 'days at goal']])}
    ${sec('14 days', 'w14', `goal ${(wg / 1000).toFixed(1)} L`)}${card(bars(v, { goal: wg / 1000, dayList: L, color: 'var(--sky)', fmt: x => `${f1(x)}L` }), 'w-b')}
    ${related([['fuel', null, '🍳', 'Protein & meals'], ['floor', null, '🧱', 'The Floor', 'Water + 1 real meal is a Floor item']])}`;
} };

SCREENS.fuel = { title: () => 'Protein & meals', action: () => `<button class="link" data-act="h-foods">Edit</button>`, render() {
  const d = today(), pr = protein(d), pg = +S.settings.proteinGoal || 140, L = days(14), v = L.map(x => protein(x) || null);
  return `${card(`<div class="hstack"><span class="big num">${pr}<small class="muted" style="font-size:15px"> / ${pg} g</small></span><span class="grow"></span><span class="num muted">${kcal(d)} kcal</span></div><div style="margin-top:12px">${bar(pr / pg, 'warn')}</div>`, 'f-now')}
    ${sec('Tap to log')}<div class="foods" data-key="foods">${active('foods').map(f => `<button class="food" data-key="fd-${f.id}" data-act="h-food" data-id="${f.id}"><span class="em">${h(f.icon || '🍽️')}</span><span><b>${h(f.name)}</b><small class="num">${+f.p || 0} g · ${+f.kcal || 0} kcal</small></span></button>`).join('')}</div>
    ${meals(d).length ? group('Today', meals(d).map(m => `<div class="row lrow" data-key="ml-${m.id}"><span class="em num small faint">${clock(m.at)}</span><span class="grow"><div class="t">${h(m.name)}</div></span><span class="rv num">${m.p} g</span><button class="minus" data-act="h-meal-del" data-id="${m.id}" aria-label="Remove">${ICON.x}</button></div>`), 'meals') : ''}
    ${sec('14 days', 'p14', `goal ${pg} g`)}${card(bars(v, { goal: pg, dayList: L, color: 'var(--warn)', fmt: x => `${x}g` }), 'p-b')}
    ${related([['water', null, '💧', 'Water'], ['weight', null, '⚖️', 'Weight']])}`;
} };

SCREENS.weight = { title: () => 'Weight', render() {
  const d = today(), L = days(30), v = L.map(x => hval(x, 'weight')), pts = v.filter(x => x != null);
  const ch = (n) => { const a = days(n).map(x => hval(x, 'weight')).filter(x => x != null); return a.length >= 2 ? a[a.length - 1] - a[0] : null; };
  const sg = x => x == null ? '–' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;
  return `${stats([[pts.length ? pts[pts.length - 1].toFixed(1) : '–', 'kg, latest'], [sg(ch(7)), 'kg, 7 days'], [sg(ch(30)), 'kg, 30 days']])}
    ${card(`<div class="hstack"><input class="in sm" type="number" step="0.1" inputmode="decimal" placeholder="kg this morning" data-in="h-w" value="${peekDay(d)?.weight ?? ''}"><button class="btn sm" data-act="h-w-save">Save</button></div>`, 'wt-in')}
    ${sec('30 days')}${card(line(v, { color: 'var(--accent)', pad: 0.4, dayList: L, tip: x => `${(+x).toFixed(1)} kg` }) + xrange(L), 'wt-l')}
    ${note('Weigh after waking, before food, on the same scale.')}
    ${related([['fuel', null, '🍳', 'Protein & meals'], ['metric', { k: 'steps' }, '👣', 'Steps']])}`;
} };

/* ---------- actions ---------- */
ACT['h-water'] = el => { const v = +el.dataset.v, e = addEvent('water', v); haptic(); commit(); toast(`+${v} ml`, () => { removeEvent(e.id); commit(); }); };
ACT['h-water-undo'] = () => { const w = S.events.filter(e => e.k === 'water' && e.at >= new Date().setHours(0, 0, 0, 0)).pop(); if (!w) return; removeEvent(w.id); haptic(); commit(); toast(`Removed ${w.v} ml`); };
ACT['h-food'] = el => {
  const f = S.lists.foods.find(x => x.id === el.dataset.id); if (!f) return;
  const e = addEvent('meal', 1, { f: f.id, name: f.name, p: +f.p || 0, kcal: +f.kcal || 0, meal: !!f.meal }); haptic(); commit();
  toast(`${f.name} · ${protein(today())} g today`, () => { removeEvent(e.id); commit(); });
};
ACT['h-meal-del'] = el => { removeEvent(el.dataset.id); haptic(); commit(); };
ACT['h-foods'] = () => openEditor('foods');
ACT['h-studio'] = () => openStudio('health');
let wDraft = null;
INPUT['h-w'] = el => { wDraft = el.value; };
ACT['h-w-save'] = () => { const v = parseFloat(wDraft ?? document.querySelector('[data-in="h-w"]')?.value); if (!(v >= 30 && v <= 250)) return toast('Enter kg, e.g. 78.4'); const d = today(); day(d).weight = Math.round(v * 10) / 10; stampDay(d); wDraft = null; haptic(); commit(); toast(`Weight ${v} kg`); };

/* ---------- file import: Apple Health export.xml / CSV / Health Connect JSON ---------- */
ACT['h-import'] = () => openSheet(() => `<h3>Import health data</h3><p class="lead">Everything is read on this phone. Nothing is uploaded except the daily totals DayPulse keeps.</p>
  <ol class="steps"><li><b>Apple Health:</b> Health app → your photo → Export All Health Data → share the zip to Files → unzip → pick <b>export.xml</b>.</li><li><b>CSV:</b> columns date, steps, move, exercise, stand, sleep, hrv, rhr, vo2, spo2, weight (any subset).</li><li><b>Health Connect / Health Auto Export JSON</b> also works.</li></ol>
  <label class="btn primary block" style="margin-top:14px">Choose file<input type="file" accept=".xml,.csv,.json,text/xml,text/csv,application/json" data-ch="h-file" hidden></label>
  <p class="hint" id="imp-msg"></p>`);
const XML_TYPES = { HKQuantityTypeIdentifierStepCount: ['steps', 'sum'], HKQuantityTypeIdentifierActiveEnergyBurned: ['move', 'sum'], HKQuantityTypeIdentifierAppleExerciseTime: ['exercise', 'sum'], HKQuantityTypeIdentifierHeartRateVariabilitySDNN: ['hrv', 'avg'], HKQuantityTypeIdentifierRestingHeartRate: ['rhr', 'avg'], HKQuantityTypeIdentifierVO2Max: ['vo2', 'last'], HKQuantityTypeIdentifierOxygenSaturation: ['spo2', 'avg'], HKQuantityTypeIdentifierBodyMass: ['weight', 'last'], HKCategoryTypeIdentifierAppleStandHour: ['stand', 'count'] };
CHANGE['h-file'] = async el => {
  const file = el.files?.[0]; if (!file) return;
  const msg = t => { const m = document.getElementById('imp-msg'); if (m) m.textContent = t; };
  msg('Reading…');
  try {
    const from = addDays(today(), -60), days = {};
    const put = (d, k, v, mode) => { if (d < from || !Number.isFinite(v)) return; const o = days[d] || (days[d] = {}); const a = o[k] || (o[k] = { s: 0, n: 0, l: null }); a.s += v; a.n++; a.l = v; a.mode = mode; };
    if (/\.xml$/i.test(file.name)) {
      // Stream through the file in slices: export.xml is often hundreds of MB.
      const CH = 8 << 20; let rest = '';
      const sleep = [];
      for (let off = 0; off < file.size; off += CH) {
        const text = rest + await file.slice(off, off + CH).text();
        const cut = text.lastIndexOf('<Record'); const body = off + CH < file.size ? text.slice(0, cut) : text; rest = off + CH < file.size ? text.slice(cut) : '';
        for (const m of body.matchAll(/<Record type="(HK\w+)"[^>]*?startDate="([^"]+)"[^>]*?endDate="([^"]+)"(?:[^>]*?value="([^"]*)")?/g)) {
          const t = m[1], d = m[2].slice(0, 10);
          if (t === 'HKCategoryTypeIdentifierSleepAnalysis') { if (/Asleep/.test(m[0]) && d >= from) sleep.push([Date.parse(m[2].replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2')), Date.parse(m[3].replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2'))]); continue; }
          const map = XML_TYPES[t]; if (!map) continue;
          const v = map[1] === 'count' ? (/Stood/.test(m[0]) ? 1 : 0) : parseFloat(m[4]);
          put(d, map[0], map[0] === 'spo2' && v <= 1 ? v * 100 : v, map[1] === 'count' ? 'sum' : map[1]);
        }
        msg(`Reading… ${Math.min(100, Math.round((off + CH) / file.size * 100))}%`);
      }
      if (sleep.length) { const ss = sleep.map(x => new Date(x[0]).toISOString()).join('\n'), se = sleep.map(x => new Date(x[1]).toISOString()).join('\n'); applyHealthPayload({ ss, se }, Date.now()); }
    } else if (/\.csv$/i.test(file.name)) {
      const lines = (await file.text()).split(/\r?\n/).filter(Boolean), head = lines.shift().toLowerCase().split(/[,;\t]/).map(s => s.trim());
      for (const ln of lines) { const c = ln.split(/[,;\t]/); const d = (c[head.indexOf('date')] || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue; const p = { date: d }; head.forEach((k, i) => { if (k !== 'date' && c[i] !== '') p[k] = c[i]; }); applyHealthPayload(p, Date.now()); }
    } else {
      const j = JSON.parse(await file.text());
      const rows = Array.isArray(j) ? j : j.data?.metrics ? j.data.metrics.flatMap(m => (m.data || []).map(x => ({ ...x, _n: m.name }))) : j.records || j.days || [];
      const KEY = { step_count: 'steps', steps: 'steps', active_energy: 'move', apple_exercise_time: 'exercise', apple_stand_hour: 'stand', heart_rate_variability: 'hrv', resting_heart_rate: 'rhr', vo2_max: 'vo2', blood_oxygen_saturation: 'spo2', weight_body_mass: 'weight', weight: 'weight' };
      for (const r of rows) { const d = String(r.date || r.startTime || r.time || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue; if (r._n) { const k = KEY[r._n]; if (k) put(d, k, +(r.qty ?? r.Avg ?? r.value), ['steps', 'move', 'exercise', 'stand'].includes(k) ? 'sum' : 'avg'); } else applyHealthPayload({ ...r, date: d }, Date.now()); }
    }
    let n = 0;
    for (const [d, o] of Object.entries(days)) { const p = { date: d }; for (const [k, a] of Object.entries(o)) p[k] = a.mode === 'sum' ? a.s : a.mode === 'avg' ? a.s / a.n : a.l; applyHealthPayload(p, Date.now()); n++; }
    commit(); msg(`Done. ${n || 'All'} days imported.`); haptic(2);
  } catch (e) { msg(`Couldn't read that file: ${e.message}`); }
};
export const _x = { touch, refreshSheet, closeSheet, fmtDay };
