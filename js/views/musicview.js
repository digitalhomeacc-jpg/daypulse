// Settings → Music & sound: the study playlist (from the Music app, or a Spotify link) that plays with
// the Study timer, and the noise that comes on at lights out and fades out while you fall asleep.
import { S, h, touch } from '../core.js';
import { haptic, openSheet, refreshSheet, toast } from '../ui.js';
import { ACT, CHANGE, INPUT, commit } from '../act.js';
import { listPlaylists, playStudy, pauseStudy, musicSet } from '../music.js';
import * as audio from '../audio.js';

let lists = null, why = '', loading = false;
const M = () => (S.settings.music ||= {});
const FADES = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [0, 'All night']];
export function musicView() {
  const m = musicSet(), nz = S.settings.sleepNoise || '', fade = +S.settings.noiseFade || 0;
  const pick = lists ? `<div class="chips flat" style="margin-top:8px">${lists.length ? lists.map(p => `<button class="chip${m.pl === p.id ? ' on' : ''}" data-act="mu-pick" data-id="${h(p.id)}" data-n="${h(p.n)}">${h(p.n)} <span class="faint">${p.c}</span></button>`).join('') : '<span class="faint small">No playlists in the Music app yet.</span>'}</div>` : '';
  return `<div class="shead"><button class="navbtn" data-act="s-main">‹ Settings</button><h3>Music & sound</h3><span></span></div>
    <div class="lbl">Study playlist</div>
    <div class="card">
      <div class="hstack"><span class="grow">${m.pl ? `🎵 <b>${h(m.pn || 'Playlist')}</b> <span class="faint small">Music app</span>` : m.sp ? '🎵 <b>Spotify playlist</b>' : '<span class="faint">None yet</span>'}</span>
        <button class="btn sm" data-act="mu-list"${loading ? ' disabled' : ''}>${loading ? '…' : lists ? 'Refresh' : 'Choose from Music'}</button></div>
      ${why ? `<p class="hint">${h(why)}</p>` : ''}${pick}
      <input class="in" data-in="mu-sp" value="${h(m.sp || '')}" placeholder="…or paste a Spotify playlist link" autocomplete="off" style="margin-top:10px">
      <label class="toggle"><input type="checkbox" data-ch="mu-set" data-k="on" ${m.on ? 'checked' : ''}><span>Play it when Study starts, pause when it stops</span></label>
      <label class="toggle"><input type="checkbox" data-ch="mu-set" data-k="sh" ${m.sh ? 'checked' : ''}><span>Shuffle</span></label>
      ${m.pl || m.sp ? '<div class="btns"><button class="btn sm" data-act="mu-test">▶ Play now</button><button class="btn sm" data-act="mu-stop">Pause</button></div>' : ''}
      <p class="hint">${m.sp && !m.pl ? 'Spotify opens with the playlist when Study starts (it can\'t be paused from here).' : 'Works from widgets, Siri and the Watch too.'}</p></div>
    <div class="lbl">Lights out</div>
    <div class="card">
      <div class="chips flat">${[['', 'Off'], ['brown', '🟤 Brown noise'], ['rain', '🌧️ Rain'], ['gotham', '🌃 Gotham night']].map(([k, l]) => `<button class="chip${nz === k ? ' on' : ''}" data-act="mu-nz" data-k="${k}">${l}</button>`).join('')}</div>
      ${nz ? `<p class="small" style="margin:10px 0 4px">Fade out after</p><div class="chips flat">${FADES.map(([v, l]) => `<button class="chip${fade === v ? ' on' : ''}" data-act="mu-fade" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
      <p class="hint">Comes on when Sleep starts (Shutdown, the Sleep tile, Siri "Going to bed"), keeps playing with the phone locked, and stops at "I'm up". Pause it from the Lock Screen.</p></div>`;
}
ACT['mu-list'] = async () => {
  loading = true; why = ''; refreshSheet();
  const r = await listPlaylists(); loading = false;
  if (r.ok) lists = r.pl || []; else why = r.why || 'Not allowed';
  refreshSheet();
};
ACT['mu-pick'] = el => { const m = M(); m.pl = el.dataset.id; m.pn = el.dataset.n; if (m.on == null) m.on = true; touch('settings'); haptic(); commit(); };
ACT['mu-test'] = () => { playStudy(); haptic(); };
ACT['mu-stop'] = () => { pauseStudy(); haptic(); };
ACT['mu-nz'] = el => { S.settings.sleepNoise = el.dataset.k; if (S.settings.noiseFade == null) S.settings.noiseFade = 60; touch('settings'); haptic(); commit(); if (!el.dataset.k && audio.playing()) audio.stop(); };
ACT['mu-fade'] = el => { S.settings.noiseFade = +el.dataset.v; touch('settings'); haptic(); commit(); };
CHANGE['mu-set'] = el => { M()[el.dataset.k] = el.checked; touch('settings'); haptic(); commit(); };
INPUT['mu-sp'] = el => {
  const v = el.value.trim(), ok = !v || /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/[A-Za-z0-9]+/i.test(v); // a shared link can carry /intl-xx/
  if (!ok) return;
  const m = M(); m.sp = v; if (v) { delete m.pl; delete m.pn; if (m.on == null) m.on = true; }
  touch('settings'); clearTimeout(INPUT._ms); INPUT._ms = setTimeout(() => { commit(); if (v) toast('Spotify playlist saved'); }, 600);
};
