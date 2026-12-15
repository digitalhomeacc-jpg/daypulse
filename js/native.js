// The iPhone app (DoctorMe). When DayPulse runs inside it (not in Safari), this hands the Home Screen
// and Lock Screen widgets, the Lock Screen timer and the reminders what they show, and takes in what
// was tapped on a widget while the app was closed: each tap is applied at the time it was made,
// exactly like a Shortcut tap (applyQuick), once. In Safari none of this runs.
import { S, onSave, today, running, moment, active, showName, countOn, water, changeSrc, save } from './core.js';
import { serverExtras } from './coach.js';
import { topMoves } from './views/now.js';
import { applyQuick } from './quick.js';
import { alarmsAhead } from './tasks.js';
import { toast, haptic } from './ui.js';

const H = window.webkit?.messageHandlers?.dm;
export const inApp = !!H;
const post = (t, d) => { try { H.postMessage({ t, d }); } catch { /* the app went away */ } };

// What the widgets show. Names as on the Lock Screen (stealth names), never the private habit.
export function nativeSnap() {
  const st = S.settings.stealth; S.settings.stealth = true;
  try {
    const t = today(), w = serverExtras(topMoves(4)).widget, r = running(), rm = r && moment(r.c);
    const run = w.task ? { i: w.task.i, n: w.task.n, a: w.task.a, e: w.task.e, task: 1, k: w.task.k, c: rm?.color || '#4cc9c0' }
      : w.run ? { i: w.run.i, n: w.run.n, a: r?.a || w.run.since, e: null, task: 0, c: w.run.c } : null;
    const btn = [];
    // Timers you start and stop: the good ones first, never Screen (Screen Time maps it) or a private one.
    for (const m of active('moments').filter(m => !m.vault && m.id !== 'screen').sort((a, b) => (a.kind === 'good' ? 0 : 1) - (b.kind === 'good' ? 0 : 1)))
      btn.push({ k: `toggle:${m.id}`, ty: 't', n: showName(m), i: m.icon || '⏱', c: m.color || '#64748b', on: r?.c === m.id ? 1 : 0, a: r?.c === m.id ? r.a : 0 });
    // Counters: each tap is one (or one glass of water).
    for (const hb of active('habits').filter(hb => !hb.vault && !hb.quiet))
      btn.push({ k: hb.id, ty: 'c', n: showName(hb), i: hb.icon || '•', c: hb.color || '#64748b', cnt: countOn(t, hb.id), cap: +hb.cap || 0, u: hb.unit === 'min' ? 'min' : '', step: hb.unit === 'min' ? +hb.step || 15 : 1 });
    btn.push({ k: 'water', ty: 'c', n: 'Water', i: '💧', c: '#38bdf8', cnt: water(t), cap: 0, u: 'ml', step: +S.settings.glass || 250 });
    btn.push({ k: 'urge_resisted', ty: 'c', n: 'Urge beaten', i: '🛡️', c: '#22c55e', cnt: countOn(t, 'urge_resisted'), cap: 0, u: '', step: 1 });
    const fl = (w.floor || []).map(f => ({ k: `floor:${f.id}`, i: f.i, n: f.n, ok: (w.floorDone || []).includes(f.id) ? 1 : 0 }));
    return {
      v: 1, at: Date.now(), d: t, run, todo: (w.todo || []).map(x => ({ k: x.k, i: x.i, n: x.n, at: x.at, e: x.e, ok: x.ok })),
      btn, floor: fl, study: w.study || 0, sleep: w.sleep, next: w.next || '', lvl: w.lvl || '',
      // Reminders for the app to put on this phone (it replaces its own, so nothing is set twice).
      alarms: alarmsAhead().slice(0, 40).map(a => ({ id: a.id, ms: a.ms, title: a.name, body: a.label })),
    };
  } finally { S.settings.stealth = st; }
}

let tm = null;
const push = () => { clearTimeout(tm); tm = setTimeout(() => { try { post('snap', { app: 'dp', snap: nativeSnap() }); } catch (e) { console.warn(e); } }, 800); };

// The app calls this with the widget taps it holds (oldest first); each is applied once, at its time.
const SEEN = 'daypulse.native.seen';
window.__dmTaps = list => {
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
  const msgs = [], ids = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || x.app !== 'dp' || !x.id) continue; ids.push(x.id);
    if (seen.has(x.id)) continue; seen.add(x.id);
    const m = applyQuick({ kind: x.kind, val: x.val, note: x.note || '', at: +x.at || Date.now(), id: `w${x.id}`, src: 'widget' });
    if (m) msgs.push(m);
  }
  if (msgs.length) {
    changeSrc(`Widget: ${msgs.slice(0, 3).join(' · ')}${msgs.length > 3 ? ` +${msgs.length - 3}` : ''}`, 'shortcut');
    save(); document.dispatchEvent(new Event('dp:render')); haptic();
    toast(msgs.length === 1 ? `From the widget: ${msgs[0]}` : `${msgs.length} widget taps added`);
  }
  try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-400))); } catch { /* ignore */ }
  if (ids.length) post('ack', { ids });
  push();
};

if (inApp) {
  document.documentElement.classList.add('in-app');
  onSave(push);
  const wake = () => { post('drain', { app: 'dp' }); push(); };
  window.addEventListener('dm-foreground', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  // The next to-do and the reminders move with the clock, not only with taps.
  setInterval(() => { if (!document.hidden) push(); }, 5 * 60e3);
  setTimeout(wake, 1200);
}
