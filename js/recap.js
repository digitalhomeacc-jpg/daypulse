// The 20-second recap: what happened that never got logged in the moment. Meals, gym, study, water
// and the Floor for one day, in one sheet. It only adds (marked src 'recap', so nothing pretends to
// have a real time) and never removes. Cigarettes and J's stay out on purpose: a forgotten one has no
// real time, and a guessed time would bend the danger hours.
import { S, h, uid, today, addDays, dayStart, fmtDay, plural, dur, active, moment, showName, addEvent, meals, water, protein, floorDone, day, stampDay, dayOf } from './core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast } from './ui.js';
import { ACT, commit } from './act.js';
import { mealFields } from './body.js';
import { setDone } from './tasks.js';
import { pgLinked, studyMins } from './pg27.js';
import { setsOn } from './body.js';

let R = null; // { d, food: {id: n}, gym: min, study: min, water: n, floor: {id: 1} }
const at = (d, hhmm) => { const [a, b] = hhmm.split(':').map(Number), t = dayStart(d) + (a * 60 + b) * 6e4; return d === today() ? Math.min(t, Date.now() - 6e4) : t; };
const blockMins = (d, c) => S.blocks.filter(b => b.c === c && b.b != null && dayOf(b.a) === d).reduce((m, b) => m + (b.b - b.a) / 6e4, 0);
// Where a moment usually starts (median of past starts), for a recap block that sits plausibly.
function usualStart(c, dflt) {
  const st = S.blocks.filter(b => b.c === c && b.b != null && b.b - b.a >= 15 * 6e4 && b.src !== 'recap').map(b => { const x = new Date(b.a); return x.getHours() * 60 + x.getMinutes(); }).sort((a, b) => a - b);
  const m = st.length >= 3 ? st[st.length >> 1] : dflt; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export const recapped = d => !!S.days[d]?.recap;
// What the day is missing, in words, for the card that offers the recap.
export function gaps(d) {
  const g = [];
  if (meals(d).length < 2) g.push('meals');
  if (!setsOn(d) && blockMins(d, 'gym') < 20) g.push('gym');
  if (!(pgLinked() ? studyMins(d) : blockMins(d, 'study'))) g.push('study');
  if (water(d) < 1000) g.push('water');
  return g;
}

const step = (act, id, n, base = 0) => `<span class="rc-st"><button class="rc-b" data-act="${act}" data-id="${id}" data-v="-1" ${n <= 0 ? 'disabled' : ''} aria-label="One less">−</button><b class="num">${base + n}</b><button class="rc-b" data-act="${act}" data-id="${id}" data-v="1" aria-label="One more">+</button></span>`;
const chip = (on, act, v, label) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;

function sheet() {
  if (!R) return '';
  const d = R.d, foods = active('foods'), logged = id => meals(d).filter(e => e.f === id).length;
  const gymNow = blockMins(d, 'gym'), stNow = pgLinked() ? studyMins(d) : blockMins(d, 'study'), fl = active('floor').filter(f => !floorDone(d, f));
  const nAdd = Object.values(R.food).reduce((a, b) => a + b, 0) + (R.gym ? 1 : 0) + (R.study ? 1 : 0) + R.water + Object.keys(R.floor).length;
  const pAdd = foods.reduce((a, f) => a + (R.food[f.id] || 0) * (+f.p || 0), 0);
  return `<h3>Fill in ${d === today() ? 'today' : d === addDays(today(), -1) ? 'yesterday' : fmtDay(d)}</h3>
    <p class="hint">What happened that didn't get logged. Tap, then Save. It only adds, never removes.</p>
    <div class="rc-sec" data-key="rc-food"><div class="rc-h">🍛 Ate <span class="muted small num">${protein(d) + pAdd} g protein${pAdd ? ` (+${pAdd})` : ''}</span></div>
      ${foods.map(f => `<div class="rc-r" data-key="rc-f-${f.id}"><span class="em">${h(f.icon || '🍽️')}</span><span class="grow"><b>${h(f.name)}</b><small class="muted num">${+f.p || 0} g</small></span>${step('rc-f', f.id, R.food[f.id] || 0, logged(f.id))}</div>`).join('')}</div>
    <div class="rc-sec" data-key="rc-gym"><div class="rc-h">🏋️ Gym${gymNow || setsOn(d) ? ` <span class="good-t small">${setsOn(d) ? `${setsOn(d)} sets logged` : `${dur(gymNow)} logged`}</span>` : ''}</div>
      <div class="chips flat">${chip(!R.gym, 'rc-gym', 0, 'No')}${[30, 45, 60, 75, 90].map(m => chip(R.gym === m, 'rc-gym', m, dur(m))).join('')}</div></div>
    <div class="rc-sec" data-key="rc-study"><div class="rc-h">📚 Study${stNow ? ` <span class="good-t small">${dur(stNow)} logged</span>` : ''}</div>
      ${pgLinked() ? '<p class="small muted" style="margin:0">Study comes from PG27: log it there and it shows here by itself.</p>' : `<div class="chips flat">${chip(!R.study, 'rc-study', 0, 'No')}${[30, 60, 120, 180, 240, 300].map(m => chip(R.study === m, 'rc-study', m, dur(m))).join('')}</div>`}</div>
    <div class="rc-sec" data-key="rc-water"><div class="rc-r"><span class="em">💧</span><span class="grow"><b>Water</b><small class="muted num">${S.settings.glass || 250} ml glasses</small></span>${step('rc-w', 'w', R.water, Math.round(water(d) / (S.settings.glass || 250)))}</div></div>
    ${fl.length ? `<div class="rc-sec" data-key="rc-floor"><div class="rc-h">🧼 The Floor</div><div class="chips flat">${fl.map(f => `<button class="chip${R.floor[f.id] ? ' on' : ''}" data-act="rc-fl" data-id="${f.id}">${h(f.icon || '✅')} ${h(f.name)}</button>`).join('')}</div></div>` : ''}
    <button class="btn primary block" data-act="rc-save">${nAdd ? `Save · ${plural(nAdd, 'thing')}` : 'Nothing else happened'}</button>`;
}
export function openRecap(d = today()) { R = { d, food: {}, gym: 0, study: 0, water: 0, floor: {} }; openSheet(sheet, { cls: 'rc' }); }

ACT['rc-open'] = el => openRecap(el.dataset.d || today());
ACT['rc-f'] = el => { if (!R) return; const id = el.dataset.id; R.food[id] = Math.max(0, (R.food[id] || 0) + +el.dataset.v); haptic(); refreshSheet(); };
ACT['rc-w'] = el => { if (!R) return; R.water = Math.max(0, R.water + +el.dataset.v); haptic(); refreshSheet(); };
ACT['rc-gym'] = el => { if (!R) return; R.gym = +el.dataset.v; haptic(); refreshSheet(); };
ACT['rc-study'] = el => { if (!R) return; R.study = +el.dataset.v; haptic(); refreshSheet(); };
ACT['rc-fl'] = el => { if (!R) return; const id = el.dataset.id; if (R.floor[id]) delete R.floor[id]; else R.floor[id] = 1; haptic(); refreshSheet(); };
ACT['rc-save'] = () => {
  if (!R) return; const d = R.d, x = { src: 'recap' }; let n = 0;
  // Meals at plausible times in the order eaten: a mess meal at lunch and dinner, the rest between.
  const slots = ['08:30', '13:30', '17:30', '20:45', '11:00', '16:00', '22:00', '10:00'], plan = [];
  for (const f of active('foods')) for (let i = 0; i < (R.food[f.id] || 0); i++) plan.push(f);
  plan.sort((a, b) => (b.meal ? 1 : 0) - (a.meal ? 1 : 0)).forEach((f, i) => { addEvent('meal', 1, { ...mealFields(f), ...x, at: at(d, slots[i % slots.length]) + Math.floor(i / slots.length) * 6e4 }); n++; });
  for (let i = 0; i < R.water; i++) { addEvent('water', +S.settings.glass || 250, { ...x, at: at(d, '18:00') + i * 6e4 }); n++; }
  for (const [c, m, dflt] of [['gym', R.gym, 18 * 60], ['study', R.study, 20 * 60]]) {
    if (!m || !moment(c)) continue;
    // Kept inside the day (said just after midnight, it can't start the day before).
    const d0 = dayStart(d), end = d === today() ? Date.now() : Infinity, a0 = at(d, usualStart(c, dflt));
    const b = Math.min(a0 + m * 6e4, end), a = Math.max(d0, Math.min(a0, b - m * 6e4));
    if (b - a < 6e4) continue;
    S.blocks.push({ id: uid(), c, a, b, src: 'recap', u: Date.now() }); n++;
  }
  for (const id of Object.keys(R.floor)) { setDone(d, `f:${id}`, true); n++; }
  day(d).recap = Date.now(); stampDay(d);
  commit(); closeSheet(); haptic(2);
  toast(n ? `Added ${plural(n, 'thing')} to ${d === today() ? 'today' : fmtDay(d)}` : 'Noted: nothing else happened');
  R = null;
};
