// Sound that follows the day (in DoctorMe): your study playlist plays when the Study timer starts and
// pauses when it stops; at lights out (the Sleep timer starting) brown noise or rain comes on and fades
// out after the time you set. Works whichever way the timer moved: the app, a widget, Siri, the Watch.
import { S, running } from './core.js';
import * as audio from './audio.js';
import { toast } from './ui.js';

const H = () => window.webkit?.messageHandlers?.dm;
const post = (t, d) => { try { H()?.postMessage({ t, d }); } catch { /* gone */ } };
export const musicSet = () => S.settings.music || {};
let last, waiting = null;

export function playStudy() {
  const M = musicSet();
  if (M.pl) post('music', { op: 'play', id: M.pl, sh: !!M.sh });
  else if (M.sp) location.href = M.sp.replace(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/([A-Za-z0-9]+).*$/i, 'spotify:$1:$2');
}
export const pauseStudy = () => { if (musicSet().pl) post('music', { op: 'pause' }); };
// One question at a time: a second tap while it's asking waits for the same answer.
let asking = null;
export function listPlaylists() {
  return asking ||= new Promise(res => { const done = r => { waiting = null; asking = null; res(r); }; waiting = done; post('music', { op: 'list' }); setTimeout(() => { if (waiting === done) done({ ok: false, why: 'No answer from the app' }); }, 15000); });
}
window.__dmMusic = r => {
  if (r?.op === 'list' && waiting) { const f = waiting; waiting = null; f(r); return; }
  // The playlist didn't start: say so rather than stay silent.
  if (r?.op === 'play' && (!r.ok || r.played === false)) toast(r.why || 'Your study playlist didn\'t start. Pick it again in Sound.', null, 5000);
};

// What runs now vs the last look: Study on/off, Sleep on/off.
export function follow() {
  const c = running()?.c || null;
  if (last === undefined) { last = c; return; } // opening the app isn't a change
  if (c === last) return;
  const was = last; last = c;
  const M = musicSet();
  if (M.on && c === 'study') playStudy();
  if (M.on && was === 'study' && c !== 'study') pauseStudy();
  const nz = S.settings.sleepNoise;
  if (nz && c === 'sleep') audio.play(nz, +S.settings.noiseVol || 0.5, +S.settings.noiseFade || 0);
  if (nz && was === 'sleep' && c !== 'sleep' && (audio.playing() || H())) audio.stop();
}
