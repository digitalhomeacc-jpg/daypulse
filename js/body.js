// The body side of the goal: a lean bulk you can measure (targets from your own body, food with
// macros, a weight pace that says when to eat more), and a gym log that says what to lift next.
import { S, today, addDays, dayOf, peekDay, day, stampDay, meals, touch, hkFood } from './core.js';

/* ---------- body & targets ---------- */
export const ACTS = [[1.375, 'Light', 'Desk days, little walking'], [1.55, 'Moderate', 'Ward work + gym 3–4 days'], [1.725, 'High', 'On your feet all duty + gym 5–6 days']];
export const SURPLUS = [[250, 'Slow', '~0.25 kg a week'], [350, 'Lean bulk', '~0.35 kg a week'], [500, 'Faster', '~0.5 kg a week']];
export const bodyOf = () => S.settings.body || {};
export const weightOn = d => { const v = peekDay(d)?.weight ?? S.health?.[d]?.weight; return v == null || v === '' ? null : +v; };
export function latestWeight(n = 60) { for (let i = 0; i < n; i++) { const d = addDays(today(), -i), v = weightOn(d); if (v) return { d, v }; } return null; }
// Mifflin-St Jeor for what you burn; protein 2 g per kg; fat a quarter of the energy; carbs the rest.
export function targets() {
  const b = bodyOf(), w = latestWeight();
  if (!(+b.h >= 120) || !(+b.age >= 14) || !w) return null;
  const bmr = 10 * w.v + 6.25 * b.h - 5 * b.age + (b.sex === 'f' ? -161 : 5), tdee = bmr * (+b.act || 1.55);
  const surplus = b.surplus != null ? +b.surplus : 350, kc = Math.round((tdee + surplus) / 50) * 50;
  const p = Math.round(w.v * 2), f = Math.round(kc * 0.25 / 9), c = Math.max(0, Math.round((kc - p * 4 - f * 9) / 4));
  return { w: w.v, bmr: Math.round(bmr), tdee: Math.round(tdee), surplus, kcal: kc, p, f, c, bmi: bmiOf(w.v) };
}
export const bmiOf = (w = latestWeight()?.v) => { const hh = +bodyOf().h; return w && hh >= 120 ? w / ((hh / 100) ** 2) : null; };
// Asian-Indian cut-offs (23 = overweight).
export const bmiLabel = b => b == null ? '' : b < 16 ? 'Severely underweight' : b < 18.5 ? 'Underweight' : b < 23 ? 'Healthy' : b < 25 ? 'Overweight' : 'Obese';
export const kcalGoal = () => +S.settings.kcalGoal || targets()?.kcal || null;
// A meal's macro; meals logged before 9.5 had none, so they take the food's own.
export const macro = (e, k) => +(e[k] ?? (S.lists.foods.find(f => f.id === e.f) || libFood(e.f) || {})[k] ?? 0) || 0;
export const carbs = d => Math.round(meals(d).reduce((a, e) => a + macro(e, 'cb'), 0) + hkFood(d, 'cb'));
export const fat = d => Math.round(meals(d).reduce((a, e) => a + macro(e, 'ft'), 0) + hkFood(d, 'ft'));
export const macroGoals = () => { const t = targets(), kg = kcalGoal(), pg = +S.settings.proteinGoal || 140; if (!kg) return null; const f = Math.round(kg * 0.25 / 9); return { kcal: kg, p: pg, f, c: Math.max(0, Math.round((kg - pg * 4 - f * 9) / 4)), t }; };

/* ---------- weight pace ---------- */
// kg a week over the last 3 weeks, fitted through every weigh-in (one bad morning doesn't swing it).
export function pace(n = 21) {
  const pts = []; for (let i = n - 1; i >= 0; i--) { const v = weightOn(addDays(today(), -i)); if (v != null) pts.push([n - 1 - i, v]); }
  if (pts.length < 4 || pts[pts.length - 1][0] - pts[0][0] < 7) return null;
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0), sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  return { kgWk: sxx ? sxy / sxx * 7 : 0, n: pts.length, days: pts[pts.length - 1][0] - pts[0][0] + 1 };
}
// Gaining (the goal is above you): 0.2–0.6 kg a week is on pace. Losing: 0.25–0.75.
export function paceVerdict() {
  const pc = pace(), w = latestWeight(), g = +S.settings.weightGoal || null;
  if (!pc || !w) return null;
  const dir = g && g < w.v - 0.3 ? -1 : 1, r = pc.kgWk * dir, left = g ? Math.abs(g - w.v) : null;
  const eta = left != null && left > 0.3 && r > 0.05 ? Math.ceil(left / r) : null;
  const sg = x => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
  if (dir > 0) {
    if (r < 0.15) return { k: 'slow', add: 250, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: not gaining. Eat about 250 kcal more a day: a glass of milk and a banana, or one more roti meal.` };
    if (r <= 0.6) return { k: 'ok', add: 0, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: on pace for a lean bulk (0.25–0.5 kg a week is mostly muscle with training).` };
    return { k: 'fast', add: -200, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: faster than a lean bulk, so more of it is fat. About 200 kcal less a day.` };
  }
  if (r < 0.2) return { k: 'slow', add: -250, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: not losing. About 250 kcal less a day.` };
  if (r <= 0.75) return { k: 'ok', add: 0, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: a steady cut.` };
  return { k: 'fast', add: 200, kgWk: pc.kgWk, eta, text: `${sg(pc.kgWk)} kg a week: too fast, muscle goes with it. About 200 kcal more a day.` };
}

/* ---------- food ---------- */
// Indian food library: one serving each. p g protein, kcal, cb g carbs, ft g fat. Approximate (IFCT
// and label values); a mess's oil varies, so treat mess dishes as ±20%.
export const FOOD_LIB = [
  ['Mess & meals', [
    ['thali', '🍛', 'Mess thali (dal, rice, 2 roti, sabzi)', 18, 650, 100, 16, 1],
    ['roti', '🫓', 'Roti / chapati (1)', 3, 110, 18, 3],
    ['rice', '🍚', 'Rice (1 cup cooked)', 4, 200, 44, 0.5],
    ['dal', '🥣', 'Dal (1 bowl)', 9, 180, 25, 5],
    ['rajma', '🫘', 'Rajma / chole (1 bowl)', 12, 280, 40, 7],
    ['sabzi', '🥬', 'Sabzi (1 bowl)', 3, 150, 14, 9],
    ['paneerc', '🧀', 'Paneer curry (1 bowl)', 16, 360, 10, 26, 1],
    ['chickc', '🍗', 'Chicken curry (1 bowl)', 30, 330, 8, 20, 1],
    ['egcurry', '🥚', 'Egg curry (2 eggs)', 14, 280, 8, 20],
    ['biryani', '🍛', 'Chicken biryani (1 plate)', 28, 700, 85, 24, 1],
    ['khichdi', '🥣', 'Khichdi (1 bowl)', 9, 300, 50, 6, 1],
  ]],
  ['Breakfast', [
    ['poha', '🍛', 'Poha (1 plate)', 5, 270, 45, 8],
    ['upma', '🥣', 'Upma (1 plate)', 6, 250, 38, 8],
    ['idli', '⚪', 'Idli (3) + sambar', 9, 280, 52, 3, 1],
    ['dosa', '🫓', 'Masala dosa', 7, 390, 55, 15, 1],
    ['paratha', '🫓', 'Aloo paratha + curd', 9, 380, 50, 15, 1],
    ['omelette', '🍳', 'Omelette (3 eggs)', 18, 270, 2, 20],
    ['bread', '🍞', 'Bread (2 slices) + PB', 12, 340, 32, 18],
    ['oats', '🥣', 'Oats (50 g) with milk', 15, 340, 45, 11],
  ]],
  ['Protein', [
    ['egg', '🥚', 'Boiled egg (1)', 6, 78, 0.6, 5],
    ['milk', '🥛', 'Milk (1 glass)', 8, 150, 12, 8],
    ['curd', '🥣', 'Curd (1 bowl)', 7, 120, 9, 6],
    ['whey', '🥤', 'Whey (1 scoop) in water', 24, 120, 3, 1.5],
    ['soya', '🫘', 'Soya chunks (50 g dry)', 26, 170, 17, 0.5],
    ['paneer100', '🧀', 'Paneer (100 g)', 18, 265, 4, 20],
    ['chicken100', '🍗', 'Chicken breast (100 g cooked)', 31, 165, 0, 4],
    ['sprouts', '🌱', 'Sprouts chaat (1 bowl)', 10, 150, 22, 2],
  ]],
  ['Snacks & add-ons', [
    ['banana', '🍌', 'Banana (1)', 1.3, 105, 27, 0.4],
    ['pb', '🥜', 'Peanut butter (2 tbsp)', 8, 190, 7, 16],
    ['peanuts', '🥜', 'Peanuts (handful, 30 g)', 7.5, 170, 5, 14],
    ['chana', '🫘', 'Roasted chana (50 g)', 10, 180, 30, 3],
    ['dates', '🌴', 'Dates (4)', 1, 110, 30, 0],
    ['ghee', '🧈', 'Ghee (1 tsp)', 0, 45, 0, 5],
    ['lassi', '🥛', 'Sweet lassi (1 glass)', 8, 260, 40, 7],
    ['chai', '☕', 'Chai with sugar', 2, 90, 14, 3],
    ['samosa', '🥟', 'Samosa (1)', 4, 260, 30, 14],
  ]],
].map(([g, items]) => [g, items.map(([id, icon, name, p, kcal, cb, ft, meal]) => ({ id: `lib:${id}`, icon, name, p, kcal, cb, ft, meal: !!meal }))]);
export const libFood = id => FOOD_LIB.flatMap(x => x[1]).find(f => f.id === id) || null;
export const mealFields = f => ({ f: f.id, name: f.name, p: +f.p || 0, kcal: +f.kcal || 0, cb: +f.cb || 0, ft: +f.ft || 0, meal: !!f.meal });
// What's on the plate today that Apple Health hasn't had yet: "kcal|protein|carbs|fat".
export const unsent = d => meals(d).filter(e => !e.hs);
export function healthText(list) {
  const s = k => Math.round(list.reduce((a, e) => a + (k === 'cb' || k === 'ft' ? macro(e, k) : +e[k] || 0), 0));
  return `${s('kcal')}|${s('p')}|${s('cb')}|${s('ft')}`;
}

/* ---------- the gym ---------- */
// t: c = compound (heavier, 6–10), a = accessory (10–15). inc = kg to add once every set hits the
// top of the range. bw = bodyweight (reps first, then added kg).
export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core'];
export const EX = [
  ['bench', 'Bench press', 'Chest', 2.5, 6, 10], ['incdb', 'Incline DB press', 'Chest', 2, 8, 12], ['pushup', 'Push-up', 'Chest', 2.5, 8, 20, 1], ['dips', 'Dips', 'Chest', 2.5, 6, 12, 1], ['fly', 'Pec deck / fly', 'Chest', 2.5, 10, 15],
  ['row', 'Barbell row', 'Back', 2.5, 6, 10], ['pullup', 'Pull-up', 'Back', 2.5, 4, 10, 1], ['pulldown', 'Lat pulldown', 'Back', 2.5, 8, 12], ['cablerow', 'Seated cable row', 'Back', 2.5, 8, 12], ['dl', 'Deadlift', 'Back', 5, 4, 8],
  ['ohp', 'Overhead press', 'Shoulders', 2.5, 6, 10], ['dbsp', 'DB shoulder press', 'Shoulders', 2, 8, 12], ['lateral', 'Lateral raise', 'Shoulders', 1, 12, 20], ['facepull', 'Face pull', 'Shoulders', 2.5, 12, 20],
  ['curl', 'Biceps curl', 'Arms', 1, 8, 12], ['hammer', 'Hammer curl', 'Arms', 1, 8, 12], ['pushdown', 'Triceps pushdown', 'Arms', 2.5, 10, 15], ['ohext', 'Overhead triceps extension', 'Arms', 2, 10, 15],
  ['squat', 'Back squat', 'Legs', 2.5, 5, 8], ['legpress', 'Leg press', 'Legs', 5, 10, 15], ['rdl', 'Romanian deadlift', 'Legs', 2.5, 8, 12], ['lunge', 'DB lunge', 'Legs', 2, 8, 12], ['legcurl', 'Leg curl', 'Legs', 2.5, 10, 15], ['legext', 'Leg extension', 'Legs', 2.5, 10, 15], ['calf', 'Calf raise', 'Legs', 2.5, 12, 20],
  ['hlr', 'Hanging leg raise', 'Core', 2.5, 8, 15, 1], ['crunch', 'Cable crunch', 'Core', 2.5, 10, 15],
].map(([id, n, m, inc, lo, hi, bw]) => ({ id, n, m, inc, lo, hi, bw: !!bw }));
export const exOf = id => EX.find(x => x.id === id) || (S.lists.lifts || []).find(x => x.id === id) || null;
export const allEx = () => [...EX, ...(S.lists.lifts || [])];
// A beginner-friendly upper/lower split (4 days), or full body (3 days). Next = the one after your last.
export const PLANS = [
  ['ua', 'Upper A', ['bench', 'row', 'ohp', 'pulldown', 'curl', 'pushdown']],
  ['la', 'Lower A', ['squat', 'rdl', 'legpress', 'legcurl', 'calf', 'hlr']],
  ['ub', 'Upper B', ['incdb', 'pullup', 'dbsp', 'cablerow', 'lateral', 'hammer']],
  ['lb', 'Lower B', ['dl', 'lunge', 'legext', 'legcurl', 'calf', 'crunch']],
  ['fb', 'Full body', ['squat', 'bench', 'row', 'ohp', 'curl', 'hlr']],
];
// Your own routines: [{ id, name, items: [{ x, sets, reps, kg }] }]. They come before the built-in plans.
export const routines = () => S.lists.gplans || [];
export const planList = () => [...routines().filter(r => r.items?.length).map(r => [`u:${r.id}`, r.name, r.items.map(i => i.x), r]), ...PLANS];
export const planOf = k => planList().find(p => p[0] === k) || null;
export function saveRoutine(R) {
  const L = routines().slice(), i = L.findIndex(x => x.id === R.id), clean = { id: R.id, name: (R.name || 'My routine').trim().slice(0, 40), items: R.items.filter(x => exOf(x.x)).map(x => ({ x: x.x, sets: Math.max(1, Math.min(10, +x.sets || 3)), reps: Math.max(1, Math.min(50, +x.reps || 10)), kg: x.kg === '' || x.kg == null ? null : +x.kg })) };
  if (i >= 0) L[i] = clean; else L.push(clean);
  S.lists.gplans = L; touch('lists'); return clean;
}
export function deleteRoutine(id) { S.lists.gplans = routines().filter(x => x.id !== id); touch('lists'); }
// The target for an exercise in a routine: the weight goes up once every set reached the reps.
export function targetSet(x, t, d = today()) {
  const E = exOf(x) || { inc: 2.5 }, L = lastSets(x, d);
  if (!L) return { kg: t.kg ?? null, reps: t.reps, why: t.kg != null ? `${t.sets} × ${t.reps} at ${fmtKg(t.kg)} kg` : `First time: a weight you can do ${t.reps} times with 2 to spare` };
  const top = Math.max(...L.s.map(s => +s[0] || 0)), work = L.s.filter(s => (+s[0] || 0) === top), all = work.length >= t.sets && work.every(s => (+s[1] || 0) >= t.reps);
  if (all && !(E.bw && !top)) return { kg: r25(top + E.inc, E.inc >= 2.5 ? 1.25 : 0.5), reps: t.reps, up: true, why: `All ${t.sets} sets hit ${t.reps} last time (${shortDay(L.d)}): +${E.inc} kg` };
  return { kg: top, reps: t.reps, why: `Same ${top ? `${fmtKg(top)} kg` : 'bodyweight'} as ${shortDay(L.d)}: ${t.sets} × ${t.reps}` };
}
export const gymOn = d => peekDay(d)?.gym || [];
export const setsOn = d => gymOn(d).reduce((a, x) => a + (x.s || []).length, 0);
export const volOn = d => Math.round(gymOn(d).reduce((a, x) => a + (x.s || []).reduce((b, s) => b + (+s[0] || 0) * (+s[1] || 0), 0), 0));
// The plan you did last, and the one that comes next in the rotation.
export function nextPlan(d = today()) {
  const U = routines().filter(r => r.items?.length);
  for (let i = 0; i < 60; i++) { const x = addDays(d, -i), r = peekDay(x); if (r?.gymT && setsOn(x)) { if (i === 0) return planOf(r.gymT) || PLANS[0];
    if (U.length) { const j = U.findIndex(u => `u:${u.id}` === r.gymT); return planOf(`u:${U[(j + 1) % U.length].id}`); } // your own rotation, in your order
    const k = r.gymT === 'fb' ? 'fb' : ['ua', 'la', 'ub', 'lb'][(['ua', 'la', 'ub', 'lb'].indexOf(r.gymT) + 1) % 4]; return PLANS.find(p => p[0] === k); } }
  return U.length ? planOf(`u:${U[0].id}`) : PLANS[0];
}
// The last session (before day d) that had this exercise.
export function lastSets(x, before = today(), n = 120) {
  for (let i = 1; i <= n; i++) { const d = addDays(before, -i), e = gymOn(d).find(y => y.x === x); if (e?.s?.length) return { d, s: e.s }; }
  return null;
}
export const e1rm = (kg, r) => (+kg || 0) * (1 + Math.min(12, +r || 0) / 30);
const best = s => s.reduce((m, x) => Math.max(m, e1rm(x[0], x[1])), 0);
const r25 = (v, step) => Math.round(v / step) * step;
// What to do next: double progression. Hit the top of the range on every set → add weight and go
// back to the bottom; else the same weight, one more rep. Missed the bottom twice running → 10% off.
export function nextSet(x, d = today()) {
  const E = exOf(x) || { inc: 2.5, lo: 8, hi: 12 }, L = lastSets(x, d);
  if (!L) return { kg: null, reps: E.lo, why: E.bw ? `First time: as many clean reps as you can, up to ${E.hi}` : `First time: a weight you could do ${E.lo + 2} times, for ${E.lo}` };
  const top = Math.max(...L.s.map(s => +s[0] || 0)), work = L.s.filter(s => (+s[0] || 0) === top), minR = Math.min(...work.map(s => +s[1] || 0));
  if (minR >= E.hi) return { kg: r25(top + E.inc, E.inc >= 2.5 ? 1.25 : 0.5), reps: E.lo, up: true, why: `Every set hit ${E.hi} last time (${shortDay(L.d)}): ${E.bw && !top ? `add ${E.inc} kg` : `+${E.inc} kg`}, back to ${E.lo}` };
  if (minR < E.lo) {
    const P = lastSets(x, L.d), pTop = P ? Math.max(...P.s.map(s => +s[0] || 0)) : null, pMin = P ? Math.min(...P.s.filter(s => (+s[0] || 0) === pTop).map(s => +s[1] || 0)) : null;
    if (P && pTop === top && pMin < E.lo && top > 0) return { kg: r25(top * 0.9, 1.25), reps: E.lo, down: true, why: `Missed ${E.lo} reps two sessions running: 10% off and build back` };
  }
  const reps = Math.min(E.hi, Math.max(E.lo, minR + 1));
  return { kg: top, reps, why: `Same ${top ? `${fmtKg(top)} kg` : 'bodyweight'} as ${shortDay(L.d)}, aim for ${reps}` };
}
const shortDay = d => { const n = Math.round((Date.parse(today()) - Date.parse(d)) / 864e5); return n === 1 ? 'yesterday' : `${n} days ago`; };
export const fmtKg = v => v == null ? '–' : String(Math.round(v * 100) / 100);
// Best estimated 1-rep max before today, and whether today beat it.
export function prOf(x, d = today()) {
  let before = 0; for (let i = 1; i <= 365; i++) { const e = gymOn(addDays(d, -i)).find(y => y.x === x); if (e?.s?.length) before = Math.max(before, best(e.s)); }
  const now = best(gymOn(d).find(y => y.x === x)?.s || []);
  return { before, now, pr: now > 0 && before > 0 && now > before + 0.01 };
}
// Hard sets a muscle got in the last 7 days (10–20 a week grows it).
export function weekSets(d = today()) {
  const out = Object.fromEntries(MUSCLES.map(m => [m, 0]));
  for (let i = 0; i < 7; i++) for (const e of gymOn(addDays(d, -i))) { const m = exOf(e.x)?.m || 'Other'; out[m] = (out[m] || 0) + (e.s || []).length; }
  return out;
}
// Sessions (days with sets) in the 7 days ending d.
// Gym days in the last 7: sets logged, or 20 min+ on the Strength timer (the same as Doctor mode).
const gymMins = x => S.blocks.filter(b => b.c === 'gym' && dayOf(b.a) === x).reduce((m, b) => m + ((b.b ?? Date.now()) - b.a) / 6e4, 0);
export const sessions7 = (d = today()) => { let n = 0; for (let i = 0; i < 7; i++) { const x = addDays(d, -i); if (setsOn(x) || gymMins(x) >= 20) n++; } return n; };
export function history(x, n = 180) {
  const out = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(today(), -i), e = gymOn(d).find(y => y.x === x); if (e?.s?.length) out.push({ d, s: e.s, e1: best(e.s) }); }
  return out;
}
// Writes go through these so the day is stamped for sync.
export function addSet(x, kg, reps, d = today()) {
  const r = day(d); r.gym = [...(r.gym || [])];
  let e = r.gym.find(y => y.x === x); if (!e) { e = { x, s: [] }; r.gym.push(e); } else { e = { ...e, s: [...e.s] }; r.gym = r.gym.map(y => y.x === x ? e : y); }
  e.s.push([+kg || 0, +reps || 0, Date.now()]); stampDay(d); return e;
}
export function delSet(x, i, d = today()) {
  const r = day(d); r.gym = (r.gym || []).map(y => y.x === x ? { ...y, s: y.s.filter((_, j) => j !== i) } : y); stampDay(d);
}
export function addExercise(x, d = today(), t = null) { const r = day(d); r.gym = r.gym || []; if (!r.gym.some(y => y.x === x)) { r.gym = [...r.gym, { x, s: [], ...(t ? { t } : {}) }]; stampDay(d); } else if (t) { r.gym = r.gym.map(y => y.x === x ? { ...y, t } : y); stampDay(d); } }
export function dropExercise(x, d = today()) { const r = day(d); r.gym = (r.gym || []).filter(y => y.x !== x || y.s.length); stampDay(d); }
export function startPlan(k, d = today()) { const P = planOf(k); if (!P) return; const r = day(d); r.gymT = k;
  if (P[3]) for (const it of P[3].items) addExercise(it.x, d, { sets: it.sets, reps: it.reps, kg: it.kg ?? null });
  else for (const x of P[2]) addExercise(x, d);
  stampDay(d); return P; }
export function addCustomLift(name, m = 'Other') {
  const id = `c:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;
  if (!exOf(id)) { S.lists.lifts = [...(S.lists.lifts || []), { id, n: name.slice(0, 40), m, inc: 2.5, lo: 8, hi: 12 }]; touch('lists'); }
  return id;
}

// What closes today's protein gap: the mess meals still to come (lunch before 3 pm, dinner before
// 10 pm) plus the fewest of your own foods, biggest protein first. Returns null once you're there.
export function proteinPlan(d = today(), now = new Date()) {
  const goal = +S.settings.proteinGoal || 140, have = Math.round(meals(d).reduce((a, e) => a + (+e.p || 0), 0)), gap = goal - have;
  if (gap <= 10) return null;
  const H = now.getHours(), foods = (S.lists.foods || []).filter(f => !f.archived && !f.gone && (+f.p || 0) > 0), mess = foods.find(f => f.meal), eaten = meals(d).filter(e => e.meal).length;
  const out = []; let left = gap;
  if (mess) { const due = (H < 15 && eaten < 1 ? 1 : 0) + (H < 22 && eaten < 2 ? 1 : 0); for (let i = 0; i < due; i++) { out.push({ f: mess, when: i === 0 && H < 15 && eaten < 1 ? 'lunch' : 'dinner' }); left -= +mess.p || 0; } }
  for (const f of foods.filter(f => !f.meal).sort((a, b) => (+b.p || 0) - (+a.p || 0))) { if (left <= 5 || out.length >= 4) break; out.push({ f }); left -= +f.p || 0; }
  return { goal, have, gap, items: out, total: have + out.reduce((a, x) => a + (+x.f.p || 0), 0) };
}
