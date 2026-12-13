// Adding a Shortcut. iOS only imports a Shortcut file that was downloaded and opened (its
// shortcuts://import-shortcut link accepts iCloud links only: "The shortcut URL provided was invalid"),
// so Add opens a small download page over the app. That page has its own way back to DayPulse.
// Setup progress is kept on this device only.
import { h } from './core.js';
import { haptic, toast, ICON } from './ui.js';
import { ACT, app } from './act.js';
import { signedFile, playLink, codeHash } from './shortcuts.js';

const KEY = 'daypulse.setup';
export const setup = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
for (const k of ['added', 'seen', 'done']) if (!setup[k] || typeof setup[k] !== 'object') setup[k] = {};
delete setup.ask; delete setup.mode; // v8 tried a direct import first; iOS refuses it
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

const pageFor = (f, code) => `get.html?f=${encodeURIComponent(decodeURIComponent(f.replace(/^shortcuts\//, '').replace(/\.shortcut$/, '')))}&code=${encodeURIComponent(code)}`;
const openDownload = (f, code) => window.open(pageFor(f, code), '_blank');

ACT['sc-add'] = el => {
  const code = REG.get(el.dataset.h); if (!code) return;
  const f = signedFile(code);
  haptic(); setup.added[nameOf(code)] = Date.now(); persist();
  if (f) openDownload(f, code);
  else { window.open(playLink(code), '_blank'); toast('In the Playground: hammer, then share → Sign → Download'); }
  app.render();
};

// A rounded-square icon, like the ones in iOS Settings.
export const tile = (icon, color, size = '') => `<span class="tile-ic ${size}" style="--c:${color}">${icon}</span>`;
