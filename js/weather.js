// Weather and daylight (Open-Meteo: free, no key, no account). Roughly where you are (the hospital set in
// DoctorMe's Places, one location fix, or a city you type), rounded to about a kilometre.
// It finds today's best window for a walk or outdoor sport (dry, comfortable, before sunset, nothing
// on the clock), and flags a day with little daylight on you.
import { slot, S, today, dayStart, minOfDay, hm, dur, running, moment } from './core.js';
import { paint } from './ledger.js';
import { tasksOn, isDone } from './tasks.js';
import { calEvents } from './cal.js';
import { pgDay } from './pg27.js';

const KEY = 'dp.wx';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let W = load(), busy = false;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch { /* full */ } };
export const wxSet = () => S.settings.wx || {};
export const wxOn = () => !!(wxSet().on && wxSet().lat != null);

const ICONS = [[0, '☀️', 'clear'], [1, '🌤', 'mostly clear'], [2, '⛅', 'partly cloudy'], [3, '☁️', 'cloudy'], [48, '🌫', 'fog'], [57, '🌦', 'drizzle'], [67, '🌧', 'rain'], [77, '🌨', 'snow'], [82, '🌦', 'showers'], [86, '🌨', 'snow showers'], [99, '⛈', 'thunderstorms']];
export const wxIcon = code => (ICONS.find(([c]) => code <= c) || ICONS[ICONS.length - 1]);
const wet = code => code >= 51 && code !== 77;

let lastTry = 0;
export async function wxFetch(force = false) {
  const s = wxSet(); if (!wxOn() || busy) return W;
  // Offline: one try every 5 minutes, not one each time Today redraws.
  if (!force && Date.now() - lastTry < 5 * 6e4) return W; lastTry = Date.now();
  if (!force && W.at && Date.now() - W.at < 50 * 6e4 && W.lat === s.lat && W.lon === s.lon) return W;
  busy = true;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,uv_index&daily=sunrise,sunset,daylight_duration&timezone=auto&forecast_days=2`;
    const r = await fetch(u); if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    W = { at: Date.now(), lat: s.lat, lon: s.lon, h: j.hourly, dl: j.daily }; keep();
    document.dispatchEvent(new Event('dp:render'));
  } catch { /* offline: the last forecast stays */ } finally { busy = false; }
  return W;
}
// City search for the browser, or when you'd rather not share a location.
export async function wxCity(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5`);
  const j = await r.json();
  return (j.results || []).map(x => ({ n: [x.name, x.admin1, x.country_code].filter(Boolean).join(', '), lat: Math.round(x.latitude * 100) / 100, lon: Math.round(x.longitude * 100) / 100 }));
}
export function wxHere() {
  return new Promise(res => {
    const H = window.webkit?.messageHandlers?.dm; if (!H) return res(null);
    window.__dmLoc = l => res(l && l.src !== 'denied' && l.src !== 'failed' ? l : { err: l?.src || 'failed' });
    try { H.postMessage({ t: 'wxloc', d: {} }); } catch { res(null); }
    setTimeout(() => res({ err: 'timeout' }), 20000);
  });
}

// The forecast hour by hour for a day (local time; minutes after midnight).
const minOf = iso => { const [, t] = String(iso).split('T'); const [a, b] = t.split(':').map(Number); return a * 60 + b; };
export function wxDay(d = today()) {
  if (!wxOn() || !W.h) return null;
  const H = W.h, out = [];
  for (let i = 0; i < (H.time || []).length; i++) if (H.time[i].startsWith(d)) out.push({ m: minOf(H.time[i]), t: H.temperature_2m[i], f: H.apparent_temperature?.[i], p: H.precipitation_probability?.[i] ?? 0, c: H.weather_code[i], uv: H.uv_index?.[i] ?? 0 });
  const k = (W.dl?.time || []).indexOf(d);
  const sun = k >= 0 ? { up: minOf(W.dl.sunrise[k]), down: minOf(W.dl.sunset[k]), len: Math.round((W.dl.daylight_duration?.[k] || 0) / 60) } : null;
  return out.length ? { hours: out, sun } : null;
}
export function wxNow(d = today()) {
  const D = wxDay(d); if (!D) return null;
  const M = minOfDay(Date.now()), cur = D.hours.filter(x => x.m <= M).pop() || D.hours[0];
  const next3 = D.hours.filter(x => x.m > M && x.m <= M + 180), rain = Math.max(cur.p, ...next3.map(x => x.p));
  return { ...cur, rain, sun: D.sun };
}

// What's on the clock today (timers aside): to-dos with a time and length, calendar events, duty.
function busyAt(d) {
  const L = [];
  for (const t of tasksOn(d)) { if (!t.at || !(+t.est > 0) || isDone(d, t.key)) continue; const [a, b] = t.at.split(':').map(Number), m = slot(a * 60 + b); L.push([m, m + +t.est]); }
  for (const e of calEvents(d)) if (!e.all) L.push([e.at, e.at + e.len]);
  for (const [a, b] of pgDay(d)?.planned?.segs || []) L.push([a, b]);
  return L;
}
// The best 45 minutes outside today: dry, between 12 and 33 °C (feels like), daylight, nothing on
// the clock. Late afternoon wins a tie (cooler, and the light helps sleep).
export function walkWindow(d = today(), len = 45) {
  const D = wxDay(d); if (!D?.sun) return null;
  const M = minOfDay(Date.now()), r = running(), B = busyAt(d);
  if (r && moment(r.c) && ['duty', 'sleep'].includes(r.c)) return null;
  const start = Math.max(M + 10, D.sun.up + 30), end = D.sun.down - 10;
  const fine = m => { const x = D.hours.filter(y => y.m <= m).pop(); return x && !wet(x.c) && x.p < 35 && (x.f ?? x.t) >= 12 && (x.f ?? x.t) <= 33; };
  let best = null;
  for (let a = Math.ceil(start / 15) * 15; a + len <= end; a += 15) {
    if (B.some(([p, q]) => a < q && a + len > p)) continue;
    if (!fine(a) || !fine(a + len - 1)) continue;
    const score = (a >= 16 * 60 ? 2 : a <= 9 * 60 ? 1 : 0) - (D.hours.find(y => y.m <= a && y.m + 60 > a)?.uv || 0) / 4;
    if (!best || score > best.score + 0.01) best = { a, b: a + len, score };
  }
  return best;
}
// Little daylight: under 10 minutes outside (walk, sport, run) with an hour of sun left.
export function lowLight(d = today()) {
  const D = wxDay(d); if (!D?.sun) return null;
  const M = minOfDay(Date.now()), P = paint(d).totals || {}, out = (P.walk || 0) + (P.run || 0) + Object.entries(P).filter(([k]) => k.startsWith('w-')).reduce((a, [, v]) => a + v, 0);
  if (out >= 10 || M > D.sun.down - 60 || M < 13 * 60) return null;
  return { left: D.sun.down - M, down: D.sun.down };
}
// For the coach.
export function wxFacts(d = today()) {
  const n = wxNow(d); if (!n) return '';
  const [, , word] = wxIcon(n.c);
  return `Weather: ${Math.round(n.t)}°C (${word}), rain chance up to ${Math.round(n.rain)}% in the next 3 hours${n.sun ? `; sunrise ${hm(n.sun.up)}, sunset ${hm(n.sun.down)}, ${dur(n.sun.len)} of daylight` : ''}.`;
}
export const wxStamp = () => W.at || 0;
export { dayStart };
