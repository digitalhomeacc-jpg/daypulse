// Building the body, the parts around the gym and the plate:
// • Meal combos: your usual breakfast (eggs + bread + milk) logged in one tap.
// • Supplements: creatine, vitamin D, fish oil… ticked daily, with a streak (creatine works when it's
//   every day). Whey logs as food, so its protein counts.
// • Shopping: this week's protein gap turned into a hostel-friendly list (eggs, soya, peanuts…).
// • Measurements: arm, chest, waist, thigh once a week; arm and chest up with the waist steady is muscle.
// • Progress photos: stored on this phone only (never synced, never in an export), blurred under Stealth.
import { S, h, today, addDays, fmtDay, parseD, peekDay, day, stampDay, touch, uid, addEvent, removeEvent, meals, protein, kcal } from '../core.js';
import { haptic, toast, openSheet, closeSheet, refreshSheet, CHECK } from '../ui.js';
import { SCREENS, push } from '../nav.js';
import { ACT, CHANGE, INPUT, commit } from '../act.js';
import { card, sec, note, related, f1, group, row, days } from './kit.js';
import { libFood, mealFields } from '../body.js';

const K = n => Math.round(n).toLocaleString('en-IN');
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
SCREENS.shop = { title: () => 'Protein shopping', render() {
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
ACT['ph-open'] = el => { phOpen = el.dataset.id; openSheet(() => { const p = photos?.find(x => x.id === phOpen); return p ? `<h3>${fmtDay(p.d)}</h3><img class="ph-big" src="${p.url}" alt="Progress photo"><button class="btn danger block" data-act="ph-del" data-id="${p.id}">Delete it</button>` : ''; }, { onClose: () => { phOpen = null; } }); };
ACT['ph-del'] = async el => { if (!confirm('Delete this photo? It only exists on this phone.')) return; await tx('readwrite', s => s.delete(el.dataset.id)); closeSheet(); await loadPhotos(); toast('Deleted'); };
