// Health & Fuel: a 0–100 Recovery Readiness score from the Watch + PG27, Apple Watch metrics,
// hydration, a 1-tap high-protein food logger, and a 14-day weight trend.
import { S, h, today, addDays, fmtDay, dur, clock, water, meals, protein, kcal, addEvent, removeEvent, day, stampDay, active, floorPct, peekDay, touch } from '../core.js';
import { ring, bar, ICON, haptic, toast, openSheet, closeSheet, refreshSheet } from '../ui.js';
import { ACT, INPUT, CHANGE, app, commit } from '../act.js';
import { sleepHours, hrvRhr, dutyMins, pgLinked } from '../pg27.js';
import { applyHealthPayload } from '../quick.js';
import { topBar } from './today.js';
import { openEditor } from './editor.js';
import { openStudio } from './settings.js';

/* ---------- readiness ---------- */
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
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

/* ---------- view ---------- */
const M = [['move', 'Move', 'kcal'], ['exercise', 'Exercise', 'min'], ['stand', 'Stand', 'h'], ['steps', 'Steps', ''], ['sleep', 'Sleep', ''], ['hrv', 'HRV', 'ms'], ['rhr', 'Resting HR', 'bpm'], ['vo2', 'VO₂ max', ''], ['spo2', 'SpO₂', '%'], ['weight', 'Weight', 'kg']];
function metric(d, k) {
  const r = S.health[d] || {};
  if (k === 'sleep') { const s = sleepHours(d); return s ? `${dur(s.h * 60)}` : null; }
  if (k === 'hrv' || k === 'rhr') { const v = hrvRhr(d)[k]; return v ?? null; }
  if (k === 'weight') return peekDay(d)?.weight ?? r.weight ?? null;
  const v = r[k]; return v == null ? null : k === 'steps' ? Math.round(v).toLocaleString('en-IN') : v;
}
function weightSeries() { const out = []; for (let i = 13; i >= 0; i--) { const d = addDays(today(), -i), w = peekDay(d)?.weight ?? S.health[d]?.weight; out.push([d, w ?? null]); } return out; }
function spark(series) {
  const pts = series.map(([, v], i) => [i, v]).filter(p => p[1] != null);
  if (pts.length < 2) return '<div class="empty">Log your weight a few mornings to see the trend.</div>';
  const vs = pts.map(p => p[1]), lo = Math.min(...vs) - 0.4, hi = Math.max(...vs) + 0.4, W = 320, H = 90;
  const x = i => 6 + i * (W - 12) / 13, y = v => 8 + (hi - v) / (hi - lo) * (H - 20);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4cc9c0" stop-opacity=".28"/><stop offset="1" stop-color="#4cc9c0" stop-opacity="0"/></linearGradient></defs>
    <path class="a" d="${line}L${x(pts[pts.length - 1][0]).toFixed(1)},${H}L${x(pts[0][0]).toFixed(1)},${H}Z"/><path class="l" d="${line}"/>${pts.map(p => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="2.6"/>`).join('')}</svg>`;
}
export function render() {
  const d = today(), R = readiness(d), wl = water(d), wg = +S.settings.waterGoal || 3000, pr = protein(d), pg = +S.settings.proteinGoal || 140;
  const ws = weightSeries(), wNow = [...ws].reverse().find(x => x[1] != null), wOld = ws.find(x => x[1] != null);
  const last = S.health[d]?.at || S.health[addDays(d, -1)]?.at;
  return `${topBar('Health', 'Recovery · fuel · body')}
  <div class="card hero" data-key="ready">${R ? `<div class="heroline">${ring(R.score / 100, R.score, 'Readiness', 112, R.score < 45 ? 'bad' : R.score < 62 ? 'warn' : '')}
      <div class="grow"><div class="mid">${R.label[0]}</div><p class="hint" style="margin-top:4px">${R.label[1]}</p></div></div>
      <div class="comp" style="margin-top:14px">${R.parts.map(p => `<span class="muted">${p[0]}</span>${bar(p[2] / 100, p[2] < 45 ? 'bad' : p[2] < 62 ? 'warn' : '')}<span class="small num">${h(p[3])}</span>`).join('')}</div>
      <p class="hint">Weighted from ${R.parts.map(p => p[0].toLowerCase()).join(', ')}.${R.wait.length ? ` Not counted yet: ${h(R.wait.join('; '))}.` : ''}</p>`
    : `<div class="mid">Readiness · waiting for sleep</div><p class="hint">No score without last night's sleep: it comes from PG27 (Settings → Cloud & PG27) or the Watch Health Shortcut. DayPulse won't guess it.</p>`}</div>
  <div class="card" data-key="watch"><h2>Apple Watch · today <span class="end"><button class="link" data-act="h-import">Import</button></span></h2>
    <div class="metrics">${M.map(([k, l, u]) => { const v = metric(d, k); return `<div class="metric${v == null ? ' none' : ''}"><small>${l}</small><b>${v == null ? '—' : `${v}${u ? `<i>${u}</i>` : ''}`}</b></div>`; }).join('')}</div>
    <p class="hint">${last ? `Last Watch delivery ${clock(last)}.` : 'No Watch delivery yet.'} <button class="link small" data-act="h-studio">Set up the silent Health automation</button></p></div>
  <div class="card" data-key="water"><h2>Hydration <span class="end num">${Math.round(wl / wg * 100)}%</span></h2>
    <div class="hstack"><span class="big num">${(wl / 1000).toFixed(2)}<small class="muted" style="font-size:15px"> / ${(wg / 1000).toFixed(1)} L</small></span></div>
    <div style="margin:12px 0">${bar(wl / wg, 'sky')}</div>
    <div class="btns"><button class="btn" data-act="h-water" data-v="250">+250</button><button class="btn" data-act="h-water" data-v="500">+500</button><button class="btn" data-act="h-water" data-v="1000">+1 L</button><button class="btn" data-act="h-water-undo" aria-label="Undo last">${ICON.minus}</button></div></div>
  <div class="card" data-key="fuel"><h2>Fuel · protein <span class="end num">${pr} / ${pg} g · ${kcal(d)} kcal</span></h2>
    <div style="margin-bottom:12px">${bar(pr / pg)}</div>
    <div class="foods">${active('foods').map(f => `<button class="food" data-key="fd-${f.id}" data-act="h-food" data-id="${f.id}"><span class="em">${h(f.icon || '🍽️')}</span><span><b>${h(f.name)}</b><small class="num">${+f.p || 0} g · ${+f.kcal || 0} kcal</small></span></button>`).join('')}</div>
    ${meals(d).length ? `<div style="margin-top:12px">${meals(d).map(m => `<div class="hstack small" data-key="ml-${m.id}" style="padding:6px 0;border-top:1px solid var(--line)"><span class="faint num" style="width:48px">${clock(m.at)}</span><span class="grow">${h(m.name)}</span><span class="num muted">${m.p} g</span><button class="minus" data-act="h-meal-del" data-id="${m.id}" aria-label="Remove">${ICON.x}</button></div>`).join('')}</div>` : ''}
    <button class="link small" style="margin-top:10px" data-act="h-foods">Customize foods</button></div>
  <div class="card" data-key="weight"><h2>Body weight · 14 days <span class="end num">${wNow ? `${wNow[1]} kg${wOld && wOld !== wNow ? ` · ${wNow[1] - wOld[1] >= 0 ? '+' : ''}${(wNow[1] - wOld[1]).toFixed(1)}` : ''}` : ''}</span></h2>
    ${spark(ws)}
    <div class="hstack" style="margin-top:10px"><input class="in sm" type="number" step="0.1" inputmode="decimal" placeholder="kg this morning" data-in="h-w" value="${peekDay(d)?.weight ?? ''}"><button class="btn sm" data-act="h-w-save">Save</button></div>
    <p class="hint">184 cm. Weigh after waking, before food, same scale.</p></div>`;
}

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
