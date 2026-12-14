// Adding a Shortcut, without ever leaving DayPulse. Add opens the iPhone share sheet with the signed
// Shortcut file; picking Shortcuts imports it, and ◀ at the top left comes back. Nothing navigates:
// in a Home Screen app any page or file preview has no back button (and shortcuts://import-shortcut
// accepts iCloud links only). The files load ahead of time, because iOS opens the share sheet only
// straight from a tap. No share sheet (old iOS, offline)? The download page is the fallback.
// Setup progress is kept on this device only.
import { h } from './core.js';
import { haptic, toast, ICON } from './ui.js';
import { ACT, app } from './act.js';
import { signedFile, playLink, codeHash } from './shortcuts.js';

const KEY = 'daypulse.setup';
export const setup = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
for (const k of ['added', 'seen', 'done']) if (!setup[k] || typeof setup[k] !== 'object') setup[k] = {};
delete setup.ask; delete setup.mode; // left over from v8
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

// DP Core changed on 14 Dec 2026: opening or closing an app no longer shows a banner. One added
// before that (or before setup kept track) is out of date until it's added again.
export const CORE_AT = Date.parse('2026-12-14T06:00:00Z');
export const needsCoreUpdate = () => { const a = setup.added['DP Core']; return !(setup.coreOk >= CORE_AT) && (a ? a < CORE_AT : Object.keys(setup.seen).length > 0); };
const stale = code => /name DP Core$/m.test(code) && needsCoreUpdate();

// The Add button. Shows what's known: Add, Added, or Working (Update for an old DP Core).
export function addBtn(code, label = 'Add', cls = 'btn sm') {
  const old = stale(code), k = reg(code), working = !old && isWorking(code), added = !old && (working || isAdded(code));
  if (old) label = 'Update';
  warm(code);
  return `<button class="${cls}${working ? ' is-working' : added ? ' is-added' : ''}" data-act="sc-add" data-h="${k}" aria-label="${h(`${label} ${nameOf(code)}`)}">${working ? `${ICON.check}<span>Working</span>` : added ? `${ICON.check}<span>Added</span>` : h(label)}</button>`;
}

const pageFor = (f, code) => `get.html?f=${encodeURIComponent(decodeURIComponent(f.replace(/^shortcuts\//, '').replace(/\.shortcut$/, '')))}&code=${encodeURIComponent(code)}`;
const openDownload = (f, code) => window.open(pageFor(f, code), '_blank');

// Signed files, fetched once (about 22 KB each) and kept as File objects ready to share.
const FILES = new Map(), LOADING = new Map();
function load(f, name) {
  if (FILES.has(f)) return Promise.resolve(FILES.get(f));
  if (!LOADING.has(f)) LOADING.set(f, fetch(f).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.blob(); })
    .then(b => { const file = new File([b], `${name}.shortcut`, { type: 'application/octet-stream' }); FILES.set(f, file); return file; })
    .finally(() => LOADING.delete(f)));
  return LOADING.get(f);
}
const canShareFiles = () => typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
function warm(code) {
  if (!canShareFiles()) return;
  const f = signedFile(code); if (!f || FILES.has(f) || LOADING.has(f)) return;
  setTimeout(() => load(f, nameOf(code)).catch(() => {}), 30);
}
function share(file, name) {
  return navigator.share({ files: [file] }).then(() => { setup.added[name] = Date.now(); persist(); app.render(); });
}

// Closed the sheet (AbortError), tapped too late (NotAllowedError) or twice (InvalidStateError): try
// again next time. Anything else means this iPhone can't share the file: use the download page.
function shareFailed(e) {
  if (e?.name === 'AbortError') return;
  if (e?.name === 'NotAllowedError' || e?.name === 'InvalidStateError') return toast('Tap Add again.');
  setup.noShare = 1; persist(); toast('The share sheet didn\'t open. Tap Add again for the download page.');
}

ACT['sc-add'] = el => {
  const code = REG.get(el.dataset.h); if (!code) return;
  const f = signedFile(code), name = nameOf(code);
  haptic();
  if (!f) { setup.added[name] = Date.now(); persist(); window.open(playLink(code), '_blank'); toast('In the Playground: hammer, then share → Sign → Download'); app.render(); return; }
  const file = FILES.get(f);
  // The share sheet must open inside the tap itself: no waiting before this call.
  if (file && canShareFiles() && !setup.noShare && navigator.canShare({ files: [file] })) {
    share(file, name).catch(shareFailed);
    return;
  }
  if (!file && canShareFiles() && !setup.noShare) { // still loading: try once it's here, else ask for one more tap
    toast('Getting it ready…');
    load(f, name).then(fl => share(fl, name).catch(e => e?.name === 'AbortError' || toast('Ready. Tap Add again.')),
      () => toast('Couldn\'t load it. Check your connection, then tap Add again.'));
    return;
  }
  setup.added[name] = Date.now(); persist(); openDownload(f, code); app.render();
};

// A rounded-square icon, like the ones in iOS Settings.
export const tile = (icon, color, size = '') => `<span class="tile-ic ${size}" style="--c:${color}">${icon}</span>`;
