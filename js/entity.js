// One settings sheet for every item (its ⋯): openEntitySettings(type, ref).
//
// Words used everywhere (stored field names stay as they are, for sync, PG27 and the widgets):
//   Category    = a timer/category (stored as `m`, the "moments" list)
//   Focus Set   = a set of items played together on a day (stored as day(d).groups)
//   Routine     = a repeat (stored in S.lists.repeats); its items are its Steps
//   Floor item / Step = one permanent library item (S.lists.floor; onFloor:false = only in routines)
//
// The permanent-item rule: leaving the Floor, a Routine or a Focus Set only changes that membership;
// the item itself goes only through "Delete permanently" (Danger zone), which also clears every
// reference to it (routine steps and items, Focus Sets, today's and future days' times and skips).
import { S, today, day, peekDay, stampDay, touch } from './core.js';
import { toast, haptic, closeSheet, refreshSheet, sheetOpen } from './ui.js';
import { ACT, commit } from './act.js';
import { armedFor, armFor, disarm } from './dd.js';
import { openMenu } from './menu.js';
import { openStepSheet, ownSteps, stepsChanged, taskBy, isRoutine, carry, leftFrom, libOf, libAdd } from './tasks.js';
import { openGroupEdit, restoreGroupTimes } from './groups.js';

/* ---------- open ---------- */
// type: todo | routine | floor | step | set. ref: { d, k } (todo/routine/floor: the task key),
// { d, k: routine key, i } (step: a step of a routine), { id } (step: a library item), { d, id } (set).
export function openEntitySettings(type, ref = {}) {
  const d = ref.d || today();
  if (type === 'set') return openGroupEdit(d, ref.id);
  if (type === 'step') {
    if (ref.id && !ref.k) return openStepSheet(ref.id, null);
    const rp = routineOfKey(ref.k); if (!rp) return;
    const L = ownSteps(rp), i = +ref.i, s = L[i]; if (!s) return;
    // A step that is only a name becomes a library item first, so it has settings of its own.
    let id = s.f || s.ref;
    if (!id || !libOf(id)) { const f = libOf(id) || libAdd(s.n || 'Step'); if (s.icon && s.icon !== '•') f.icon = s.icon; id = f.id; s.f = id; delete s.ref; stepsChanged(rp); touch('lists'); }
    return openStepSheet(id, i, undefined, rp.id);
  }
  const k = ref.k || (type === 'floor' && ref.id ? `f:${ref.id}` : type === 'routine' && ref.id ? `r:${ref.id}` : '');
  if (k) openMenu(d, k);
}
const routineOfKey = k => { const id = String(k || '').replace(/^r:/, ''); return (S.lists.repeats || []).find(x => x.id === id) || null; };
ACT['ent-open'] = el => { haptic(); const ds = el.dataset; openEntitySettings(ds.type, { d: ds.d || today(), k: ds.k, i: ds.i, id: ds.id }); };

/* ---------- references ---------- */
// Today and later: the days whose plan still points at things (past days are history and stay as they were).
const liveDays = () => { const T = today(); return Object.keys(S.days || {}).filter(d => d >= T); };
const PREF = ['l:', 'x:', 'ib:', 'pri:'];
// Every reference to a task key on today and later days: its moved time, skip, inbox, priority, and its
// place in any Focus Set (a set left empty goes too, with its members' times put back).
function clearKey(key) {
  for (const d of liveDays()) {
    const r = S.days[d]; let ch = false;
    for (const p of PREF) if (r.c && `${p}${key}` in r.c) { delete r.c[`${p}${key}`]; ch = true; }
    for (const g of r.groups || []) if (g.keys?.includes(key)) { g.keys = g.keys.filter(x => x !== key); if (g.orig) delete g.orig[key]; ch = true; }
    if (r.groups?.some(g => !g.keys?.length)) { r.groups = r.groups.filter(g => g.keys?.length); ch = true; }
    if (ch) stampDay(d);
  }
}
// Routines a library item is the only step of (it can't be deleted while it is).
export const soleStepOf = id => (S.lists.repeats || []).filter(rp => isRoutine(rp) && (rp.steps?.length ? rp.steps : (rp.items || []).map(f => ({ f }))).every(s => (s.f || s.ref) === id) && (rp.steps?.length || rp.items?.length));

// What deleting it leaves out, said before the second tap.
export function deleteEntity(type, ref) {
  if (type === 'todo') {
    const r = peekDay(ref.d), id = String(ref.k || '').replace(/^t:/, ''), i = (r?.tasks || []).findIndex(x => x.id === id);
    if (i < 0) return { ok: false, msg: 'Already gone' };
    const [t] = r.tasks.splice(i, 1); stampDay(ref.d); clearKey(`t:${id}`);
    return { ok: true, msg: `Deleted · ${t.name}` };
  }
  if (type === 'routine') {
    const L = S.lists.repeats || [], id = String(ref.k || ref.id || '').replace(/^r:/, ''), i = L.findIndex(x => x.id === id);
    if (i < 0) return { ok: false, msg: 'Already gone' };
    const [rp] = L.splice(i, 1); touch('lists'); clearKey(`r:${id}`);
    return { ok: true, msg: `Deleted · ${rp.name || 'Routine'} (its steps are kept)` };
  }
  if (type === 'lib') {
    const id = ref.id, f = libOf(id); if (!f) return { ok: false, msg: 'Already gone' };
    const sole = soleStepOf(id);
    if (sole.length) return { ok: false, msg: `It's the only step of ${sole.map(x => x.name || 'a routine').join(', ')}: add another step or delete the routine first` };
    for (const rp of S.lists.repeats || []) {
      const had = (rp.steps || []).some(s => (s.f || s.ref) === id) || (rp.items || []).includes(id);
      if (!had) continue;
      if (rp.steps?.length) { rp.steps = rp.steps.filter(s => (s.f || s.ref) !== id); stepsChanged(rp); } else rp.items = rp.items.filter(x => x !== id);
    }
    S.lists.floor = S.lists.floor.filter(x => x.id !== id); touch('lists'); clearKey(`f:${id}`);
    return { ok: true, msg: `Deleted · ${f.name}` };
  }
  if (type === 'set') {
    const r = peekDay(ref.d), g = (r?.groups || []).find(x => x.id === ref.id); if (!g) return { ok: false, msg: 'Already gone' };
    restoreGroupTimes(ref.d, g); r.groups = r.groups.filter(x => x !== g); stampDay(ref.d);
    return { ok: true, msg: `Focus Set removed · its ${g.keys.length} items are kept` };
  }
  return { ok: false, msg: 'Nothing to delete' };
}
// Two taps: the first arms (the button says what the second does), the second deletes. The click runs
// inside main.js's withUndo, so the toast gets Undo and the change history can undo it later too.
ACT['ent-del'] = el => {
  const ds = el.dataset, type = ds.type, key = `${type}:${ds.id || ds.k}`;
  if (!armedFor(key)) { armFor(key); haptic(); refreshSheet(); return; }
  disarm();
  const r = deleteEntity(type, { d: ds.d || today(), k: ds.k, id: ds.id });
  if (!r.ok) { haptic(); toast(r.msg); refreshSheet(); return; }
  haptic(2); if (sheetOpen()) closeSheet(); commit(); toast(r.msg);
};

/* ---------- no orphans ---------- */
// Everything that points at an item that no longer exists (empty = clean). Used by the tests.
export function orphans() {
  const out = [], lib = new Set((S.lists.floor || []).map(x => x.id));
  for (const rp of S.lists.repeats || []) {
    for (const s of rp.steps || []) { const id = s.f || s.ref; if (id && !lib.has(id)) out.push(`routine ${rp.id} step → ${id}`); }
    for (const id of rp.items || []) if (!lib.has(id)) out.push(`routine ${rp.id} item → ${id}`);
  }
  for (const d of liveDays()) {
    const r = S.days[d];
    for (const g of r.groups || []) for (const k of g.keys || []) if (!taskBy(d, k) && !k.startsWith('pg:')) out.push(`${d} set ${g.id} → ${k}`);
    for (const c of Object.keys(r.c || {})) {
      const m = /^(l|x|ib):((?:t|r|f):.+)$/.exec(c); if (!m) continue;
      const k = m[2], gone = k.startsWith('t:') ? !(r.tasks || []).some(t => `t:${t.id}` === k) : k.startsWith('r:') ? !(S.lists.repeats || []).some(x => `r:${x.id}` === k) : !lib.has(k.slice(2));
      if (gone) out.push(`${d} ${c}`);
    }
  }
  return out;
}

/* ---------- auto-carry ---------- */
// A to-do marked Auto-carry that's still open when its day ends moves to the next day by itself, the
// first time the app opens that day. The others wait for "Move here" as before.
export function autoCarry(d = today()) {
  const r = day(d); if (r.c.ac) return 0;
  const L = leftFrom(d).filter(t => t.carry); r.c.ac = 1;
  if (!L.length) return 0;
  const ids = new Set(L.map(t => t.id));
  const before = (r.tasks || []).length, n = carry(d, t => ids.has(t.id)), made = (day(d).tasks || []).slice(before);
  if (n) setTimeout(() => toast(`Moved ${n} to today (auto-carry)`, () => {
    day(d).tasks = (day(d).tasks || []).filter(t => !made.includes(t)); stampDay(d);
    for (const t of L) { const o = (peekDay(t.d)?.tasks || []).find(x => x.id === t.id); if (o) { delete o.moved; stampDay(t.d); } }
    commit();
  }), 900);
  return n;
}
