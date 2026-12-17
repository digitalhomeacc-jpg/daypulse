// Floor habits, alive: the Strength ring, the 21-day strip, the Low-Battery version (f.minVer) that
// counts on a hard day, and the Habit Anchor (f.anchor) the habit hangs off.
import { S, h, today, addDays, peekDay, floorDone, active, meals, minOfDay, running, nowMin, tracked } from './core.js';
import { pgDay, dutyMins } from './pg27.js';
import { tasksOn, isDone, isRoutine } from './tasks.js';

export const ANCHORS = [['morning', '☀️', 'Morning routine'], ['duty', '🏥', 'Off duty'], ['dinner', '🍛', 'Dinner']];
export const anchorOf = f => ANCHORS.find(a => a[0] === f?.anchor) || null;

// A hard day: Battery 1–2, Low-Battery picked when your default is Full-Build, a long duty today
// (6h+, now over) or a long shift yesterday (12h+). Returns why, or null.
export function easyDay(d = today()) {
  const r = peekDay(d);
  if ((+r?.mood || 3) <= 2 || (r?.mode === 'low' && S.settings.mode === 'full')) return 'Low-Battery day';
  if (running()?.c !== 'duty' && dutyMins(d) >= 360) return 'Post-duty';
  if (dutyMins(addDays(d, -1)) >= 720) return 'Post-duty';
  return null;
}
// The small version, when today is a hard day and the item has one.
export const smallOf = (f, d = today()) => f?.minVer && easyDay(d) ? String(f.minVer) : null;

// Has the anchor happened today? Morning routine: the wake-up routines all ticked (else out of bed).
// Off duty: duty logged today and none still running or planned later. Dinner: a meal from 6 pm.
export function anchorMet(d, a) {
  if (a === 'morning') {
    const w = tasksOn(d).filter(t => t.wake && isRoutine(t.it));
    if (w.length) return w.every(t => isDone(d, t.key));
    const up = active('floor').find(f => f.id === 'up'); return up ? floorDone(d, up) : false;
  }
  if (a === 'duty') {
    if (running()?.c === 'duty' || dutyMins(d) < 60) return false;
    const M = d === today() ? nowMin() : 1e5;
    return (pgDay(d)?.duty?.segs || pgDay(d)?.planned?.segs || []).every(([, b]) => b <= M);
  }
  if (a === 'dinner') return meals(d).some(e => { const m = minOfDay(e.at); return m >= 18 * 60 || m < 4 * 60; });
  return false;
}

// Strength as a ring (0–1), something short in the middle.
export function ring(p, inner = '', size = 120, color = 'var(--accent)') {
  const r = 44, C = 2 * Math.PI * r, v = Math.max(0, Math.min(1, +p || 0));
  return `<div class="sring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="trk"/><circle cx="50" cy="50" r="${r}" class="bar" style="stroke:${color}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - v)).toFixed(1)}"/></svg><div class="sring-c">${inner}</div></div>`;
}
// The last n days as a strip of cells, today last: done, missed, not opened, before you started.
export function strip(f, d = today(), n = 21) {
  let out = '';
  for (let i = n - 1; i >= 0; i--) {
    const x = addDays(d, -i), c = x < S.settings.start ? 'pre' : floorDone(x, f) ? 'on' : x === d ? 'td' : tracked(x) ? 'miss' : 'gap';
    out += `<i class="${c}"></i>`;
  }
  return `<span class="hstrip" aria-label="Last ${n} days">${out}</span>`;
}
// "After Off duty" with whether it has happened yet.
export const anchorLine = (f, d = today()) => { const a = anchorOf(f); if (!a) return ''; return `${a[1]} After ${h(a[2])}${d === today() ? anchorMet(d, a[0]) ? ' · <b class="good-t">now</b>' : ' · waiting' : ''}`; };
