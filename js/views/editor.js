// Customize anything from the phone: add, rename, reorder, archive or delete items in every list.
import { S, h, uid, touch, vault } from '../core.js';
import { openSheet, refreshSheet, haptic, toast, ICON, closeSheet } from '../ui.js';
import { ACT, INPUT, CHANGE, commit } from '../act.js';

const COLORS = ['#4cc9c0', '#10b981', '#38bdf8', '#818cf8', '#a78bfa', '#f472b6', '#f43f5e', '#fb923c', '#f59e0b', '#eab308', '#14b8a6', '#64748b'];
// key → [title, fields]. Field: [prop, label, type]  (type: text, num, emoji, color, bool)
export const LISTS = {
  floor: ['The Floor', [['icon', '', 'emoji'], ['name', 'Name'], ['xp', 'XP', 'num'], ['minVer', 'Low-Battery version (counts on a hard day)'], ['anchor', 'Anchor: do it after…', 'anchor']]],
  zones: ['Room micro-zones', [['name', 'Zone']]],
  am: ['AM skincare steps', [['name', 'Step']]],
  pm: ['PM skincare steps', [['name', 'Step']]],
  reps: ['Personality reps', [['icon', '', 'emoji'], ['name', 'Rep'], ['xp', 'XP', 'num']]],
  moments: ['Categories', [['icon', '', 'emoji'], ['name', 'Name'], ['alias', 'Stealth name'], ['color', 'Colour', 'color'], ['kind', 'Good, neutral or time sink', 'kind'], ['allow', 'Time sink: minutes a day that are fine', 'num']]],
  habits: ['Watchlist habits', [['icon', '', 'emoji'], ['name', 'Real name'], ['alias', 'Stealth alias'], ['color', 'Colour', 'color'], ['cap', 'Daily cap', 'num'], ['unit', 'Unit (stick / min / ×)'], ['step', '+1 adds', 'num'], ['xp', 'XP if under cap', 'num'], ['cost', 'Default ₹ per unit', 'num'], ['prices', 'Prices ₹ (e.g. 10, 25: one button each)', 'list'], ['mins', 'Minutes per unit', 'num'], ['share', 'Sometimes shared (+ asks who with)', 'bool'], ['backTap', 'Back Tap', 'bool'], ['action', 'Action Button menu', 'bool'], ['vault', 'Vault (PIN, hidden name)', 'bool']]],
  foods: ['Foods', [['icon', '', 'emoji'], ['name', 'Food'], ['p', 'Protein g', 'num'], ['kcal', 'kcal', 'num'], ['cb', 'Carbs g', 'num'], ['ft', 'Fat g', 'num'], ['meal', 'Counts as a real meal', 'bool']]],
  edge: ['Daily edge prompts', [['name', 'Prompt']]],
  triggers: ['Triggers & your if-then plans', [['icon', '', 'emoji'], ['name', 'Trigger'], ['plan', 'When this hits, I will…']]],
  swaps: ['Urge replacements', [['name', 'Replacement']]],
  reset: ['Get-Up Reset (1 a minute)', [['name', 'Prompt'], ['sub', 'Detail']]],
};
let K = null, openRow = null, armed = null;
export function openEditor(key) { K = key; openRow = null; armed = null; openSheet(view, { cls: 'tall', onClose: () => { K = null; } }); }
const hidden = it => it.vault && (S.settings.stealth || !vault.open);
function field(it, i, [p, label, type]) {
  const v = it[p] ?? '';
  if (type === 'bool') return `<label class="toggle"><input type="checkbox" data-ch="ed-bool" data-i="${i}" data-p="${p}" ${v ? 'checked' : ''}><span>${label}</span></label>`;
  if (type === 'kind') return `<div class="field"><span>${label}</span><div class="seg">${[['good', '🌱 Good'], ['neutral', 'Neutral'], ['bad', '⏳ Time sink']].map(([k, n]) => `<button data-act="ed-kind" data-i="${i}" data-v="${k}" aria-pressed="${(v || 'neutral') === k}">${n}</button>`).join('')}</div></div>`;
  if (type === 'anchor') return `<div class="field"><span>${label}</span><div class="seg">${[['', 'None'], ['morning', 'Morning'], ['duty', 'Off duty'], ['dinner', 'Dinner']].map(([k, n]) => `<button data-act="ed-anchor" data-i="${i}" data-v="${k}" aria-pressed="${(v || '') === k}">${n}</button>`).join('')}</div></div>`;
  if (type === 'color') return `<div class="field"><span>${label}</span><div class="swatches">${COLORS.map(c => `<button style="--c:${c}" data-act="ed-color" data-i="${i}" data-v="${c}" aria-pressed="${v === c}" aria-label="${c}"></button>`).join('')}</div></div>`;
  if (type === 'list') return `<label class="field"><span>${label}</span><input class="in sm" inputmode="decimal" data-in="ed" data-i="${i}" data-p="${p}" value="${h((Array.isArray(v) ? v : []).join(', '))}"></label>`;
  if (p === 'name' && hidden(it)) return `<label class="field"><span>${label}</span><input class="in sm mask" data-in="ed" data-i="${i}" data-p="${p}" value="${h(v)}" autocomplete="off"></label>`;
  return `<label class="field"><span>${label}</span><input class="in sm" ${type === 'num' ? 'type="number" inputmode="decimal"' : ''} data-in="ed" data-i="${i}" data-p="${p}" value="${h(v)}"></label>`;
}
function view() {
  if (!K) return '';
  const [title, fields] = LISTS[K], list = S.lists[K] || [];
  const nameF = fields.find(f => f[0] === 'name'), emojiF = fields.find(f => f[2] === 'emoji'), more = fields.filter(f => f !== nameF && f !== emojiF);
  return `<div class="shead"><h3>${title}</h3><button class="navbtn" data-act="ed-done">Done</button></div>
    <p class="lead">Changes save as you type and sync to your other devices.</p>
    <div>${list.map((it, i) => `<div data-key="ed-${it.id}"><div class="ed${it.archived || (K === 'floor' && it.onFloor === false) ? ' arch' : ''}">
        ${emojiF ? `<input class="in sm em" style="width:48px;padding:0;text-align:center" data-in="ed" data-i="${i}" data-p="icon" value="${h(it.icon || '')}" aria-label="Icon">` : ''}
        <input class="in sm grow${hidden(it) ? ' mask' : ''}" data-in="ed" data-i="${i}" data-p="name" value="${h(hidden(it) ? it.alias || '' : it.name || '')}" ${hidden(it) ? 'data-alias="1"' : ''} aria-label="Name">
        <div class="mv"><button data-act="ed-mv" data-i="${i}" data-v="-1" aria-label="Move up"${i === 0 ? ' disabled' : ''}>${ICON.up}</button><button data-act="ed-mv" data-i="${i}" data-v="1" aria-label="Move down"${i === S.lists[K].length - 1 ? ' disabled' : ''}>${ICON.down}</button></div>
        ${more.length || true ? `<button class="minus" data-act="ed-more" data-i="${i}" aria-label="More">${openRow === it.id ? ICON.up : ICON.edit}</button>` : ''}</div>
      ${openRow === it.id ? `<div style="padding:4px 0 12px">${more.filter(f => !(hidden(it) && f[0] === 'name')).map(f => field(it, i, f)).join('')}
        ${K === 'floor' ? floorNote(it) : ''}
        <div class="btns">${K === 'floor' ? `<button class="btn sm" data-act="ed-onfloor" data-i="${i}">${it.onFloor === false ? 'Back on the Floor' : 'Remove from Floor'}</button>` : ''}<button class="btn sm" data-act="ed-arch" data-i="${i}">${it.archived ? 'Restore' : 'Archive'}</button><button class="btn sm danger" data-act="ed-del" data-i="${i}">${armed === it.id ? 'Tap again to delete' : K === 'floor' ? 'Delete permanently' : 'Delete'}</button></div></div>` : ''}</div>`).join('')}</div>
    <button class="btn block" style="margin-top:14px" data-act="ed-add">${ICON.plus} Add</button>
    ${K === 'habits' ? '<p class="hint">The vault habit shows only its stealth alias. Its real name shows when Stealth is off and the vault is unlocked.</p>' : ''}`;
}
const save = () => { touch('lists'); commit(); };
let t = null; const saveSoon = () => { touch('lists'); clearTimeout(t); t = setTimeout(commit, 500); };
INPUT.ed = el => {
  const it = S.lists[K][+el.dataset.i]; if (!it) return;
  const p = el.dataset.alias ? 'alias' : el.dataset.p, num = (LISTS[K][1].find(f => f[0] === p) || [])[2] === 'num';
  const type = (LISTS[K][1].find(f => f[0] === p) || [])[2];
  if (type === 'list') { it[p] = el.value.split(/[,\s]+/).map(Number).filter(x => x > 0).slice(0, 4); if (it[p].length && !it[p].includes(+it.cost)) it.cost = it[p][0]; }
  else it[p] = num ? (el.value === '' ? 0 : +el.value) : el.value.slice(0, 160);
  if (K === 'floor' && (p === 'name' || p === 'icon')) snapSteps(it);
  saveSoon();
};
CHANGE['ed-bool'] = el => { const it = S.lists[K][+el.dataset.i]; it[el.dataset.p] = el.checked; haptic(); syncActions(it, el.dataset.p); save(); };
ACT['ed-kind'] = el => { const it = S.lists[K][+el.dataset.i]; it.kind = el.dataset.v; if (it.kind === 'bad' && it.allow == null && it.id !== 'screen') it.allow = 60; haptic(); save(); refreshSheet(); };
ACT['ed-anchor'] = el => { const it = S.lists[K][+el.dataset.i]; if (el.dataset.v) it.anchor = el.dataset.v; else delete it.anchor; haptic(); save(); refreshSheet(); };
ACT['ed-color'] = el => { S.lists[K][+el.dataset.i].color = el.dataset.v; haptic(); save(); refreshSheet(); };
ACT['ed-mv'] = el => { const L = S.lists[K], i = +el.dataset.i, j = i + +el.dataset.v; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; haptic(); save(); refreshSheet(); };
ACT['ed-more'] = el => { const it = S.lists[K][+el.dataset.i]; openRow = openRow === it.id ? null : it.id; armed = null; refreshSheet(); };
// Routines that use a Floor item as a step: it stays in them when it leaves the Floor.
const routinesUsing = id => (S.lists.repeats || []).filter(rp => !rp.archived && ((rp.steps || []).some(x => (x.f || x.ref) === id) || (rp.items || []).includes(id))).map(rp => rp.name);
const floorNote = it => { const L = routinesUsing(it.id); return it.onFloor === false ? `<p class="hint">Off the Floor and its score.${L.length ? ` Still a step in ${L.map(h).join(' & ')}.` : ''}</p>` : L.length ? `<p class="hint">Removing it from the Floor keeps it in ${L.map(h).join(' & ')}.</p>` : ''; };
// Write each step's name and icon on it, so the step outlives the item.
const snapSteps = it => { for (const rp of S.lists.repeats || []) for (const x of rp.steps || []) if ((x.f || x.ref) === it.id) { x.n = it.name; x.icon = it.icon; } };
ACT['ed-onfloor'] = el => { const it = S.lists.floor[+el.dataset.i]; if (!it) return; snapSteps(it); if (it.onFloor === false) delete it.onFloor; else it.onFloor = false; haptic(); touch('lists'); save(); refreshSheet(); };
ACT['ed-arch'] = el => { const it = S.lists[K][+el.dataset.i]; if (K === 'floor') snapSteps(it); it.archived = !it.archived; haptic(); save(); refreshSheet(); };
ACT['ed-del'] = el => {
  const L = S.lists[K], it = L[+el.dataset.i];
  if (armed !== it.id) { armed = it.id; refreshSheet(); return; }
  if (K === 'floor') snapSteps(it);
  L.splice(+el.dataset.i, 1); armed = null; haptic(2); save(); refreshSheet();
  toast('Deleted', () => { L.splice(Math.min(L.length, +el.dataset.i), 0, it); save(); refreshSheet(); });
};
ACT['ed-add'] = () => {
  const base = { id: `${K[0]}${uid()}`, name: '' };
  const extra = { floor: { icon: '✅', xp: 10 }, reps: { icon: '⭐', xp: 15 }, moments: { icon: '⏺', color: COLORS[(S.lists.moments.length * 3) % COLORS.length], alias: '' }, habits: { icon: '⚪', alias: 'Break', color: '#f43f5e', cap: 1, step: 1, unit: '×', xp: 15, cost: 0, mins: 10 }, foods: { icon: '🍽️', p: 20, kcal: 300 } }[K] || {};
  const it = { ...base, ...extra }; S.lists[K].push(it); openRow = LISTS[K][1].length > 2 ? it.id : null; save(); refreshSheet();
  setTimeout(() => { const inp = document.querySelector(`[data-key="ed-${it.id}"] input[data-p="name"]`); inp?.focus(); }, 60);
};
ACT['ed-done'] = () => closeSheet();
// A habit marked for the Action Button appears in its menu (and leaves it when unmarked).
function syncActions(it, p) {
  if (K !== 'habits' || p !== 'action') return;
  const has = S.actionMap.find(a => a.kind === it.id);
  if (it.action && !has) S.actionMap.push({ id: uid(), label: it.alias || it.name, kind: it.id, val: 1 });
  if (!it.action && has) S.actionMap = S.actionMap.filter(a => a.kind !== it.id);
  touch('actionMap');
}
