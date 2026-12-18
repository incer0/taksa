/* Service worker PWA «Такса-симулятор».
   Версия кэша подставляется при сборке (build.py) по хэшу index.html. */
const VERSION = '2d75f7854f';
const CACHE = 'taksa-cache-' + VERSION;
const CORE = [
  './index.html',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-1024.png',
  './icons/icon.svg',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(async url => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res);
      } catch (err) { /* отдельный ресурс не скачался — не валим установку */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('taksa-cache-') === 0 && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Навигация: отдаём кэш мгновенно (офлайн важно), параллельно обновляем его из сети.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./index.html');
      const network = fetch(req).then(async res => {
        if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
          await cache.put('./index.html', res.clone());
        }
        return res;
      }).catch(() => null);
      if (cached){
        event.waitUntil(network.then(() => undefined, () => undefined));
        return cached;
      }
      const fresh = await network;
      if (fresh) return fresh;
      return new Response('<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Такса офлайн</title></head><body style="background:#140f0c;color:#f6ead8;font-family:system-ui;padding:28px;text-align:center"><h1>🐕 Такса офлайн</h1><p>Чтобы игра работала без интернета, открой её один раз с подключением к сети.</p></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    })());
    return;
  }

  // Остальное: кэш → сеть (с докэшированием).
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
