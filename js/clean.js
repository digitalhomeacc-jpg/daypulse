// Data check: logs that aren't real days. Two kinds turn up in real use —
//  · a Shortcut test run: many different Shortcuts fired within seconds of each other while setting
//    them up (a cigarette, a J, a meal, every Floor item, every timer), which then counts in money,
//    danger hours, triggers and streaks as if it happened;
//  · a ghost timer: started and stopped within a minute (a mis-tap), kept as a 1-minute block.
// Nothing is removed without a tap. "They're real" hides a group for good.
import { S, h, dayOf, fmtDay, clock, plural, showName, habit, moment, removeEvent, removeBlock, running } from './core.js';
import { openSheet, closeSheet, haptic, toast } from './ui.js';
import { ACT, commit } from './act.js';

const GAP = 30e3, MIN_N = 6, MIN_KINDS = 5;
const cat = k => k.split(':')[0];
const SKIP = new Set(['app_open', 'app_close', 'app_seen', 'ping']);

// Shortcut logs fired back to back (each within 30 s of the last), spanning 5+ different kinds.
export function testRuns() {
  const E = S.events.filter(e => e.src === 'shortcut' && !SKIP.has(e.k)).sort((a, b) => a.at - b.at), out = [];
  let g = [];
  const flush = () => {
    if (g.length >= MIN_N && new Set(g.map(e => cat(e.k))).size >= MIN_KINDS) {
      const a = g[0].at, b = g[g.length - 1].at;
      const blocks = S.blocks.filter(x => x.b != null && x.a >= a - 2e3 && x.a <= b + 2e3);
      out.push({ key: String(a), a, b, ev: g.slice(), blocks });
    }
    g = [];
  };
  for (const e of E) { if (g.length && e.at - g[g.length - 1].at > GAP) flush(); g.push(e); }
  flush();
  const ok = S.ui.cleanOk || {};
  return out.filter(r => !ok[r.key]);
}
// Timers kept at exactly the 1-minute floor: stopped within a minute of starting.
export function ghosts() {
  const inRun = new Set(testRuns().flatMap(r => r.blocks.map(b => b.id))), ok = S.ui.cleanOk || {}, live = running();
  return S.blocks.filter(b => b !== live && b.b != null && b.b - b.a === 60000 && !b.note && !b.task && !inRun.has(b.id) && !ok[b.id]);
}

const label = k => {
  const [c, id] = k.split(':');
  if (c === 'floor') return S.lists.floor.find(x => x.id === id)?.name || 'Floor';
  if (c === 'toggle' || c === 'start' || c === 'stop') return `${showName(moment(id)) || id} timer`;
  if (c === 'urge_resisted') return id === 'nrt' ? 'Gum instead' : habit(id) ? `Beat an urge · ${showName(habit(id))}` : 'Beat an urge';
  if (c === 'shutdown') return 'Shutdown';
  const hb = habit(c); if (hb) return showName(hb);
  return { water: 'Water', meal: 'Meal' }[c] || c;
};
const summary = ev => { const n = {}; for (const e of ev) { const l = label(e.k); n[l] = (n[l] || 0) + 1; } return Object.entries(n).map(([l, c]) => c > 1 ? `${l} ×${c}` : l).join(', '); };

export function cleanCard() {
  const R = testRuns(), G = ghosts();
  if (!R.length && !G.length) return '';
  const n = R.reduce((t, r) => t + r.ev.length, 0);
  const what = [R.length ? `${plural(n, 'log')} from testing Shortcuts${R.length === 1 ? ` (${fmtDay(dayOf(R[0].a))}, ${clock(R[0].a)})` : ''}` : '', G.length ? `${plural(G.length, 'timer')} stopped within a minute` : ''].filter(Boolean).join(' and ');
  return `<div class="card tip cl-card" data-key="cl-card"><span class="em">🧹</span><p class="small"><b>Check your data</b> · ${h(what)}. They count in your money, danger hours and triggers.</p><button class="link small" data-act="cl-open">Review</button></div>`;
}

function sheet() {
  const R = testRuns(), G = ghosts();
  if (!R.length && !G.length) return `<h3>Data check</h3><p class="hint">Nothing looks like a test or a mis-tap. Every log counts.</p><button class="btn block" data-act="cl-close">Done</button>`;
  return `<h3>Data check</h3><p class="hint">These don't look like real moments. Remove them and your numbers are only the real ones. Nothing goes until you tap.</p>
    ${R.map(r => `<div class="cl-g" data-key="cl-${r.key}"><b>Shortcut test · ${fmtDay(dayOf(r.a))}, ${clock(r.a)}–${clock(r.b)}</b><p class="small muted">${plural(r.ev.length, 'log')} within ${Math.max(1, Math.ceil((r.b - r.a) / 6e4))} min: ${h(summary(r.ev))}${r.blocks.length ? ` · ${plural(r.blocks.length, 'timer')} started then` : ''}</p>
      <div class="row-btns"><button class="btn sm danger" data-act="cl-rm" data-k="${r.key}">Remove</button><button class="btn sm" data-act="cl-ok" data-k="${r.key}">They're real</button></div></div>`).join('')}
    ${G.length ? `<div class="cl-g" data-key="cl-ghosts"><b>${plural(G.length, 'timer')} stopped within a minute</b><p class="small muted">${h(G.map(b => `${showName(moment(b.c)) || b.c} ${fmtDay(dayOf(b.a))} ${clock(b.a)}`).join(' · '))}</p>
      <div class="row-btns"><button class="btn sm danger" data-act="cl-rmg">Remove</button><button class="btn sm" data-act="cl-okg">Keep them</button></div></div>` : ''}
    <button class="btn block" data-act="cl-close" style="margin-top:6px">Done</button>`;
}
export const openClean = (o = {}) => openSheet(sheet, { cls: 'cl', ...o });
const again = () => { commit(); if (testRuns().length || ghosts().length) openSheet(sheet, { cls: 'cl' }); else closeSheet(); };

ACT['cl-open'] = () => openClean();
ACT['cl-close'] = () => closeSheet();
ACT['cl-rm'] = el => {
  const r = testRuns().find(x => x.key === el.dataset.k); if (!r) return;
  for (const e of r.ev) removeEvent(e.id);
  for (const b of r.blocks) removeBlock(b.id);
  haptic(2); toast(`Removed ${plural(r.ev.length + r.blocks.length, 'test log')}`); again();
};
ACT['cl-ok'] = el => { (S.ui.cleanOk ||= {})[el.dataset.k] = 1; haptic(); again(); };
ACT['cl-rmg'] = () => { const G = ghosts(); for (const b of G) removeBlock(b.id); haptic(2); toast(`Removed ${plural(G.length, 'timer')}`); again(); };
ACT['cl-okg'] = () => { const ok = (S.ui.cleanOk ||= {}); for (const b of ghosts()) ok[b.id] = 1; haptic(); again(); };
