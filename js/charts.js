// Flagship Telemetry Studio (9.62): high-DPI scrubbable dual-axis trend canvas, 90-day
// interactive consistency heatmap, 7-day Bat-Emblem strip, and weighted Day Score ring.
// Zero external dependencies; preserves Stealth Mode / Vault privacy across all charts & labels.
import { S, h, today, addDays, fmtDay, parseD, DOW, MON, dur, floorPct, tracked } from './core.js';
import { dayParts } from './tasks.js';
import { fx, score, scoreTone, PARTS, f1 } from './analysis.js';
import { mondayOf } from './coach.js';
import { haptic, ICON } from './ui.js';
import { playSfx } from './sfx.js';
import { ACT, app } from './act.js';
import { go } from './views/kit.js';

const REGISTRY = new Map();
const observed = new WeakSet();
const ro = typeof ResizeObserver === 'function'
  ? new ResizeObserver(entries => { for (const e of entries) e.target.__scDraw?.(); })
  : null;

const meanNonNull = arr => {
  const v = (arr || []).filter(x => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const shortDate = d => { const dt = parseD(d); return `${dt.getDate()} ${MON[dt.getMonth()]}`; };

/* ---------- 1. Touch-Scrubbable 14-Day Dual-Axis Trend Canvas ---------- */
function scaleOf(s) {
  const vals = (s?.values || []).filter(v => v != null && Number.isFinite(v));
  let lo = s?.min != null ? s.min : (vals.length ? Math.min(...vals) : 0);
  let hi = s?.max != null ? s.max : (vals.length ? Math.max(...vals, ...(s.goal != null ? [s.goal] : [])) : 1);
  if (s?.min == null && lo > 0 && s.goal == null && hi - lo < 1) lo = Math.max(0, lo - 1);
  if (hi <= lo) hi = lo + 1;
  if (s?.max == null) hi = lo + (hi - lo) * 1.12;
  return { lo, hi };
}

function runsOf(values, xOf, yOf) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) {
      cur.push({ x: xOf(i), y: yOf(v), i });
    } else if (cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);
  return runs;
}

// Fritsch-Carlson monotone cubic spline so smooth bezier curves never overshoot below 0 or past peaks.
function traceSpline(ctx, pts, minY, maxY) {
  const n = pts.length;
  if (!n) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (n === 1) return;
  if (n === 2) { ctx.lineTo(pts[1].x, pts[1].y); return; }
  const dx = new Array(n - 1), d = new Array(n - 1), m = new Array(n);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-3, pts[i + 1].x - pts[i].x);
    d[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s2 = a * a + b * b;
    if (s2 > 9) {
      const s = 3 / Math.sqrt(s2);
      m[i] = s * a * d[i];
      m[i + 1] = s * b * d[i];
    }
  }
  const clampY = y => Math.max(minY, Math.min(maxY, y));
  for (let i = 0; i < n - 1; i++) {
    const h3 = dx[i] / 3;
    const cp1x = pts[i].x + h3, cp1y = clampY(pts[i].y + m[i] * h3);
    const cp2x = pts[i + 1].x - h3, cp2y = clampY(pts[i + 1].y - m[i + 1] * h3);
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, pts[i + 1].x, pts[i + 1].y);
  }
}

function updateHud(state) {
  const { hud, config, activeIdx } = state;
  if (!hud || !config) return;
  const { days = [], a, b } = config;
  const aCol = a?.color || '#4CC9C0', bCol = b?.color || '#E5B84B';
  const fmtA = a?.fmt || f1, fmtB = b?.fmt || f1;
  const i = activeIdx;
  const live = i != null && i >= 0 && i < days.length;
  hud.classList.toggle('sc-live', live);
  const dateTxt = live ? (days[i] === today() ? `Today · ${shortDate(days[i])}` : fmtDay(days[i])) : `${days.length || 14}d avg`;
  const valA = live ? a?.values?.[i] : meanNonNull(a?.values);
  const valB = b ? (live ? b.values?.[i] : meanNonNull(b.values)) : null;
  const txtA = valA != null && Number.isFinite(valA) ? fmtA(valA) : '–';
  const txtB = b ? (valB != null && Number.isFinite(valB) ? fmtB(valB) : '–') : null;
  hud.innerHTML = `<span class="sc-date">${h(dateTxt)}</span>
    <span class="sc-sep" aria-hidden="true">·</span>
    <span class="sc-item"><i class="sc-dot" style="--c:${h(aCol)}"></i><span class="sc-lab">${h(a?.label || '')}</span> <b>${h(txtA)}</b></span>
    ${b ? `<span class="sc-sep" aria-hidden="true">·</span><span class="sc-item"><i class="sc-dot" style="--c:${h(bCol)}"></i><span class="sc-lab">${h(b.label || '')}</span> <b>${h(txtB)}</b></span>` : ''}`;
}

function drawScrubChart(state) {
  const { stage, cv, config, activeIdx } = state;
  if (!stage || !cv || !config) return;
  const W = stage.clientWidth, H = stage.clientHeight || config.height || 168;
  if (W <= 0 || H <= 0) return;

  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const tw = Math.round(W * dpr), th = Math.round(H * dpr);
  if (cv.width !== tw) cv.width = tw;
  if (cv.height !== th) cv.height = th;
  const c = cv.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  const { days = [], a, b } = config;
  const N = days.length || 14;
  const padL = 8, padR = 46, padT = 14, padB = 24;
  const pw = Math.max(16, W - padL - padR), ph = Math.max(16, H - padT - padB);
  const xOf = idx => padL + (N > 1 ? (idx / (N - 1)) * pw : pw / 2);

  const sA = scaleOf(a);
  const yA = v => padT + (1 - (v - sA.lo) / (sA.hi - sA.lo)) * ph;
  const sB = b ? scaleOf(b) : null;
  const yB = b ? v => padT + (1 - (v - sB.lo) / (sB.hi - sB.lo)) * ph : null;

  // Horizontal hairline gridlines
  c.save();
  c.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  c.lineWidth = 1;
  for (const frac of [0, 0.5, 1]) {
    const gy = Math.round(padT + frac * ph) + 0.5;
    c.beginPath(); c.moveTo(padL, gy); c.lineTo(padL + pw, gy); c.stroke();
  }
  c.restore();

  // Right-aligned tabular Y-axis labels
  const axisFmtA = a?.axisFmt || a?.fmt || (v => String(Math.round(v)));
  const axisFmtB = b?.axisFmt || b?.fmt || (v => String(Math.round(v)));
  const hasB = !!(b && b.values?.some(v => v != null && Number.isFinite(v)));
  c.save();
  c.font = '600 10px ui-rounded, -apple-system, system-ui, sans-serif';
  c.textAlign = 'right';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(214, 226, 236, 0.48)';
  c.fillText(axisFmtA(sA.hi), W - 2, padT + 4);
  c.fillText(axisFmtA((sA.lo + sA.hi) / 2), W - 2, padT + ph / 2);
  c.fillText(axisFmtA(sA.lo), W - 2, padT + ph - 5);
  if (hasB) {
    c.fillStyle = 'rgba(229, 184, 75, 0.64)';
    c.fillText(axisFmtB(sB.hi), W - 2, padT + 15);
  }
  c.restore();

  // Subtle goal threshold line for primary series
  if (a?.goal != null && Number.isFinite(a.goal) && a.goal >= sA.lo && a.goal <= sA.hi) {
    const gy = yA(a.goal);
    c.save();
    c.setLineDash([4, 4]);
    c.strokeStyle = 'rgba(76, 201, 192, 0.34)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(padL, gy); c.lineTo(padL + pw, gy); c.stroke();
    c.setLineDash([]);
    c.font = '600 9.5px ui-rounded, -apple-system, system-ui, sans-serif';
    c.fillStyle = 'rgba(76, 201, 192, 0.65)';
    c.textAlign = 'left';
    c.textBaseline = gy > padT + 14 ? 'bottom' : 'top';
    c.fillText(`goal ${axisFmtA(a.goal)}`, padL + 2, gy + (gy > padT + 14 ? -3 : 3));
    c.restore();
  }

  const runsA = runsOf(a?.values || [], xOf, yA);
  const runsB = hasB ? runsOf(b.values || [], xOf, yB) : [];
  const aCol = a?.color || '#4CC9C0';
  const bCol = b?.color || '#E5B84B';

  // Secondary overlay series (molten gold soft dashed line)
  if (runsB.length) {
    c.save();
    c.strokeStyle = bCol;
    c.lineWidth = 1.85;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.setLineDash([5, 4]);
    c.shadowColor = 'rgba(229, 184, 75, 0.28)';
    c.shadowBlur = 5;
    for (const run of runsB) {
      if (run.length === 1) {
        c.setLineDash([]);
        c.fillStyle = bCol;
        c.beginPath(); c.arc(run[0].x, run[0].y, 2.8, 0, Math.PI * 2); c.fill();
        c.setLineDash([5, 4]);
      } else {
        c.beginPath();
        traceSpline(c, run, padT - 2, padT + ph + 1);
        c.stroke();
      }
    }
    c.restore();
  }

  // Primary series (glowing teal + vertical gradient area fill)
  if (runsA.length) {
    const areaGrad = c.createLinearGradient(0, padT, 0, padT + ph);
    areaGrad.addColorStop(0, 'rgba(76, 201, 192, 0.28)');
    areaGrad.addColorStop(0.75, 'rgba(76, 201, 192, 0.06)');
    areaGrad.addColorStop(1, 'rgba(76, 201, 192, 0.0)');
    for (const run of runsA) {
      if (run.length > 1) {
        c.save();
        c.beginPath();
        traceSpline(c, run, padT - 2, padT + ph + 1);
        c.lineTo(run[run.length - 1].x, padT + ph);
        c.lineTo(run[0].x, padT + ph);
        c.closePath();
        c.fillStyle = areaGrad;
        c.fill();
        c.restore();
      }
      c.save();
      c.strokeStyle = aCol;
      c.fillStyle = aCol;
      c.lineWidth = 2.3;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.shadowColor = 'rgba(76, 201, 192, 0.44)';
      c.shadowBlur = 7;
      if (run.length === 1) {
        c.beginPath(); c.arc(run[0].x, run[0].y, 3.2, 0, Math.PI * 2); c.fill();
      } else {
        c.beginPath();
        traceSpline(c, run, padT - 2, padT + ph + 1);
        c.stroke();
      }
      c.restore();
    }
  } else if (!runsB.length) {
    c.save();
    c.font = '500 12px -apple-system, system-ui, sans-serif';
    c.fillStyle = 'rgba(214, 226, 236, 0.4)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('No data in the last 14 days yet', padL + pw / 2, padT + ph / 2);
    c.restore();
  }

  // X-axis date ticks (start, mid, end)
  if (days.length) {
    c.save();
    c.font = '500 10px ui-rounded, -apple-system, system-ui, sans-serif';
    c.fillStyle = 'rgba(214, 226, 236, 0.42)';
    c.textBaseline = 'bottom';
    const yTick = H - 2;
    const mid = Math.floor((days.length - 1) / 2);
    const last = days.length - 1;
    c.textAlign = 'left';
    c.fillText(shortDate(days[0]), padL, yTick);
    if (mid > 1 && mid < last - 1) {
      c.textAlign = 'center';
      c.fillText(shortDate(days[mid]), xOf(mid), yTick);
    }
    c.textAlign = 'right';
    c.fillText(days[last] === today() ? 'Today' : shortDate(days[last]), padL + pw, yTick);
    c.restore();
  }

  // Active scrub hairline + glowing dual intersection dots
  if (activeIdx != null && activeIdx >= 0 && activeIdx < N) {
    const sx = xOf(activeIdx);
    c.save();
    c.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    c.lineWidth = 1.2;
    c.shadowColor = 'rgba(76, 201, 192, 0.45)';
    c.shadowBlur = 6;
    c.beginPath(); c.moveTo(sx, padT); c.lineTo(sx, padT + ph); c.stroke();
    c.restore();

    const drawDot = (val, mapY, col, halo) => {
      if (val == null || !Number.isFinite(val)) return;
      const py = mapY(val);
      c.save();
      c.fillStyle = halo;
      c.beginPath(); c.arc(sx, py, 7.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = col;
      c.strokeStyle = '#07090C';
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(sx, py, 4.1, 0, Math.PI * 2); c.fill(); c.stroke();
      c.restore();
    };
    if (hasB) drawDot(b.values?.[activeIdx], yB, bCol, 'rgba(229, 184, 75, 0.28)');
    drawDot(a?.values?.[activeIdx], yA, aCol, 'rgba(76, 201, 192, 0.32)');
  }
}

export function renderScrubChart(id, config, opts = {}) {
  REGISTRY.set(id, config);
  const sig = JSON.stringify([
    config.days?.[0], config.days?.[config.days?.length - 1],
    config.a?.label, config.a?.goal, config.a?.values,
    config.b?.label, config.b?.values,
  ]);
  return `<div class="sc-wrap${opts.cls ? ` ${opts.cls}` : ''}" data-key="sc-${h(id)}" data-scrub-chart="${h(id)}" data-chart-sig="${h(sig)}">
    <div class="sc-hud num" data-keep></div>
    <div class="sc-stage" data-keep style="height:${config.height || 168}px">
      <canvas class="sc-cv" aria-label="${h(config.ariaLabel || `${config.a?.label || 'Trend'}${config.b ? ` and ${config.b.label}` : ''} 14-day chart`)}"></canvas>
    </div>
  </div>`;
}

export function mountScrubChart(el, config) {
  if (!el || !config) return null;
  let hud = el.querySelector('.sc-hud'), stage = el.querySelector('.sc-stage'), cv = el.querySelector('canvas.sc-cv');
  if (!hud || !stage || !cv) {
    el.innerHTML = `<div class="sc-hud num" data-keep></div>
      <div class="sc-stage" data-keep style="height:${config.height || 168}px"><canvas class="sc-cv"></canvas></div>`;
    hud = el.querySelector('.sc-hud'); stage = el.querySelector('.sc-stage'); cv = el.querySelector('canvas.sc-cv');
  } else {
    stage.style.height = `${config.height || 168}px`;
  }

  let state = el.__scState;
  if (!state) {
    state = el.__scState = { el, hud, stage, cv, config, activeIdx: null, draw: () => drawScrubChart(state) };
  } else {
    state.hud = hud; state.stage = stage; state.cv = cv; state.config = config; state.activeIdx = null;
  }

  stage.__scDraw = state.draw;
  if (ro && !observed.has(stage)) { observed.add(stage); ro.observe(stage); }

  if (!stage.__scBound) {
    stage.__scBound = true;
    let G = null;
    const snapIndex = clientX => {
      const rect = stage.getBoundingClientRect();
      const N = state.config?.days?.length || 14;
      const padL = 8, padR = 46, pw = Math.max(16, rect.width - padL - padR);
      const frac = Math.max(0, Math.min(1, (clientX - rect.left - padL) / pw));
      return Math.max(0, Math.min(N - 1, Math.round(frac * (N - 1))));
    };
    stage.addEventListener('pointerdown', e => {
      if (e.clientX <= 24 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      G = { id: e.pointerId, x0: e.clientX, y0: e.clientY, locked: false };
    }, { passive: true });
    stage.addEventListener('pointermove', e => {
      if (!G || e.pointerId !== G.id) return;
      const dx = e.clientX - G.x0, dy = e.clientY - G.y0;
      if (!G.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dx) > 1.3 * Math.abs(dy)) {
          G.locked = true;
          try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        } else {
          G = null;
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      const idx = snapIndex(e.clientX);
      if (idx !== state.activeIdx) {
        state.activeIdx = idx;
        haptic('swipeDetent');
        updateHud(state);
        state.draw();
      }
    }, { passive: false });
    const release = e => {
      if (!G || e.pointerId !== G.id) return;
      G = null;
      if (state.activeIdx != null) {
        state.activeIdx = null;
        updateHud(state);
        state.draw();
      }
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
  }

  updateHud(state);
  state.draw();
  return state;
}

export function mountCharts(root = document) {
  if (!root) return;
  for (const el of root.querySelectorAll('[data-scrub-chart]')) {
    const cfg = REGISTRY.get(el.dataset.scrubChart);
    if (!cfg) continue;
    const sig = el.dataset.chartSig || '';
    const stage = el.querySelector('.sc-stage'), cv = el.querySelector('canvas.sc-cv');
    const needsSize = cv && stage && stage.clientWidth > 0 && cv.width === 0;
    if (!el.__scState || el.__scSig !== sig) {
      el.__scSig = sig;
      mountScrubChart(el, cfg);
    } else if (needsSize) {
      el.__scState.draw();
    }
  }
}

/* ---------- 2. 90-Day Interactive Consistency Grid ---------- */
const hmTier = v => v == null || v <= 0 ? 't0' : v < 45 ? 't1' : v < 65 ? 't2' : v < 85 ? 't3' : 't4';

export function renderHeatmap90(daysData = null, activeDate = null, key = 'hm90') {
  const t = today(), thisMon = mondayOf(t), startMon = addDays(thisMon, -12 * 7);
  const override = new Map();
  if (Array.isArray(daysData)) {
    for (const row of daysData) if (row?.d) override.set(row.d, row.score ?? row.v ?? null);
  } else if (daysData && typeof daysData === 'object') {
    for (const [k, v] of Object.entries(daysData)) override.set(k, typeof v === 'number' ? v : (v?.score ?? v?.v ?? null));
  }

  let sel = activeDate || S.ui.hmDay || t;
  if (sel < startMon || sel > t) sel = t;

  const months = [];
  let prevM = -1;
  const cells = [];
  for (let col = 0; col < 13; col++) {
    const colD = addDays(startMon, col * 7);
    const mIdx = parseD(colD).getMonth();
    const showM = col === 0 || mIdx !== prevM;
    prevM = mIdx;
    months.push(`<span>${showM ? MON[mIdx] : ''}</span>`);
    for (let row = 0; row < 7; row++) {
      const d = addDays(colD, row);
      if (d > t) {
        cells.push('<span class="hm-c hm-fut" aria-hidden="true"></span>');
        continue;
      }
      const v = override.has(d) ? override.get(d) : (score(d)?.v ?? null);
      const tier = hmTier(v);
      const on = d === sel, tod = d === t;
      cells.push(`<button type="button" class="hm-c hm-${tier}${on ? ' sel' : ''}${tod ? ' tod' : ''}" data-act="hm-pick" data-d="${d}" aria-pressed="${on}" aria-label="${h(fmtDay(d))}${v != null ? ` · Score ${Math.round(v)}%` : ' · No score'}"></button>`);
    }
  }

  const sc = override.has(sel) && override.get(sel) != null
    ? { v: Math.round(override.get(sel)) }
    : score(sel);
  const x = fx(sel), tr = tracked(sel) || sel === t;
  const fl = tr && x.floor != null ? Math.round(x.floor * 100) : tr ? Math.round(floorPct(sel) * 100) : null;
  const selLabel = sel === t ? `${fmtDay(sel)} · Today` : sel === addDays(t, -1) ? `${fmtDay(sel)} · Yesterday` : fmtDay(sel);
  const scoreCls = sc?.v >= 85 ? 'gold-t' : scoreTone(sc?.v);

  return `<div class="card hm-card" data-key="${h(key)}">
    <div class="hm-head">
      <span class="hm-title"><b>90-Day Consistency</b><small class="muted">Score across 13 weeks · tap any day</small></span>
      <span class="hm-leg" aria-hidden="true"><i class="hm-t0"></i><i class="hm-t1"></i><i class="hm-t2"></i><i class="hm-t3"></i><i class="hm-t4"></i></span>
    </div>
    <div class="hm-months num">${months.join('')}</div>
    <div class="hm-body">
      <div class="hm-wd" aria-hidden="true"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span>S</span></div>
      <div class="hm-grid" role="grid" aria-label="90-day consistency heatmap">${cells.join('')}</div>
    </div>
    <div class="hm-insp" data-key="${h(key)}-insp">
      <div class="hm-insp-l">
        <div class="hm-insp-top"><span class="hm-date">${h(selLabel)}</span><b class="hm-sc num ${scoreCls}">${sc ? `${sc.v}%` : '–'}</b></div>
        <div class="hm-metrics num">
          <span>Floor <b>${fl != null ? `${fl}%` : '–'}</b></span>
          <span>Study <b>${dur(x.study)}</b></span>
          <span>Sleep <b>${x.sleep != null ? `${f1(x.sleep)}h` : '–'}</b></span>
        </div>
      </div>
      <button type="button" class="btn sm hm-open" ${go('day', { d: sel })}>Open Flow ${ICON.chev}</button>
    </div>
  </div>`;
}

ACT['hm-pick'] = el => {
  const d = el.dataset.d;
  if (!d || d > today()) return;
  S.ui.hmDay = d;
  haptic();
  playSfx('tick');
  app.render();
};

/* ---------- 3. 7-Day Bat-Emblem Trophy Strip ---------- */
const BAT_PTS = '2,11 12,6 22,5 29,10 31,3 33,8 35,8 37,3 39,10 46,5 56,6 66,11 61,21 56,19 52,29 46,25 40,37 34,41 28,37 22,25 16,29 12,19 7,21';

export function renderBatWeekStrip(endDate = today(), key = 'bw') {
  const t = today(), mon = mondayOf(endDate || t);
  let fullCount = 0;
  const cols = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i), fut = d > t, isTod = d === t;
    const pct = fut ? 0 : Math.max(0, Math.min(100, dayParts(d).pct || 0));
    const full = !fut && pct >= 100;
    if (full) fullCount++;
    const wd = DOW[parseD(d).getDay()].slice(0, 3);
    const cid = `bwc-${key}-${i}`, gid = `bwg-${key}-${i}`;
    if (fut) {
      cols.push(`<div class="bw-day fut" aria-label="${h(fmtDay(d))} · Upcoming">
        <svg class="bw-svg" viewBox="0 0 68 42" aria-hidden="true">
          <polygon points="${BAT_PTS}" fill="rgba(255,255,255,0.02)" stroke="rgba(255,255,255,0.18)" stroke-width="1.3" stroke-dasharray="3 2.5" stroke-linejoin="miter"/>
        </svg>
        <span class="bw-w">${wd}</span><span class="bw-p num">–</span>
      </div>`);
    } else {
      const topY = (42 * (1 - pct / 100)).toFixed(2), fillH = (42 * (pct / 100)).toFixed(2);
      const stroke = full ? 'rgba(246,211,101,0.82)' : isTod ? 'rgba(76,201,192,0.58)' : 'rgba(255,255,255,0.16)';
      cols.push(`<button type="button" class="bw-day${full ? ' bw-full' : ''}${isTod ? ' bw-tod' : ''}" ${go('day', { d })} aria-label="${h(fmtDay(d))} · ${pct}% complete">
        <svg class="bw-svg" viewBox="0 0 68 42" aria-hidden="true">
          <defs>
            <clipPath id="${h(cid)}"><polygon points="${BAT_PTS}"/></clipPath>
            <linearGradient id="${h(gid)}" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="#C6922B"/><stop offset="55%" stop-color="#E5B84B"/><stop offset="100%" stop-color="#F6D365"/>
            </linearGradient>
          </defs>
          <polygon points="${BAT_PTS}" fill="#141922"/>
          ${pct > 0 ? `<g clip-path="url(#${h(cid)})"><rect x="0" y="${topY}" width="68" height="${fillH}" fill="url(#${h(gid)})"/>${pct < 100 ? `<line x1="0" y1="${topY}" x2="68" y2="${topY}" stroke="rgba(255,248,220,0.8)" stroke-width="1"/>` : ''}</g>` : ''}
          <polygon points="${BAT_PTS}" fill="none" stroke="${stroke}" stroke-width="${isTod ? '1.3' : '1.05'}" stroke-linejoin="miter"/>
        </svg>
        <span class="bw-w">${wd}</span><span class="bw-p num">${pct}%</span>
      </button>`);
    }
  }
  return `<div class="card bw-card" data-key="${h(key)}">
    <div class="kick"><span>THIS WEEK · BAT EMBLEMS</span><span class="end"><span class="pill ${fullCount ? 'good' : ''}">${fullCount}/7 full</span></span></div>
    <div class="bw-row">${cols.join('')}</div>
  </div>`;
}

/* ---------- 4. Interactive Weighted Score Breakdown Ring ---------- */
const PART_COLOR = {
  duty: '#F87171', study: '#4CC9C0', habits: '#E5B84B', sleep: '#A78BFA',
  gym: '#30D158', fuel: '#FF9F0A', clean: '#38BDF8', screen: '#F472B6', sink: '#94A3B8',
};
const PART_GO = {
  duty: ['sa-duty', null], study: ['study', null], habits: ['triggers', null], sleep: ['sleep', null],
  gym: ['gym', null], fuel: ['fuel', null], clean: ['floor', null], screen: ['screen', null], sink: ['gb', null],
};

export function renderScoreRing(d = today(), key = 'sr') {
  const s = score(d);
  if (!s || !s.parts?.length) {
    return `<div class="card sr-card" data-key="${h(key)}">
      <div class="kick"><span>DAY SCORE BREAKDOWN</span><span class="end muted">${h(fmtDay(d))}</span></div>
      <div class="sr-empty"><b class="num muted">–</b><span class="small muted">Track a habit, sleep, or study session to score ${d === today() ? 'today' : h(fmtDay(d))}.</span></div>
    </div>`;
  }

  const R = 60, C = 2 * Math.PI * R, gap = Math.min(4.5, C / (s.parts.length * 4));
  const W = s.parts.reduce((a, p) => a + p.w, 0) || 1;
  let offset = 0;
  const segs = [];
  for (const p of s.parts) {
    const slotLen = (p.w / W) * C;
    const drawLen = Math.max(2, slotLen - gap);
    const fillLen = drawLen * Math.max(0, Math.min(1, p.v));
    const col = PART_COLOR[p.k] || '#4CC9C0';
    segs.push(`<circle class="sr-trk" cx="80" cy="80" r="${R}" stroke="${col}" stroke-opacity="0.16" stroke-dasharray="${drawLen.toFixed(2)} ${(C - drawLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`);
    if (fillLen > 0.5) {
      segs.push(`<circle class="sr-seg" cx="80" cy="80" r="${R}" stroke="${col}" stroke-dasharray="${fillLen.toFixed(2)} ${(C - fillLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`);
    }
    offset += slotLen;
  }

  const lift = s.parts.filter(p => p.v >= 0.8).sort((a, b) => (b.w * b.v) - (a.w * a.v))[0];
  const drag = s.parts.filter(p => p.v < 0.7).sort((a, b) => (b.w * (1 - b.v)) - (a.w * (1 - a.v)))[0];
  const noteParts = [
    lift ? `<span class="good-t">Lifted by ${h(lift.n)}</span>` : '',
    drag ? `<span class="warn-t">Dragged by ${h(drag.n)}</span>` : '',
  ].filter(Boolean);

  const scoreCls = s.v >= 85 ? 'gold-t' : scoreTone(s.v);
  const chips = s.parts.map(p => {
    const col = PART_COLOR[p.k] || '#4CC9C0';
    const pct = Math.round(p.v * 100);
    const cls = p.v >= 0.85 ? ' sr-lift' : p.v < 0.5 ? ' sr-drag' : '';
    const link = PART_GO[p.k];
    return `<button type="button" class="sr-chip${cls}" style="--fc:${col}" ${link ? go(...link) : ''} title="${h(p.txt)}">
      <i class="sr-dot" aria-hidden="true"></i><span class="sr-n">${h(p.n)}</span><b class="num">${pct}%</b>
    </button>`;
  }).join('');

  return `<div class="card sr-card" data-key="${h(key)}">
    <div class="kick"><span>DAY SCORE BREAKDOWN</span><span class="end"><span class="pill ${s.live ? '' : s.v >= 75 ? 'good' : 'warn'}">${s.live ? 'Live today' : h(fmtDay(d))}</span></span></div>
    <div class="sr-top">
      <div class="sr-ring">
        <svg viewBox="0 0 160 160" aria-label="Day score ${s.v} of 100">
          <g transform="rotate(-90 80 80)" fill="none" stroke-width="11">${segs.join('')}</g>
        </svg>
        <div class="sr-center">
          <b class="num ${scoreCls}">${s.v}</b>
          <small class="num">OF 100</small>
        </div>
      </div>
      ${noteParts.length ? `<div class="sr-note small">${noteParts.join('<span class="muted"> · </span>')}</div>` : ''}
    </div>
    <div class="sr-chips">${chips}</div>
  </div>`;
}
