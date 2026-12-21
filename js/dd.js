// Compact collapsible rows ("dropdowns") for Today, Flow, Control and the settings sheet.
// Open/closed is remembered in memory for this session only (a reload starts from the defaults).
// Buttons, not <details>: a re-render (morph) would reset a <details> element's open state.
import { ACT, app } from './act.js';
import { refreshSheet, haptic, ICON } from './ui.js';
import { h } from './core.js';

const OPEN = new Map();
export const isOpen = (key, def = false) => (OPEN.has(key) ? OPEN.get(key) : def);
export const setOpen = (key, v) => OPEN.set(key, !!v);

// key: unique id; head: inner HTML of the toggle (no buttons inside); body: shown when open.
// side: buttons that sit to the right of the toggle (▶, ⋯), outside it so their taps never toggle.
export function dd(key, head, body, { def = false, cls = '', side = '', sub = '' } = {}) {
  const o = isOpen(key, def);
  return `<div class="dd${o ? ' open' : ''}${cls ? ` ${cls}` : ''}" data-key="dd-${key}" data-dd-k="${key}" data-dd-def="${def ? 1 : 0}">`
    + `<div class="dd-hr"><button type="button" class="dd-h" data-act="dd-tog" data-dd="${key}" aria-expanded="${o}"><span class="dd-car" aria-hidden="true">${ICON.chev}</span><span class="dd-t">${head}</span>${sub ? `<span class="dd-sub num">${sub}</span>` : ''}</button>${side}</div>`
    + `${o ? `<div class="dd-b">${typeof body === 'function' ? body() : body}</div>` : ''}</div>`; // a function body is only drawn when open
}
// "Expand all / Collapse all" for a set of keys (with their defaults).
export function ddAll(scope, keys) {
  const anyClosed = keys.some(([k, def]) => !isOpen(k, def));
  return `<button type="button" class="link small dd-all" data-act="dd-all" data-scope="${scope}" data-k="${keys.map(([k, def]) => `${k}|${def ? 1 : 0}`).join(',')}">${anyClosed ? 'Expand all' : 'Collapse all'}</button>`;
}
const redraw = el => (el?.closest?.('.sheet') ? refreshSheet() : app.render());
ACT['dd-tog'] = el => { const k = el.dataset.dd, box = el.closest('.dd'); setOpen(k, !isOpen(k, box?.dataset.ddDef === '1')); haptic(); redraw(el); };
ACT['dd-all'] = el => {
  const L = (el.dataset.k || '').split(',').filter(Boolean).map(x => x.split('|'));
  const open = L.some(([k, def]) => !isOpen(k, def === '1'));
  for (const [k] of L) setOpen(k, open);
  haptic(); redraw(el);
};

/* ---------- the settings sheet's sections ---------- */
// One layout for every item's ⋯ sheet: Identity & Timing (open), Membership & Placement, Rules & Actions,
// then a closed red Danger zone. parts: { identity, membership, rules, danger } (HTML; empty ones are left out).
export function entSections({ identity = '', membership = '', rules = '', danger = '' }) {
  return [
    identity && dd('ent:id', '<b class="dd-n">Identity &amp; Timing</b>', identity, { def: true, cls: 'ent-sec' }),
    membership && dd('ent:mem', '<b class="dd-n">Membership &amp; Placement</b>', membership, { cls: 'ent-sec' }),
    rules && dd('ent:rules', '<b class="dd-n">Rules &amp; Actions</b>', rules, { cls: 'ent-sec' }),
    danger && dd('ent:danger', '<b class="dd-n">Danger zone</b>', danger, { cls: 'ent-sec ent-danger' }),
  ].filter(Boolean).join('');
}
// Delete permanently: the first tap arms it (the button says what a second tap does), the second deletes.
let ARM = null, armT = 0;
export const armedFor = id => ARM === id;
export function armFor(id) { ARM = id; clearTimeout(armT); armT = setTimeout(() => { if (ARM === id) { ARM = null; refreshSheet(); } }, 5000); }
export const disarm = () => { ARM = null; clearTimeout(armT); };
// type: todo | routine | lib | set; attrs: the data-* it needs; note: what goes and what stays.
export function dangerZone(type, attrs, name, note) {
  const id = `${type}:${attrs.id || attrs.k}`, on = armedFor(id);
  const da = Object.entries(attrs).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` data-${k}="${h(String(v))}"`).join('');
  return `<p class="hint ent-note">${note}</p><button type="button" class="btn block tm-del ent-del${on ? ' armed' : ''}" data-act="ent-del" data-type="${type}"${da} aria-live="polite">${on ? `Tap again to delete “${h(name)}” permanently` : '🗑 Delete permanently'}</button>`;
}
