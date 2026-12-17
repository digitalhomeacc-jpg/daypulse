// UI sounds: a tick, a done chime, the full-day chord and a timer-finish bell. Settings → UI sounds
// (on unless turned off). In the iPhone app they're made natively on the ambient path, mixed in, so
// Apple Music or Spotify never stop; in a browser the same sounds are made here with Web Audio.
import { S } from './core.js';

// [start s, frequency Hz, amplitude, decay per second]: the same partials as the iPhone's.
const PARTS = {
  tick: { len: 0.012, click: 1, p: [[0, 3200, 0.22, 420], [0, 1600, 0.12, 380]] },
  done: { len: 0.42, p: [[0, 659.3, 0.2, 9], [0, 1318.5, 0.05, 14], [0.09, 880, 0.22, 7], [0.09, 1760, 0.05, 12]] },
  bat100: { len: 1.5, p: [[0, 196, 0.16, 2.6], [0, 392, 0.05, 3.5], [0.06, 246.9, 0.14, 2.6], [0.06, 493.9, 0.04, 3.5], [0.12, 293.7, 0.14, 2.4], [0.12, 587.3, 0.04, 3.2]] },
  gong: { len: 2.2, p: [[0, 220, 0.18, 1.8], [0, 607.2, 0.07, 3.2], [0, 1188, 0.03, 5], [0, 440, 0.05, 2.6]] },
};
let ctx = null; const bufs = {}; let last = { k: '', at: 0 };
const on = () => S.settings?.sfx !== false;
function render(k) {
  const P = PARTS[k], sr = ctx.sampleRate, n = Math.max(1, Math.floor(sr * P.len)), b = ctx.createBuffer(1, n, sr), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let v = 0;
    for (const [a, f, amp, dec] of P.p) if (t >= a) { const u = t - a; v += amp * Math.min(1, u / 0.004) * Math.exp(-dec * u) * Math.sin(2 * Math.PI * f * u); }
    if (P.click) v += (Math.random() * 2 - 1) * 0.08 * Math.exp(-600 * t);
    x[i] = Math.max(-1, Math.min(1, v * Math.min(1, (P.len - t) / 0.01)));
  }
  return b;
}
export function playSfx(k) {
  if (!PARTS[k] || !on()) return;
  // The same sound twice within 60 ms (one tap reaching two hooks) plays once.
  const now = Date.now(); if (last.k === k && now - last.at < 60) return; last = { k, at: now };
  const dm = window.webkit?.messageHandlers?.dm;
  if (dm) { try { dm.postMessage({ t: 'sfx', d: { k } }); } catch { /* app gone */ } return; }
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume?.();
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[k] ||= render(k); g.gain.value = 0.8;
    s.connect(g).connect(ctx.destination); s.start();
  } catch { /* no audio here */ }
}
