// Offline cache. Bump VERSION (and js/version.js) whenever any file changes.
const VERSION = 'daypulse-v9.79.0';
const FILES = ['./', 'index.html', 'get.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/core.js', 'js/ui.js', 'js/act.js', 'js/sync.js', 'js/config.js', 'js/version.js', 'js/pg27.js', 'js/quick.js', 'js/native.js', 'js/hparse.js', 'js/ai.js', 'js/dayplan.js', 'js/dayblocks.js', 'js/cal.js', 'js/music.js', 'js/weather.js', 'js/report.js', 'js/ledger.js', 'js/audio.js', 'js/coach.js', 'js/shortcuts.js', 'js/signed.js', 'js/install.js', 'js/guess.js',
  'js/views/today.js', 'js/views/coachai.js', 'js/views/calview.js', 'js/views/musicview.js', 'js/views/wxview.js', 'js/views/map.js', 'js/views/health.js', 'js/views/control.js', 'js/views/insights.js', 'js/views/flows.js', 'js/views/settings.js', 'js/views/editor.js', 'js/views/now.js', 'js/views/review.js', 'js/views/tag.js', 'js/views/widgets.js', 'js/views/setup.js', 'js/views/habit.js', 'js/views/kit.js', 'js/views/day.js', 'js/tasks.js', 'js/views/plan.js', 'js/body.js', 'js/views/body.js', 'js/views/deep.js', 'js/views/self.js', 'js/analysis.js', 'js/journal.js', 'js/pva.js', 'js/views/journal.js', 'js/motion.js', 'js/menu.js', 'js/focus.js', 'js/templates.js', 'js/views/blocks.js', 'js/views/extra.js', 'js/clean.js', 'js/recap.js', 'js/player.js', 'js/livepill.js', 'js/views/flow.js', 'js/rest.js', 'js/views/build.js', 'js/views/quit.js', 'js/views/undo.js', 'js/views/goodbad.js', 'js/views/duty.js', 'js/views/neet.js', 'js/views/drive.js', 'js/views/rules.js', 'js/views/ladder.js', 'js/views/life.js', 'js/views/polish.js', 'js/nav.js', 'js/ideal.js', 'js/views/ideal.js', 'js/checkin.js', 'js/views/ckcard.js', 'js/brief.js', 'js/views/briefcard.js', 'js/sensed.js', 'js/floorx.js', 'js/views/dossier.js', 'js/replan.js', 'js/sfx.js', 'js/batcanvas.js', 'js/cockpit.js', 'js/gestures.js', 'js/ritual.js', 'js/charts.js', 'js/cmdk.js', 'js/groups.js', 'js/dd.js', 'js/entity.js', 'js/timeline.js', 'js/bedask.js', 'js/playbooks.js', 'js/views/playbooks.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
// A new version downloads in full (each file asked for by version, so no CDN copy of an older file
// slips in), then waits. The page tells it to take over (Update, or while the app is in the
// background), and reloads: one version at a time, never old files mixed with new.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(FILES.map(async f => {
    const res = await fetch(new Request(`${f}${f.includes('?') ? '&' : '?'}v=${VERSION}`, { cache: 'reload' }));
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    await c.put(new Request(f), res);
  }))));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('daypulse-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache first for this app's own files: opens instantly, works with no signal. Supabase and
// PG27's files are never intercepted here.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const base = new URL('./', self.registration.scope).pathname;
  // Signed Shortcut files always come from the network, so a re-signed one is never stale.
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(base) || url.pathname.startsWith(base + 'shortcuts/')) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { const res = await (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' })); if (res.ok) c.put(e.request, res.clone()); return res; }
    catch { return (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  }));
});
