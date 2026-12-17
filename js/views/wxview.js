// Weather & daylight on Today (one line: now, the walk window, sunset) and its Settings sheet.
import { S, h, today, hm, dur, touch, minOfDay, moment } from '../core.js';
import { haptic, refreshSheet, toast } from '../ui.js';
import { ACT, INPUT, CHANGE, commit } from '../act.js';
import { addTask } from '../tasks.js';
import { wxSet, wxOn, wxFetch, wxNow, wxIcon, walkWindow, lowLight, wxCity, wxHere, wxStamp } from '../weather.js';

const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function wxStrip(d = today()) {
  if (!wxOn() || d !== today()) return '';
  if (Date.now() - wxStamp() > 50 * 6e4) wxFetch();
  const n = wxNow(d); if (!n) return '';
  const [, ic] = wxIcon(n.c), win = walkWindow(d), lo = lowLight(d), M = minOfDay(Date.now());
  const parts = [`${ic} <b>${Math.round(n.t)}°</b>${n.rain >= 30 ? ` · 🌧 ${Math.round(n.rain)}%` : ''}`];
  if (n.sun) parts.push(M < n.sun.down ? `sunset ${hm(n.sun.down)}` : `sunrise ${hm(n.sun.up)}`);
  const tip = lo && win ? `Little daylight on you today: ${dur(lo.left)} of sun left.` : '';
  return `<div class="card wx-s" data-key="wx-s"><div class="hstack"><span class="grow small">${parts.join(' · ')}</span>
    ${win ? `<button class="btn sm" data-act="wx-walk" data-a="${win.a}" data-b="${win.b}">🚶 Walk ${hm(win.a)}</button>` : ''}</div>
    ${tip ? `<p class="hint" style="margin:6px 0 0">${tip}</p>` : ''}</div>`;
}
ACT['wx-walk'] = el => {
  const a = +el.dataset.a, b = +el.dataset.b;
  addTask(today(), 'Walk', b - a, moment('walk') ? 'walk' : null, { at: hhmm(a) });
  haptic(); commit(); toast(`Walk at ${hm(a)}: on today's list`);
};

let found = null, why = '';
export function wxView() {
  const s = wxSet();
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Weather & daylight</h3><span></span></div>
    <div class="card">
      <label class="toggle"><input type="checkbox" data-ch="s-wx" ${s.on ? 'checked' : ''}><span><b>Weather on Today</b><br><small class="faint">Now, sunset, and the best dry window for a walk or TT that fits around your day. Flags a day with little daylight on you.</small></span></label>
      <p class="small" style="margin:10px 0 6px">Place: <b>${s.lat != null ? h(s.name || `${s.lat}, ${s.lon}`) : 'not set'}</b></p>
      <div class="btns"><button class="btn sm" data-act="wx-here">📍 Where I am</button></div>
      <input class="in" data-in="wx-q" placeholder="…or type a city" autocomplete="off" enterkeyhint="search" style="margin-top:10px">
      ${found ? `<div class="chips flat" style="margin-top:8px">${found.map((x, i) => `<button class="chip" data-act="wx-pick" data-i="${i}">${h(x.n)}</button>`).join('') || '<span class="faint small">Nothing found</span>'}</div>` : ''}
      ${why ? `<p class="hint">${h(why)}</p>` : ''}
      <p class="hint">From Open-Meteo (free, no account). Only a rounded location (about 1 km) is sent; "Where I am" uses the hospital you set in Places if there is one.</p></div>`;
}
const setPlace = (lat, lon, name) => { S.settings.wx = { ...wxSet(), lat, lon, name, on: true }; touch('settings'); commit(); wxFetch(true); };
ACT['wx-here'] = async () => {
  haptic(); why = 'Finding where you are…'; refreshSheet();
  const l = await wxHere();
  if (!l) why = 'Open DayPulse in the DoctorMe app for this, or type a city.';
  else if (l.err) why = l.err === 'denied' ? 'Location is off for DoctorMe: turn it on in iPhone Settings, or type a city.' : 'Couldn\'t find where you are. Type a city instead.';
  else { why = ''; setPlace(l.lat, l.lon, l.src === 'hospital' ? 'Your hospital (Places)' : 'Where you were'); }
  refreshSheet();
};
let qt = null;
INPUT['wx-q'] = el => { clearTimeout(qt); const v = el.value.trim(); if (v.length < 3) { if (found || why) { found = null; why = ''; refreshSheet(); } return; } /* cleared: old results go */ qt = setTimeout(async () => { try { found = await wxCity(v); why = ''; } catch { why = 'No connection'; } refreshSheet(); }, 500); };
ACT['wx-pick'] = el => { const x = found?.[+el.dataset.i]; if (!x) return; found = null; haptic(); setPlace(x.lat, x.lon, x.n); refreshSheet(); };
CHANGE['s-wx'] = el => { S.settings.wx = { ...wxSet(), on: el.checked }; touch('settings'); haptic(); commit(); if (el.checked) wxFetch(true); };
