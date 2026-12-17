// Offline sound: brown noise, rain and Gotham night (a warm drone with rain far off), generated with the Web Audio API (no files, no network).
import { S } from './core.js';
let ctx = null, out = null, nodes = [], kind = null;
const SR = () => ctx.sampleRate;
function buffer(fill, secs = 8) {
  const b = ctx.createBuffer(2, SR() * secs, SR());
  for (let ch = 0; ch < 2; ch++) fill(b.getChannelData(ch));
  return b;
}
function brown(data) { // integrated white noise, normalised; loops seamlessly enough at 8 s
  let last = 0;
  for (let i = 0; i < data.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; }
  const fade = 2000; for (let i = 0; i < fade; i++) { const k = i / fade; data[i] *= k; data[data.length - 1 - i] *= k; }
}
function white(data) { for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; }
function drops(data) { // sparse, quickly-decaying clicks: rain on a window
  data.fill(0);
  const n = Math.floor(data.length / SR() * 70);
  for (let k = 0; k < n; k++) {
    const at = Math.floor(Math.random() * (data.length - 2000)), amp = 0.15 + Math.random() * 0.5, len = 200 + Math.random() * 900;
    for (let i = 0; i < len; i++) data[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (len / 5));
  }
}
const loop = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
// In DoctorMe the iPhone makes the noise itself, so it keeps playing with the screen locked (and fades
// out after the sleep timer, if one is set). In a browser it's made here.
const NAT = () => window.webkit?.messageHandlers?.dm;
const nat = (k, vol, mins = 0) => { try { NAT().postMessage({ t: 'noise', d: { k, vol, mins } }); } catch { /* gone */ } };
window.__dmNoise = k => { kind = k || null; document.dispatchEvent(new Event('dp:render')); };
export function play(type, vol = 0.5, mins = null) {
  if (NAT()) { const f = mins ?? (+S.settings?.noiseFade || 0); nat(type, Math.max(0, Math.min(1, vol)), f); kind = type; return; }
  stop();
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  if (type === 'brown') {
    const s = loop(buffer(brown)); s.connect(out); s.start(); nodes = [s];
  } else if (type === 'gotham') {
    // A very low-passed rumble, a soft 55 Hz drone that swells slowly, and rain far off.
    const rum = loop(buffer(brown)), lp = ctx.createBiquadFilter(), g1 = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 180; g1.gain.value = 1.4; rum.connect(lp).connect(g1).connect(out);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), dg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o1.frequency.value = 55; o2.frequency.value = 110; dg.gain.value = 0.035; lfo.frequency.value = 0.07; lg.gain.value = 0.01;
    lfo.connect(lg).connect(dg.gain); o1.connect(dg); o2.connect(dg); dg.connect(out);
    const bed = loop(buffer(white)), hp = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(), g2 = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 900; lp2.type = 'lowpass'; lp2.frequency.value = 3800; g2.gain.value = 0.07;
    bed.connect(hp).connect(lp2).connect(g2).connect(out);
    const dr = loop(buffer(drops, 6)), g3 = ctx.createGain(); g3.gain.value = 0.12; dr.connect(g3).connect(out);
    for (const n of [rum, o1, o2, lfo, bed, dr]) n.start(); nodes = [rum, o1, o2, lfo, bed, dr];
  } else {
    const bed = loop(buffer(white)), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 500; lp.type = 'lowpass'; lp.frequency.value = 6500; g.gain.value = 0.28;
    bed.connect(hp).connect(lp).connect(g).connect(out);
    const dr = loop(buffer(drops, 6)), bp = ctx.createBiquadFilter(), g2 = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.7; g2.gain.value = 0.6;
    dr.connect(bp).connect(g2).connect(out);
    const low = loop(buffer(brown)), g3 = ctx.createGain(); g3.gain.value = 0.35; low.connect(g3).connect(out);
    bed.start(); dr.start(); low.start(); nodes = [bed, dr, low];
  }
  out.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), ctx.currentTime, 0.4);
  kind = type;
}
export function stop() {
  // In DoctorMe always tell the iPhone: it may be playing even if this page lost track (reloaded).
  if (NAT()) { nat('off', 0); kind = null; return; }
  if (!ctx || !out) { kind = null; return; }
  const o = out, ns = nodes;
  o.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  setTimeout(() => { for (const n of ns) { try { n.stop(); } catch { /* already */ } } o.disconnect(); }, 600);
  out = null; nodes = []; kind = null;
}
export const setVol = v => { if (NAT() && kind) { nat(kind, Math.max(0, Math.min(1, v)), -1); return; } if (out && ctx) out.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), ctx.currentTime, 0.1); };
export const playing = () => kind;
// Two soft beeps (rest is up, a step's time is up). Its own path to the speaker: never stops the noise.
let dctx = null;
// Safari only lets sound start from a tap: the chime's audio is woken on taps, so a ding from a
// timer later (rest's up, a routine step's time) is heard.
const wake = () => { try { dctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (dctx.state !== 'running') dctx.resume?.(); } catch { /* no audio */ } };
for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true });
export function ding() {
  try {
    dctx ||= new (window.AudioContext || window.webkitAudioContext)(); dctx.resume?.();
    const t = dctx.currentTime;
    for (const [k, f] of [[0, 880], [0.22, 1175]]) {
      const o = dctx.createOscillator(), g = dctx.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + k); g.gain.exponentialRampToValueAtTime(0.35, t + k + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + k + 0.25);
      o.connect(g).connect(dctx.destination); o.start(t + k); o.stop(t + k + 0.3);
    }
  } catch { /* no audio: the buzz still comes */ }
}
// The wake sound for "I'm up": a bright rising chord, a few seconds, no files.
export function rise() {
  try {
    dctx ||= new (window.AudioContext || window.webkitAudioContext)(); dctx.resume?.();
    const t = dctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      const o = dctx.createOscillator(), g = dctx.createGain(), k = i * 0.28; o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + k); g.gain.exponentialRampToValueAtTime(0.28, t + k + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + k + 2.4);
      o.connect(g).connect(dctx.destination); o.start(t + k); o.stop(t + k + 2.5);
    });
  } catch { /* no audio */ }
}
