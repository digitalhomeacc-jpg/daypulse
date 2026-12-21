// Day templates and copying a plan: "Duty day", "Off day", "Gym + study"; save any day's one-off
// tasks as a template, put a template on any day, or copy yesterday's plan in one tap.
import { S, h, today, addDays, fmtDay, peekDay, uid, touch, dur, plural, day, stampDay } from './core.js';
import { openSheet, closeSheet, refreshSheet, haptic, toast, pushSheet } from './ui.js';
import { ACT, CHANGE, INPUT, commit } from './act.js';
import { addTask } from './tasks.js';

const tpls = () => (S.lists.tpl ||= []);
const plainOf = t => { const o = { name: t.name }; for (const k of ['est', 'm', 'at', 'when', 'note', 'star', 'icon', 'alarm']) if (t[k] != null && t[k] !== '') o[k] = t[k]; if (t.sub?.length) o.sub = t.sub.map(x => x.n); return o; };
const oneOffs = d => (peekDay(d)?.tasks || []).filter(t => !t.duty && !(t.from && t.from !== d && t.moved));
const dayWord = d => d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : d === addDays(today(), -1) ? 'yesterday' : fmtDay(d);

// Put a list of plain tasks on a day; names already there are skipped. Returns what was added.
function putOn(d, L) {
  const have = new Set(oneOffs(d).map(t => t.name.toLowerCase())), out = [];
  for (const x of L) {
    if (have.has(x.name.toLowerCase())) continue;
    const t = addTask(d, x.name, x.est, x.m, { ...x, sub: (x.sub || []).map(n => ({ id: uid(), n })) });
    if (x.alarm != null) t.alarm = x.alarm; out.push(t);
  }
  return out;
}
const undoOf = (d, L) => () => { const ids = new Set(L.map(t => t.id)); const r = day(d); r.tasks = (r.tasks || []).filter(t => !ids.has(t.id)); stampDay(d); commit(); };
export function copyPlan(from, to) {
  const L = putOn(to, oneOffs(from).map(plainOf)); haptic(2); commit();
  toast(L.length ? `${plural(L.length, 'task')} from ${dayWord(from)} on ${dayWord(to)}` : `Everything from ${dayWord(from)} is already on ${dayWord(to)}`, L.length ? undoOf(to, L) : null);
  return L.length;
}
export const canCopy = (from, to) => oneOffs(from).some(t => !oneOffs(to).some(y => y.name.toLowerCase() === t.name.toLowerCase()));

let T = null; // { d, name }
export function openTemplates(d = today()) { T = { d, name: '' }; openSheet(view, { onClose: () => { T = null; } }); }
function view() {
  if (!T) return ''; const { d } = T, L = tpls(), mine = oneOffs(d), y = addDays(d, -1);
  return `<h3>Templates</h3><p class="lead">A whole day's plan in one tap. Putting them on ${dayWord(d)}.</p>
    ${canCopy(y, d) ? `<button class="btn block" data-act="tpl-copy" data-f="${y}" style="margin:0 0 8px">⧉ Copy ${dayWord(y)}'s plan (${oneOffs(y).length})</button>` : ''}
    ${d !== today() && canCopy(today(), d) ? `<button class="btn block" data-act="tpl-copy" data-f="${today()}" style="margin:0 0 8px">⧉ Same as today (${oneOffs(today()).length})</button>` : ''}
    ${L.length ? `<div class="card flush" data-key="tpl-l">${L.map(x => `<div class="frow" data-key="tpl-${x.id}"><button class="row" data-act="tpl-use" data-id="${x.id}"><span class="em">${h(x.icon || '📋')}</span><span class="grow"><div class="t">${h(x.name)}</div><div class="s">${h(x.tasks.slice(0, 4).map(t => t.name).join(' · '))}${x.tasks.length > 4 ? ` +${x.tasks.length - 4}` : ''}${(m => m ? ` · ${dur(m)}` : '')(x.tasks.reduce((a, t) => a + (+t.est || 0), 0))}</div></span><span class="btn sm">Use</span></button><button class="fx" data-act="tpl-del" data-id="${x.id}" aria-label="Delete ${h(x.name)}">×</button></div>`).join('')}</div>`
      : '<p class="hint">No templates yet. Plan a typical duty day or off day once, then save it here.</p>'}
    ${mine.length ? `<div class="lbl" style="margin-top:14px">Save ${dayWord(d)}'s ${plural(mine.length, 'task')} as a template</div>
    <div class="tpl-new"><input class="in" data-in="tpl-name" value="${h(T.name)}" maxlength="40" placeholder="Duty day · Off day · Sunday reset" enterkeyhint="done"><button class="btn primary" data-act="tpl-save">Save</button></div>
    <div class="chips flat" style="margin:8px 0 0">${['🩺 Duty day', '🏖 Off day', '🏋️ Gym + study', '🧺 Sunday reset'].map(n => `<button class="chip" data-act="tpl-nm" data-v="${n}">${n}</button>`).join('')}</div>` : ''}`;
}
INPUT['tpl-name'] = el => { if (T) T.name = el.value; };
ACT['tpl-nm'] = el => { if (!T) return; T.name = el.dataset.v; refreshSheet(); };
ACT['tpl-open'] = el => { const d = el.dataset.d || today(); pushSheet(() => openTemplates(d), { opener: true, back: 'Back' }); };
ACT['tpl-copy'] = el => { if (!T) return; const d = T.d; closeSheet(); copyPlan(el.dataset.f, d); };
ACT['tk-copy'] = el => copyPlan(el.dataset.f || addDays(today(), -1), el.dataset.d || today());
ACT['tpl-save'] = () => {
  if (!T) return; let name = (document.querySelector('[data-in="tpl-name"]')?.value || T.name).trim(); if (!name) { toast('Name it first'); return; }
  const m = name.match(/^(\p{Extended_Pictographic}️?)\s*(.+)$/u), icon = m ? m[1] : null; if (m) name = m[2];
  const tasks = oneOffs(T.d).map(plainOf); const L = tpls(), old = L.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (old) { old.tasks = tasks; if (icon) old.icon = icon; } else L.push({ id: uid(), name: name.slice(0, 40), icon, tasks });
  touch('lists'); haptic(2); commit(); T.name = ''; refreshSheet(); toast(`${old ? 'Updated' : 'Saved'} · ${name} · ${plural(tasks.length, 'task')}`);
};
ACT['tpl-use'] = el => {
  if (!T) return; const x = tpls().find(y => y.id === el.dataset.id); if (!x) return; const d = T.d; closeSheet();
  const L = putOn(d, x.tasks); haptic(2); commit();
  toast(L.length ? `${x.name} · ${plural(L.length, 'task')} on ${dayWord(d)}` : `All of ${x.name} is already on ${dayWord(d)}`, L.length ? undoOf(d, L) : null);
};
ACT['tpl-del'] = el => { const L = tpls(), i = L.findIndex(y => y.id === el.dataset.id); if (i < 0) return; const [x] = L.splice(i, 1); touch('lists'); haptic(); commit(); refreshSheet(); toast(`Deleted · ${x.name}`, () => { L.splice(i, 0, x); touch('lists'); commit(); refreshSheet(); }); };
