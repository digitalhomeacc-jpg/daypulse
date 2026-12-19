// "Sleeping tonight at?": one tap on a chip sets today's lights-out (day(d).bed), once a day.
// It lives here so Today and Flow can both show it without importing each other.
import { h, today, day, peekDay, stampDay, nowMin, slot, hm } from './core.js';
import { ACT, CHANGE, commit } from './act.js';
import { haptic, toast } from './ui.js';
import { bedInfo } from './timeline.js';

const CHIPS = [[1410, '11:30p'], [1440, '12:00a'], [1470, '12:30a'], [1500, '1:00a']];
const toMin = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? +m[1] * 60 + +m[2] : null; };
const toHM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const bedAskPending = (d = today()) => d === today() && peekDay(d)?.bed == null && !peekDay(d)?.bedAskDone;

export function bedAskHtml(d = today()) {
  if (!bedAskPending(d)) return '';
  const bi = bedInfo(d), last = bi.lastEnd, nowS = slot(nowMin());
  const late = last != null && last > bi.base;
  const chips = CHIPS.filter(([m]) => m > nowS || m === 1410 && nowS < 1410).map(([m, l]) => `<button type="button" class="chip" data-act="bed-ask" data-m="${m}" data-d="${d}">${l}</button>`);
  if (last != null) chips.push(`<button type="button" class="chip" data-act="bed-ask" data-m="${last}" data-d="${d}">After last block</button>`);
  chips.push(`<label class="chip tpick">Pick<input type="time" data-ch="bed-ask-pick" data-d="${d}" value="${toHM(bi.base % 1440)}" aria-label="Sleep time"></label>`);
  return `<div class="bed-ask" data-key="bed-ask"><div class="ba-h"><b>🌙 Sleeping tonight at?</b>${late ? `<span class="faint small num">Last block ends ${hm(last % 1440)}</span>` : ''}<button type="button" class="ba-x" data-act="bed-ask-x" data-d="${d}" aria-label="Not now">✕</button></div><div class="ba-c">${chips.join('')}</div></div>`;
}

function save(d, mins) {
  const m = mins < 240 ? mins + 1440 : mins, r = day(d), prev = r.bed, pd = r.bedAskDone;
  r.bed = m; r.bedAskDone = 1; stampDay(d); haptic(2); commit();
  toast(`Sleeping at ${hm(m % 1440)}`, () => { const R = day(d); if (prev == null) delete R.bed; else R.bed = prev; if (pd) R.bedAskDone = pd; else delete R.bedAskDone; stampDay(d); commit(); });
}
ACT['bed-ask'] = el => save(el.dataset.d || today(), +el.dataset.m);
CHANGE['bed-ask-pick'] = el => { const m = toMin(el.value); if (m != null) save(el.dataset.d || today(), m); };
ACT['bed-ask-x'] = el => { const d = el.dataset.d || today(); day(d).bedAskDone = 1; stampDay(d); haptic(); commit(); };
