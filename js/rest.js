// Rest between sets: a countdown that starts when you log a set, then buzzes and dings and says
// what's next. Heavy compounds (5–6 reps) get 2½ min, other compounds 2, isolation 75 s; −15 / +30
// changes it, and that exercise remembers it. It's worked out from the clock, so leaving the app
// doesn't lose it: come back and it says the rest is up.
import { S, h, touch, today } from './core.js';
import { haptic, sheetOpen } from './ui.js';
import { ACT, commit } from './act.js';
import { exOf, gymOn, nextSet, targetSet, fmtKg } from './body.js';
import { ding } from './audio.js';

let R = null; // { x, a, s, done }
export const restFor = x => +S.settings.rest?.[x] || (E => !E ? 90 : E.lo <= 6 ? 150 : E.lo <= 8 && !['Arms', 'Core', 'Shoulders'].includes(E.m) ? 120 : 75)(exOf(x));
export const resting = () => R;
export function startRest(x) { R = { x, a: Date.now(), s: restFor(x) }; paint(); }
const left = () => R ? R.s - (Date.now() - R.a) / 1000 : 0;
const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let bar = null;
export function paint() {
  if (!bar) { bar = document.createElement('div'); bar.className = 'rest-bar'; bar.setAttribute('role', 'timer'); bar.setAttribute('aria-label', 'Rest between sets'); document.body.append(bar); }
  document.documentElement.classList.toggle('has-rest', !!R);
  if (!R) { bar.classList.remove('on'); return; }
  const L = left();
  if (L <= 0 && !R.done) { R.done = 1; haptic(2); ding(); }
  if (L < -180) { R = null; bar.classList.remove('on'); document.documentElement.classList.remove('has-rest'); return; } // forgotten: out of the way
  const e = gymOn(today()).find(y => y.x === R.x), E = exOf(R.x), N = e?.t ? targetSet(R.x, e.t) : nextSet(R.x);
  const nx = `${h(E?.n || 'Next set')} · ${N.kg != null ? `${E?.bw && !N.kg ? 'BW' : `${fmtKg(N.kg)} kg`} × ${N.reps}` : `× ${N.reps}`}`;
  const html = `<span class="em">${L > 0 ? '⏱' : '💪'}</span><span class="grow"><b class="num">${L > 0 ? clock(L) : 'Go'}</b><small>${L > 0 ? 'Rest' : 'Rest\'s up'} · next: ${nx}</small></span>${L > 0 ? '<button class="btn sm" data-act="rs-adj" data-v="-15">−15</button><button class="btn sm" data-act="rs-adj" data-v="30">+30</button>' : ''}<button class="btn sm${L > 0 ? '' : ' primary'}" data-act="rs-x">${L > 0 ? 'Skip' : 'OK'}</button>`;
  if (bar.innerHTML !== html) bar.innerHTML = html;
  bar.style.setProperty('--f', Math.max(0, Math.min(1, 1 - L / R.s)).toFixed(3));
  bar.classList.toggle('up', L <= 0); bar.classList.toggle('on', !sheetOpen());
}
setInterval(() => { if (R && document.visibilityState === 'visible') paint(); }, 500);
document.addEventListener('visibilitychange', () => { if (R && document.visibilityState === 'visible') paint(); });
ACT['rs-adj'] = el => { if (!R) return; const v = +el.dataset.v; R.s = Math.max(15, R.s + v); R.done = 0; S.settings.rest = { ...(S.settings.rest || {}), [R.x]: Math.max(30, Math.min(600, Math.round(restFor(R.x) + v))) }; touch('settings'); commit(); haptic(); paint(); };
ACT['rs-x'] = () => { R = null; haptic(); paint(); };
