// "What set it off?" One tap after a log turns a count into a pattern you can act on, and shows
// your own if-then plan for that trigger right when you need it.
import { S, h, habit, showName, clock, fmtDay, dayOf, active } from '../core.js';
import { haptic, toast, openSheet, refreshSheet } from '../ui.js';
import { ACT, commit } from '../act.js';
import { untagged, trig } from '../coach.js';
import { swapChip } from './quit.js';
import { guessedTags } from '../guess.js';
import { openLog } from './dossier.js';

let bar = null, hideT = null, cur = null;
const chips = (id, on = null) => active('triggers').map(t => `<button class="chip${t.id === on ? ' on' : ''}" data-act="tg-set" data-e="${h(id)}" data-t="${h(t.id)}">${h(t.icon)} ${h(t.name)}</button>`).join('');
// A bar above the tab bar for ~12 s after a log. Tapping a trigger tags the log and shows the plan.
export function askTrigger(e, label = 'What set it off?') {
  if (!e || !active('triggers').length) return;
  if (!bar) { bar = document.createElement('div'); bar.className = 'tagbar'; bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Tag the trigger'); document.body.append(bar); }
  cur = e.id;
  // Already tagged from context: say so, and let a tap change it. Nothing to do if it's right.
  const g = e.tg && trig(e.tr);
  bar.innerHTML = `<div class="tb-h"><b>${g ? `Looks like ${h(g.icon)} ${h(g.name.toLowerCase())}. Wrong? Tap the right one.` : h(label)}</b><span class="hstack" style="gap:10px;flex-shrink:0"><button class="link small" data-act="tg-time" data-e="${h(e.id)}">🕐 Earlier?</button><button class="link small" data-act="tg-close">${g ? 'Right' : 'Skip'}</button></span></div><div class="tb-c">${swapChip(e)}${chips(e.id, g ? e.tr : null)}</div>`;
  requestAnimationFrame(() => bar.classList.add('on'));
  clearTimeout(hideT); hideT = setTimeout(hideBar, g ? 7000 : 12000);
}
export function hideBar() { clearTimeout(hideT); bar?.classList.remove('on'); cur = null; }
ACT['tg-close'] = () => hideBar();
ACT['tg-time'] = el => { const id = el.dataset.e; hideBar(); if (id) openLog(id); };
ACT['tg-set'] = el => {
  const e = S.events.find(x => x.id === el.dataset.e), t = trig(el.dataset.t); if (!e || !t) return;
  e.tr = t.id; delete e.tg; e.u = Date.now(); haptic();
  commit();
  if (cur === e.id) hideBar();
  if (document.querySelector('.sheet .tagger')) refreshSheet();
  else toast(t.plan ? `${t.icon} Your plan: ${t.plan}` : `Tagged: ${t.name}`, null, 5200);
};

/* ---------- tag the ones that came from Back Tap / widgets ---------- */
export function openTagger() { openSheet(taggerView, { cls: 'tall' }); }
// Untagged logs first, then the ones DayPulse tagged from context (fix any that are wrong).
function taggerView() {
  const list = untagged(7).slice(0, 25), gs = guessedTags(7).slice(0, 25);
  const card = (e, guessed) => { const hb = habit(e.k); return `<div class="card" data-key="tg-${h(e.id)}"><div class="hstack small" style="margin-bottom:8px"><span>${h(hb?.icon || '•')}</span><b class="grow">${h(showName(hb))}</b><span class="muted num">${fmtDay(dayOf(e.at))} · ${clock(e.at)}</span></div>${guessed ? '<div class="small faint" style="margin:-4px 0 8px">Guessed from what was happening</div>' : ''}<div class="chips flat">${chips(e.id, e.tr)}</div></div>`; };
  return `<div class="tagger"><h3>What set them off?</h3><p class="lead">${list.length ? 'One tap each.' : 'Nothing left to tag.'} DayPulse tags what it can from what was happening at the time (a meal, the gang, after duty, late night). Fix any guess that's wrong.</p>
  ${list.map(e => card(e, false)).join('')}
  ${gs.length ? `<div class="sec">Guessed · ${gs.length}</div>${gs.map(e => card(e, true)).join('')}` : ''}
  ${!list.length && !gs.length ? '<div class="empty">All tagged. 👌</div>' : ''}</div>`;
}
ACT['tg-open'] = () => openTagger();
