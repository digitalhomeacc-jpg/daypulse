// Health & Fuel: a 0–100 Recovery Readiness score from the Watch + PG27, Apple Watch metrics,
// hydration, a 1-tap high-protein food logger, and a 14-day weight trend.
import { S, h, today, addDays, fmtDay, dur, clock, dayStart, parseD, DOW, MON, water, meals, protein, kcal, addEvent, removeEvent, day, stampDay, active, floorPct, floorDone, floorOn, chk, countOn, peekDay, touch, tracked, hm } from '../core.js';
import { ring, bar, ICON, ii, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { SECTIONS, push } from '../nav.js';
import { playSfx } from '../sfx.js';
import { days, spanLabel, avg, f1, go, tile, tiles, row, group, related, note, stats, bars, mini, line, xrange, card, sec } from './kit.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import { sleepHours, sleepSegs, hrvRhr, dutyMins, pgLinked, shortcutCheck, dutyPlanned, pgDay } from '../pg27.js';
import { applyHealthPayload } from '../quick.js';
import { kcalGoal, paceVerdict, sessions7, setsOn, nextPlan, gymOn, addSet, delSet, exOf, targetSet, nextSet, startPlan, proteinPlan } from '../body.js';
import { startRest } from '../rest.js';
import { PG27_PATH } from '../config.js';
import { studyWeek, reviewDue } from '../coach.js';
import { score, scoreTone, fx, SD, PG } from '../analysis.js';
import { paint } from '../ledger.js';
import { topBar } from './today.js';
import { openEditor } from './editor.js';
import { openStudio, openSettings, openCloud, openData } from './settings.js';
import { measHist } from './body.js';
import { stepsSrc } from '../tasks.js';
import { renderScrubChart } from '../charts.js';
import { IDEAL0, ideal, wakeSkipped, wakeFor, baseWakeFor, lightsOutFor, sleepWindow, mm, morningRoutine, wakeTimes, wakeOffsets, MULTI_WAKE } from '../ideal.js';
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

function bodyTelemetry(d) {
  const mode = ['study', 'score', 'fuel'].includes(S.ui.bodyChart) ? S.ui.bodyChart : 'study';
  const L = days(14, d);
  const cfg = mode === 'study' ? {
    days: L,
    height: 164,
    ariaLabel: 'Study and Sleep 14-day trend',
    a: { label: 'Study', values: L.map(x => { const s = fx(x).study; return s || (tracked(x) || x === d ? 0 : null); }), color: '#4CC9C0', fmt: v => dur(v), axisFmt: v => v >= 60 ? `${Math.round(v / 60 * 10) / 10}h` : `${Math.round(v)}m`, goal: SD(), min: 0 },
    b: { label: 'Sleep', values: L.map(x => fx(x).sleep), color: '#E5B84B', fmt: v => `${f1(v)}h`, axisFmt: v => `${f1(v)}h`, min: 0 },
  } : mode === 'score' ? {
    days: L,
    height: 164,
    ariaLabel: 'Score and Readiness 14-day trend',
    a: { label: 'Score', values: L.map(x => score(x)?.v ?? null), color: '#4CC9C0', fmt: v => `${Math.round(v)}%`, axisFmt: v => `${Math.round(v)}`, goal: 80, min: 0, max: 100 },
    b: { label: 'Readiness', values: L.map(x => readiness(x)?.score ?? null), color: '#E5B84B', fmt: v => `${Math.round(v)}`, axisFmt: v => `${Math.round(v)}`, min: 0, max: 100 },
  } : {
    days: L,
    height: 164,
    ariaLabel: 'Protein and Water 14-day trend',
    a: { label: 'Protein', values: L.map(x => { const p = protein(x); return p > 0 || fx(x).meals ? Math.round(p) : null; }), color: '#4CC9C0', fmt: v => `${Math.round(v)} g`, axisFmt: v => `${Math.round(v)}g`, goal: PG(), min: 0 },
    b: { label: 'Water', values: L.map(x => { const w = water(x); return w > 0 ? +(w / 1000).toFixed(2) : null; }), color: '#E5B84B', fmt: v => `${v.toFixed(1)} L`, axisFmt: v => `${v.toFixed(1)}L`, min: 0 },
  };
  const pills = [['study', 'Study × Sleep'], ['score', 'Score × Readiness'], ['fuel', 'Protein × Water']];
  return `${sec('14-Day Telemetry', 'b-telh', `<button type="button" class="link small" ${go('insights')}>Insights ${ICON.chev}</button>`)}
  <div class="card tel-card" data-key="b-tel">
    <div class="tel-pills" role="tablist">${pills.map(([k, lab]) => `<button type="button" class="tel-pill" data-act="body-chart" data-v="${k}" aria-pressed="${mode === k}">${lab}</button>`).join('')}</div>
    ${renderScrubChart('body-tel', cfg)}
  </div>`;
}

export function render() {
  const d = today(), R = readiness(d), wl = water(d), wg = +S.settings.waterGoal || 3000, glass = +S.settings.glass || 250;
  const pr = protein(d), pg = +S.settings.proteinGoal || 140, w7 = days(7), sl = latest('sleep', 2), wt = latest('weight', 14), kg = kcalGoal(), pv = paceVerdict();
  const gList = gymOn(d), gCur = gList.find(e => (e.s?.length || 0) < (e.t?.sets || 3)), gPlan = peekDay(d)?.gymT, gExName = gCur ? (exOf(gCur.x)?.n || gCur.x) : '';
  const fl = floorOn(d), amSkin = fl.find(f => f.id === 'am' || /am skin|morning skin|skincare.*am/i.test(f.name || ''));
  const pmSkin = fl.find(f => f.id === 'pm' || /pm skin|night skin|evening skin|skincare.*pm/i.test(f.name || ''));
  const singleSkin = !amSkin && !pmSkin ? fl.find(f => /skin|groom/i.test(f.name || '')) : null;
  const skinChips = [amSkin && ['AM Skin', amSkin], pmSkin && ['PM Skin', pmSkin], singleSkin && [singleSkin.name, singleSkin]].filter(Boolean);
  const stp = stepsSrc(d)?.v || hval(d, 'steps'), lm = measHist(90).slice(-1)[0]?.m;
  const mhTxt = lm?.waist ? `Waist ${lm.waist} cm` : lm?.chest ? `Chest ${lm.chest} cm` : '';
  const looksSub = [wt ? (pv ? `${pv.kgWk >= 0 ? '+' : '−'}${Math.abs(pv.kgWk).toFixed(2)} kg/wk` : 'Weight tracked') : '', stp ? `${Math.round(stp).toLocaleString('en-IN')} steps` : '', mhTxt].filter(Boolean).join(' · ') || 'Skincare, steps & weight';

  const sc = score(d), wk = studyWeek(d), wkGap = wk.done - wk.pace;
  const sl7 = w7.map(x => hval(x, 'sleep')).filter(v => v != null);
  const slAvg = sl7.length ? avg(sl7) : null;
  const hbs = active('habits').filter(hb => !hb.vault && hb.unit !== 'min'), capDays = w7.filter(x => !!peekDay(x));
  const capsPct = hbs.length && capDays.length ? capDays.reduce((a, x) => a + hbs.filter(hb => countOn(x, hb.id) <= (+hb.cap || 0)).length, 0) / (hbs.length * capDays.length) : null;

  const shown = ['steps', 'hrv', 'rhr'].filter(has), more = Object.keys(WM).filter(k => !shown.includes(k) && has(k));
  const watchItems = [...shown, ...more];

  return `${topBar('Body', 'Recovery · fuel · gym · progress')}
  <div class="body-grid" data-key="body-grid">
    <div class="card b-card bt-sleep" data-key="bc-sleep">
      <button type="button" class="b-card-top" ${go('sleep')}>
        <div class="b-k"><span>${ii('moon')} Sleep</span></div>
        <div class="b-v num">${sl ? dur(sl.v * 60) : '–'}</div>
        <div class="b-s">${h(sleepSub(sl, d))}</div>
        <div class="b-viz">${mini(w7.map(x => hval(x, 'sleep')), 'var(--violet)')}</div>
      </button>
      <div class="b-card-acts"><button type="button" class="btn sm" ${go('ready')}>${R ? `Readiness ${R.score} · ${R.label[0]}` : 'Readiness'}</button></div>
    </div>
    <div class="card b-card bt-fuel" data-key="bc-fuel">
      <button type="button" class="b-card-top" ${go('fuel')}>
        <div class="b-k"><span>${ii('meal')} Fuel</span><span class="num faint small">${(wl / 1000).toFixed(1)} L</span></div>
        <div class="b-v num">${Math.round(pr)} <small class="muted">/ ${pg} g</small></div>
        <div class="b-s">${kg ? `${Math.round(kcal(d)).toLocaleString('en-IN')} / ${kg.toLocaleString('en-IN')} kcal` : `${Math.round(wl)} / ${wg} ml water`}</div>
        <div class="b-viz">${bar(kg ? kcal(d) / kg : pr / pg, 'warn')}</div>
      </button>
      <div class="b-card-acts"><button type="button" class="btn sm" data-act="h-water" data-v="${glass}">+${glass}ml</button><button type="button" class="btn sm primary" data-act="body-qmeal">Log meal</button></div>
    </div>
    <div class="card b-card bt-gym" data-key="bc-gym">
      <button type="button" class="b-card-top" ${go('gym')}>
        <div class="b-k"><span>${ii('dumbbell')} Gym</span><span class="num faint small">${sessions7(d)}/wk</span></div>
        <div class="b-v num">${setsOn(d) ? `${setsOn(d)} sets` : `${sessions7(d)} <small class="muted">/ 7d</small>`}</div>
        <div class="b-s">${gList.length ? `${gCur ? `Next ${h(gExName)}` : 'Session done'}` : `Next: ${h(nextPlan(d)[1])}`}</div>
        <div class="b-viz">${mini(w7.map(x => setsOn(x) || null), 'var(--accent-2)')}</div>
      </button>
      <div class="b-card-acts"><button type="button" class="btn sm primary" data-act="body-qset">${gList.length && gCur ? `+ ${h(gExName)}` : gList.length ? 'Open gym' : 'Start'}</button></div>
    </div>
    <div class="card b-card bt-looks" data-key="bc-looks">
      <button type="button" class="b-card-top" ${go('weight')}>
        <div class="b-k"><span>${ii('sparkle')} Looks-Max</span></div>
        <div class="b-v num">${wt ? `${fmtV('weight', wt.v)} <small class="muted">kg</small>` : stp ? Math.round(stp).toLocaleString('en-IN') : '–'}</div>
        <div class="b-s">${h(looksSub)}</div>
      </button>
      <div class="b-card-acts">${skinChips.length ? skinChips.map(([lbl, f]) => `<button type="button" class="chip${floorDone(d, f) ? ' on' : ''}" data-act="floor" data-id="${h(f.id)}">${floorDone(d, f) ? '✓ ' : ''}${h(lbl)}</button>`).join('') : `<button type="button" class="btn sm" ${go('floor')}>Routine</button>`}</div>
    </div>
  </div>
  <div class="b-prog" data-key="b-prog">
    <button type="button" class="card tap b-pcard b-prog-score" ${go('self')}>
      <span class="tiny faint">DAY SCORE</span>
      <b class="num ${scoreTone(sc?.v)}" data-odo="body-score">${sc ? sc.v : '–'}</b>
      <small class="muted">${sc ? (sc.live ? 'Today so far' : 'Final score') : 'Open Self-analysis'}</small>
    </button>
    <div class="card b-pcard">
      <button type="button" class="b-card-top" ${go('study')}>
        <span class="tiny faint">NEET PG · WEEK</span>
        <b class="num"><span data-odo="body-study" data-odo-fmt="dur">${dur(wk.done)}</span><small class="muted"> / ${dur(wk.goal)}</small></b>
        <small class="${wk.done >= wk.goal || wkGap >= -30 ? 'good-t' : 'warn-t'}">${wk.done >= wk.goal ? 'Target hit' : Math.abs(wkGap) < 30 ? 'On pace' : wkGap > 0 ? `${dur(wkGap)} ahead` : `${dur(-wkGap)} behind`}</small>
      </button>
      <a class="btn sm primary" href="${h(PG27_PATH)}" style="margin-top:8px">PG27 ↗</a>
    </div>
  </div>
  ${bodyTelemetry(d)}
  ${watchItems.length ? group('Watch & vitals', [row({ id: 'metrics', icon: '⌚', title: 'All Watch metrics', sub: watchItems.slice(0, 3).map(k => `${WM[k][0]} ${fmtV(k, latest(k)?.v)}${WM[k][1] ? ` ${WM[k][1]}` : ''}`).join(' · ') })], 'h-watch') : ''}
  <button type="button" class="card tap b-more-btn" data-key="b-more" data-act="body-more">
    <span class="em">📂</span>
    <span class="grow"><b>More</b><small class="muted">Your year, Rules, People, Journal & Reports</small></span>
    <span class="faint">${ICON.chev}</span>
  </button>`;
}

function moreDrawerView() {
  const due = reviewDue();
  const nav = (id, ic, t, s = '', p = null) => `<button type="button" class="row" data-act="body-go" data-id="${id}"${p ? ` data-p="${h(JSON.stringify(p))}"` : ''}><span class="em">${ic}</span><span class="grow"><div class="t">${h(t)}</div>${s ? `<div class="s">${h(s)}</div>` : ''}</span><span class="faint">${ICON.chev}</span></button>`;
  const sh = (v, ic, t, s = '') => `<button type="button" class="row" data-act="body-sheet" data-v="${v}"><span class="em">${ic}</span><span class="grow"><div class="t">${h(t)}</div>${s ? `<div class="s">${h(s)}</div>` : ''}</span><span class="faint">${ICON.chev}</span></button>`;
  return `<div class="shead"><h3>More</h3><button class="navbtn" data-act="sheet-close">Done</button></div>
  <div class="card flush" style="margin-bottom:12px">
    ${nav('playbooks', '📋', 'Life Playbooks', 'Study, Food, Gym, Duty & Life plans')}
  </div>
  <div class="lbl">Progress & Review</div>
  <div class="card flush">
    ${nav('year', '📅', 'Your year', 'Every day\'s score & best study hour')}
    ${nav('plan', '⏱', 'Plan vs actual', 'How long things really take')}
    ${nav('hours', '⌛', 'Your week', 'Where the hours went')}
    ${sh('pdf', '📄', 'Weekly report PDF', 'Last 7 days to keep or send')}
    ${due ? sh('review', '🗓️', 'Week review', 'This week vs last, one change') : ''}
  </div>
  <div class="lbl">Life & Systems</div>
  <div class="card flush">
    ${nav('journal', '📖', 'Journal', 'Nightly pages & reflection')}
    ${nav('rules', '📌', 'Rules for tomorrow', 'Decisions kept or broken')}
    ${nav('people', '🤝', 'People', 'Who to keep in touch with')}
    ${nav('gb', '⚖️', 'Good & bad habits', 'Timers & daily allowances')}
    ${nav('home', '🧺', 'Room, laundry & nights', 'Home chores & wind-down')}
    ${nav('ach', '🏆', 'Achievements', 'Milestones & streaks')}
  </div>`;
}

/* ---------- screens ---------- */
SECTIONS.ready = { title: () => 'Readiness', render() {
  const d = today(), R = readiness(d), L = days(14);
  if (!R) return `${card(`<div class="mid">Waiting for last night's sleep</div>`, 'rd-w')}${note('It comes from PG27 or the Watch Health Shortcut. DayPulse never guesses it.')}${related([['sleep', null, '🌙', 'Sleep']])}`;
  return `${card(`<div class="heroline">${ring(R.score / 100, R.score, 'Readiness', 112, tone(R.score))}<div class="grow"><div class="mid">${R.label[0]}</div><p class="hint" style="margin-top:4px">${R.label[1]}</p></div></div>`, 'rd-h', 'hero')}
    ${sec('What it\'s made of')}${card(`<div class="comp">${R.parts.map(p => `<span class="muted">${p[0]}</span>${bar(p[2] / 100, p[2] < 45 ? 'bad' : p[2] < 62 ? 'warn' : '')}<span class="small num">${h(p[3])}</span>`).join('')}</div>`, 'rd-p')}
    ${sec(spanLabel(14) === '14d' ? '14 days' : spanLabel(14))}${card(line(L.map(x => readiness(x)?.score ?? null), { color: 'var(--accent)', pad: 4, dayList: L, tip: v => `${v} readiness` }) + xrange(L), 'rd-l')}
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
SECTIONS.sleep = { title: () => 'Sleep', render() {
  const t = today(), L = days(14), L30 = days(30), goal = +S.settings.sleepGoal || 7.5, v = L.map(d => hval(d, 'sleep'));
  const a7 = avg(days(7).map(d => hval(d, 'sleep'))), a30 = avg(L30.map(d => hval(d, 'sleep')));
  const short = L30.filter(d => { const x = hval(d, 'sleep'); return x != null && x < goal - 1; }).length, nights = L30.filter(d => hval(d, 'sleep') != null).length;
  const last = latest('sleep', 2), N = L.slice().reverse().map(night).filter(n => n.h != null || n.bed.length || n.d >= (S.settings.start || n.d)), tm = timing(N);
  return `${fixCard()}${stats([[last ? dur(last.v * 60) : '–', last?.d === t ? 'last night' : 'last known'], [a7 == null ? '–' : dur(a7 * 60), '7-day average'], [a30 == null ? '–' : dur(a30 * 60), '30-day average'], [`${short}/${nights}`, `nights under ${f1(goal - 1)} h`, short > nights / 3 ? 'warn-t' : '']])}
    ${sec(spanLabel(14) === '14d' ? '14 nights' : spanLabel(14), 'sl14', `goal ${f1(goal)} h`)}${card(bars(v, { goal, dayList: L, color: 'var(--violet)', tip: x => dur(x * 60), fmt: x => `${f1(x)}h` }), 'sl-b')}
    ${sec('When you slept', 'slw', 'bed → wake')}${card(schedule(L), 'sl-s')}
    ${tm ? stats([[tm.bed, 'asleep, average'], [tm.wake, 'awake, average'], [`±${dur(tm.sd)}`, 'bedtime moves', tm.sd > 60 ? 'warn-t' : '']]) : ''}
    ${group('Night by night', [...N.map(nightRow), row({ id: 'nights', title: 'All nights', key: 'all-n' })], 'nights')}
    ${note('Time asleep from your Watch, 6 pm to 6 pm, under the morning you woke: the Health app\'s Sleep → Time Asleep, and the same number PG27 shows (both apps read each delivery the same way, and the newest one wins). Your Sleep moment is time in bed; the part the Watch didn\'t count as asleep shows on the Map as In bed, awake. A PG27 check-in counts only on a night with no Watch data. Goal in Settings → Goals.')}
    ${related([['ctx', { m: 'sleep' }, '🧩', 'What moves your sleep'], ['ready', null, '🔋', 'Readiness'], ['pattern', { k: 'sleep' }, '😴', 'Sleep vs slips'], ['study', null, '📚', 'NEET PG study', 'Short nights vs study'], ['day', { d: t }, '🗺️', 'Last night on the Map']])}`;
} };
// Every night since you started (up to 180), newest first, a group per month.
SECTIONS.nights = { title: () => 'All nights', render() {
  const t = today(), start = S.settings.start || addDays(t, -30), out = new Map();
  for (let i = 0; i < 180; i++) { const d = addDays(t, -i); const n = night(d); if (d < start && n.h == null) break; const k = `${MON[parseD(d).getMonth()]} ${parseD(d).getFullYear()}`; out.set(k, [...(out.get(k) || []), n]); }
  return [...out].map(([m, ns]) => { const ok = ns.filter(n => n.h != null && !n.checkin); return group(`${m} · ${ok.length ? `${dur(avg(ok.map(n => n.h)) * 60)} average` : 'no Watch data'}`, ns.map(nightRow), `nm-${m}`); }).join('') || '<div class="empty">No nights yet.</div>';
} };

const kfmt = (k, x) => x >= 1000 ? `${(x / 1000).toFixed(x >= 1e4 ? 0 : 1)}k` : fmtV(k, x); // 4.0k–10k fits a stat box
SECTIONS.metric = { title: p => (WM[p.k] || ['Metric'])[0], render(p) {
  const k = p.k, [t, u, c] = WM[k] || ['', '', 'var(--accent)'], L = days(14), v = L.map(d => hval(d, k)), L30 = days(30).map(d => hval(d, k));
  const last = latest(k, 14), a7 = avg(days(7).map(d => hval(d, k))), a30 = avg(L30), lo = Math.min(...L30.filter(x => x != null)), hi = Math.max(...L30.filter(x => x != null));
  const trend = ['hrv', 'rhr', 'vo2', 'spo2'].includes(k);
  return `${stats([[last ? fmtV(k, last.v) : '–', last?.d === today() ? 'today' : last ? fmtDay(last.d) : 'no data'], [fmtV(k, a7), '7-day average'], [fmtV(k, a30), '30-day average'], [Number.isFinite(lo) ? `${kfmt(k, lo)}–${kfmt(k, hi)}` : '–', '30-day range']])}
    ${sec(spanLabel(14) === '14d' ? '14 days' : spanLabel(14), `m14${k}`, u)}${card((trend ? line(v, { color: c, pad: 2, dayList: L, tip: x => `${fmtV(k, x)}${u ? ` ${u}` : ''}` }) + xrange(L) : bars(v, { dayList: L, color: c, tip: x => `${fmtV(k, x)}${u ? ` ${u}` : ''}` })), `m-${k}`)}
    ${k === 'hrv' ? note('Higher than your own average means you have recovered. Compare it with yourself, never with others.') : k === 'rhr' ? note('Lower than your own average is better. A jump of 5+ bpm often means poor sleep, illness or a heavy duty.') : ''}
    ${related([['ready', null, '🔋', 'Readiness'], k === 'steps' || k === 'exercise' || k === 'move' ? ['pattern', { k: 'gym' }, '🏋️', 'Lifting vs slips'] : ['sleep', null, '🌙', 'Sleep'], ['metrics', null, '⌚', 'Everything from the Watch']])}`;
} };
SECTIONS.metrics = { title: () => 'Apple Watch', render() {
  return `${group('', Object.keys(WM).map(k => row({ id: 'metric', p: { k }, icon: WM[k][3], title: WM[k][0], value: `${fmtV(k, latest(k, 3)?.v)}${WM[k][1] ? ` ${WM[k][1]}` : ''}` })), 'all-m')}
    ${group('', [row({ act: 'h-studio', icon: '⌚', title: 'Silent Health automation', chev: true }), row({ act: 'h-import', icon: '📥', title: 'Import a Health export', chev: true })], 'm-set')}`;
} };

SECTIONS.water = { title: () => 'Water', render() {
  const d = today(), wl = water(d), wg = +S.settings.waterGoal || 3000, L = days(14), v = L.map(x => water(x) / 1000), hit = L.slice(0, -1).filter(x => water(x) >= wg).length;
  return `${card(`<div class="hstack"><span class="big num">${(wl / 1000).toFixed(2)}<small class="muted" style="font-size:15px"> / ${(wg / 1000).toFixed(1)} L</small></span><span class="grow"></span><span class="num muted">${Math.round(wl / wg * 100)}%</span></div>
      <div style="margin:12px 0">${bar(wl / wg, 'sky')}</div>
      <div class="btns"><button class="btn" data-act="h-water" data-v="250">+250</button><button class="btn" data-act="h-water" data-v="500">+500</button><button class="btn" data-act="h-water" data-v="1000">+1 L</button><button class="btn" data-act="h-water-undo" aria-label="Water −1 glass (undo last)">${ICON.minus}</button></div>`, 'w-now')}
    ${stats([[f1(avg(v.slice(0, -1))), 'L a day, 2 weeks'], [`${hit}/13`, 'days at goal']])}
    ${sec(spanLabel(14) === '14d' ? '14 days' : spanLabel(14), 'w14', `goal ${(wg / 1000).toFixed(1)} L`)}${card(bars(v, { goal: wg / 1000, dayList: L, color: 'var(--sky)', fmt: x => `${f1(x)}L` }), 'w-b')}
    ${related([['fuel', null, '🍳', 'Protein & meals'], ['floor', null, '🧱', 'The Floor', 'Water + 1 real meal is a Floor item']])}`;
} };

/* ---------- actions ---------- */
ACT['h-water'] = el => { const v = +el.dataset.v, e = addEvent('water', v); haptic(); commit(); toast(`+${v} ml`, () => { removeEvent(e.id); commit(); }); };
ACT['h-water-undo'] = () => { const w = S.events.filter(e => e.k === 'water' && e.at >= new Date().setHours(0, 0, 0, 0)).pop(); if (!w) return; removeEvent(w.id); haptic(); commit(); toast(`Removed ${w.v} ml`); };
ACT['body-chart'] = el => { S.ui.bodyChart = el.dataset.v; haptic(); playSfx('tick'); app.render(); };
ACT['h-studio'] = () => openStudio('health');
ACT['body-qmeal'] = () => { haptic(); push('fuel'); };
ACT['body-qset'] = () => {
  const d = today(), g = gymOn(d);
  if (!g.length) {
    const np = nextPlan(d); if (np) { startPlan(np[0], d); haptic(); commit(); }
    push('gym');
    return;
  }
  const ex = g.find(e => (e.s?.length || 0) < (e.t?.sets || 3)) || g[0];
  const tg = ex.t ? targetSet(ex.x, ex.t, d) : nextSet(ex.x, d);
  const kg = tg.kg ?? 0, reps = tg.reps || 8;
  const updated = addSet(ex.x, kg, reps, d), idx = (updated?.s?.length || 1) - 1;
  startRest(); haptic(2); commit();
  const name = exOf(ex.x)?.n || ex.x;
  toast(`${name}: ${kg ? `${kg} kg × ` : ''}${reps}`, () => { delSet(ex.x, idx, d); commit(); });
};
ACT['body-more'] = () => { haptic(); openSheet(moreDrawerView, { cls: 'tall' }); };
ACT['body-go'] = el => { const id = el.dataset.id, p = el.dataset.p ? JSON.parse(el.dataset.p) : {}; haptic(); closeSheet(); push(id, p); };
ACT['body-sheet'] = el => {
  const v = el.dataset.v; haptic(); closeSheet();
  setTimeout(() => {
    if (v === 'settings') openSettings();
    else if (v === 'cloud') openCloud();
    else if (v === 'data') openData();
    else if (v === 'studio') openStudio('health');
    else if (v === 'import') ACT['h-import']?.();
    else if (v === 'pdf') ACT['wk-pdf']?.();
    else if (v === 'review') ACT['i-review']?.({ dataset: { v: reviewDue() || 'week' } });
  }, 60);
};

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

// A soft tick under the quick actions here (the sound respects Settings › UI sounds).
document.addEventListener('click', e => { const el = e.target.closest?.('[data-act]'); if (el && S.ui.tab === 'health' && el.closest('#view, .sheet') && (el.dataset.act !== 'floor' || el.classList.contains('chip') || e.target.closest('.chk')) && /^(h-water|body-qmeal|body-qset|floor)$/.test(el.dataset.act)) playSfx('tick'); }, true);

// ── Merged from views/ideal.js (9.80) ──
// The ideal day, as a screen: when you get up, lights out, naps, and the day itself. The wake
// alarm (DoctorMe), the shutdown and the habit pace follow these times while it's on.

// Your copy of the plan, made on the first change (the written plan stays as it is).
const own = () => { if (!S.settings.ideal) S.settings.ideal = JSON.parse(JSON.stringify(IDEAL0)); return S.settings.ideal; };
const save = msg => { touch('settings'); haptic(); commit(); if (msg) toast(msg); };
const timeIn = (ch, v, data = '') => `<input class="in" type="time" data-ch="${ch}" ${data} value="${h(v || '')}" style="max-width:130px">`;
const dateIn = (ch, v, data = '') => `<input class="in" type="date" data-ch="${ch}" ${data} value="${h(v || '')}" style="max-width:170px">`;

const DUTY = [['7:15', 'Up. Water, 10 min outside, brush, shower'], ['7:45', 'Breakfast'], ['8:10', 'Revisions due, or 20 Q-bank'], ['9:00', 'Duty (Saturday to 1 pm). Q-bank in sets of 10 in quiet stretches'], ['1:00p', 'Lunch'], ['5:15p', 'Snack, a 20-min rest if you need it'], ['6:00p', 'Block 1: one lecture, two 50/10 sprints'], ['7:50p', 'Gym Mon, Wed, Fri; a walk on the other days'], ['8:00p', 'Order dinner'], ['8:45p', 'Dinner'], ['9:30p', 'Block 2: Q-bank on the same subject, then revisions due'], ['10:45p', 'Free hour'], ['11:45p', 'Close the day: PG27, Night Debrief, tomorrow\'s rule'], ['12:00a', 'Phone on the charger: Shutdown and Sleep start']];
const SUN = [['9:00', 'Study until 11 (the monthly grand test: 9 to 12:30)'], ['12:00p', 'Study until 1:30'], ['8:30p', 'Review the week']];

// Several alarms each morning, and every one that is armed in the next 24 hours, right here.
const offKey = L => L.join(',');
function wakeAlarmsHtml(I, tm) {
  const cur = offKey(wakeOffsets(I)), extra = S.settings.wakeExtra?.[tm] || [], now = Date.now();
  const armed = wakeTimes(4, now).filter(x => x.ms < now + 24 * 36e5);
  const dayName = ms => (new Date(ms).toDateString() === new Date(now).toDateString() ? 'Today' : 'Tomorrow');
  return `${sec('Multiple wake alarms', 'id-mw', 'rings every one, 2+ minutes apart')}${card(`
    <div class="chips flat" style="margin-bottom:10px">${MULTI_WAKE.map(([l, o]) => `<button type="button" class="chip${offKey(o) === cur ? ' on' : ''}" data-act="id-mw" data-o="${offKey(o)}">${h(l)}</button>`).join('')}
      <label class="chip tpick">+ Add alarm time<input type="time" data-ch="id-wx" aria-label="Extra wake alarm for tomorrow"></label></div>
    ${extra.length ? `<div class="chips flat" style="margin-bottom:10px">${extra.map(x => `<button type="button" class="chip on" data-act="id-wxdel" data-t="${h(x)}" aria-label="Remove ${h(x)}">Tomorrow ${h(hm(mm(x)))} ✕</button>`).join('')}</div>` : ''}
    <div class="lbl"><span>Armed in the next 24 hours</span></div>
    ${armed.length ? armed.map(x => `<div class="hstack" style="gap:8px;margin:4px 0"><b class="num" style="min-width:64px">${hm(x.m)}</b><span class="grow">${h(x.label)}</span><span class="faint small">${dayName(x.ms)}</span></div>`).join('') : '<p class="hint" style="margin:0">No wake alarm in the next 24 hours.</p>'}
    <button type="button" class="row tpick" style="margin-top:8px" data-act="id-g6"><span class="em">🛌</span><span class="grow"><div class="t">After a very late night, wait for 6 hours of sleep</div><div class="s">Off by default. Never on a duty morning.</div></span><span class="tgl${I.guard6h ? ' on' : ''}" aria-hidden="true"></span></button>`, 'id-mwc')}`;
}

SECTIONS.ideal = { title: () => 'Ideal day', render() {
  const I = ideal(), t = today(), tm = addDays(t, 1), L = I || IDEAL0, mr = morningRoutine();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i + 1));
  const steps = (k, ch) => (L[k] || []).map(([d, v], i) => `<div class="hstack" style="gap:8px;margin:6px 0" data-key="${k}-${i}">${dateIn(`${ch}-d`, d, `data-i="${i}"`)}${timeIn(`${ch}-t`, v, `data-i="${i}"`)}${(L[k] || []).length > 1 ? `<button class="minus" data-act="id-del" data-k="${k}" data-i="${i}" aria-label="Remove">✕</button>` : ''}</div>`).join('');
  return `${I ? stats([[hm(wakeFor(tm)), 'up tomorrow'], [hm(lightsOutFor(t) % 1440), 'lights out tonight'], [`${(sleepWindow(t) ?? 0).toFixed(1)}h`, 'in bed']]) : ''}
    ${group('', [row({ act: 'id-tog', key: 'id-on', icon: I ? '🌅' : '⏸', title: I ? 'On' : 'Off', sub: I ? 'The wake alarm, the shutdown and your pace follow these times.' : 'Off: the wake alarm uses its own time in DoctorMe Settings, the shutdown its own time.', value: I ? 'Turn off' : 'Turn on', chev: false })], 'id-t')}
    ${I ? wakeAlarmsHtml(I, tm) : ''}
    ${I ? group('The next 7 days', days.map(d => {
      const pd = pgDay(d), dp = dutyPlanned(d), att = pd?.att, ds = (pd?.duty?.segs || dp?.segs || [])[0];
      const wk = wakeFor(d), bw = baseWakeFor(d), adj = wk != null && bw != null && wk < bw;
      const dNote = att === 'leave' ? ' · on leave' : att === 'missed' ? ' · missed' : ds ? ` · duty ${hm(ds[0])}` : dp ? ' · duty' : '';
      return row({ act: 'id-skip', data: `data-d="${d}"`, key: `id-${d}`, icon: wakeSkipped(d) ? '🔕' : d === tm ? '⏰' : '·', title: fmtDay(d), sub: `Lights out the night before ${hm(lightsOutFor(addDays(d, -1)) % 1440)}${dNote}${adj ? ' · adjusted for duty' : ''}${S.settings.wakeSkip?.[d] ? ' · alarm off (tap to turn back on)' : wakeSkipped(d) ? ' · alarm off: night shift before' : ''}`, value: wakeSkipped(d) ? 'no alarm' : hm(wk) });
    }), 'id-7') : ''}
    ${sec('Wake time', 'id-w', 'one time, every day')}${card(`<p class="hint" style="margin:0">From each date on, until the next step.</p>${steps('wake', 'idw')}<button class="btn sm" data-act="id-add" data-k="wake" style="margin-top:4px">+ Step</button>
      <label class="field" style="margin:12px 0 0"><span>Sunday, up by</span>${timeIn('id-sun', L.sun)}</label>`, 'id-wc')}
    ${sec('Lights out', 'id-o', 'the night before each date')}${card(`${steps('out', 'ido')}<button class="btn sm" data-act="id-add" data-k="out" style="margin-top:4px">+ Step</button>
      <p class="hint" style="margin:8px 0 0">The phone goes on the charger 15 minutes before: that's the shutdown.</p>`, 'id-oc')}
    ${sec('Naps', 'id-n')}${card(`<div class="hstack" style="gap:10px"><label class="field" style="margin:0"><span>At most (min)</span><input class="in" type="number" min="5" max="60" data-ch="id-nm" value="${+L.napMax || 20}" style="max-width:90px"></label><label class="field" style="margin:0"><span>Done by</span>${timeIn('id-nb', L.napBy)}</label></div>`, 'id-nc')}
    ${group('The morning', [row({ id: mr ? 'repeats' : null, key: 'id-m', icon: '🌅', title: mr ? h(mr.name) : 'Made the first time you tap I\'m up', sub: mr ? `${(mr.steps || []).length} steps · starts when you tap I'm up on the alarm` : 'Water, 10 minutes outside, brush, shower: 30 minutes', chev: !!mr })], 'id-mg')}
    ${group('A duty day', DUTY.map(([a, b], i) => row({ key: `id-d${i}`, title: h(b), value: a })), 'id-dd')}
    ${group('Sunday', SUN.map(([a, b], i) => row({ key: `id-s${i}`, title: h(b), value: a })), 'id-sd')}
    ${note('A bad day: Low-Battery mode. The win is getting up on time, the 4 basics, block 1, and lights out. Everything else can wait for tomorrow.')}`;
} };

ACT['id-tog'] = () => { const I = own(); I.on = I.on ? 0 : 1; save(I.on ? 'Ideal day on: the alarm and the shutdown follow it.' : 'Ideal day off.'); };
ACT['id-add'] = el => { const I = own(), k = el.dataset.k, L = I[k] = I[k] || [], last = L[L.length - 1]; L.push([addDays(last?.[0] > today() ? last[0] : today(), 7), last?.[1] || (k === 'wake' ? '07:00' : '00:00')]); save(); };
ACT['id-del'] = el => { const I = own(), L = I[el.dataset.k] || []; if (L.length > 1) L.splice(+el.dataset.i, 1); save(); };
const setStep = (k, part) => el => { const I = own(), L = I[k] || [], i = +el.dataset.i; if (!L[i]) return; const v = el.value; if (part === 'd' ? !/^\d{4}-\d{2}-\d{2}$/.test(v) : mm(v) == null) return; L[i][part === 'd' ? 0 : 1] = v; L.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); save(); };
CHANGE['idw-d'] = setStep('wake', 'd'); CHANGE['idw-t'] = setStep('wake', 't');
CHANGE['ido-d'] = setStep('out', 'd'); CHANGE['ido-t'] = setStep('out', 't');
CHANGE['id-sun'] = el => { own().sun = mm(el.value) != null ? el.value : ''; save(); };
CHANGE['id-nm'] = el => { const v = Math.round(+el.value); if (v >= 5 && v <= 60) { own().napMax = v; save(); } };
CHANGE['id-nb'] = el => { if (mm(el.value) != null) { own().napBy = el.value; save(); } };
// Tap a day: its wake alarm off (a day off, after a night shift) or back on.
ACT['id-skip'] = el => { const d = el.dataset.d; if (!d) return; const W = S.settings.wakeSkip = { ...(S.settings.wakeSkip || {}) }; if (W[d]) delete W[d]; else W[d] = 1; for (const k of Object.keys(W)) if (k < today()) delete W[k]; touch('settings'); haptic(); commit(); toast(W[d] ? `No wake alarm on ${fmtDay(d)}` : `Wake alarm back on for ${fmtDay(d)}`); };

ACT['id-mw'] = el => { const o = String(el.dataset.o || '0').split(',').map(Number).filter(Number.isFinite); own().multiWake = o.length ? o : [0]; save(o.length > 1 ? `${o.length} wake alarms each morning` : 'One wake alarm'); };
ACT['id-g6'] = () => { const I = own(); I.guard6h = I.guard6h ? 0 : 1; save(I.guard6h ? 'Late nights now delay the alarm to 6 hours of sleep (not on duty mornings)' : 'The alarm rings at its time, always'); };
CHANGE['id-wx'] = el => {
  if (mm(el.value) == null) return;
  const tm = addDays(today(), 1), W = { ...(S.settings.wakeExtra || {}) };
  for (const k of Object.keys(W)) if (k < today()) delete W[k];
  W[tm] = [...new Set([...(W[tm] || []), el.value])].sort();
  S.settings.wakeExtra = W; save(`Extra alarm ${hm(mm(el.value))} tomorrow`);
};
ACT['id-wxdel'] = el => {
  const tm = addDays(today(), 1), W = { ...(S.settings.wakeExtra || {}) };
  W[tm] = (W[tm] || []).filter(x => x !== el.dataset.t); if (!W[tm].length) delete W[tm];
  S.settings.wakeExtra = W; save('Alarm removed');
};
