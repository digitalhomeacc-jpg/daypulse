// The guided moments: 5-Min Get-Up Reset, 60-second Night Debrief, 90-second Urge Shield,
// Hard Moment SOS, Shutdown, and the 4-digit PIN for the vault.
import { S, screenOn, P, savePriv, h, today, addDays, day, peekDay, stampDay, active, addEvent, removeEvent, habit, showName, vault, touch, clock, hm, dur, running, stopMoment, typicalCost, rupee, dayStart, eventsOn, thisDev, typedScreen, screenMins, DEVICES, iso } from '../core.js';
import { applyQuick } from '../quick.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, ICON, morph } from '../ui.js';
import { ACT, INPUT, app, commit } from '../act.js';
import * as audio from '../audio.js';
import { askTrigger } from './tag.js';
import { tagGuess, debriefDrafts } from '../guess.js';
import { pageOf, setPage, streak as jStreak } from '../journal.js';
import { confetti } from '../motion.js';
import { triggerCounts, shutdownMin, shutdownStats, shutdownEv, tonight, urgeGuess } from '../coach.js';
import { shieldReasons } from './quit.js';
import { openQs } from '../analysis.js';
import { windDown } from './life.js';
import { isDone } from '../tasks.js';
import { rulesOn, tomorrowOf, openRule } from './rules.js';

let timer = null;
const stopTimer = () => { clearInterval(timer); timer = null; };

/* ---------- 5-Min Get-Up Reset: one prompt a minute ---------- */
let R = null;
export function openReset() {
  stopTimer();
  // Getting up ends the night: Sleep stops if it's still running.
  if (running()?.c === 'sleep') { const r = stopMoment(); if (r) r.u = Date.now(); commit(); }
  R = { i: 0, left: 60, end: Date.now() + 60000, done: false };
  openSheet(resetView, { onClose: stopTimer });
  // From the step's end time, not by counting ticks: a locked phone or a slow tab doesn't freeze it.
  timer = setInterval(() => {
    if (R.done) return;
    R.left = Math.max(0, Math.ceil((R.end - Date.now()) / 1000));
    if (R.left <= 0) nextStep(); else { const el = document.getElementById('rs-left'); if (el) el.textContent = R.left; }
  }, 1000);
}
function nextStep() {
  const steps = active('reset');
  haptic(2);
  if (R.i + 1 >= steps.length) { finishReset(); return; }
  R.i++; R.left = 60; R.end = Date.now() + 60000; refreshSheet();
}
function finishReset() {
  R.done = true; stopTimer();
  const d = today(), r = day(d); r.c['f:up'] = 1; stampDay(d);
  addEvent('reset', 1); commit(); refreshSheet();
}
function resetView() {
  const steps = active('reset'), s = steps[R.i] || {};
  if (R.done) return `<h3>You're up.</h3><p class="lead">Out of bed is ticked on The Floor. The hardest five minutes of the day are behind you.</p>
    <div class="vstack"><button class="btn primary block" data-act="sheet-close">Back to Today</button>
    <button class="btn block" data-act="reset-room">Keep going: Room & Desk Reset</button></div>`;
  return `<h3>Get-Up Reset</h3><p class="lead">Minute ${R.i + 1} of ${steps.length}. Just this minute.</p>
    <div class="stepdots">${steps.map((_, i) => `<i class="${i <= R.i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="timer"><div class="orb ph-in"><div><b class="num" id="rs-left">${R.left}</b><small>seconds</small></div></div></div>
    <div class="prompt">${h(s.name)}</div><p>${h(s.sub || '')}</p>
    <div class="btns"><button class="btn" data-act="sheet-close">Stop</button><button class="btn primary" data-act="reset-next">${R.i + 1 >= steps.length ? 'Finish' : 'Done, next'}</button></div>`;
}
ACT['reset-next'] = () => nextStep();
ACT['reset-room'] = () => { closeSheet(); setTimeout(() => document.querySelector('[data-key="f-room"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 420); };

/* ---------- 60-second Night Debrief ---------- */
const FIRSTS = ['Feet on floor → cold water → Get-Up Reset, before the phone', 'Shower and AM skincare straight away', '15 min Anki before breakfast', '4 boiled eggs + water, then study block'];
// Before 5 am it's still last night's debrief (a night shift already keeps yesterday as today).
const lastNight = () => new Date().getHours() < 5 && today() === iso(new Date());
const debriefDay = () => lastNight() ? addDays(today(), -1) : today();
export function openDebrief() { openSheet(debriefView); }
// Drafted from the day's numbers: tap a line instead of typing it. Tapping again takes it out.
let DR = null;
const nsQuote = key => { const s = String(S.settings.northStar || '').trim(); return s ? `<p class="ns-quote" data-key="${key}">${h(s)}</p>` : ''; };
function debriefView() {
  const d = debriefDay(), x = peekDay(d)?.debrief || {};
  DR = debriefDrafts(d);
  const firsts = [...new Set([...DR.first, ...FIRSTS])].slice(0, 5);
  DR.firsts = firsts;
  const has = (f, t) => String(x[f] || '').split(/;\s*/).includes(t);
  const drafts = f => DR[f].length ? `<div class="chips draft" style="padding:0 0 12px">${DR[f].map((t, i) => `<button class="chip${has(f, t) ? ' on' : ''}" data-act="db-draft" data-f="${f}" data-i="${i}">${h(t)}</button>`).join('')}</div>` : '';
  return `<h3>Night Debrief</h3><p class="lead">${DR.win.length || DR.hard.length ? 'Drafted from your day. Tap the lines that are true, add anything else.' : '60 seconds. Honest, not perfect.'}</p>
    ${nsQuote('ns-debrief')}
    <label class="field"><span>One win today (even small)</span><textarea class="in" data-in="db" data-f="win" rows="2" placeholder="Showered after duty. Didn't text.">${h(x.win || '')}</textarea></label>
    ${drafts('win')}
    <label class="field"><span>What was hard</span><textarea class="in" data-in="db" data-f="hard" rows="2" placeholder="Evening after duty felt heavy.">${h(x.hard || '')}</textarea></label>
    ${drafts('hard')}
    <label class="field"><span>Tomorrow's first 10-minute move (pins to the top of Today)</span><input class="in" data-in="db" data-f="first" value="${h(x.first || '')}" placeholder="Feet on floor, cold water, Reset"></label>
    <div class="chips draft" style="padding:0 0 14px">${firsts.map((f, i) => `<button class="chip${x.first === f ? ' on' : ''}" data-act="db-first" data-i="${i}">${h(f)}</button>`).join('')}</div>
    <label class="field"><span>✍️ Anything else. Just for you (optional)</span><textarea class="in" data-in="db-page" rows="3" placeholder="What happened, what you felt. Nobody reads this but you.">${h(pageOf(d))}</textarea></label>
    ${scrField(d)}
    ${(n => n ? `<button class="btn block" data-act="db-qs" data-d="${d}" style="margin-bottom:10px">💬 ${n === 1 ? 'One question' : `${n} questions`} from today's numbers ›</button>` : '')(openQs(d).length)}
    <button class="btn primary block" data-act="db-save">Save & sleep</button>
    <button class="btn block" data-act="j-open" data-d="${d}" style="margin-top:10px">📖 Open the whole page</button>`;
}
// Apple's own Screen Time number for the day: optional, and it teaches DayPulse how long your
// sessions really last when the phone gets locked inside an app.
function scrField(d) {
  const dev = thisDev(), on = screenOn() && [0, 1, 2].some(i => eventsOn(addDays(d, -i)).some(e => e.k === 'app_open' && (+e.v === 2 ? 2 : 1) === dev));
  if (!on) return '';
  const t = typedScreen(d, dev), est = screenMins(d)[dev === 2 ? 'ipad' : 'iphone'];
  return `<label class="field"><span>${DEVICES[dev]} Screen Time today (optional)</span><input class="in" type="number" inputmode="numeric" min="0" max="1439" data-in="db-scr" value="${t ? +t.v : ''}" placeholder="In minutes. DayPulse counted about ${dur(est)}"></label>
    <p class="hint" style="margin:-6px 0 14px">From Settings → Screen Time. Apple's number replaces DayPulse's guess for today, and after two nights DayPulse fits its guess to yours.</p>`;
}
let scrT = null;
INPUT['db-scr'] = el => {
  clearTimeout(scrT); scrT = setTimeout(() => {
    const d = debriefDay(), dev = thisDev(), v = parseInt(el.value, 10);
    for (const e of eventsOn(d, 'screen_total').filter(e => (+e.dev || 1) === dev)) removeEvent(e.id);
    if (v >= 0 && v < 1440) addEvent('screen_total', v, { dev, at: Math.min(Date.now(), dayStart(addDays(d, 1)) - 6e4) });
    commit();
  }, 700);
};
ACT['db-draft'] = el => {
  const d = debriefDay(), r = day(d), f = el.dataset.f, t = DR?.[f]?.[+el.dataset.i]; if (!t) return;
  const parts = String(r.debrief?.[f] || '').split(/;\s*/).map(s => s.trim()).filter(Boolean);
  const i = parts.indexOf(t); if (i >= 0) parts.splice(i, 1); else parts.push(t);
  r.debrief = { ...(r.debrief || {}), [f]: parts.join('; ').slice(0, 400) }; stampDay(d); haptic(); commit(); refreshSheet();
};
INPUT['db-page'] = el => { const d = debriefDay(); setPage(d, el.value); saveSoon(); };
INPUT.db = el => { const d = debriefDay(), r = day(d); r.debrief = { ...(r.debrief || {}), [el.dataset.f]: el.value.slice(0, 400) }; stampDay(d); saveSoon(); };
let st = null; const saveSoon = () => { clearTimeout(st); st = setTimeout(() => commit(), 600); };
ACT['db-first'] = el => { const d = debriefDay(), r = day(d), f = (DR?.firsts || FIRSTS)[+el.dataset.i]; if (!f) return; r.debrief = { ...(r.debrief || {}), first: f }; stampDay(d); haptic(); commit(); refreshSheet(); };
ACT['db-save'] = () => {
  const d = debriefDay(); day(d).debrief = { ...(day(d).debrief || {}), at: Date.now() }; stampDay(d); commit(); closeSheet(); haptic(2);
  const n = jStreak(d), msg = n >= 2 ? `Page written · 🔥 ${n} nights in a row` : 'Page written. Tomorrow starts with that move.';
  if (n && n % 7 === 0) setTimeout(confetti, 200);
  // At night the debrief leads straight into the shutdown.
  const H = new Date().getHours();
  if ((H >= 20 || H < 5) && shutdownMin() != null && !shutdownEv(tonight())) { toast(msg); setTimeout(openShutdown, 380); }
  else toast(msg);
};

/* ---------- 90-second Urge Shield: physiological sigh x10 ---------- */
// Two inhales through the nose (the second a short top-up), one long slow exhale. ~9 s a cycle.
let U = null, urgeMin = false, paintBreath = null;
// For the iPhone app's Lock Screen: the shield's 90 seconds, and which habit (never the private one).
export const shieldSnap = () => { if (!U) return null; const hb = habit(U.kind); return { start: U.start, stage: U.stage, ...(hb && !hb.vault ? { on: hb.id, n: showName(hb) } : {}) }; };
// The Urge Wave: 4 s in, 4 s hold, 6 s out, a haptic at each turn, over the 90 seconds an urge takes
// to rise (peak ~45 s) and fall away.
const PHASES = [['in', 'Breathe in', 4000], ['hold', 'Hold', 4000], ['out', 'Breathe out', 6000]];
const WAVE_W = 300, WAVE_H = 90;
const waveY = t => { const x = Math.max(0, Math.min(90, t)) / 90; return WAVE_H - 6 - (WAVE_H - 14) * Math.pow(Math.sin(Math.PI * x), 2) * (1 - 0.15 * x); };
const wavePath = () => { let d = ''; for (let t = 0; t <= 90; t += 2) d += `${t ? 'L' : 'M'}${(t / 90 * WAVE_W).toFixed(1)},${waveY(t).toFixed(1)}`; return d; };
const WAVE = wavePath();
// What set it off, in the closeout: your own triggers where they match, in this order.
const CLOSE_TRIG = [['duty', '🏥', 'Post-duty'], ['bored', '🥱', 'Bored'], ['stress', '😤', 'Stress'], ['night', '🌙', 'Late night']];
const shieldOnClose = () => {
  if (urgeMin && U && (U.stage === 'breathe' || U.stage === 'close')) { document.dispatchEvent(new Event('dp:live')); return; }
  stopTimer(); U = null; urgeMin = false; paintBreath = null; document.dispatchEvent(new Event('dp:live'));
};
export function openShield(kind = null) {
  stopTimer(); urgeMin = false;
  // Never blank: no habit given → the likeliest one (its risky hour, or your last slip). Change it on the tape.
  U = { kind: kind || urgeGuess()?.id || null, stage: 'breathe', left: 90, phase: 0, spin: null, start: Date.now() };
  openSheet(shieldView, { cls: 'focus urge', onClose: shieldOnClose });
  document.dispatchEvent(new Event('dp:live'));
  runBreath();
}
export function reopenShield() {
  if (!U) return; urgeMin = false;
  openSheet(shieldView, { cls: 'focus urge', onClose: shieldOnClose });
  if (U.stage === 'breathe' && paintBreath) requestAnimationFrame(paintBreath);
  document.dispatchEvent(new Event('dp:live'));
}
export function stopShield() {
  stopTimer(); U = null; urgeMin = false; paintBreath = null;
  document.dispatchEvent(new Event('dp:live'));
}
function runBreath() {
  let ph = 0, phaseEnd = Date.now() + PHASES[0][2];
  const paint = () => {
    if (!U) return;
    const orb = document.getElementById('orb'), lab = document.getElementById('orb-l'), sec = document.getElementById('orb-s');
    if (!orb) return;
    orb.className = `orb ph-${PHASES[ph][0]}`; lab.textContent = PHASES[ph][1];
    sec.textContent = Math.max(0, Math.ceil(U.left));
    // Where you are on the wave: the dot rides it, the part behind you fills.
    const t = 90 - U.left, dot = document.getElementById('wv-dot'), clip = document.getElementById('wv-clip');
    if (dot) { dot.setAttribute('cx', (t / 90 * WAVE_W).toFixed(1)); dot.setAttribute('cy', waveY(t).toFixed(1)); }
    if (clip) clip.setAttribute('width', (t / 90 * WAVE_W).toFixed(1));
    const cap = document.getElementById('wv-cap'); if (cap) cap.textContent = t < 35 ? 'Rising. Stay with the breath.' : t < 55 ? 'This is the peak. It only goes down from here.' : 'Falling away.';
  };
  paintBreath = paint;
  requestAnimationFrame(paint);
  timer = setInterval(() => {
    if (!U || U.stage !== 'breathe') return stopTimer();
    U.left = 90 - (Date.now() - U.start) / 1000;
    if (U.left <= 0) { stopTimer(); U.stage = 'close'; urgeMin = false; haptic(2); refreshSheet(); document.dispatchEvent(new Event('dp:live')); return; }
    if (Date.now() >= phaseEnd) { ph = (ph + 1) % PHASES.length; phaseEnd = Date.now() + PHASES[ph][2]; haptic(ph === 0 ? 2 : 1); }
    paint();
  }, 250);
}
// Nicotine gum, when it's on your swap list and the urge is for its habit (or not picked yet).
const gum = () => { const g = active('swaps').find(x => x.id === 'nrt'); return g && (!U?.kind || U.kind === (g.on || 'cigs')) ? g : null; };
const spinList = () => active('swaps').filter(x => x.id !== 'nrt');
const habitChips = sel => active('habits').map(hb => `<button class="chip${sel === hb.id ? ' on' : ''}" data-act="sh-kind" data-id="${hb.id}">${h(hb.icon)} ${h(showName(hb))}</button>`).join('');
function shieldView() {
  if (!U) return '';
  const swaps = spinList(), g = gum();
  if (U.stage === 'breathe') return `<div class="uw"><button class="fo-x sh-min" data-act="sh-min" aria-label="Keep Urge Wave running in pill">⌄</button><h3>Urge Wave</h3><p class="lead">Urges rise, peak and pass in about 90 seconds. Breathe with the orb and ride this one out.</p>
    <div class="timer"><div class="orb ph-in" id="orb"><div><b class="num" id="orb-s">90</b><small id="orb-l">Breathe in</small></div></div></div>
    <svg class="uw-wave" viewBox="0 0 ${WAVE_W} ${WAVE_H}" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="wv-c"><rect id="wv-clip" x="0" y="0" width="0" height="${WAVE_H}"/></clipPath></defs>
      <path d="${WAVE}" class="uw-l"/><path d="${WAVE}L${WAVE_W},${WAVE_H}L0,${WAVE_H}Z" class="uw-f" clip-path="url(#wv-c)"/><circle id="wv-dot" cx="0" cy="${waveY(0)}" r="5" class="uw-d"/></svg>
    <div class="uw-ax"><span>0:00</span><span>peak 0:45</span><span>1:30</span></div>
    <p class="hint uw-cap" id="wv-cap">Rising. Stay with the breath.</p>
    ${nsQuote('ns-urge')}
    <div class="btns" style="margin-top:12px"><button class="btn" data-act="sh-skip">Skip ahead</button><button class="btn" data-act="noise" data-v="brown">${audio.playing() ? 'Noise on' : 'Brown noise'}</button></div></div>`;
  // 0:00 · two taps: what set it off, then a 2-minute swap, and it's logged as a win.
  if (U.stage === 'close') {
    const T = active('triggers'), tc = CLOSE_TRIG.map(([id, i, l]) => [T.find(x => x.id === id)?.id || id, i, l]);
    return `<div class="uw"><h3>It passed.</h3><p class="lead">You rode the whole wave. What set it off?</p>
    <div class="uw-chips">${tc.map(([id, i, l]) => `<button class="chip big${U.trig === id ? ' on' : ''}" data-act="sh-trig" data-id="${h(id)}">${i} ${h(l)}</button>`).join('')}</div>
    <p class="hint" style="margin:18px 0 6px">Which urge was it?</p><div class="chips" style="padding:0 0 10px">${habitChips(U.kind)}</div>
    <button class="link small" data-act="sh-tape">Play the tape forward instead</button></div>`;
  }
  if (U.stage === 'swap2') {
    const hb = habit(U.kind), price = hb && !hb.vault ? typicalCost(hb) : 0;
    return `<div class="uw"><h3>Two minutes, then you're done</h3><p class="lead">Swap the urge for something your future self wants.</p>
    <div class="card glow uw-swap"><b>💧 A full glass of water</b><b>📇 5 Anki cards</b></div>
    <button class="btn primary block" data-act="sh-won">Done · I beat it${price ? ` · ${rupee(price)} kept` : ''}</button>
    <button class="link small" style="margin-top:8px" data-act="sh-roulette">Another replacement</button>
    <button class="link small" data-act="sh-slip">I slipped. Log it, no drama.</button></div>`;
  }
  if (U.stage === 'tape') return `<h3>Play the tape forward</h3><p class="lead">It's 20 minutes from now. Run both films.</p>
    ${nsQuote('ns-urge-tape')}
    <div class="card"><b>If you give in:</b><p class="hint">The relief lasts minutes. Then the flat, heavy feeling, the smell or the shame, the evening a little more lost. Tomorrow's you inherits it.</p></div>
    <div class="card glow"><b>If you ride it out:</b><p class="hint">The wave is already falling. You get to log a win, keep the streak, and go to bed as the person you're building.</p></div>
    ${U.kind ? shieldReasons(U.kind) : ''}
    <div class="sec" style="margin-top:6px">Which urge is it?</div><div class="chips" style="padding:0 0 14px">${habitChips(U.kind)}</div>
    <button class="btn primary block" data-act="sh-roulette">Give me a replacement</button>`;
  const top = U.kind ? triggerCounts([U.kind], 30).list[0] : null;
  return `<h3>Replacement</h3>${top?.t?.plan ? `<div class="card glow"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">YOUR PLAN · ${h(top.t.name.toUpperCase())} (${top.n} of your logs)</div><div style="font-weight:600;margin-top:4px">${h(top.t.plan)}</div></div>` : ''}<p class="lead">Or do this instead, right now. Tap to spin again.</p>
    <button class="card glow tap" style="width:100%;text-align:left;font:650 18px/1.4 var(--round);padding:20px" data-act="sh-roulette">🎲 ${h(swaps.length ? (swaps[U.spin ?? 0] || swaps[0]).name : 'Add swaps in Customize')}</button>
    ${g ? `<button class="card tap" style="width:100%;text-align:left;padding:16px 18px" data-act="sh-nrt"><b>🟩 Gum instead: counts as a win</b><div class="small muted" style="margin-top:4px;line-height:1.45">${h(g.sub || g.name)}</div></button>` : ''}
    <div class="vstack"><button class="btn primary block" data-act="sh-won">${habit(U.kind) ? `I beat the ${h(showName(habit(U.kind)))} urge` : 'I beat it'} (+10 XP)</button>
    <button class="btn block" data-act="sh-slip">I slipped. Log it, no drama.</button>
    <button class="link" style="margin-top:6px" data-act="edit-swaps">Edit replacements</button></div>`;
}
ACT['sh-min'] = () => { if (!U) return; urgeMin = true; closeSheet(); };
ACT['sh-skip'] = () => { if (!U) return; stopTimer(); U.stage = 'close'; refreshSheet(); document.dispatchEvent(new Event('dp:live')); };
ACT['sh-trig'] = el => { if (!U) return; U.trig = el.dataset.id; U.stage = 'swap2'; haptic(); refreshSheet(); };
ACT['sh-tape'] = () => { if (!U) return; U.stage = 'tape'; refreshSheet(); };
ACT['sh-kind'] = el => { U.kind = el.dataset.id; haptic(); refreshSheet(); };
ACT['sh-roulette'] = () => { const n = spinList().length || 1; let x; do { x = Math.floor(Math.random() * n); } while (n > 1 && x === U.spin); U.spin = x; U.stage = 'swap'; haptic(); refreshSheet(); };
ACT['sh-won'] = () => {
  const hb = habit(U.kind) || urgeGuess(), tr = U.trig, wave = U.stage === 'swap2';
  const e = addEvent('urge_resisted', 1, { ...(hb ? { on: hb.id } : {}), ...(tr ? { tr } : {}), ...(wave ? { sw: 'wave' } : {}) });
  if (!tr) tagGuess(e);
  const price = hb && !hb.vault ? typicalCost(hb) : 0;
  commit(); closeSheet();
  // The closeout is the win: the big haptic and confetti. Its trigger is already tagged, so no second question.
  if (wave) { haptic(3); setTimeout(confetti, 150); toast(`Wave ridden${price ? ` · ${rupee(price)} kept` : ''}. That one counts.`); return; }
  haptic(2); toast(`Urge beaten${hb && !hb.vault ? `: ${showName(hb)}` : ''}. That one counts.`);
  setTimeout(() => askTrigger(e, 'Beaten. What set the urge off?'), 400);
};
ACT['sh-nrt'] = () => {
  const g = active('swaps').find(x => x.id === 'nrt'), on = g?.on || 'cigs', hb = habit(on), price = hb ? typicalCost(hb) : 0;
  const e = addEvent('urge_resisted', 1, { on, sw: 'nrt' }); tagGuess(e); commit(); closeSheet(); haptic(2);
  toast(`Gum instead. That's a win${price ? `, and ${rupee(price)} not spent` : ''}.`);
  setTimeout(() => askTrigger(e, 'Beaten. What set the urge off?'), 400);
};
ACT['sh-slip'] = () => {
  const hb = habit(U.kind) || active('habits')[0]; if (!hb) return closeSheet();
  const e = addEvent(hb.id, hb.unit === 'min' ? +hb.step || 15 : 1); if (hb.unit !== 'min') tagGuess(e); commit(); closeSheet();
  toast(`${showName(hb)} logged. The next hour is a fresh hour.`);
  if (hb.unit !== 'min') setTimeout(() => askTrigger(e, 'Logged. What set it off?'), 400);
};
ACT['edit-swaps'] = () => import('./editor.js').then(m => m.openEditor('swaps'));
ACT.noise = el => { const k = el.dataset.v; if (audio.playing() === k) audio.stop(); else audio.play(k, S.settings.noiseVol); haptic(); app.render(); refreshSheet(); };

/* ---------- Hard Moment SOS ---------- */
export function openSOS() { openSheet(sosView); }
function sosView() {
  const note = P.sosDraft || '';
  return `<h3>Hard moment</h3><p class="lead">You opened this instead of the thing. That already counts. Pick one.</p>
    <button class="sosbtn" data-act="sos-shield"><span class="em">🫁</span><span><b>90-second Urge Shield</b><small>Physiological sigh, then a replacement</small></span></button>
    <button class="sosbtn" style="background:linear-gradient(135deg,rgba(56,189,248,.16),rgba(76,201,192,.10));border-color:rgba(56,189,248,.35)" data-act="noise" data-v="rain"><span class="em">🌧️</span><span><b>${audio.playing() === 'rain' ? 'Rain is on' : 'Put the rain on'}</b><small>Offline, plays while you breathe</small></span></button>
    <div class="card"><h2>Write the message you want to send</h2>
      <p class="hint" style="margin:0 0 10px">It stays here, on this phone, never sent and never synced. <b>The 24-hour rule:</b> nothing gets sent tonight. ${P.sosAt ? `On ${new Date(P.sosAt + 864e5).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} DayPulse asks you once more.` : 'Tomorrow, DayPulse asks you once more.'}</p>
      <textarea class="in" rows="4" data-in="sos-draft" data-nodrag placeholder="Say it all here.">${h(note)}</textarea>
      ${note ? `<div class="hstack" style="margin-top:8px"><button class="link small" data-act="sos-clear">Let it go now</button><span class="grow"></span>${P.held ? `<span class="small muted">${P.held} held a full day so far</span>` : ''}</div>` : P.held ? `<p class="small muted" style="margin:8px 0 0">${P.held} ${P.held === 1 ? 'message' : 'messages'} held a full day so far. Every one is a win.</p>` : ''}</div>
    <div class="card"><h2>Right now</h2><ol class="steps"><li><b>Change rooms.</b> Corridor, terrace, mess. Anywhere but the bed.</li><li><b>Cold water</b> on face and wrists.</li><li><b>Text the gang</b> "chai?" and go. You don't have to talk about it.</li><li>If it's more than a bad evening, <b>call someone you trust</b> tonight. Tele-MANAS: <b>14416</b>, free, 24×7.</li></ol></div>`;
}
ACT['sos-shield'] = () => openShield();
INPUT['sos-draft'] = el => { const v = el.value.slice(0, 4000); if (v.trim() && !P.sosDraft?.trim()) P.sosAt = Date.now(); P.sosDraft = v; if (!v.trim()) delete P.sosAt; savePriv(); };
ACT['sos-clear'] = () => { const held = P.sosAt && Date.now() - P.sosAt >= 24 * 36e5; delete P.sosDraft; delete P.sosAt; if (held) P.held = (P.held || 0) + 1; savePriv(); haptic(); refreshSheet(); app.render(); toast(held ? 'Let go, after a full day. That counts.' : 'Let go.'); };

/* ---------- Shutdown: the phone goes on the charger ---------- */
export function openShutdown() { openSheet(shutdownView); }
function shutdownView() {
  const T = shutdownMin(), ss = shutdownStats(7), done = shutdownEv(tonight());
  const pin = peekDay(debriefDay())?.debrief;
  if (done) return `<h3>Shut down at ${clock(done.at)}</h3><p class="lead">That's tonight done. The phone stays on the charger until morning.</p>
    <div class="btns"><button class="btn" data-act="noise" data-v="brown">${audio.playing() ? 'Noise on' : 'Brown noise'}</button><button class="btn primary" data-act="sheet-close">Good night</button></div>`;
  return `<h3>Shutdown${T != null ? ` · ${hm(T)}` : ''}</h3><p class="lead">Two minutes, then the phone is off-limits until morning.${ss.nights ? ` ${ss.ok} of your last ${ss.nights} nights on time.` : ''}</p>
    <ol class="steps"><li><b>Alarm set</b> for the morning.</li><li><b>Phone on the charger, across the room.</b> Not on the bed, not within reach.</li><li><b>Lights down.</b> Brown noise if it helps you drop off.</li></ol>
    ${pin?.first ? `<div class="card glow"><div class="tiny faint" style="font-weight:700;letter-spacing:.06em">TOMORROW'S FIRST MOVE</div><div style="font-weight:600;margin-top:4px">${h(pin.first)}</div></div>` : ''}
    ${(L => `<button class="btn block rl-sd" data-act="sd-rule" style="margin-bottom:8px">📌 ${L.length ? `Tomorrow: ${h(L.map(r => r.text).join(' · '))}` : 'Decided something for tomorrow? Write it down'}</button>`)(rulesOn(tomorrowOf()).filter(r => !r.virt))}
    ${(w => w && !isDone(today(), `r:${w.id}`) ? `<button class="btn block" data-act="wd-play" style="margin-bottom:8px">🌙 Wind-down first · ${(w.steps || []).length} steps, logs the shutdown at the end</button>` : '')(windDown())}
    <div class="vstack"><button class="btn primary block" data-act="sd-go">Shut down now</button>
    <button class="btn block" data-act="sd-go" data-noise="1">Shut down + brown noise</button>
    ${pin?.at ? '' : '<button class="btn block" data-act="sd-debrief">Night Debrief first (60 s)</button>'}</div>
    <p class="hint">The DP Shutdown widget does the same from the Home Screen and also turns on Sleep Focus.</p>`;
}
ACT['sd-go'] = el => {
  const msg = applyQuick({ kind: 'shutdown' }); if (el.dataset.noise) audio.play('brown', +S.settings.noiseVol || 0.5);
  commit(); haptic(2); closeSheet(); toast(msg ? `${msg} Good night.` : 'Good night.');
};
ACT['sd-rule'] = () => { const L = rulesOn(tomorrowOf()).filter(r => !r.virt); openRule(L.length === 1 ? L[0].id : null, { back: 'Shutdown' }); };
ACT['sd-debrief'] = () => { closeSheet(); setTimeout(openDebrief, 380); };

/* ---------- PIN ---------- */
async function hashPin(pin) {
  const data = new TextEncoder().encode(`daypulse:${pin}`);
  if (crypto?.subtle) { const b = await crypto.subtle.digest('SHA-256', data); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let x = 5381; for (const c of data) x = (x * 33) ^ c; return `djb-${(x >>> 0).toString(16)}`;
}
let PIN = null;
// mode: unlock | set | remove
export function openPin(mode = 'unlock', then = null) {
  PIN = { mode, entry: '', first: null, then, msg: mode === 'set' ? 'Choose a 4-digit PIN' : mode === 'remove' ? 'Enter your PIN to remove it' : 'Enter PIN to open the vault' };
  openSheet(pinView, { onClose: () => { PIN = null; } });
}
const pad = () => `<div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-act="pin-key" data-v="${k}">${k}</button>`).join('')}</div>`;
function pinView() {
  if (!PIN) return '';
  return `<div style="text-align:center"><h3>${ICON.lock} Vault</h3><p class="lead" id="pin-msg">${h(PIN.msg)}</p>
    <div class="pindots" id="pin-dots">${[0, 1, 2, 3].map(i => `<i class="${i < PIN.entry.length ? 'on' : ''}"></i>`).join('')}</div>${pad()}</div>`;
}
ACT['pin-key'] = async el => {
  if (!PIN) return;
  const k = el.dataset.v; haptic();
  if (k === '⌫') PIN.entry = PIN.entry.slice(0, -1); else if (PIN.entry.length < 4) PIN.entry += k;
  refreshSheet();
  if (PIN.entry.length < 4) return;
  const entry = PIN.entry, hash = await hashPin(entry);
  if (PIN.mode === 'set') {
    if (!PIN.first) { PIN.first = entry; PIN.entry = ''; PIN.msg = 'Type it once more'; refreshSheet(); return; }
    if (PIN.first !== entry) { PIN.first = null; PIN.entry = ''; PIN.msg = 'Didn\'t match. Choose a PIN'; shake(); return; }
    S.settings.pinHash = hash; touch('settings'); vault.open = true; commit(); const t = PIN.then; closeSheet(); toast('PIN set. The vault locks whenever DayPulse is put away.'); t?.(); return;
  }
  if (hash !== S.settings.pinHash) { PIN.entry = ''; PIN.msg = 'Wrong PIN'; shake(); return; }
  if (PIN.mode === 'remove') { S.settings.pinHash = null; S.settings.lockApp = false; touch('settings'); commit(); closeSheet(); toast('PIN removed'); return; }
  vault.open = true; const t = PIN.then; closeSheet(); app.render(); t?.();
};
function shake() { refreshSheet(); const d = document.getElementById('pin-dots'); d?.classList.add('shake'); haptic(2); setTimeout(() => d?.classList.remove('shake'), 450); }
// Open the vault (PIN if set, otherwise a deliberate reveal), then run `then`.
export function unlockVault(then) { if (vault.open) return then?.(); if (S.settings.pinHash) openPin('unlock', then); else { vault.open = true; app.render(); then?.(); } }

/* ---------- whole-app lock ---------- */
let lockEl = null;
export function lockApp() {
  if (lockEl || !S.settings.pinHash) return;
  lockEl = document.createElement('div'); lockEl.className = 'lockscreen';
  let entry = '';
  const draw = (msg = 'Enter PIN') => morph(lockEl, `<div><h3>DayPulse</h3><p class="muted">${msg}</p><div class="pindots">${[0, 1, 2, 3].map(i => `<i class="${i < entry.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-lk="${k}">${k}</button>`).join('')}</div></div>`);
  lockEl.addEventListener('click', async e => {
    const b = e.target.closest('[data-lk]'); if (!b) return; haptic();
    const k = b.dataset.lk; if (k === '⌫') entry = entry.slice(0, -1); else if (entry.length < 4) entry += k;
    draw();
    if (entry.length === 4) { if (await hashPin(entry) === S.settings.pinHash) { lockEl.remove(); lockEl = null; } else { entry = ''; draw('Wrong PIN'); haptic(2); } }
  });
  draw(); document.body.append(lockEl);
}
export const lastClock = clock;
