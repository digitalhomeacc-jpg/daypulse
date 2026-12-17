// The hourly check-in on Today: one past hour at a time, oldest first, answered in one tap.
import { S, h, hm, dur, showName } from '../core.js';
import { haptic, toast } from '../ui.js';
import { ACT, commit } from '../act.js';
import { openHours, choices, matchAnswer, answer, answerSplit, skipHour } from '../checkin.js';
import { aiState, parseCheckin } from '../ai.js';

export function ckCard() {
  if (S.settings.checkin === false) return '';
  const L = openHours(); if (!L.length) return '';
  const o = L[0], { ms: ms0, dk } = choices(o), ms = ms0.slice(0, 4), b = `data-h="${o.h}"`;
  const chip = (k, id, lab) => `<button class="chip" data-act="ck-pick" ${b} data-k="${k}" data-id="${h(id)}">${lab}</button>`;
  return `<div class="card ck" data-key="ck">
    <div class="ck-h"><b>What were you doing, ${hm(o.h)}–${hm(o.h + 60)}?</b>${L.length > 1 ? `<span class="faint small num">1 of ${L.length}</span>` : ''}</div>
    <p class="hint" style="margin:2px 0 8px">${dur(o.m)} not on a timer${o.gaps.length === 1 ? ` (${hm(o.gaps[0][0])}–${hm(o.gaps[0][1])})` : ''}</p>
    <div class="chips flat">${ms.map(m => chip('m', m.id, `${h(m.icon || '⏱')} ${h(showName(m))}`)).join('')}${dk.map(x => chip('d', x.id, `⏳ ${h(x.name)}`)).join('')}${chip('idle', '', '⏳ Just idle')}</div>
    <div class="ck-in"><input class="in sm" data-in="ck-txt" placeholder="Something else…" autocomplete="off" enterkeyhint="done"><button class="btn sm primary" data-act="ck-save" ${b}>Save</button><button class="link small" data-act="ck-skip" ${b}>Skip</button></div>
  </div>`;
}
const done = msg => { if (!msg) return; haptic(); commit(); toast(msg); };
ACT['ck-pick'] = el => done(answer(+el.dataset.h, { k: el.dataset.k, id: el.dataset.id || null }));
ACT['ck-save'] = async el => {
  const v = document.querySelector('[data-in="ck-txt"]')?.value || '', a = matchAnswer(v), hr = +el.dataset.h;
  if (!a) { toast('Type what you were doing, or tap one above'); return; }
  // Several things in your own words ("lecture till 2:20, then a nap"): the on-device model splits
  // them, each takes its own part of the hour. Without the model, the whole hour goes to the words.
  if (a.k === 'new' && SPLIT.test(v) && aiState().ok) {
    el.disabled = true; el.textContent = '…';
    const r = await parseCheckin(v, hm(hr), hm(hr + 60));
    const one = r.ok && r.list.length === 1 ? matchAnswer(r.list[0].what) : null;
    const msg = r.ok && r.list.length > 1 ? answerSplit(hr, r.list) : one && one.k !== 'new' ? answer(hr, one) : null;
    if (msg) { done(msg); return; }
  }
  done(answer(hr, a));
};
const SPLIT = /\b(then|and|till|until|after|before|from)\b|,|\d/i;
ACT['ck-skip'] = el => { skipHour(+el.dataset.h); haptic(); commit(); };
