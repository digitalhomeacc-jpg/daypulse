// Fuel, weight and the gym: what to eat for a lean bulk (targets from your own body, an Indian food
// library with macros, a send to Apple Health), whether the scale agrees, and what to lift next.
import { S, h, today, addDays, fmtDay, dur, clock, plural, meals, protein, kcal, hkFood, addEvent, removeEvent, day, stampDay, active, peekDay, touch, moment, showName, running, startMoment, stopMoment, uid, parseD } from '../core.js';
import { bar, ICON, haptic, toast, openSheet, closeSheet, refreshSheet, seg, CHECK, askConfirm, askInput } from '../ui.js';
import { SECTIONS, push } from '../nav.js';
import { days, avg, f1, go, row, group, related, note, stats, bars, line, xrange, card, sec } from './kit.js';
import { ACT, CHANGE, INPUT, commit } from '../act.js';
import { openEditor } from './editor.js';
import { FOOD_HEALTH, foodHealthCode } from '../shortcuts.js';
import { isAdded, addBtn } from '../install.js';
import { ACTS, SURPLUS, bodyOf, latestWeight, weightOn, targets, bmiOf, bmiLabel, kcalGoal, carbs, fat, macroGoals, paceVerdict, FOOD_LIB, libFood, mealFields, unsent, healthText, MUSCLES, allEx, exOf, PLANS, gymOn, setsOn, volOn, nextPlan, nextSet, lastSets, prOf, weekSets, sessions7, history, addSet, delSet, addExercise, dropExercise, startPlan, addCustomLift, fmtKg, e1rm, routines, planList, planOf, saveRoutine, deleteRoutine, targetSet } from '../body.js';
import { startRest, restFor, upNext } from '../rest.js';
const K = n => Math.round(n).toLocaleString('en-IN');
const macroBar = (label, v, g, cls) => `<div class="mc"><div class="mc-h"><span>${label}</span><span class="num">${K(v)}${g ? `<small> / ${K(g)} g</small>` : ' g'}</span></div>${bar(g ? v / g : 0, cls)}</div>`;

/* ---------- fuel ---------- */
SECTIONS.fuel = { title: () => 'Fuel', action: () => `<button class="link" data-act="h-foods">Edit</button>`, render() {
  const d = today(), kc = kcal(d), pr = protein(d), G = macroGoals(), kg = kcalGoal(), pg = +S.settings.proteinGoal || 140, L = days(14), us = unsent(d);
  const ms = meals(d).slice().reverse(), hk = { kc: hkFood(d, 'kc'), p: hkFood(d, 'p'), cb: hkFood(d, 'cb'), ft: hkFood(d, 'ft') };
  return `${card(`<div class="hstack"><span class="big num">${K(kc)}<small class="muted" style="font-size:15px"> / ${kg ? K(kg) : '–'} kcal</small></span><span class="grow"></span><span class="num muted">${kg ? `${Math.round(kc / kg * 100)}%` : ''}</span></div>
      <div style="margin:12px 0 14px">${bar(kg ? kc / kg : 0, 'accent')}</div>
      <div class="mcs">${macroBar('Protein', pr, pg, 'warn')}${macroBar('Carbs', carbs(d), G?.c, 'sky')}${macroBar('Fat', fat(d), G?.f, 'violet')}</div>
      ${kg && kc < kg ? `<p class="hint" style="margin:12px 0 0">${K(kg - kc)} kcal and ${Math.max(0, pg - pr)} g protein to go. ${fuelTip(kg - kc, pg - pr)}</p>` : kg ? '<p class="hint" style="margin:12px 0 0">Target reached. That\'s how the weight goes on.</p>' : ''}`, 'f-now')}
    ${group('', [row({ act: 'bd-body', key: 'bd-t', icon: '🎯', title: 'Targets from your body', sub: G?.t ? `${G.t.w} kg · burns ~${K(G.t.tdee)} kcal a day · +${G.t.surplus} to gain` : 'Height, age and activity → your calories and macros', value: kg ? `${K(kg)} kcal` : 'Set up', chev: true }),
      us.length ? `<div class="row" data-key="bd-hs"><span class="em">❤️</span><span class="grow"><div class="t">Apple Health</div><div class="s">${plural(us.length, 'food')} not sent yet · ${K(us.reduce((a, e) => a + (+e.kcal || 0), 0))} kcal</div></span>${isAdded(foodHealthCode()) ? '<button class="btn sm primary" data-act="bd-send">Send</button>' : addBtn(foodHealthCode(), 'Add DP Food to Health', 'btn sm')}</div>`
        : meals(d).length ? row({ key: 'bd-hs', icon: '❤️', title: 'Apple Health', sub: 'Today\'s food is in the Health app', value: '✓', chev: false }) : ''], 'f-rows')}
    ${sec('Your foods · tap to log', 'fsec')}<div class="foods" data-key="foods">${active('foods').map(f => foodBtn(f, 'h-food')).join('')}</div>
    <button class="btn block" style="margin-top:10px" data-key="bd-lib2" data-act="bd-lib">🍛 Indian food library · roti, dal, eggs, milk…</button>
    ${combosRow()}
    ${suppsCard()}
    ${ms.length || hk.kc || hk.p ? group('Today', [...(hk.kc || hk.p ? [`<div class="row lrow" data-key="ml-hk"><span class="ml-t num small faint">❤️</span><span class="grow"><div class="t">From Apple Health</div><div class="s num">${K(hk.kc)} kcal · ${f1(hk.p)} g protein${hk.cb ? ` · ${Math.round(hk.cb)} g carbs` : ''}${hk.ft ? ` · ${Math.round(hk.ft)} g fat` : ''} · logged in other apps (Google Health…)</div></span></div>`] : []), ...ms.map(m => `<div class="row lrow" data-key="ml-${m.id}"><span class="ml-t num small faint">${clock(m.at)}</span><span class="grow"><div class="t">${h(m.name)}</div><div class="s num">${K(+m.kcal || 0)} kcal · ${f1(+m.p || 0)} g protein${m.hs ? ' · ❤️' : ''}</div></span><button class="minus" data-act="h-meal-del" data-id="${m.id}" aria-label="Remove">${ICON.x}</button></div>`)], 'meals') : ''}
    ${sec('14 days · calories', 'k14', kg ? `goal ${K(kg)}` : '')}${card(bars(L.map(x => kcal(x) || null), { goal: kg, dayList: L, color: 'var(--accent)', fmt: x => K(x) }), 'k-b')}
    ${sec('14 days · protein', 'p14', `goal ${pg} g`)}${card(bars(L.map(x => protein(x) || null), { goal: pg, dayList: L, color: 'var(--warn)', fmt: x => `${Math.round(x)}g` }), 'p-b')}
    ${related([['shop', null, '🛒', 'Protein shopping', (sp => sp.gap ? `${sp.gap} g short a week` : '')(shopPlan())], ['ctx', { m: 'protein' }, '🧩', 'What moves your eating'], ['weight', null, '⚖️', 'Weight', paceVerdict()?.k === 'slow' ? 'Not gaining yet' : ''], ['gym', null, '🏋️', 'Gym'], ['water', null, '💧', 'Water']])}`;
} };
const fuelTip = (k, p) => p >= 30 && k >= 500 ? 'One Power Shake covers a big part of both.' : p >= 20 ? 'Eggs, whey, soya or paneer close the protein gap.' : k >= 400 ? 'Milk + banana + peanut butter is an easy 450.' : 'Nearly there.';
const foodBtn = (f, act) => `<button class="food" data-key="fd-${f.id}" data-act="${act}" data-id="${f.id}"><span class="em">${h(f.icon || '🍽️')}</span><span><b>${h(f.name)}</b><small class="num">${f1(+f.p || 0)} g · ${K(+f.kcal || 0)} kcal</small></span></button>`;
function logFood(f) {
  const e = addEvent('meal', 1, mealFields(f)); haptic(); commit();
  const d = today(), kg = kcalGoal();
  toast(`${f.name} · ${K(kcal(d))}${kg ? ` / ${K(kg)}` : ''} kcal · ${protein(d)} g protein`, () => { if (e) removeEvent(e.id); commit(); refreshSheet(); });
  return e;
}
ACT['h-food'] = el => { const f = S.lists.foods.find(x => x.id === el.dataset.id); if (f) logFood(f); };
ACT['h-meal-del'] = el => { removeEvent(el.dataset.id); haptic(); commit(); };
ACT['h-foods'] = () => openEditor('foods');
// Today's food not yet in Health → the DP Food to Health Shortcut, as one entry.
ACT['bd-send'] = () => {
  const list = unsent(today()); if (!list.length) return toast('Nothing new to send');
  const txt = healthText(list), now = Date.now();
  for (const e of list) { e.hs = now; e.u = now; }
  commit(); haptic(2);
  out.open(`shortcuts://run-shortcut?name=${encodeURIComponent(FOOD_HEALTH)}&input=text&text=${encodeURIComponent(txt)}`);
};
export const out = { open: u => { location.href = u; } };

/* ---------- the food library ---------- */
let libQ = '';
ACT['bd-lib'] = () => { libQ = ''; openSheet(libView, { cls: 'tall' }); };
INPUT['bd-q'] = el => { libQ = el.value; clearTimeout(INPUT._lq); INPUT._lq = setTimeout(refreshSheet, 150); };
function libView() {
  const q = libQ.trim().toLowerCase(), d = today(), kg = kcalGoal(), have = new Set(S.lists.foods.map(f => f.name.toLowerCase()));
  const groups = FOOD_LIB.map(([g, list]) => [g, list.filter(f => !q || f.name.toLowerCase().includes(q))]).filter(([, l]) => l.length);
  return `<div class="shead"><h3>Food library</h3><button class="navbtn" data-act="bd-lib-done">Done</button></div>
    <p class="lead num" data-key="lib-now">Today ${K(kcal(d))}${kg ? ` / ${K(kg)}` : ''} kcal · ${protein(d)} g protein. Tap to log one serving; tap again for another. ☆ keeps it in your foods.</p>
    <input class="in sm" data-in="bd-q" placeholder="Search: roti, egg, dal…" value="${h(libQ)}" autocomplete="off" data-key="lib-q">
    ${groups.map(([g, list]) => `<div class="sec" data-key="lg-${g}">${h(g)}</div><div class="card flush lst" data-key="lgl-${g}">${list.map(f => { const n = meals(d).filter(m => m.f === f.id).length; return `<div class="row lib" data-key="lb-${f.id}"><button class="grow lnk" data-act="bd-libfood" data-id="${f.id}"><span class="em">${h(f.icon)}</span><span class="grow"><div class="t">${h(f.name)}${n ? ` <span class="pill-n">×${n}</span>` : ''}</div><div class="s num">${f1(f.p)} g protein · ${K(f.kcal)} kcal · C ${f1(f.cb)} · F ${f1(f.ft)}</div></span></button><button class="minus" data-act="bd-star" data-id="${f.id}" aria-label="Keep in your foods">${have.has(f.name.toLowerCase()) ? '★' : '☆'}</button></div>`; }).join('')}</div>`).join('') || '<div class="empty">Nothing by that name. Add your own with Edit on the Fuel page.</div>'}
    <p class="hint">Values are one typical serving (IFCT and pack labels). Mess food varies with the oil: treat it as ±20%.</p>`;
}
ACT['bd-lib-done'] = () => closeSheet();
ACT['bd-libfood'] = el => { const f = libFood(el.dataset.id); if (!f) return; logFood(f); refreshSheet(); };
ACT['bd-star'] = el => {
  const f = libFood(el.dataset.id); if (!f) return;
  const i = S.lists.foods.findIndex(x => x.name.toLowerCase() === f.name.toLowerCase());
  if (i >= 0) S.lists.foods = S.lists.foods.filter((_, j) => j !== i);
  else S.lists.foods = [...S.lists.foods, { id: f.id.replace('lib:', 'f-'), name: f.name, icon: f.icon, p: f.p, kcal: f.kcal, cb: f.cb, ft: f.ft, ...(f.meal ? { meal: true } : {}) }];
  touch('lists'); haptic(); commit(); refreshSheet(); toast(i >= 0 ? `${f.name} removed from your foods` : `${f.name} is in your foods now`);
};

/* ---------- targets from your body ---------- */
export function openBody() { openSheet(bodyView, { cls: 'tall' }); }
ACT['bd-body'] = () => openBody();
function bodyView() {
  const b = bodyOf(), w = latestWeight(), t = targets(), bmi = bmiOf();
  return `<div class="shead"><h3>Targets from your body</h3><button class="navbtn" data-act="bd-body-done">Done</button></div>
    <p class="lead">What you burn in a day, plus a small surplus, is what puts muscle on with training. Protein at 2 g per kg of you.</p>
    <div class="card" data-key="bd-in">
      <label class="field"><span>Height (cm)</span><input class="in sm" type="number" inputmode="decimal" data-ch="bd-f" data-p="h" value="${b.h ?? ''}" placeholder="e.g. 172"></label>
      <label class="field"><span>Age</span><input class="in sm" type="number" inputmode="numeric" data-ch="bd-f" data-p="age" value="${b.age ?? ''}" placeholder="e.g. 24"></label>
      <div class="field"><span>Body</span>${seg('bd-sex', b.sex || 'm', [['m', 'Male'], ['f', 'Female']])}</div>
      <div class="field"><span>Weight</span><span class="num">${w ? `${w.v.toFixed(1)} kg · ${fmtDay(w.d)}` : '<button class="link" data-act="bd-weigh">Add today\'s weight</button>'}</span></div>
      <div class="lbl" style="margin:12px 0 6px">How active</div>${seg('bd-act', String(+b.act || 1.55), ACTS.map(([v, l]) => [String(v), l]))}<p class="hint" style="margin:6px 0 0">${h((ACTS.find(a => a[0] === (+b.act || 1.55)) || ACTS[1])[2])}</p>
      <div class="lbl" style="margin:12px 0 6px">How fast to gain</div>${seg('bd-sur', String(b.surplus ?? 350), SURPLUS.map(([v, l]) => [String(v), l]))}<p class="hint" style="margin:6px 0 0">+${b.surplus ?? 350} kcal a day · ${h((SURPLUS.find(a => a[0] === +(b.surplus ?? 350)) || SURPLUS[1])[2])}</p></div>
    ${t ? `${stats([[K(t.kcal), 'kcal a day'], [`${t.p} g`, 'protein'], [`${t.c} g`, 'carbs'], [`${t.f} g`, 'fat']])}
      <p class="hint" data-key="bd-why">Burns ~${K(t.tdee)} kcal a day (${K(t.bmr)} at rest × ${+b.act || 1.55}). BMI ${f1(bmi)}: ${bmiLabel(bmi).toLowerCase()}.</p>
      <button class="btn primary block" data-act="bd-use" data-key="bd-use">${+S.settings.kcalGoal === t.kcal && +S.settings.proteinGoal === t.p ? '✓ These are your targets' : `Use ${K(t.kcal)} kcal · ${t.p} g protein`}</button>
      <p class="hint" style="text-align:center">The Weight page checks it against the scale every week and says when to eat more.</p>`
      : `<div class="empty" data-key="bd-need">Height, age and a weight give your numbers.</div>`}`;
}
ACT['bd-body-done'] = () => closeSheet();
CHANGE['bd-f'] = el => { const v = parseFloat(el.value); S.settings.body = { ...bodyOf(), [el.dataset.p]: Number.isFinite(v) ? v : null }; touch('settings'); commit(); refreshSheet(); };
ACT['bd-sex'] = el => { S.settings.body = { ...bodyOf(), sex: el.dataset.v }; touch('settings'); haptic(); commit(); refreshSheet(); };
ACT['bd-act'] = el => { S.settings.body = { ...bodyOf(), act: +el.dataset.v }; touch('settings'); haptic(); commit(); refreshSheet(); };
ACT['bd-sur'] = el => { S.settings.body = { ...bodyOf(), surplus: +el.dataset.v }; touch('settings'); haptic(); commit(); refreshSheet(); };
ACT['bd-use'] = () => { const t = targets(); if (!t) return; S.settings.kcalGoal = t.kcal; S.settings.proteinGoal = t.p; touch('settings'); haptic(2); commit(); refreshSheet(); toast(`Targets: ${K(t.kcal)} kcal · ${t.p} g protein a day`); };
ACT['bd-weigh'] = () => { closeSheet(); push('weight'); };

/* ---------- weight ---------- */
let wDraft = null, gDraft = null;
SECTIONS.weight = { title: () => 'Weight', render() {
  const d = today(), L = days(60), v = L.map(weightOn), pts = v.filter(x => x != null), V = paceVerdict(), g = +S.settings.weightGoal || null, w = latestWeight(), bmi = bmiOf(), kg = kcalGoal();
  const ch = n => { const a = days(n).map(weightOn).filter(x => x != null); return a.length >= 2 ? a[a.length - 1] - a[0] : null; };
  const sg = x => x == null ? '–' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;
  return `${stats([[pts.length ? pts[pts.length - 1].toFixed(1) : '–', 'kg, latest'], [sg(ch(7)), 'kg, 7 days'], [sg(ch(30)), 'kg, 30 days'], [bmi ? f1(bmi) : '–', bmi ? bmiLabel(bmi).toLowerCase() : 'BMI (add height)', bmi && bmi < 18.5 ? 'warn-t' : '']])}
    ${card(`<div class="hstack"><input class="in sm" type="number" step="0.1" inputmode="decimal" placeholder="kg this morning" data-in="h-w" value="${peekDay(d)?.weight ?? ''}"><button class="btn sm" data-act="h-w-save">Save</button></div>`, 'wt-in')}
    ${card(`<div class="hstack"><span class="grow"><b>Goal</b><small class="muted" style="display:block">${g && w ? `${f1(Math.abs(g - w.v))} kg to ${g > w.v ? 'gain' : 'lose'}${V?.eta ? ` · about ${plural(V.eta, 'week')} at this pace` : ''}` : 'Where you want the scale to be'}</small></span><input class="in sm" style="width:90px" type="number" step="0.5" inputmode="decimal" placeholder="kg" data-in="bd-g" value="${g ?? ''}"><button class="btn sm" data-act="bd-g-save">Set</button></div>
      ${V ? `<p class="hint ${V.k === 'ok' ? 'good-t' : 'warn-t'}" style="margin:12px 0 0" data-key="wt-v">${h(V.text)}</p>${V.add && kg ? `<button class="btn block" style="margin-top:10px" data-act="bd-adjust" data-v="${V.add}">${V.add > 0 ? `Eat ${V.add} more a day: ${K(kg + V.add)} kcal` : `Ease off: ${K(kg + V.add)} kcal a day`}</button>` : ''}`
        : `<p class="hint" style="margin:12px 0 0">Weigh in 4 mornings over a week or more and the pace shows here, with what to change.</p>`}`, 'wt-goal')}
    ${measCard()}
    ${photosCard()}
    ${sec('60 days')}${card(line(v, { color: 'var(--accent)', pad: 0.4, dayList: L, tip: x => `${(+x).toFixed(1)} kg` }) + xrange(L), 'wt-l')}
    ${note('Weigh after waking and the toilet, before food, on the same scale. The pace is fitted through every weigh-in, so one heavy morning doesn\'t swing it.')}
    ${related([['fuel', null, '🍛', 'Fuel', kg ? `${K(kcal(d))} of ${K(kg)} kcal today` : ''], ['gym', null, '🏋️', 'Gym'], ['metric', { k: 'steps' }, '👣', 'Steps']])}`;
} };
INPUT['h-w'] = el => { wDraft = el.value; };
INPUT['bd-g'] = el => { gDraft = el.value; };
ACT['h-w-save'] = () => { const v = parseFloat(wDraft ?? document.querySelector('[data-in="h-w"]')?.value); if (!(v >= 30 && v <= 250)) return toast('Enter kg, e.g. 58.4'); const d = today(); day(d).weight = Math.round(v * 10) / 10; stampDay(d); wDraft = null; haptic(); commit(); toast(`Weight ${v} kg`); };
ACT['bd-g-save'] = () => { const v = parseFloat(gDraft ?? document.querySelector('[data-in="bd-g"]')?.value); if (!(v >= 30 && v <= 250)) return toast('Enter kg, e.g. 65'); S.settings.weightGoal = Math.round(v * 10) / 10; gDraft = null; touch('settings'); haptic(); commit(); toast(`Goal ${S.settings.weightGoal} kg`); };
ACT['bd-adjust'] = el => { const kg = kcalGoal(); if (!kg) return; S.settings.kcalGoal = Math.round((kg + +el.dataset.v) / 50) * 50; touch('settings'); haptic(2); commit(); toast(`New target ${K(S.settings.kcalGoal)} kcal a day. Check again in a week.`); };

/* ---------- the gym ---------- */
SECTIONS.gym = { title: () => 'Gym', render() {
  const d = today(), G = gymOn(d), NP = nextPlan(d), m = moment('gym'), r = running(), on = r?.c === 'gym';
  const prs = G.filter(e => prOf(e.x, d).pr), ws = weekSets(d), wmax = 20, n7 = sessions7(d);
  const plans = planList().filter(p => p[0] !== NP[0]), mine = routines();
  return `${stats([[`${n7}`, 'sessions, 7 days'], [setsOn(d) || '–', 'sets today'], [volOn(d) ? `${K(volOn(d))}` : '–', 'kg lifted today'], [prs.length || '–', prs.length === 1 ? 'PR today' : 'PRs today', prs.length ? 'good-t' : '']])}
    ${m && !on ? group('', [row({ act: 'gy-timer', key: 'gy-tm', icon: h(m.icon || '⏱'), title: `Start ${h(showName(m))}`, sub: 'Maps the session on your day. Arriving at the gym can start it by itself (DP At Gym).', chev: false })], 'gy-t') : on ? `<p class="hint" data-key="gy-on">⏱ ${h(showName(m))} on · <span class="num" data-since="${r.a}"></span></p>` : ''}
    ${!G.length ? card(`<div class="lbl" style="margin:0 0 6px">Next in your rotation</div><button class="btn primary block" data-act="gy-plan" data-v="${NP[0]}">${h(NP[1])} · ${NP[2].map(x => exOf(x)?.n).filter(Boolean).slice(0, 3).join(', ')}…</button>
        <div class="chips" style="margin-top:10px">${plans.map(p => `<button class="chip${p[3] ? ' mine' : ''}" data-act="gy-plan" data-v="${p[0]}">${p[3] ? '⭐ ' : ''}${h(p[1])}</button>`).join('')}<button class="chip" data-act="gy-add">+ One exercise</button><button class="chip" data-act="rt-new">+ New routine</button></div>
        <p class="hint" style="margin:10px 0 0">${mine.length ? 'Your routines go in your order, one after the other. ⭐ = yours.' : 'Upper A → Lower A → Upper B → Lower B, 4 days a week. 3 days? Full body each time. Or make your own routine: exercises, sets and reps.'}</p>`, 'gy-start') : ''}
    ${session(G, d, on ? r : null)}
    ${G.length ? `<div class="btns" data-key="gy-add" style="margin-top:4px"><button class="btn" data-act="gy-add">${ICON.plus} Add an exercise</button>${G.some(e => e.s?.length) && !planOf(peekDay(d)?.gymT || '')?.[3] ? '<button class="btn" data-act="rt-today">⭐ Save as a routine</button>' : ''}</div>` : ''}
    ${routinesGroup()}
    ${sec('Sets per muscle · 7 days', 'gy-w', '10–20 grows it')}${card(`<div class="bars">${MUSCLES.map(mu => `<div class="r" data-key="wm-${mu}"><span>${mu}</span><div class="pbar"><i style="transform:scaleX(${Math.min(1, (ws[mu] || 0) / wmax).toFixed(3)});background:${(ws[mu] || 0) >= 10 ? 'var(--accent-2)' : 'var(--warn)'}"></i></div><span class="num">${ws[mu] || 0}</span></div>`).join('')}</div>`, 'gy-wb')}
    ${recent(d)}
    ${note('Double progression: stay at a weight until every set reaches the top of its rep range, then add the smallest plate and start again at the bottom. Eat to the Fuel target on training days, or the weight doesn\'t go on.')}
    ${related([['ctx', { m: 'gym' }, '🧩', 'What gets you to the gym'], ['fuel', null, '🍛', 'Fuel'], ['weight', null, '⚖️', 'Weight'], m ? ['moment', { id: 'gym' }, h(m.icon || '⏱'), `${showName(m)} timer`] : null])}`;
} };
// A session goes step by step: the exercise on now, full size; the ones done fold to a line, the
// ones to come wait below (tap one to do it now: the machine's taken). Each set starts the rest
// timer, and when an exercise's sets are done the rest points at the next one. FOCUS: the one you
// picked, until its sets are done (or, picked once done, until one more set).
let FOCUS = null;
const exDone = e => (e.s || []).length >= (e.t?.sets || 3);
function session(G, d, run) {
  if (G.length < 2 && !G.some(e => e.t)) return G.map(e => exCard(e, d)).join('');
  const nDone = G.filter(exDone).length, cur = G.find(e => e.x === FOCUS?.x && (!exDone(e) || (e.s || []).length === FOCUS.s)) || G.find(e => !exDone(e)), P = planOf(peekDay(d)?.gymT || '');
  const mini = (e, i) => { const E = exOf(e.x), s = e.s || [], ok = exDone(e), top = s.length ? Math.max(...s.map(x => +x[0] || 0)) : null;
    return `<button class="gy-mini${ok ? ' ok' : ''}" data-act="gy-now" data-x="${e.x}" data-key="gm-${e.x}"><span class="gy-n num">${ok ? '✓' : i + 1}</span><span class="grow"><b>${h(E?.n || e.x)}</b><small>${ok ? `${s.length} sets${top ? ` · top ${fmtKg(top)} kg` : ''}` : e.t ? `${e.t.sets} × ${e.t.reps}${s.length ? ` · ${s.length} done` : ''}` : `${E?.lo || 8}–${E?.hi || 12} reps`}</small></span><span class="faint">${ok ? 'redo' : 'do now'}</span></button>`; };
  const before = cur ? G.slice(0, G.indexOf(cur)) : G, after = cur ? G.slice(G.indexOf(cur) + 1) : [];
  const t0 = run?.a || G.flatMap(e => (e.s || []).map(x => x[2])).filter(Boolean).sort()[0];
  const head = `<div class="gy-head" data-key="gy-head"><div class="hstack"><b class="grow">${P ? h(P[1]) : 'Workout'}</b><span class="num">${nDone}/${G.length}</span></div><div class="pbar"><i style="transform:scaleX(${(nDone / G.length).toFixed(3)})"></i></div></div>`;
  if (!cur) return `${head}<div class="card gy-fin" data-key="gy-fin"><b>🏁 Workout done</b><p class="hint" style="margin:6px 0 10px">${setsOn(d)} sets · ${K(volOn(d))} kg${t0 ? ` · ${dur(Math.round((Date.now() - t0) / 6e4))}` : ''}</p>${run ? '<button class="btn primary block" data-act="gy-fin">Finish · stop the timer</button>' : ''}</div>${G.map(mini).join('')}`;
  return `${head}${before.map(e => mini(e, G.indexOf(e))).join('')}<div class="lbl gy-now">Exercise ${G.indexOf(cur) + 1} of ${G.length}</div>${exCard(cur, d)}${after.length ? `<div class="lbl">Up next</div>${after.map(e => mini(e, G.indexOf(e))).join('')}` : ''}`;
}
ACT['gy-now'] = el => { const x = el.dataset.x; FOCUS = { x, s: (gymOn(today()).find(e => e.x === x)?.s || []).length }; haptic(); commit(); };
ACT['gy-fin'] = () => { const r = running(); if (r?.c !== 'gym') return; const b = stopMoment(); b.u = Date.now(); haptic(2); commit(); toast(`🏁 Workout done · ${dur(Math.round((b.b - b.a) / 6e4))} · ${setsOn(today())} sets`); };
function exCard(e, d) {
  const E = exOf(e.x) || { n: e.x, m: 'Other', lo: 8, hi: 12 }, t = e.t, N = t ? targetSet(e.x, t, d) : nextSet(e.x, d), L = lastSets(e.x, d), P = prOf(e.x, d), s = e.s || [], done = t && s.length >= t.sets;
  const lastAt = s.length ? s[s.length - 1][2] : null, kg = N.kg;
  const setTxt = x => `${E.bw && !+x[0] ? 'BW' : `${fmtKg(+x[0])} kg`} × ${x[1]}`;
  return `<div class="card gy-x" data-key="gx-${e.x}"><div class="hstack"><button class="grow lnk" ${go('lift', { x: e.x })}><b>${h(E.n)}</b>${P.pr ? ' <span class="pill-n good">PR</span>' : ''}<small class="muted" style="display:block">${t ? `<b class="num${done ? ' good-t' : ''}">${done ? '✓ ' : ''}${t.sets} × ${t.reps}${t.kg != null && !L ? ` @ ${fmtKg(t.kg)} kg` : ''}</b> · ${Math.min(s.length, t.sets)}/${t.sets} sets` : `${h(E.m)} · ${E.lo}–${E.hi} reps`}${L ? ` · last: ${L.s.map(setTxt).join(', ')}` : ''}</small></button>${!s.length ? `<button class="minus" data-act="gy-drop" data-x="${e.x}" aria-label="Remove">${ICON.x}</button>` : ''}</div>
    ${s.length ? `<div class="gy-sets">${s.map((x, i) => `<span class="gy-s" data-key="s${i}"><b class="num">${i + 1}</b> ${setTxt(x)}<button data-act="gy-del" data-x="${e.x}" data-i="${i}" aria-label="Delete set">${ICON.x}</button></span>`).join('')}</div>` : ''}
    <p class="hint gy-why" style="margin:8px 0">${N.up ? '⬆️ ' : N.down ? '↘️ ' : ''}${h(N.why)}${lastAt && Date.now() - lastAt < 6 * 6e4 ? ` · rest <span class="num" data-since="${lastAt}"></span> of ${restFor(e.x) >= 60 ? `${Math.floor(restFor(e.x) / 60)}:${String(restFor(e.x) % 60).padStart(2, '0')}` : `${restFor(e.x)}s`}` : ''}</p>
    <div class="btns"><button class="btn sm${done ? '' : ' primary'}" data-act="gy-set" data-x="${e.x}" data-kg="${kg ?? ''}" data-r="${N.reps}">${done ? 'Extra set · ' : t ? `Set ${s.length + 1} of ${t.sets} · ` : ''}${kg == null ? `${t ? '' : `✓ Set ${s.length + 1}: `}type it` : `${t ? '' : '✓ '}${E.bw && !kg ? 'BW' : `${fmtKg(kg)} kg`} × ${N.reps}`}</button><button class="btn sm" data-act="gy-edit" data-x="${e.x}">✎ Other</button></div></div>`;
}
function recent(d) {
  const list = []; for (let i = 1; i <= 60 && list.length < 6; i++) { const x = addDays(d, -i); if (setsOn(x)) list.push(x); }
  if (!list.length) return '';
  return group('Recent sessions', list.map(x => { const r = peekDay(x), p = planOf(r?.gymT || ''); return row({ id: 'day', p: { d: x }, key: `gs-${x}`, icon: '🏋️', title: `${fmtDay(x)}${p ? ` · ${h(p[1])}` : ''}`, sub: gymOn(x).map(e => exOf(e.x)?.n || e.x).slice(0, 4).join(' · '), value: `${setsOn(x)} sets` }); }), 'gy-rec');
}
ACT['gy-timer'] = () => { if (!moment('gym')) return; startMoment('gym'); commit(); haptic(2); toast(`${showName(moment('gym'))} started`); };
ACT['gy-plan'] = el => {
  const p = startPlan(el.dataset.v); if (!p) return;
  if (p[3] && moment('gym') && running()?.c !== 'gym') startMoment('gym'); // your routine = you're there: the timer maps it
  haptic(); commit();
  toast(p[3] ? `${p[1]}: ${p[3].items.map(i => `${exOf(i.x)?.n || i.x} ${i.sets}×${i.reps}`).slice(0, 2).join(', ')}${p[3].items.length > 2 ? ` +${p[3].items.length - 2} more` : ''}` : `${p[1]}: ${p[2].length} exercises. First set when you're warm.`);
};
ACT['gy-drop'] = el => { dropExercise(el.dataset.x); haptic(); commit(); };
ACT['gy-del'] = el => { delSet(el.dataset.x, +el.dataset.i); haptic(); commit(); };
ACT['gy-set'] = el => {
  if (el.dataset.kg === '') return ACT['gy-edit'](el);
  logSet(el.dataset.x, +el.dataset.kg, +el.dataset.r);
};
// "40 8" or "40x8" or "40 × 8"; bodyweight: "0 12" or just "12".
ACT['gy-edit'] = async el => {
  const x = el.dataset.x, N = nextSet(x), E = exOf(x);
  const v = (await askInput({ title: `${E?.n || 'Set'}: kg × reps${E?.bw ? ' (bodyweight: 0 × reps)' : ''}`, value: N.kg != null ? `${fmtKg(N.kg)} x ${N.reps}` : `x ${N.reps}` })); if (v == null) return;
  const m = String(v).replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)?\s*[x×*\s]\s*(\d{1,3})\s*$/i) || String(v).match(/^\s*()(\d{1,3})\s*$/);
  if (!m) return toast('Type it like 40 x 8');
  logSet(x, +(m[1] || 0), +m[2]);
};
function logSet(x, kg, reps) {
  if (!(reps > 0 && reps < 200) || !(kg >= 0 && kg < 500)) return toast('That set looks off');
  const before = prOf(x).now;
  addSet(x, kg, reps); haptic(); commit();
  const P = prOf(x), E = exOf(x);
  if (P.pr && P.now > before + 0.01 && e1rm(kg, reps) >= P.now - 0.01) { haptic(2); toast(`🏆 PR on ${E?.n || 'it'}: ${fmtKg(kg)} × ${reps} (≈${f1(P.now)} kg for one)`, null, 5000); }
  else toast(`${E?.n || 'Set'} · ${E?.bw && !kg ? 'BW' : `${fmtKg(kg)} kg`} × ${reps}`);
  startRest(x);
  const U = upNext(x); if (!U && peekDay(today())?.gymT) toast('🏁 Last set. Workout done: Finish stops the timer.', null, 5000);
  else if (U?.moved) toast(`✓ ${E?.n || 'Done'}. Next: ${U.E?.n || U.x}, after the rest`, null, 4000);
}
// Pick an exercise: by muscle, or your own.
ACT['gy-add'] = () => openSheet(pickView, { cls: 'tall' });
function pickView() {
  const d = today(), have = new Set(gymOn(d).map(e => e.x)), all = allEx();
  return `<div class="shead"><h3>Add an exercise</h3><button class="navbtn" data-act="gy-pick-done">Done</button></div>
    ${[...MUSCLES, 'Other'].map(mu => { const l = all.filter(x => (x.m || 'Other') === mu); return l.length ? `<div class="sec">${mu}</div><div class="chips">${l.map(x => `<button class="chip${have.has(x.id) ? ' on' : ''}" data-act="gy-pick" data-x="${x.id}">${h(x.n)}</button>`).join('')}</div>` : ''; }).join('')}
    <button class="btn block" style="margin-top:14px" data-act="gy-custom">${ICON.plus} Your own exercise</button>`;
}
ACT['gy-pick-done'] = () => closeSheet();
ACT['gy-pick'] = el => { addExercise(el.dataset.x); haptic(); commit(); refreshSheet(); };
ACT['gy-custom'] = async () => { const n = (await askInput({ title: 'Exercise name' })); if (!n || !n.trim()) return; const id = addCustomLift(n.trim()); addExercise(id); haptic(); commit(); refreshSheet(); };

/* ---------- your routines ---------- */
// A routine: a name and its exercises, each with sets × reps (and a starting weight if you know it).
function routinesGroup() {
  const L = routines();
  return group('Your routines', [...L.map(r => row({ act: 'rt-edit', data: `data-id="${r.id}"`, key: `rt-${r.id}`, icon: '⭐', title: h(r.name), sub: h(r.items.map(i => `${exOf(i.x)?.n || i.x} ${i.sets}×${i.reps}`).join(' · ') || 'No exercises yet'), value: plural(r.items.length, 'exercise') })),
    row({ act: 'rt-new', key: 'rt-new', icon: '＋', title: 'New routine', sub: 'Your exercises, your sets and reps, in your order', chev: false })], 'gy-rts');
}
let RT = null, rtPicking = false;
function rtView() {
  if (!RT) return '';
  if (rtPicking) { const have = new Set(RT.items.map(i => i.x)), all = allEx();
    return `<div class="shead"><h3>Add to ${h(RT.name || 'the routine')}</h3><button class="navbtn" data-act="rt-pick-done">Done</button></div>
      ${[...MUSCLES, 'Other'].map(mu => { const l = all.filter(x => (x.m || 'Other') === mu); return l.length ? `<div class="sec">${mu}</div><div class="chips">${l.map(x => `<button class="chip${have.has(x.id) ? ' on' : ''}" data-act="rt-pick" data-x="${x.id}">${h(x.n)}</button>`).join('')}</div>` : ''; }).join('')}
      <button class="btn block" style="margin-top:14px" data-act="rt-custom">${ICON.plus} Your own exercise</button>`; }
  const n = RT.items.length, stp = (i, f, v, lo, hi) => `<span class="rc-st"><button class="rc-b" data-act="rt-n" data-i="${i}" data-f="${f}" data-v="-1" ${v <= lo ? 'disabled' : ''} aria-label="Less">−</button><b class="num">${v}</b><button class="rc-b" data-act="rt-n" data-i="${i}" data-f="${f}" data-v="1" ${v >= hi ? 'disabled' : ''} aria-label="More">+</button></span>`;
  return `<div class="shead"><h3>${RT.isNew ? 'New routine' : 'Edit routine'}</h3><button class="navbtn" data-act="rt-close">Cancel</button></div>
    <label class="field"><span>Name</span><input class="in" data-in="rt-name" value="${h(RT.name)}" placeholder="Arms day, Push, Chest + triceps…" maxlength="40"></label>
    ${n ? RT.items.map((it, i) => { const E = exOf(it.x); return `<div class="rt-x" data-key="rtx-${it.x}"><div class="hstack"><b class="grow">${i + 1}. ${h(E?.n || it.x)}</b>
        <button class="rt-mv" data-act="rt-up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="rt-mv" data-act="rt-down" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="rt-mv" data-act="rt-rm" data-i="${i}" aria-label="Remove">${ICON.x}</button></div>
        <div class="rt-row"><span class="muted small">Sets</span>${stp(i, 'sets', it.sets, 1, 10)}<span class="muted small">Reps</span>${stp(i, 'reps', it.reps, 1, 50)}</div>
        <label class="rt-kg"><span class="muted small">Start at (kg, optional)</span><input class="in num" inputmode="decimal" data-in="rt-kg" data-i="${i}" value="${it.kg ?? ''}" placeholder="${E?.bw ? 'bodyweight' : 'e.g. 10'}"></label></div>`; }).join('') : '<p class="hint">No exercises yet. Add them in the order you do them.</p>'}
    <button class="btn block" data-act="rt-add" style="margin:10px 0">${ICON.plus} Add exercises</button>
    <button class="btn primary block" data-act="rt-save" ${n ? '' : 'disabled style="opacity:.5"'}>Save routine</button>
    ${RT.isNew ? '' : `<div class="btns" style="margin-top:8px"><button class="btn" data-act="rt-start">▶ Start it now</button><button class="btn danger" data-act="rt-del">Delete</button></div>`}`;
}
const rtOpen = r => { RT = r; rtPicking = false; openSheet(rtView, { cls: 'tall' }); };
const rtDefaults = x => { const E = exOf(x); return { x, sets: 3, reps: E ? Math.round((E.lo + E.hi) / 2) : 10, kg: null }; };
ACT['rt-new'] = () => rtOpen({ id: uid(), name: '', items: [], isNew: true });
ACT['rt-edit'] = el => { const r = routines().find(x => x.id === el.dataset.id); if (r) rtOpen({ ...r, items: r.items.map(i => ({ ...i })) }); };
ACT['rt-today'] = () => { const G = gymOn(today()).filter(e => e.s?.length); rtOpen({ id: uid(), name: '', isNew: true, items: G.map(e => ({ x: e.x, sets: e.s.length, reps: Math.max(...e.s.map(z => +z[1] || 0)) || 10, kg: Math.max(...e.s.map(z => +z[0] || 0)) || null })) }); };
ACT['rt-close'] = () => { RT = null; closeSheet(); };
INPUT['rt-name'] = el => { if (RT) RT.name = el.value; };
INPUT['rt-kg'] = el => { if (!RT) return; const v = el.value.replace(',', '.').trim(); RT.items[+el.dataset.i].kg = v === '' || isNaN(+v) ? null : +v; };
ACT['rt-n'] = el => { const it = RT.items[+el.dataset.i], f = el.dataset.f, [lo, hi] = f === 'sets' ? [1, 10] : [1, 50]; it[f] = Math.max(lo, Math.min(hi, it[f] + +el.dataset.v)); haptic(); refreshSheet(); };
ACT['rt-up'] = el => { const i = +el.dataset.i; if (i > 0) { [RT.items[i - 1], RT.items[i]] = [RT.items[i], RT.items[i - 1]]; haptic(); refreshSheet(); } };
ACT['rt-down'] = el => { const i = +el.dataset.i; if (i < RT.items.length - 1) { [RT.items[i + 1], RT.items[i]] = [RT.items[i], RT.items[i + 1]]; haptic(); refreshSheet(); } };
ACT['rt-rm'] = el => { RT.items.splice(+el.dataset.i, 1); haptic(); refreshSheet(); };
ACT['rt-add'] = () => { rtPicking = true; refreshSheet(); };
ACT['rt-pick-done'] = () => { rtPicking = false; refreshSheet(); };
ACT['rt-pick'] = el => { const x = el.dataset.x, i = RT.items.findIndex(z => z.x === x); if (i >= 0) RT.items.splice(i, 1); else RT.items.push(rtDefaults(x)); haptic(); refreshSheet(); };
ACT['rt-custom'] = async () => { const n = (await askInput({ title: 'Exercise name' })); if (!n || !n.trim()) return; const id = addCustomLift(n.trim()); if (!RT.items.some(z => z.x === id)) RT.items.push(rtDefaults(id)); haptic(); commit(); refreshSheet(); };
ACT['rt-save'] = () => {
  if (!RT?.items.length) return;
  if (!RT.name.trim()) RT.name = `Routine ${routines().length + 1}`;
  const r = saveRoutine(RT); RT = null; closeSheet(); haptic(2); commit();
  toast(`⭐ ${r.name} saved: ${plural(r.items.length, 'exercise')}, ${r.items.reduce((a, i) => a + i.sets, 0)} sets`);
};
ACT['rt-start'] = () => { if (!RT) return; const r = saveRoutine(RT); RT = null; closeSheet(); ACT['gy-plan']({ dataset: { v: `u:${r.id}` } }); };
ACT['rt-del'] = async () => { if (!RT || !(await askConfirm({ title: `Delete ${RT.name || 'this routine'}? Sessions you already did stay.`, confirmLabel: 'Delete', danger: true }))) return; deleteRoutine(RT.id); RT = null; closeSheet(); haptic(); commit(); toast('Routine deleted'); };

// One exercise over time: the estimated one-rep max, best set, every session.
SECTIONS.lift = { title: p => h(exOf(p.x)?.n || 'Exercise'), render(p) {
  const E = exOf(p.x); if (!E) return '<div class="empty">This exercise is gone.</div>';
  const H = history(p.x), N = nextSet(p.x, addDays(today(), 1)), bestS = H.flatMap(x => x.s).reduce((b, s) => !b || e1rm(s[0], s[1]) > e1rm(b[0], b[1]) ? s : b, null);
  const e1 = H.map(x => x.e1), first = e1[0], last = e1[e1.length - 1];
  return `${stats([[H.length ? f1(Math.max(...e1)) : '–', 'kg est. 1-rep max'], [bestS ? `${fmtKg(bestS[0])}×${bestS[1]}` : '–', 'best set'], [H.length, 'sessions'], [H.length >= 2 ? `${last >= first ? '+' : ''}${f1((last - first) / first * 100)}%` : '–', 'stronger since first']])}
    ${card(`<p class="hint" style="margin:0">Next time: <b>${N.kg == null ? `${N.reps} reps` : `${E.bw && !N.kg ? 'BW' : `${fmtKg(N.kg)} kg`} × ${N.reps}`}</b>. ${h(N.why)}</p>`, 'lf-n')}
    ${H.length >= 2 ? `${sec('Strength', 'lf-s', 'estimated 1-rep max')}${card(line(e1, { color: 'var(--accent)', pad: 1, tip: x => `${f1(x)} kg` }), 'lf-l')}` : ''}
    ${group('Sessions', H.slice().reverse().slice(0, 20).map(x => row({ id: 'day', p: { d: x.d }, key: `lh-${x.d}`, title: fmtDay(x.d), sub: x.s.map(s => `${E.bw && !+s[0] ? 'BW' : fmtKg(+s[0])}×${s[1]}`).join(', '), value: `${f1(x.e1)}` })), 'lf-h') || '<div class="empty">Not done yet.</div>'}
    ${related([['gym', null, '🏋️', 'Gym']])}`;
} };

// ── Merged from views/build.js (9.80) ──
// Building the body, the parts around the gym and the plate:
// • Meal combos: your usual breakfast (eggs + bread + milk) logged in one tap.
// • Supplements: creatine, vitamin D, fish oil… ticked daily, with a streak (creatine works when it's
//   every day). Whey logs as food, so its protein counts.
// • Shopping: this week's protein gap turned into a hostel-friendly list (eggs, soya, peanuts…).
// • Measurements: arm, chest, waist, thigh once a week; arm and chest up with the waist steady is muscle.
// • Progress photos: stored on this phone only (never synced, never in an export), blurred under Stealth.

const foodBy = id => S.lists.foods.find(f => f.id === id) || libFood(id) || null;

/* ---------- meal combos ---------- */
// S.lists.combos: [{ id, name, icon, items: [meal fields] }]
export const combos = () => S.lists.combos || [];
export function combosRow() {
  const C = combos(), d = today();
  return `${sec('Your combos · one tap logs all of it', 'cb-sec', `${meals(d).length >= 2 ? '<button class="link" data-act="cb-new">Save today\'s</button>' : ''}${C.length ? ' <button class="link" data-act="cb-edit">Edit</button>' : ''}`)}
    ${C.length ? `<div class="foods" data-key="cbs">${C.map(c => `<button class="food cb" data-key="cb-${c.id}" data-act="cb-log" data-id="${c.id}" data-menu-cb="${c.id}"><span class="em">${h(c.icon || '🍱')}</span><span><b>${h(c.name)}</b><small class="num">${f1(c.items.reduce((a, x) => a + (+x.p || 0), 0))} g · ${K(c.items.reduce((a, x) => a + (+x.kcal || 0), 0))} kcal · ${c.items.length} items</small></span></button>`).join('')}</div>`
      : `<p class="hint" data-key="cb-none">Eat the same breakfast most days? Log it once, then <b>Save today's</b> makes it one tap from tomorrow.</p>`}`;
}
ACT['cb-log'] = el => {
  const c = combos().find(x => x.id === el.dataset.id); if (!c) return;
  const ids = c.items.map((x, i) => addEvent('meal', 1, { ...x, at: Date.now() + i })?.id).filter(Boolean);
  haptic(2); commit();
  toast(`${c.icon || '🍱'} ${c.name} · ${protein(today())} g protein today`, () => { for (const id of ids) removeEvent(id); commit(); });
};
let cbD = null; // { pick: Set of meal ids, name, icon }
ACT['cb-new'] = () => { const ms = meals(today()); const H = new Date().getHours(); cbD = { pick: new Set(ms.slice(-3).map(m => m.id)), name: H < 11 ? 'My breakfast' : H < 16 ? 'My lunch' : 'My dinner', icon: H < 11 ? '🍳' : '🍱' }; openSheet(cbView); };
function cbView() {
  if (!cbD) return ''; const ms = meals(today()), P = ms.filter(m => cbD.pick.has(m.id));
  return `<h3>Save a combo</h3><p class="lead">Pick what goes in it. One tap logs all of it next time.</p>
    <div class="card flush" data-key="cb-ms">${ms.map(m => `<button class="row${cbD.pick.has(m.id) ? ' on done' : ''}" data-act="cb-pick" data-id="${m.id}"><span class="chk">${CHECK}</span><span class="grow"><div class="t">${h(m.name)}</div><div class="s num">${f1(+m.p || 0)} g · ${K(+m.kcal || 0)} kcal</div></span></button>`).join('')}</div>
    <label class="field"><span>Name</span><input class="in" data-in="cb-name" value="${h(cbD.name)}" maxlength="30"></label>
    <div class="chips flat">${['🍳', '🥣', '🍱', '🍛', '🥤', '🥜', '🌙'].map(i => `<button class="chip${cbD.icon === i ? ' on' : ''}" data-act="cb-icon" data-v="${i}">${i}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:14px" data-act="cb-save"${P.length ? '' : ' disabled'}>Save · ${P.length} items · ${f1(P.reduce((a, m) => a + (+m.p || 0), 0))} g protein</button>`;
}
ACT['cb-pick'] = el => { if (!cbD) return; const id = el.dataset.id; if (cbD.pick.has(id)) cbD.pick.delete(id); else cbD.pick.add(id); haptic(); refreshSheet(); };
INPUT['cb-name'] = el => { if (cbD) cbD.name = el.value; };
ACT['cb-icon'] = el => { if (!cbD) return; cbD.icon = el.dataset.v; haptic(); refreshSheet(); };
ACT['cb-save'] = () => {
  if (!cbD) return; const ms = meals(today()).filter(m => cbD.pick.has(m.id)); if (!ms.length) return;
  const name = (document.querySelector('[data-in="cb-name"]')?.value || cbD.name || 'Combo').trim().slice(0, 30);
  const items = ms.map(m => { const f = m.f ? foodBy(m.f) : null; return f ? mealFields(f) : { name: m.name, p: +m.p || 0, kcal: +m.kcal || 0, cb: +m.cb || 0, ft: +m.ft || 0, ...(m.f ? { f: m.f } : {}) }; });
  S.lists.combos = [...combos(), { id: uid(), name, icon: cbD.icon, items }]; touch('lists'); cbD = null; haptic(2); commit(); closeSheet(); toast(`${name} saved · one tap from now on`);
};
ACT['cb-edit'] = () => openSheet(() => `<h3>Your combos</h3><div class="card flush" data-key="cb-ed">${combos().map(c => `<div class="row"><span class="em">${h(c.icon || '🍱')}</span><span class="grow"><div class="t">${h(c.name)}</div><div class="s">${h(c.items.map(x => x.name).join(' + '))}</div></span><button class="btn sm danger" data-act="cb-del" data-id="${c.id}">Remove</button></div>`).join('') || '<div class="row"><span class="grow s">None left.</span></div>'}</div><button class="btn primary block" style="margin-top:12px" data-act="sp-done">Done</button>`);
ACT['cb-del'] = el => { const c = combos().find(x => x.id === el.dataset.id); if (!c) return; S.lists.combos = combos().filter(x => x !== c); touch('lists'); haptic(); commit(); refreshSheet(); toast(`Removed · ${c.name}`, () => { S.lists.combos = [...combos(), c]; touch('lists'); commit(); }); };

/* ---------- supplements ---------- */
// S.lists.supps: [{ id, name, icon, food? (logs that food too) }]; taken = day.c['sp:<id>'].
export const SUPP_PRE = [{ id: 'creatine', name: 'Creatine 5 g', icon: '⚡' }, { id: 'vitd', name: 'Vitamin D3', icon: '☀️' }, { id: 'omega', name: 'Fish oil', icon: '🐟' }, { id: 'multi', name: 'Multivitamin', icon: '💊' }, { id: 'whey', name: 'Whey scoop', icon: '🥤', food: 'lib:whey' }, { id: 'iron', name: 'Iron + folic', icon: '🩸' }];
export const supps = () => S.lists.supps || [];
const took = (d, id) => !!peekDay(d)?.c?.[`sp:${id}`];
export const suppStreak = (id, d = today()) => { let n = 0; for (let i = took(d, id) ? 0 : 1; i < 400; i++) { if (took(addDays(d, -i), id)) n++; else break; } return n; };
export function suppsCard() {
  const L = supps(), d = today();
  if (!L.length) return `<button class="card tap slim" data-key="sp-empty" data-act="sp-edit"><span class="em">⚡</span><span class="grow"><b>Supplements</b> <span class="muted">Creatine works when it's every day. Tick it here and keep the streak.</span></span><span class="faint">›</span></button>`;
  return `${sec('Supplements today', 'sp-sec', '<button class="link" data-act="sp-edit">Edit</button>')}<div class="chips sp" data-key="sp">${L.map(x => { const on = took(d, x.id), n = suppStreak(x.id); return `<button class="chip${on ? ' on' : ''}" data-act="sp-tick" data-id="${x.id}">${h(x.icon)} ${h(x.name)}${n >= 2 ? ` · 🔥${n}` : ''}</button>`; }).join('')}</div>`;
}
ACT['sp-tick'] = el => {
  const d = today(), id = el.dataset.id, x = supps().find(y => y.id === id); if (!x) return; const r = day(d), k = `sp:${id}`;
  if (r.c[k]) { delete r.c[k]; if (r.c[`spm:${id}`]) { removeEvent(r.c[`spm:${id}`]); delete r.c[`spm:${id}`]; } }
  else { r.c[k] = 1; const f = x.food && foodBy(x.food); if (f) { const e = addEvent('meal', 1, mealFields(f)); if (e) r.c[`spm:${id}`] = e.id; } }
  stampDay(d); haptic(r.c[k] ? 2 : 1); commit();
  if (r.c[k]) { const n = suppStreak(id); toast(`${x.icon} ${x.name}${n >= 2 ? ` · ${n} days in a row` : ''}${x.food ? ` · ${protein(d)} g protein today` : ''}`); }
};
ACT['sp-edit'] = () => openSheet(spView);
function spView() {
  const L = supps(), have = new Set(L.map(x => x.id));
  return `<h3>Supplements</h3><p class="lead">Tick the ones you take. Whey logs as food too, so its protein counts.</p>
    <div class="card flush" data-key="sp-l">${[...SUPP_PRE, ...L.filter(x => !SUPP_PRE.some(p => p.id === x.id))].map(x => `<button class="row${have.has(x.id) ? ' on done' : ''}" data-act="sp-tog" data-id="${x.id}"><span class="chk">${CHECK}</span><span class="em">${h(x.icon)}</span><span class="grow"><div class="t">${h(x.name)}</div>${x.food ? '<div class="s">Logs 1 scoop: 24 g protein</div>' : ''}</span></button>`).join('')}
      <div class="row"><span class="em faint">＋</span><input class="in" data-in="sp-n" maxlength="30" placeholder="Your own: Zinc, Ashwagandha…"><button class="btn sm" data-act="sp-add">Add</button></div></div>
    <button class="btn primary block" style="margin-top:12px" data-act="sp-done">Done</button>`;
}
ACT['sp-tog'] = el => { const id = el.dataset.id, L = supps(), p = SUPP_PRE.find(x => x.id === id) || L.find(x => x.id === id); S.lists.supps = L.some(x => x.id === id) ? L.filter(x => x.id !== id) : [...L, { ...p }]; touch('lists'); haptic(); commit(); refreshSheet(); };
ACT['sp-add'] = () => { const n = (document.querySelector('[data-in="sp-n"]')?.value || '').trim(); if (!n) return; S.lists.supps = [...supps(), { id: uid(), name: n.slice(0, 30), icon: '💊' }]; touch('lists'); haptic(); commit(); refreshSheet(); };
ACT['sp-done'] = () => closeSheet();

/* ---------- shopping: this week's protein gap as a list ---------- */
// Hostel-friendly: no fridge needed for most. Protein per unit, rough price (₹) per unit.
const SHOP = [['eggs', '🥚', 'Eggs', 'egg', 6, 7, 21], ['soya', '🫘', 'Soya chunks', '100 g', 52, 18, 4], ['peanut', '🥜', 'Roasted peanuts', '100 g', 26, 16, 5], ['chana', '🟤', 'Roasted chana', '100 g', 19, 12, 5], ['milk', '🥛', 'Milk', '500 ml', 16, 30, 7], ['curd', '🥣', 'Curd', '400 g', 14, 35, 4], ['paneer', '🧀', 'Paneer', '200 g', 36, 90, 2], ['whey', '🥤', 'Whey', 'scoop', 24, 60, 7]];
export function shopPlan(d = today()) {
  // Only days logged in full (2+ meals) count; with fewer than 3 of those, assume 3 mess meals (≈48 g).
  const goal = +S.settings.proteinGoal || 140, L = days(14, d).filter(x => meals(x).length >= 2 && x !== d).slice(-7), est = L.length < 3;
  const avgP = est ? 48 : L.reduce((a, x) => a + protein(x), 0) / L.length, gapDay = Math.max(0, goal - avgP), gap = Math.round(gapDay * 7);
  const pick = (S.lists.shopPick || ['eggs', 'soya', 'peanut', 'milk']).map(id => SHOP.find(s => s[0] === id)).filter(Boolean);
  // Fill the week's gap: each item up to its weekly cap, in your order.
  let left = gap; const items = [];
  for (const [id, icon, name, unit, p, rs, cap] of pick) { if (left <= 0) break; const n = Math.min(cap, Math.ceil(left / p)); if (n > 0) { items.push({ id, icon, name, unit, n, p: n * p, rs: n * rs }); left -= n * p; } }
  return { goal, est, avgP: Math.round(avgP), logged: L.length, gapDay: Math.round(gapDay), gap, items, cost: items.reduce((a, x) => a + x.rs, 0), short: Math.max(0, left) };
}
const qty = x => x.unit === 'egg' ? `${x.n} eggs` : x.unit === 'scoop' ? `${x.n} scoops of whey` : `${x.n} × ${x.unit} ${x.name.toLowerCase()}`;
const wk = (d = today()) => addDays(d, -((parseD(d).getDay() + 6) % 7));
SECTIONS.shop = { title: () => 'Protein shopping', render() {
  const P = shopPlan(), have = S.lists.shopHave?.wk === wk() ? S.lists.shopHave.v || {} : {}, pick = S.lists.shopPick || ['eggs', 'soya', 'peanut', 'milk'];
  return `${card(`<p style="margin:0;line-height:1.5">${P.est ? `Fewer than 3 days logged in full, so this assumes 3 mess meals a day (about ${P.avgP} g of your ${P.goal} g).` : `On the ${P.logged} days you logged in full you averaged <b>${P.avgP} g</b> protein of ${P.goal}.`} ${P.gap ? `That's <b>${P.gap} g</b> short over a week.` : 'You\'re at your goal: keep the stock.'}</p>`, 'sh-sum')}
    ${P.items.length ? `${sec('This week', 'sh-l', `≈ ₹${K(P.cost)}`)}<div class="card flush" data-key="sh-list">${P.items.map(x => `<button class="row${have[x.id] ? ' on done' : ''}" data-act="sh-have" data-id="${x.id}"><span class="chk">${CHECK}</span><span class="em">${x.icon}</span><span class="grow"><div class="t">${h(qty(x))}</div><div class="s num">+${x.p} g protein · ≈ ₹${x.rs}</div></span></button>`).join('')}</div>
      <div class="btns" style="margin-top:10px" data-key="sh-b"><button class="btn" data-act="sh-share">Share the list</button></div>
      ${P.short ? `<p class="hint warn-t">Still ${P.short} g short: add another item below.</p>` : `<p class="hint">That's about ${Math.round(P.gap / 7)} g more a day, spread over the week.</p>`}` : ''}
    ${sec('What you buy', 'sh-p', 'in this order')}<div class="chips" data-key="sh-pick">${SHOP.map(s => `<button class="chip${pick.includes(s[0]) ? ' on' : ''}" data-act="sh-pick" data-id="${s[0]}">${s[1]} ${s[2]} · ${s[4]} g/${s[3]}</button>`).join('')}</div>
    ${note('Prices are rough local ones. Mess dal and rice carry about 15–20 g a meal; this list fills what\'s left. Eggs and soya are the cheapest protein per rupee.')}
    ${related([['fuel', null, '🍛', 'Fuel'], ['weight', null, '⚖️', 'Weight']])}`;
} };
ACT['sh-have'] = el => { const w = wk(), H = S.lists.shopHave?.wk === w ? { ...S.lists.shopHave.v } : {}; H[el.dataset.id] = !H[el.dataset.id]; S.lists.shopHave = { wk: w, v: H }; touch('lists'); haptic(); commit(); };
ACT['sh-pick'] = el => { const id = el.dataset.id, L = S.lists.shopPick || ['eggs', 'soya', 'peanut', 'milk']; S.lists.shopPick = L.includes(id) ? L.filter(x => x !== id) : [...L, id]; touch('lists'); haptic(); commit(); };
ACT['sh-share'] = async () => {
  const P = shopPlan(), txt = `Protein shopping\n${P.items.map(x => `• ${qty(x)}`).join('\n')}`;
  try { if (navigator.share) { await navigator.share({ text: txt }); return; } await navigator.clipboard.writeText(txt); toast('Copied'); } catch { /* cancelled */ }
};

/* ---------- measurements ---------- */
const MEAS = [['arm', 'Arm', 'flexed, widest'], ['chest', 'Chest', 'at the nipples'], ['waist', 'Waist', 'at the navel, relaxed'], ['thigh', 'Thigh', 'widest']];
const measOn = d => peekDay(d)?.meas || null;
export function measHist(n = 365) { const out = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(today(), -i), m = measOn(d); if (m && Object.values(m).some(v => v)) out.push({ d, m }); } return out; }
const firstOf = (H, k) => H.find(x => +x.m[k])?.m[k], lastOf = (H, k) => [...H].reverse().find(x => +x.m[k])?.m[k];
export function measVerdict(H = measHist()) {
  if (H.length < 2) return null; const ch = k => (+lastOf(H, k) || 0) - (+firstOf(H, k) || 0);
  const a = ch('arm'), c = ch('chest'), w = ch('waist');
  if (!firstOf(H, 'waist')) return null;
  if ((a > 0.3 || c > 0.5) && w <= 1) return { k: 'ok', text: `Arm ${a >= 0 ? '+' : ''}${f1(a)} cm, chest ${c >= 0 ? '+' : ''}${f1(c)} cm, waist ${w >= 0 ? '+' : ''}${f1(w)} cm: that's muscle going on.` };
  if (w > 2 && w > a + c) return { k: 'fast', text: `Waist up ${f1(w)} cm, more than arm and chest together: the surplus is a little high. 150–200 kcal less a day.` };
  return { k: 'flat', text: `Small changes so far (arm ${a >= 0 ? '+' : ''}${f1(a)}, waist ${w >= 0 ? '+' : ''}${f1(w)} cm). Give it 4 weeks of training and the Fuel target.` };
}
export function measCard() {
  const d = today(), m = measOn(d) || {}, H = measHist(), last = [...H].reverse().find(x => x.d !== d), V = measVerdict(H);
  return `${sec('Measurements · cm, once a week', 'ms-sec', last ? `last ${fmtDay(last.d)}` : '')}${card(`<div class="ms-g">${MEAS.map(([k, n, where]) => `<label class="ms-f"><span>${n}<small>${where}</small></span><input class="in sm" type="number" step="0.1" inputmode="decimal" data-ch="ms" data-k="${k}" value="${m[k] ?? ''}" placeholder="${last?.m[k] ?? ''}">${firstOf(H, k) && lastOf(H, k) && H.length >= 2 ? `<em class="num ${(+lastOf(H, k) - +firstOf(H, k)) >= 0 ? 'good-t' : 'faint'}">${(+lastOf(H, k) - +firstOf(H, k)) >= 0 ? '+' : ''}${f1(+lastOf(H, k) - +firstOf(H, k))}</em>` : ''}</label>`).join('')}</div>
    ${V ? `<p class="hint ${V.k === 'ok' ? 'good-t' : V.k === 'fast' ? 'warn-t' : ''}" style="margin:10px 0 0">${h(V.text)}</p>` : '<p class="hint" style="margin:10px 0 0">Same tape, same spot, Sunday morning. The scale can\'t tell muscle from fat; the tape and a photo can.</p>'}`, 'ms')}`;
}
CHANGE.ms = el => { const d = today(), r = day(d), v = parseFloat(el.value); r.meas = { ...(r.meas || {}) }; if (v >= 10 && v <= 200) r.meas[el.dataset.k] = Math.round(v * 10) / 10; else delete r.meas[el.dataset.k]; stampDay(d); haptic(); commit(); };

/* ---------- progress photos: this phone only ---------- */
const DB = 'daypulse-photos';
const db = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('p', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('p', mode), s = t.objectStore('p'), r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); };
let photos = null; // [{ id, d, at, url }]
async function loadPhotos() { try { const all = await tx('readonly', s => s.getAll()); photos = (all || []).sort((a, b) => a.at - b.at).map(p => ({ id: p.id, d: p.d, at: p.at, url: p.data })); } catch { photos = []; } commit(); }
// Shrunk to 900 px on the long side, JPEG: about 100 KB each.
const shrink = file => new Promise((ok, no) => { const img = new Image(), u = URL.createObjectURL(file); img.onload = () => { const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8)); }; img.onerror = no; img.src = u; });
export function photosCard() {
  if (photos == null) { loadPhotos(); return ''; }
  const first = photos[0], last = photos[photos.length - 1], blur = S.settings.stealth ? ' blur' : '';
  return `${sec('Progress photos', 'ph-sec', 'on this phone only')}${card(`${photos.length >= 2 ? `<div class="ph-cmp${blur}" data-key="ph-cmp"><figure><img src="${first.url}" alt="First photo, ${fmtDay(first.d)}"><figcaption>${fmtDay(first.d)}</figcaption></figure><figure><img src="${last.url}" alt="Latest photo, ${fmtDay(last.d)}"><figcaption>${fmtDay(last.d)}</figcaption></figure></div>` : ''}
    ${photos.length ? `<div class="ph-row${blur}" data-key="ph-row">${[...photos].reverse().slice(0, 8).map(p => `<button class="ph-t" data-act="ph-open" data-id="${p.id}"><img src="${p.url}" alt="${fmtDay(p.d)}"></button>`).join('')}</div>` : ''}
    <label class="btn block ph-add"><input type="file" accept="image/*" capture="environment" data-ch="ph-add" hidden>📷 ${photos.length ? 'Add this week\'s' : 'Take the first one'}</label>
    <p class="hint" style="margin:8px 0 0">Same spot, same light, every 2 weeks. Saved only on this phone: never synced, never in an export. ${S.settings.stealth ? 'Stealth is on: they\'re blurred.' : ''}</p>`, 'ph')}`;
}
CHANGE['ph-add'] = async el => {
  const f = el.files?.[0]; if (!f) return;
  try { const data = await shrink(f), p = { id: uid(), d: today(), at: Date.now(), data }; await tx('readwrite', s => s.put(p)); haptic(2); toast('Photo saved on this phone'); await loadPhotos(); }
  catch { toast('Couldn\'t read that photo'); }
};
let phOpen = null;
ACT['ph-open'] = async el => { phOpen = el.dataset.id; openSheet(() => { const p = photos?.find(x => x.id === phOpen); return p ? `<h3>${fmtDay(p.d)}</h3><img class="ph-big" src="${p.url}" alt="Progress photo"><button class="btn danger block" data-act="ph-del" data-id="${p.id}">Delete it</button>` : ''; }, { onClose: () => { phOpen = null; } }); };
ACT['ph-del'] = async el => { if (!(await askConfirm({ title: 'Delete this photo? It only exists on this phone.', confirmLabel: 'Delete', danger: true }))) return; await tx('readwrite', s => s.delete(el.dataset.id)); closeSheet(); await loadPhotos(); toast('Deleted'); };
