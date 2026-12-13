// Today: win The Floor (a Low-Battery day is 100% when the basics are done), or go Full-Build.
import { S, h, today, addDays, fmtDay, day, peekDay, stampDay, active, chk, floorDone, floorWhy, floorPct, floorOn, builtOn, dur, DOW, repsPct, dayPct, dayXp, tier, modeOf, water, meals, sumOn, addEvent, removeEvent, touch, parseD } from '../core.js';
import { ring, bar, seg, CHECK, ICON, haptic, toast } from '../ui.js';
import { ACT, app, commit } from '../act.js';
import * as sync from '../sync.js';
import { openReset, openDebrief, openShield } from './flows.js';
import { openSettings } from './settings.js';
import { openEditor } from './editor.js';
import { nowCard } from './now.js';
import { setupCard } from './setup.js';
import { studyWeek, studyMovers } from '../coach.js';

const MOODS = [[1, '😩'], [2, '😔'], [3, '😐'], [4, '🙂'], [5, '🔥']];
const COACH = {
  1: ['Drained', 'You don\'t need to fix everything. Tap the 5-Min Get-Up Reset and go one minute at a time.'],
  2: ['Heavy', 'Stay on Low-Battery. Brush, shower, 5-minute tidy, eat once. That is a 100% day.'],
  3: ['Restless', 'Phone down for 5 minutes. Cold water, clear the desk, or pick up the guitar.'],
  4: ['Steady', 'Lock The Floor, eat right, and stack one personality rep.'],
  5: ['Locked in', 'Switch to Full-Build and hit the heavy stuff: barbell, deep study, getting out in the world.'],
};
export const syncDot = () => { const st = sync.status.state; return st === 'error' ? '<i class="dot err"></i>' : st === 'syncing' ? '<i class="dot"></i>' : ''; };
export const topBar = (title, sub, extra = '') => `<header class="top"><h1>${title}<span class="sub">${sub}</span></h1>${extra}
  <button class="iconbtn${S.settings.stealth ? ' on' : ''}" data-act="stealth" aria-label="Stealth mode ${S.settings.stealth ? 'on' : 'off'}">${S.settings.stealth ? ICON.lock : ICON.eye}</button>
  <button class="iconbtn" data-act="settings" aria-label="Settings">${ICON.gear}${syncDot()}</button></header>`;
ACT.stealth = () => { S.settings.stealth = !S.settings.stealth; touch('settings'); haptic(); commit(); toast(S.settings.stealth ? 'Stealth on: private names hidden' : 'Stealth off'); };
ACT.settings = () => openSettings();

const edgeFor = d => { const e = active('edge'); if (!e.length) return null; const off = peekDay(d)?.edgeShift || 0; return e[(Math.floor(parseD(d).getTime() / 864e5) + off) % e.length]; };

function floorRow(d, f) {
  const done = floorDone(d, f), subs = f.sub ? active(f.sub) : [];
  const nSub = subs.filter(s => chk(d, `${f.sub}:${s.id}`)).length;
  const why = floorWhy(d, f);
  const hint = why ? `Ticked from your day · ${h(why)}` : f.sub ? `${nSub}/${subs.length}` : f.auto === 'fuel' ? `${water(d)} ml · ${meals(d).length} ${meals(d).length === 1 ? 'meal' : 'meals'}` : '';
  return `<div data-key="f-${f.id}"><button class="row${done ? ' on done' : ''}" data-act="floor" data-id="${f.id}">
      <span class="chk">${CHECK}</span><span class="em">${h(f.icon || '•')}</span>
      <span class="grow"><div class="t">${h(f.name)}</div>${hint ? `<div class="s">${hint}</div>` : ''}</span><span class="faint small num">+${+f.xp || 0}</span></button>
    ${subs.length && !done ? `<div class="chips">${subs.map(s => `<button class="chip${chk(d, `${f.sub}:${s.id}`) ? ' on' : ''}" data-key="${f.sub}-${s.id}" data-act="sub" data-l="${f.sub}" data-id="${s.id}">${h(s.name)}</button>`).join('')}</div>` : ''}</div>`;
}
export function render() {
  const d = today(), rec = peekDay(d), mode = modeOf(d), pct = dayPct(d), T = tier(), xpToday = dayXp(d);
  const mood = rec?.mood, edge = edgeFor(d), hour = new Date().getHours();
  const floor = floorOn(d), built = builtOn(d), reps = active('reps'), fp = floorPct(d);
  const coach = mood ? COACH[mood] : null, urges = sumOn(d, 'urge_resisted');
  const wins = Math.round(pct * 100) >= 100;
  return `${topBar('Today', `${fmtDay(d)} · Lv ${T.level} ${T.name}`)}
  ${setupCard()}
  ${nowCard()}
  ${pgCard(d)}
  <div class="card hero" data-key="hero">
    <div style="margin-bottom:14px">${seg('mode', mode, [['low', '🔋 Low-Battery day'], ['full', '⚡ Full-Build day']])}</div>
    <div class="heroline">${ring(pct, `${Math.round(pct * 100)}%`, mode === 'low' ? 'Floor' : 'Full day', 108)}
      <div class="grow vstack">
        <div class="small muted">${wins ? '<b class="good-t">100% day.</b> The Floor is won. Everything else is bonus.' : mode === 'low' ? 'Win The Floor and today counts as a full day.' : 'Floor 60% · reps 40%. Go get it.'}</div>
        <div class="lvl num">+${xpToday} XP today${urges ? ` · ${urges} urge${urges > 1 ? 's' : ''} beaten` : ''}</div>
        ${bar(T.frac)}
      </div></div>
  </div>
  <div class="quick" data-key="quick">
    <button class="qa" data-act="reset"><span class="em">🌅</span><span><b>5-Min Get-Up Reset</b><small>Minute-by-minute</small></span></button>
    <button class="qa" data-act="debrief"><span class="em">🌙</span><span><b>Night Debrief</b><small>${rec?.debrief ? 'Done · edit' : hour >= 18 ? '60 seconds, now' : 'Pins tomorrow\'s move'}</small></span></button>
    <button class="qa" data-act="water"><span class="em">💧</span><span><b class="num">${water(d)} / ${S.settings.waterGoal}</b><small>+${S.settings.glass} ml</small></span></button>
    <button class="qa" data-act="shield"><span class="em">🛡️</span><span><b>Beat an urge</b><small>90-second shield</small></span></button>
  </div>
  <div class="sec" data-key="floor-h">The Floor <span class="end num">${floor.filter(f => floorDone(d, f)).length}/${floor.length} · ${Math.round(fp * 100)}%</span></div>
  ${morningLeft(d, true).length >= 2 && hour >= 4 && hour < 15 ? `<button class="card tap bundle" data-key="bundle" data-act="floor-morning"><span class="em">☀️</span><span class="grow"><b>Morning routine done</b><small>${h(morningLeft(d, true).map(f => f.name).join(' · '))}</small></span><span class="btn sm">Tick ${morningLeft(d).length}</span></button>` : ''}
  <div class="card flush" data-key="floor">${floor.map(f => floorRow(d, f)).join('')}
    <button class="row" data-act="edit-floor"><span class="em faint">${ICON.edit}</span><span class="link">Customize the Floor</span></button></div>
  ${built.length ? `<div class="card built" data-key="built"><div class="hstack"><span class="grow"><b>Built habits</b><small>Off the Floor: done 21 days straight. Miss one 3 times in a week and it comes back.</small></span>${built.some(f => !floorDone(d, f)) ? '<button class="btn sm" data-act="built-all">All done</button>' : '<span class="pill good">✓ Today</span>'}</div>
    <div class="chips flat" style="margin-top:10px">${built.map(f => `<button class="chip${floorDone(d, f) ? ' on' : ''}" data-act="floor" data-id="${h(f.id)}">${h(f.icon || '•')} ${h(f.name)}</button>`).join('')}</div></div>` : ''}
  ${mode === 'full' ? `<div class="sec" data-key="reps-h">Personality reps <span class="end num">${Math.round(repsPct(d) * 100)}%</span></div>
  <div class="card flush" data-key="reps">${reps.map(r => `<button class="row${chk(d, `reps:${r.id}`) ? ' on done' : ''}" data-key="r-${r.id}" data-act="rep" data-id="${r.id}"><span class="chk">${CHECK}</span><span class="em">${h(r.icon || '•')}</span><span class="grow t">${h(r.name)}</span><span class="faint small num">+${+r.xp || 0}</span></button>`).join('')}
    <button class="row" data-act="edit-reps"><span class="em faint">${ICON.edit}</span><span class="link">Customize reps</span></button></div>` : ''}
  ${edge ? `<div class="card" data-key="edge"><h2>Daily edge <span class="end"><button class="link" data-act="edge-next">Another</button></span></h2>
    <div style="font-weight:600;font-size:16px;line-height:1.4">${h(edge.name)}</div>
    <div class="hstack" style="margin-top:12px"><button class="chip${chk(d, 'edge') ? ' on' : ''}" data-act="edge-done">${chk(d, 'edge') ? '✓ Done' : 'Mark done'}</button><span class="grow"></span><button class="link small" data-act="edit-edge">Edit prompts</button></div></div>` : ''}
  <div class="card" data-key="mood"><h2>How's the battery?</h2>
    <div class="mood">${MOODS.map(([v, e]) => `<button data-act="mood" data-v="${v}" aria-pressed="${mood === v}" aria-label="Mood ${v}">${e}</button>`).join('')}</div>
    ${coach ? `<p class="hint"><b style="color:var(--text)">${coach[0]}.</b> ${coach[1]}</p>` : ''}</div>`;
}

// NEET PG is the headline: this week's study (PG27 + DayPulse) against your weekly target, and
// what moves it, from your own days.
function pgCard(d) {
  const W = studyWeek(d), mv = studyMovers(), max = Math.max(60, ...W.days.map(x => x.m || 0)), gap = W.done - W.pace;
  const status = W.done >= W.goal ? '<span class="pill good">Target hit</span>' : Math.abs(gap) < 30 ? '<span class="pill">On pace</span>' : gap > 0 ? `<span class="pill good">${dur(gap)} ahead</span>` : `<span class="pill warn">${dur(-gap)} behind</span>`;
  return `<div class="card pgcard" data-key="pg">
    <div class="kick"><span>NEET PG · THIS WEEK</span><span class="end">${status}</span></div>
    <div class="pg-n"><b class="num">${dur(W.done)}</b><span class="muted"> of ${dur(W.goal)}</span></div>
    <div class="pg-days">${W.days.map(x => `<div class="${x.d === d ? 'on' : ''}${x.m == null ? ' fut' : ''}"><i style="height:${x.m ? Math.max(6, Math.round(x.m / max * 100)) : 4}%"></i><span>${DOW[parseD(x.d).getDay()][0]}</span></div>`).join('')}</div>
    ${mv.length ? `<p class="hint" style="margin:10px 0 0"><b>What moves it:</b> ${mv.map(m => h(m.line)).join(' ')}</p>` : `<p class="hint" style="margin:10px 0 0">PG27 study and your Study moments count here. Target in Settings → Goals.</p>`}
  </div>`;
}
// The morning items still open, for one "Morning routine done" tap.
const MORNING = ['up', 'brush', 'shower', 'am'];
// shown: only what is still on the Floor; ticked: built ones too, so they don't count as missed.
const morningLeft = (d, shown) => (shown ? floorOn(d) : active('floor')).filter(f => MORNING.includes(f.id) && !floorDone(d, f));

/* ---------- actions ---------- */
ACT['built-all'] = () => {
  const d = today(), r = day(d), set = builtOn(d).filter(f => !floorDone(d, f)).map(f => `f:${f.id}`);
  for (const k of set) r.c[k] = 1; stampDay(d); haptic(2); commit();
  toast(`Built habits ticked · ${set.length}`, () => { for (const k of set) delete day(d).c[k]; stampDay(d); commit(); });
};
ACT['floor-morning'] = () => {
  const d = today(), r = day(d), left = morningLeft(d), keys = [];
  for (const f of left) { keys.push(`f:${f.id}`); if (f.sub) for (const s of active(f.sub)) keys.push(`${f.sub}:${s.id}`); }
  const set = keys.filter(k => !r.c[k]); for (const k of set) r.c[k] = 1; delete r.c['x:up'];
  stampDay(d); haptic(2); commit();
  toast(floorPct(d) >= 1 ? 'Morning done. The Floor is won.' : `Morning done · ${left.length} ticked`, () => { for (const k of set) delete day(d).c[k]; stampDay(d); commit(); });
};
ACT.mode = el => { const d = today(); day(d).mode = el.dataset.v; stampDay(d); haptic(); commit(); };
ACT.floor = el => {
  const d = today(), f = active('floor').find(x => x.id === el.dataset.id); if (!f) return;
  const r = day(d), was = floorDone(d, f);
  // Ticked from evidence ("Out of bed" from a duty start): unticking it keeps it off today.
  if (was && floorWhy(d, f)) { r.c[`x:${f.id}`] = 1; stampDay(d); haptic(); commit(); return; }
  if (!was) delete r.c[`x:${f.id}`];
  if (f.sub) { for (const s of active(f.sub)) { if (was) delete r.c[`${f.sub}:${s.id}`]; else r.c[`${f.sub}:${s.id}`] = 1; } }
  if (was) delete r.c[`f:${f.id}`]; else r.c[`f:${f.id}`] = 1;
  if (was && f.auto === 'fuel' && floorDone(d, f)) { toast('Ticked automatically: water ≥ 1 L and a real meal'); }
  stampDay(d); haptic(was ? 1 : 1); commit();
  if (!was && floorPct(d) >= 1) setTimeout(() => { haptic(2); toast('The Floor is won. That\'s a 100% day.'); }, 250);
};
ACT.sub = el => { const d = today(), r = day(d), k = `${el.dataset.l}:${el.dataset.id}`; if (r.c[k]) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); };
ACT.rep = el => { const d = today(), r = day(d), k = `reps:${el.dataset.id}`; if (r.c[k]) delete r.c[k]; else r.c[k] = 1; stampDay(d); haptic(); commit(); };
ACT['pin-done'] = () => { const d = today(), r = day(d); if (r.c.pin) delete r.c.pin; else { r.c.pin = 1; toast('First move done. Momentum is real.'); } stampDay(d); haptic(); commit(); };
ACT.mood = el => { const d = today(), r = day(d), v = +el.dataset.v; r.mood = r.mood === v ? undefined : v; stampDay(d); haptic(); commit(); };
ACT['edge-next'] = () => { const d = today(), r = day(d); r.edgeShift = (r.edgeShift || 0) + 1; stampDay(d); haptic(); commit(); };
ACT['edge-done'] = () => { const d = today(), r = day(d); if (r.c.edge) delete r.c.edge; else r.c.edge = 1; stampDay(d); haptic(); commit(); };
ACT.water = () => {
  const e = addEvent('water', +S.settings.glass || 250); haptic(); commit();
  toast(`+${S.settings.glass} ml · ${water(today())} ml today`, () => { removeEvent(e.id); commit(); });
};
ACT.reset = () => openReset();
ACT.debrief = () => openDebrief();
ACT.shield = () => openShield();
ACT['edit-floor'] = () => openEditor('floor');
ACT['edit-reps'] = () => openEditor('reps');
ACT['edit-edge'] = () => openEditor('edge');
