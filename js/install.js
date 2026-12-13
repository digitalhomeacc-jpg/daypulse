// Adding a Shortcut without leaving DayPulse. A Shortcut signed ahead of time goes straight to the
// Shortcuts app's "Add Shortcut" screen (shortcuts://import-shortcut), and iOS shows "◀ DayPulse" to
// come back. The first time, DayPulse asks whether that worked on this iPhone; if not, every Add
// from then on uses the download page instead. Setup progress is kept on this device only.
import { h } from './core.js';
import { openSheet, closeSheet, currentSheet, haptic, toast, ICON } from './ui.js';
import { ACT, app } from './act.js';
import { signedFile, playLink, codeHash } from './shortcuts.js';

const KEY = 'daypulse.setup';
export const setup = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
for (const k of ['added', 'seen', 'done']) if (!setup[k] || typeof setup[k] !== 'object') setup[k] = {};
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch { /* private mode */ } };

// Every Shortcut event that reaches the inbox proves that button works.
document.addEventListener('dp:inbox', e => {
  const t = Date.now();
  for (const k of e.detail?.kinds || []) setup.seen[String(k).replace(/~$/, '')] = t;
  persist(); app.render();
});

const REG = new Map();
export const nameOf = code => (String(code).match(/#define name (.*)/) || [])[1] || 'Shortcut';
const reg = code => { const k = codeHash(code); if (!REG.has(k)) REG.set(k, code); return k; };
export const isAdded = code => !!setup.added[nameOf(code)];
const kindOf = code => (String(code).match(/@kind = "([^"{}]*)"/) || [])[1]?.replace(/~$/, '') || null;
// DP Core works once any button's log has arrived; a button once its own kind has.
export const isWorking = code => { const k = kindOf(code); return k ? !!setup.seen[k] : /name DP Core$/m.test(code) && Object.keys(setup.seen).length > 0; };

// The Add button. Shows what's known: Add, Added, or Working.
export function addBtn(code, label = 'Add', cls = 'btn sm') {
  const k = reg(code), working = isWorking(code), added = working || isAdded(code);
  return `<button class="${cls}${working ? ' is-working' : added ? ' is-added' : ''}" data-act="sc-add" data-h="${k}" aria-label="${h(`${label} ${nameOf(code)}`)}">${working ? `${ICON.check}<span>Working</span>` : added ? `${ICON.check}<span>Added</span>` : h(label)}</button>`;
}

const pageFor = (f, code) => `get.html?f=${encodeURIComponent(decodeURIComponent(f.replace(/^shortcuts\//, '').replace(/\.shortcut$/, '')))}&code=${encodeURIComponent(code)}&m=d`;
const openDownload = (f, code) => window.open(pageFor(f, code), '_blank');

ACT['sc-add'] = el => {
  const code = REG.get(el.dataset.h); if (!code) return;
  const name = nameOf(code), f = signedFile(code);
  haptic(); setup.added[name] = Date.now(); persist();
  if (!f) { window.open(playLink(code), '_blank'); toast('In the Playground: hammer, then share → Sign → Download'); app.render(); return; }
  if (setup.mode === 'download') { openDownload(f, code); app.render(); return; }
  if (setup.mode !== 'scheme') {
    const k = setup.ask = el.dataset.h; persist();
    // Nothing switched apps after a few seconds? Ask anyway, so a dead end never stays one.
    setTimeout(() => { if (document.visibilityState === 'visible' && setup.ask === k && currentSheet()?.render !== askView) showAsk(); }, 6000);
  }
  location.href = `shortcuts://import-shortcut?url=${encodeURIComponent(new URL(f, location.href).href)}&name=${encodeURIComponent(name)}`;
  app.render();
};

// Back from the Shortcuts app the first time: did it work?
let askPrev = null;
function askView() {
  const code = REG.get(setup.ask);
  return `<div class="ask">${tile(ICON.bolt, '#0a84ff', 'xl')}
    <h3>Did Shortcuts show “Add Shortcut”?</h3>
    <p class="lead">You tried to add <b>${h(code ? nameOf(code) : 'a Shortcut')}</b>. Your answer sets how every other Shortcut gets added on this iPhone.</p>
    <button class="btn primary block" data-act="sc-yes">Yes, it was added</button>
    <button class="btn block" data-act="sc-no" style="margin-top:10px">No, use downloads instead</button></div>`;
}
const backToPrev = () => { const p = askPrev; askPrev = null; if (p) openSheet(p.render, { cls: p.opts.cls }); else closeSheet(); };
function showAsk() {
  if (!setup.ask || !REG.has(setup.ask)) return;
  const cur = currentSheet(); if (cur?.render !== askView) askPrev = cur;
  openSheet(askView, { onClose: () => { delete setup.ask; persist(); } });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && setup.ask) setTimeout(showAsk, 400); });
ACT['sc-yes'] = () => { setup.mode = 'scheme'; delete setup.ask; persist(); haptic(); backToPrev(); toast('Great. Every Add works this way.'); };
ACT['sc-no'] = () => {
  const code = REG.get(setup.ask); setup.mode = 'download'; delete setup.ask; persist(); haptic();
  backToPrev();
  const f = code && signedFile(code);
  if (f) openDownload(f, code);
};
ACT['sc-mode'] = () => { delete setup.mode; persist(); haptic(); toast('DayPulse will ask again after the next Add'); app.render(); };

// A rounded-square icon, like the ones in iOS Settings.
export const tile = (icon, color, size = '') => `<span class="tile-ic ${size}" style="--c:${color}">${icon}</span>`;
