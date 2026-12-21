// One 1-second loop for every live clock in the app (Cockpit, Live Pill, routine steps). Each part
// registers what it repaints; nothing runs while the app is in the background.
const subs = new Set();
let iv = 0;
function run() {
  if (document.visibilityState !== 'visible') return;
  for (const f of subs) { try { f(); } catch (e) { console.warn(e); } }
}
export function onTick(fn) { subs.add(fn); if (!iv) iv = setInterval(run, 1000); return () => subs.delete(fn); }
