// Shared UI: in-place DOM morphing, the spring bottom sheet, toasts, haptics, icons.

/* ---------- morph: patch the live DOM to match new HTML, touching only what changed ---------- */
// Rows carry data-key so they're matched by identity: a tap only flips a class or a number,
// nodes are never rebuilt, CSS transitions run, and scroll position and focus are untouched.
const keyOf = n => n.nodeType === 1 ? (n.getAttribute('data-key') || (n.id ? `#${n.id}` : null)) : null;
const same = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);
const tpl = document.createElement('template');
export function morph(el, html) {
  tpl.innerHTML = html;
  morphChildren(el, tpl.content);
}
function morphChildren(cur, next) {
  const keyed = new Map();
  for (let c = cur.firstChild; c; c = c.nextSibling) { const k = keyOf(c); if (k) keyed.set(k, c); }
  let pos = cur.firstChild;
  for (let n = next.firstChild; n;) {
    const after = n.nextSibling, k = keyOf(n);
    let m = null;
    if (k) { m = keyed.get(k) || null; if (m && !same(m, n)) m = null; } // same key, another kind of element: replaced, never patched into it
    else if (pos && !keyOf(pos) && same(pos, n)) m = pos;
    if (m) {
      if (k) keyed.delete(k);
      if (m === pos) pos = pos.nextSibling; else cur.insertBefore(m, pos);
      update(m, n);
    } else cur.insertBefore(n, pos);
    n = after;
  }
  while (pos) { const x = pos.nextSibling; cur.removeChild(pos); pos = x; }
}
function update(cur, next) {
  if (cur.nodeType !== 1) { if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue; return; }
  for (let i = cur.attributes.length - 1; i >= 0; i--) { const a = cur.attributes[i].name; if (!next.hasAttribute(a)) cur.removeAttribute(a); }
  for (const { name, value } of next.attributes) if (cur.getAttribute(name) !== value) cur.setAttribute(name, value);
  const focused = document.activeElement === cur;
  if (cur.tagName === 'INPUT') {
    if (cur.type === 'checkbox' || cur.type === 'radio') cur.checked = next.hasAttribute('checked');
    else if (!focused && cur.type !== 'file') { const v = next.getAttribute('value') ?? ''; if (cur.value !== v) cur.value = v; }
    return;
  }
  // A dropdown shows the option the new HTML selects (unless you're in it right now).
  if (cur.tagName === 'SELECT') { morphChildren(cur, next); if (!focused) { const o = next.querySelector('option[selected]') || next.querySelector('option'); const v = o ? (o.getAttribute('value') ?? o.textContent) : ''; if (cur.value !== v) cur.value = v; } return; }
  if (cur.tagName === 'TEXTAREA') { if (!focused && cur.value !== next.textContent) cur.value = next.textContent; return; }
  if (cur.hasAttribute('data-keep')) return; // owned by JS (e.g. a live timer canvas)
  morphChildren(cur, next);
}

/* ---------- haptics ---------- */
// iOS Safari has no vibrate(); toggling a hidden native switch gives the system tick (iOS 18+).
let tick = null;
export function haptic(n = 1, k) {
  if (typeof n === 'string') { k = n; n = n === 'batFill' ? 3 : 1; } // haptic('swipeDetent'): a named pattern
  try {
    // In the iPhone app: its own patterns (log, done, Floor complete, undo…), as set in its Settings.
    const dm = window.webkit?.messageHandlers?.dm;
    if (dm) { dm.postMessage({ t: 'haptic', d: { k: k || (n >= 3 ? 'floor' : n > 1 ? 'done' : 'log') } }); return; }
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // no buzz before the first tap
    if (navigator.vibrate) { navigator.vibrate(n > 1 ? [12, 60, 12] : 12); return; }
    if (!tick) {
      tick = document.createElement('label'); tick.ariaHidden = 'true';
      tick.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); tick.append(i); document.body.append(tick);
    }
    tick.click(); if (n > 1) setTimeout(() => tick.click(), 90);
  } catch { /* no haptics here */ }
}

/* ---------- toast (with Undo) ---------- */
let toastEl, toastTimer;
// What the last toast said and whether it offered a button (main.js adds Undo to a tap's toast).
export const toastLog = { n: 0, msg: '', btn: false, entry: null };
// How a toast's Undo runs (main.js records it in the change history as the undo of its change).
export const toastHooks = { run: (fn) => fn() };
export function toast(msg, undo, ms = 3200) {
  const id = ++toastLog.n; toastLog.msg = msg; toastLog.btn = !!undo; toastLog.entry = null;
  // ms: a number, a button label (string), or { label, ms }.
  let lab = 'Undo';
  if (typeof ms === 'string') { lab = ms; ms = 3200; } else if (ms && typeof ms === 'object') { lab = ms.label || lab; ms = ms.ms || 3200; }
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl); }
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<span></span>${undo ? `<button type="button">${lab}</button>` : ''}`;
  toastEl.firstChild.textContent = msg;
  // The toast goes and the tap is felt at once; the work runs just after that frame is painted.
  if (undo) { const b = toastEl.querySelector('button'); let done = false; const go = e => { if (e) { e.preventDefault(); e.stopPropagation(); } if (done) return; ghost = Date.now(); done = true; hide(); haptic(1, lab === 'Undo' ? 'undo' : undefined); const ent = toastLog.n === id ? toastLog.entry : null; requestAnimationFrame(() => setTimeout(() => toastHooks.run(undo, ent), 0)); }; b.addEventListener('pointerup', go); b.onclick = go; }
  toastEl.classList.add('on');
  const hide = () => toastEl.classList.remove('on');
  toastTimer = setTimeout(hide, undo ? Math.max(ms, 4500) : ms);
}

// The click that follows an Undo tap never lands on what was under the toast.
let ghost = 0;
document.addEventListener('click', e => { if (Date.now() - ghost < 400 && !e.target.closest?.('.toast')) { e.preventDefault(); e.stopPropagation(); } }, true);
export const toastBusy = () => !!toastEl?.classList.contains('on');

/* ---------- bottom sheet: spring in, drag down to dismiss ---------- */
let root, panel, body, current = null, curOpts = {}, onClose = null;
function build() {
  root = document.createElement('div'); root.className = 'sheet-root';
  root.innerHTML = '<div class="scrim" data-act="sheet-close"></div><section class="sheet" role="dialog" aria-modal="true"><div class="grab"><i></i></div><div class="sheet-body"></div></section>';
  document.body.append(root);
  panel = root.querySelector('.sheet'); body = root.querySelector('.sheet-body');
  // Drag: from the handle anywhere, or from the content when it's scrolled to the top.
  let x0 = 0, y0 = 0, t0 = 0, dy = 0, dragging = false, armed = false;
  panel.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    const onGrab = e.target.closest('.grab'), inField = e.target.closest('input,textarea,select,button,a,label,[data-act],[data-nodrag],.chip,.iconbtn');
    armed = !!onGrab || (!inField && body.scrollTop <= 0);
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0; dragging = false;
  }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (!armed) return;
    const d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0, grab = !!e.target.closest('.grab');
    if (!dragging) { if ((grab ? d > 6 : d > 14 && d > Math.abs(dx) * 1.4) && (body.scrollTop <= 0 || grab)) { dragging = true; panel.classList.add('drag'); } else if (d < -4) { armed = false; return; } else return; }
    dy = Math.max(0, d); e.preventDefault();
    panel.style.transform = `translate3d(0,${dy < 0 ? dy / 4 : dy}px,0)`;
    root.style.setProperty('--scrim', String(Math.max(0, 1 - dy / 500)));
  }, { passive: false });
  const end = () => {
    if (!dragging) { armed = false; return; }
    const v = dy / Math.max(1, performance.now() - t0);
    panel.classList.remove('drag'); panel.style.transform = ''; root.style.removeProperty('--scrim');
    dragging = armed = false;
    if (dy > 120 || v > 0.6) closeSheet();
  };
  panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
}
export const sheetOpen = () => !!current;
export const currentSheet = () => current ? { render: current, opts: curOpts } : null;
// opts.back ('Settings'): opened from another sheet; it gets a ‹ back button to that sheet.
// The sheets under this one, each with its way back (a step in from a step in goes back one at a time).
let backTo = [];
export function sheetBack() { const b = backTo.pop(); if (b) openSheet(b.render, { ...b.opts, restore: true, scroll: b.scroll || 0 }); else closeSheet(); }
// A sheet on top of the open one, in the same panel: the backdrop stays, the one underneath keeps its place
// (scroll included) and popSheet() returns to it exactly as it was. content: HTML, a render function, or,
// with opts.opener, a function that opens its own sheet (openX(...)), which then opens as the step in.
let pushLabel = null;
export function pushSheet(content, opts = {}) {
  const back = opts.back || 'Back';
  if (!current) { if (opts.opener) content(); else openSheet(typeof content === 'string' ? () => content : content, { ...opts, back: undefined }); return; }
  if (opts.opener) { pushLabel = back; try { content(); } finally { pushLabel = null; } return; }
  openSheet(typeof content === 'string' ? () => content : content, { ...opts, back });
}
export const popSheet = () => sheetBack();
export function openSheet(render, opts = {}) {
  if (!root) build();
  if (pushLabel && current && !opts.back && !opts.restore) opts = { ...opts, back: pushLabel };
  pushLabel = null;
  const was = !!current, prev = current;
  if (opts.restore) { /* going back: the sheet as it was, back button and all */ }
  else if (opts.back && current && current.r0 === render) render = current; // the same sheet again: keep its way back
  else if (opts.back && current && current !== render) { const r0 = render; backTo.push({ render: current, opts: curOpts, scroll: body.scrollTop }); render = () => `<button class="navback sheet-back" data-act="sheet-back">${ICON.back}<span>${opts.back}</span></button>${r0()}`; render.r0 = r0; }
  else if (!opts.back) backTo = [];
  // Another sheet in its place (not a step in that keeps a way back), or a step back out of one: the
  // one it replaces is closed properly.
  const prevCb = onClose; if (was && prevCb && (!opts.back || opts.restore) && prev !== render && prev?.r0 !== render) { onClose = null; try { prevCb(); } catch (e) { console.warn(e); } }
  current = render; curOpts = opts; onClose = opts.onClose || null; body.inert = false;
  panel.className = `sheet ${opts.cls || ''}`;
  morph(body, render());
  if (!was) { body.scrollTop = 0; root.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => { if (current) root.classList.add('shown'); })); document.documentElement.classList.add('locked'); }
  else body.scrollTop = opts.restore ? (+opts.scroll || 0) : 0;
  document.dispatchEvent(new Event('dp:sheet'));
}
export function refreshSheet() { if (current) morph(body, current()); }
export async function closeSheet() {
  if (!current) return;
  const under = backTo.map(x => x.opts?.onClose).filter(Boolean).reverse(); backTo = []; // the sheets it was opened from close too
  const cb = onClose; current = null; onClose = null;
  // Closing (its 380 ms slide): a tap on it does nothing, so no button acts on a sheet that's gone.
  body.inert = true; root.classList.remove('shown'); document.documentElement.classList.remove('locked');
  document.dispatchEvent(new Event('dp:sheet'));
  setTimeout(async () => { if (!current) { root.classList.remove('on'); body.textContent = ''; } }, 380);
  if (cb) cb();
  for (const f of under) if (f !== cb) { try { f(); } catch (e) { console.warn(e); } }
}

/* ---------- clipboard ---------- */
export async function copy(text, msg = 'Copied') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select(); try { document.execCommand('copy'); } catch { /* ignore */ } t.remove();
  }
  haptic(); toast(msg);
}

/* ---------- small renderers ---------- */
export const CHECK = '<svg viewBox="0 0 24 24" class="ck"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const sv = d => `<svg viewBox="0 0 24 24" class="ic">${d}</svg>`;
// An icon inline with text (headers, sublines): 1em, sitting on the baseline.
export const ii = k => (ICON[k] || '').replace('class="ic"', 'class="ic ii"');
/* ---------- askConfirm / askInput: bottom-sheet stand-ins for the browser's yes/no and text dialogs ---------- */
// Their own layer, above any open sheet (z-index 120), so the sheet underneath keeps its state.
let askEl = null;
function askLayer(html, wire) {
  return new Promise(resolve => {
    askEl?.remove();
    const el = askEl = document.createElement('div'); el.className = 'ask-root';
    el.innerHTML = `<div class="ask-scrim"></div><section class="ask-sheet" role="dialog" aria-modal="true">${html}</section>`;
    document.body.append(el);
    let done = false;
    const close = v => { if (done) return; done = true; el.classList.remove('on'); setTimeout(() => el.remove(), 260); if (askEl === el) askEl = null; resolve(v); };
    el.querySelector('.ask-scrim').addEventListener('click', () => close(wire.cancel));
    el.addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) close(wire.pick(b.dataset.ask, el)); });
    el.addEventListener('keydown', e => { if (e.key === 'Escape') close(wire.cancel); else if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); close(wire.pick('ok', el)); } });
    requestAnimationFrame(() => { el.classList.add('on'); el.querySelector('input')?.focus(); el.querySelector('input')?.select?.(); });
  });
}
export function askConfirm(o = {}) {
  if (typeof o === 'string') o = { title: o };
  const { title = 'Are you sure?', body = '', confirmLabel = 'Yes', danger = false } = o;
  return askLayer(`<h3>${esc(title)}</h3>${body ? `<p class="lead">${esc(body)}</p>` : ''}<div class="tk-2"><button class="btn" data-ask="no">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ask="ok">${esc(confirmLabel)}</button></div>`, { cancel: false, pick: v => v === 'ok' });
}
export function askInput(o = {}) {
  if (typeof o === 'string') o = { title: o };
  const { title = '', label = '', value = '', placeholder = '', type = 'text', confirmLabel = 'OK' } = o;
  const num = type === 'number';
  return askLayer(`<h3>${esc(title)}</h3>${label ? `<p class="lead">${esc(label)}</p>` : ''}<input class="in" type="${num ? 'text' : esc(type)}"${num ? ' inputmode="decimal"' : ''} value="${esc(String(value ?? ''))}" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="done" aria-label="${esc(title)}"><div class="tk-2" style="margin-top:12px"><button class="btn" data-ask="no">Cancel</button><button class="btn primary" data-ask="ok">${esc(confirmLabel)}</button></div>`, { cancel: null, pick: (v, el) => v === 'ok' ? el.querySelector('input').value : null });
}
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const ICON = {
  today: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  map: sv('<path d="M3.5 12h3l2-5 3.5 10 2.5-7 1.5 2h4.5"/>'),
  health: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 3c0 5.6-7.5 10-7.5 10z"/>'),
  control: sv('<path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6.3z"/><path d="M9 12l2 2 4-4"/>'),
  insights: sv('<path d="M5 19.5V13M10 19.5V8M15 19.5v-5M20 19.5V5"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  minus: sv('<path d="M5 12h14"/>'),
  x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  up: sv('<path d="M6 15l6-6 6 6"/>'),
  down: sv('<path d="M6 9l6 6 6-6"/>'),
  chev: sv('<path d="M9 6l6 6-6 6"/>'),
  cal: sv('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  edit: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  lock: sv('<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  eye: sv('<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  sync: sv('<path d="M19.5 12a7.5 7.5 0 0 1-13 5M4.5 12a7.5 7.5 0 0 1 13-5"/><path d="M17.5 3.5V7H14M6.5 20.5V17H10"/>'),
  play: sv('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
  stop: sv('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>'),
  sos: sv('<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4"/><circle cx="12" cy="12" r="3.5"/>'),
  wave: sv('<path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/>'),
  copy: sv('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>'),
  bolt: sv('<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>'),
  // 9.59 monochrome chrome icons (headers, hero, energy): 18px via .ic.c18
  spark: sv('<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
  shield: sv('<path d="M12 3.5l7 2.6v5.4c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6.1z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  flame: sv('<path d="M12 21c-3.6 0-6-2.5-6-5.8 0-3.6 2.8-5.5 3.6-8.7 1.9 1.2 3 3 3.2 4.9.8-.6 1.4-1.6 1.6-2.8 2 1.6 3.6 4 3.6 6.6 0 3.3-2.4 5.8-6 5.8z"/>'),
  clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  moon: sv('<path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/>'),
  meal: sv('<path d="M5 3.5v7a2.5 2.5 0 0 0 5 0v-7M7.5 3.5v17"/><path d="M17 20.5V3.5c-2.2 1.2-3.3 3.6-3.3 6.6V13H17"/>'),
  dumbbell: sv('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'),
  note: sv('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/>'),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  person: sv('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
  key: sv('<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l2.5 2.5M14 8l2 2"/>'),
  grid: sv('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
  phone: sv('<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 18.5h3"/>'),
  bell: sv('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  hand: sv('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6.5 7-2.6 0-4.2-1.4-5.5-3.5L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 15"/>'),
  cloud: sv('<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.5 4.5 0 0 1-.5 9z"/>'),
  sliders: sv('<path d="M5 7h9M18 7h1M5 17h1M10 17h9"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  target: sv('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>'),
  box: sv('<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>'),
  sparkle: sv('<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
  download: sv('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>'),
  back: sv('<path d="M15 6l-6 6 6 6"/>'),
};
// A progress ring (SVG). Same markup every time, so morph only moves the dash offset.
export function ring(frac, big, small, size = 112, cls = '') {
  const r = 46, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<div class="ring ${cls}" style="--sz:${size}px"><svg viewBox="0 0 108 108"><circle class="trk" cx="54" cy="54" r="${r}"/><circle class="bar" cx="54" cy="54" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - f)).toFixed(1)}"/></svg><div class="lab"><b class="num">${big}</b><small>${small}</small></div></div>`;
}
export const bar = (frac, cls = '') => `<div class="pbar ${cls}"><i style="transform:scaleX(${Math.max(0, Math.min(1, frac || 0)).toFixed(3)})"></i></div>`;
export const seg = (act, val, opts) => `<div class="seg" role="tablist">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === val}">${l}</button>`).join('')}</div>`;
