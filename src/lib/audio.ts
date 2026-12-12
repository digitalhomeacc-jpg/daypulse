import type { AmbientMode } from '../types';

let audioCtx: AudioContext | null = null;
let ambientStopper: (() => void) | null = null;
let ambientGain: GainNode | null = null;
let currentMode: AmbientMode = 'off';
let currentVol = 0.16;

function ensureAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playSoftChime(): void {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.15);
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function stopAmbientAudio(): void {
  if (ambientStopper) {
    try {
      ambientStopper();
    } catch {
      // ignore
    }
    ambientStopper = null;
  }
  if (ambientGain) {
    try {
      ambientGain.disconnect();
    } catch {
      // ignore
    }
    ambientGain = null;
  }
  currentMode = 'off';
}

export function setAmbientVolume(vol: number): void {
  currentVol = Math.max(0.02, Math.min(0.45, vol));
  if (ambientGain && audioCtx) {
    try {
      ambientGain.gain.setValueAtTime(currentVol, audioCtx.currentTime);
    } catch {
      // ignore
    }
  }
}

export function startAmbientMode(mode: AmbientMode, vol?: number): boolean {
  stopAmbientAudio();
  if (typeof vol === 'number') currentVol = Math.max(0.02, Math.min(0.45, vol));
  currentMode = mode;
  if (mode === 'off') return true;

  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return false;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(currentVol, ctx.currentTime);
    masterGain.connect(ctx.destination);
    ambientGain = masterGain;

    if (mode === 'brown' || mode === 'rain') {
      const bufSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        if (mode === 'brown') {
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 3.2;
        } else {
          data[i] = lastOut * 0.85 + white * 0.15;
          lastOut = data[i];
          data[i] *= 1.6;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = mode === 'brown' ? 'lowpass' : 'bandpass';
      filter.frequency.setValueAtTime(mode === 'brown' ? 320 : 950, ctx.currentTime);
      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      ambientStopper = () => {
        src.stop();
        src.disconnect();
      };
      return true;
    }

    if (mode === 'drone') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(110, ctx.currentTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(164.81, ctx.currentTime);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, ctx.currentTime);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.35, ctx.currentTime);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(subGain);
      subGain.connect(masterGain);
      osc1.start();
      osc2.start();
      ambientStopper = () => {
        osc1.stop();
        osc2.stop();
        osc1.disconnect();
        osc2.disconnect();
      };
      return true;
    }
  } catch {
    currentMode = 'off';
    return false;
  }
  return false;
}

export function getAmbientMode(): AmbientMode {
  return currentMode;
}
