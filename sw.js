// Offline cache. Bump VERSION (and js/version.js) whenever any file changes.
const VERSION = 'daypulse-v9.16';
const FILES = ['./', 'index.html', 'get.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/core.js', 'js/ui.js', 'js/act.js', 'js/sync.js', 'js/config.js', 'js/version.js', 'js/pg27.js', 'js/quick.js', 'js/hparse.js', 'js/ledger.js', 'js/audio.js', 'js/coach.js', 'js/shortcuts.js', 'js/signed.js', 'js/install.js', 'js/guess.js',
  'js/views/today.js', 'js/views/map.js', 'js/views/health.js', 'js/views/control.js', 'js/views/insights.js', 'js/views/flows.js', 'js/views/settings.js', 'js/views/editor.js', 'js/views/now.js', 'js/views/review.js', 'js/views/tag.js', 'js/views/widgets.js', 'js/views/setup.js', 'js/views/habit.js', 'js/views/kit.js', 'js/views/day.js', 'js/tasks.js', 'js/views/plan.js', 'js/body.js', 'js/views/body.js', 'js/views/deep.js', 'js/views/self.js', 'js/analysis.js', 'js/journal.js', 'js/pva.js', 'js/views/journal.js', 'js/motion.js', 'js/menu.js', 'js/focus.js', 'js/templates.js', 'js/views/blocks.js', 'js/views/extra.js', 'js/clean.js', 'js/recap.js', 'js/player.js', 'js/views/flow.js', 'js/rest.js', 'js/views/build.js', 'js/views/quit.js', 'js/views/undo.js', 'js/views/duty.js', 'js/views/neet.js', 'js/views/drive.js', 'js/views/life.js', 'js/nav.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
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
    try { const res = await fetch(e.request); if (res.ok) c.put(e.request, res.clone()); return res; }
    catch { return (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  }));
});
