// Rest between sets: a countdown that starts when you log a set, then buzzes and dings and says
// what's next. Heavy compounds (5–6 reps) get 2½ min, other compounds 2, isolation 75 s; −15 / +30
// changes it, and that exercise remembers it. It's worked out from the clock, so leaving the app
// doesn't lose it: come back and it says the rest is up.
import { S, h, touch, today, peekDay } from './core.js';
import { haptic, sheetOpen } from './ui.js';
import { ACT, commit } from './act.js';
import { exOf, gymOn, nextSet, targetSet, fmtKg } from './body.js';
import { ding } from './audio.js';
import { playSfx } from './sfx.js';

let R = null; // { x, a, s, done }
export const restFor = x => +S.settings.rest?.[x] || (E => !E ? 90 : E.lo <= 6 ? 150 : E.lo <= 8 && !['Arms', 'Core', 'Shoulders'].includes(E.m) ? 120 : 75)(exOf(x));
export const resting = () => R;
// What comes after this set: another set of the same exercise, or (its sets done) the next one in
// the session, in order. null when the whole workout is done. An exercise without a target (added
// by hand, with no workout loaded) keeps its rest pointing at itself: you say when it's done by moving on.
const doneEx = e => (e.s || []).length >= (e.t?.sets || 3);
export function upNext(x, d = today()) {
  const G = gymOn(d), e = G.find(y => y.x === x), plan = !!peekDay(d)?.gymT;
  const nx = e && (!(e.t || plan) || !doneEx(e)) ? e : G.slice(G.indexOf(e) + 1).find(y => !doneEx(y)) || G.find(y => !doneEx(y));
  if (!nx) return null;
  const E = exOf(nx.x), N = nx.t ? targetSet(nx.x, nx.t, d) : nextSet(nx.x, d), k = (nx.s || []).length + 1;
  return { x: nx.x, E, N, k, of: nx.t?.sets || null, moved: nx.x !== x, i: G.indexOf(nx) + 1, n: G.length };
}
const setTxt = (E, N) => N.kg != null ? `${E?.bw && !N.kg ? 'BW' : `${fmtKg(N.kg)} kg`} × ${N.reps}` : `× ${N.reps}`;
const H = () => window.webkit?.messageHandlers?.dm;
function native(at, U) { try { H()?.postMessage({ t: 'rest', d: at ? { at, title: U?.moved ? `Rest's up · next exercise` : 'Rest\'s up', body: U ? `${U.E?.n || 'Next'} · ${setTxt(U.E, U.N)}${U.of ? ` · set ${U.k} of ${U.of}` : ''}` : '' } : { at: 0 } }); } catch { /* no app */ } }
export function startRest(x) {
  const U = upNext(x); if (!U) { R = null; native(0); paint(); return; }
  // Moving to a new exercise: a little longer, to set it up.
  R = { x, a: Date.now(), s: U.moved ? Math.max(restFor(x), restFor(U.x)) + 30 : restFor(x) };
  native(R.a + R.s * 1000, U); paint();
  // The Lock Screen's gym card shows the rest at once.
  document.dispatchEvent(new Event('dp:live'));
}
const left = () => R ? R.s - (Date.now() - R.a) / 1000 : 0;
const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let bar = null;
export function paint() {
  if (!bar) { bar = document.createElement('div'); bar.className = 'rest-bar'; bar.setAttribute('role', 'timer'); bar.setAttribute('aria-label', 'Rest between sets'); document.body.append(bar); }
  document.documentElement.classList.toggle('has-rest', !!R);
  if (!R) { bar.classList.remove('on'); return; }
  const L = left();
  if (L <= 0 && !R.done) { R.done = 1; haptic(2); ding(); playSfx('gong'); }
  if (L < -180) { R = null; bar.classList.remove('on'); document.documentElement.classList.remove('has-rest'); return; } // forgotten: out of the way
  const U = upNext(R.x); if (!U) { R = null; native(0); paint(); document.dispatchEvent(new Event('dp:live')); return; }
  const nx = `${U.moved ? `${U.i}/${U.n} · ` : ''}${h(U.E?.n || 'Next set')} · ${setTxt(U.E, U.N)}${U.of ? ` · set ${U.k}/${U.of}` : ''}`;
  const html = `<span class="em">${L > 0 ? '⏱' : '💪'}</span><span class="grow"><b class="num">${L > 0 ? clock(L) : 'Go'}</b><small>${L > 0 ? 'Rest' : 'Rest\'s up'} · next: ${nx}</small></span>${L > 0 ? '<button class="btn sm" data-act="rs-adj" data-v="-15">−15</button><button class="btn sm" data-act="rs-adj" data-v="30">+30</button>' : ''}<button class="btn sm${L > 0 ? '' : ' primary'}" data-act="rs-x">${L > 0 ? 'Skip' : 'OK'}</button>`;
  if (bar.innerHTML !== html) bar.innerHTML = html;
  bar.style.setProperty('--f', Math.max(0, Math.min(1, 1 - L / R.s)).toFixed(3));
  bar.classList.toggle('up', L <= 0); bar.classList.toggle('on', !sheetOpen());
}
setInterval(() => { if (R && document.visibilityState === 'visible') paint(); }, 500);
document.addEventListener('visibilitychange', () => { if (R && document.visibilityState === 'visible') paint(); });
ACT['rs-adj'] = el => { if (!R) return; const v = +el.dataset.v; R.s = Math.max(15, R.s + v); R.done = 0; const due = R.a + R.s * 1000; native(due > Date.now() + 1000 ? due : 0, upNext(R.x)); /* already up: no alert in the past (the bar says Go) */ S.settings.rest = { ...(S.settings.rest || {}), [R.x]: Math.max(30, Math.min(600, Math.round(restFor(R.x) + v))) }; touch('settings'); commit(); haptic(); paint(); document.dispatchEvent(new Event('dp:live')); };
ACT['rs-x'] = () => { R = null; native(0); haptic(); paint(); document.dispatchEvent(new Event('dp:live')); };
