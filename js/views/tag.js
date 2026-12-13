// "What set it off?" One tap after a log turns a count into a pattern you can act on, and shows
// your own if-then plan for that trigger right when you need it.
import { S, h, habit, showName, clock, fmtDay, dayOf, active } from '../core.js';
import { haptic, toast, openSheet, refreshSheet } from '../ui.js';
import { ACT, commit } from '../act.js';
import { untagged, trig } from '../coach.js';

let bar = null, hideT = null, cur = null;
const chips = id => active('triggers').map(t => `<button class="chip" data-act="tg-set" data-e="${h(id)}" data-t="${h(t.id)}">${h(t.icon)} ${h(t.name)}</button>`).join('');
// A bar above the tab bar for ~12 s after a log. Tapping a trigger tags the log and shows the plan.
export function askTrigger(e, label = 'What set it off?') {
  if (!e || !active('triggers').length) return;
  if (!bar) { bar = document.createElement('div'); bar.className = 'tagbar'; bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Tag the trigger'); document.body.append(bar); }
  cur = e.id;
  bar.innerHTML = `<div class="tb-h"><b>${h(label)}</b><button class="link small" data-act="tg-close">Skip</button></div><div class="tb-c">${chips(e.id)}</div>`;
  requestAnimationFrame(() => bar.classList.add('on'));
  clearTimeout(hideT); hideT = setTimeout(hideBar, 12000);
}
export function hideBar() { clearTimeout(hideT); bar?.classList.remove('on'); cur = null; }
ACT['tg-close'] = () => hideBar();
ACT['tg-set'] = el => {
  const e = S.events.find(x => x.id === el.dataset.e), t = trig(el.dataset.t); if (!e || !t) return;
  e.tr = t.id; e.u = Date.now(); haptic();
  commit();
  if (cur === e.id) hideBar();
  if (document.querySelector('.sheet .tagger')) refreshSheet();
  else toast(t.plan ? `${t.icon} Your plan: ${t.plan}` : `Tagged: ${t.name}`, null, 5200);
};

/* ---------- tag the ones that came from Back Tap / widgets ---------- */
export function openTagger() { openSheet(taggerView, { cls: 'tall' }); }
function taggerView() {
  const list = untagged(7).slice(0, 25);
  return `<div class="tagger"><h3>What set them off?</h3><p class="lead">One tap each. After a week of this, DayPulse can tell you which situations to plan for, and run a real experiment on the biggest one.</p>
  ${list.length ? list.map(e => { const hb = habit(e.k); return `<div class="card" data-key="tg-${h(e.id)}"><div class="hstack small" style="margin-bottom:8px"><span>${h(hb?.icon || '•')}</span><b class="grow">${h(showName(hb))}</b><span class="muted num">${fmtDay(dayOf(e.at))} · ${clock(e.at)}</span></div><div class="chips flat">${chips(e.id)}</div></div>`; }).join('')
    : '<div class="empty">All tagged. 👌</div>'}</div>`;
}
ACT['tg-open'] = () => openTagger();
