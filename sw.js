/* Office Empire — Offline service worker (cache-first, zero network dependency) */
const CACHE = 'office-empire-v1';
const ASSETS = [
  'index.html', 'manifest.webmanifest', 'icon.svg',
  'css/design.css', 'css/screens.css',
  'js/core/utils.js', 'js/data/config.js',
  'js/sim/state.js', 'js/sim/economy.js', 'js/sim/world.js', 'js/sim/employees.js',
  'js/sim/business.js', 'js/sim/progression.js', 'js/sim/save.js', 'js/sim/engine.js',
  'js/render/sprites.js', 'js/render/iso.js',
  'js/ui/components.js', 'js/ui/screens.js', 'js/ui/screens_extra.js', 'js/ui/popups.js', 'js/ui/app.js'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).catch(() => caches.match('index.html'))));
});
