// Service worker для GitHub Pages: страница и код — network-first (всегда свежая
// версия при каждом открытии, при отсутствии сети — кэш), медиа — cache-first
// (имена файлов неизменяемы: ключи образов и паков содержат содержимое).
// GitHub Pages навязывает Cache-Control: max-age=600 и не даёт своих заголовков,
// поэтому сброс устаревшей версии делает этот worker, а не сервер.
const SHELL_CACHE = 'svoya-shell-v1';
const MEDIA_CACHE = 'svoya-media-v1';
const MEDIA_RE = /\.(?:webp|png|jpe?g|gif|svg|ico|mp3|ogg|oga|wav|m4a|aac|flac|woff2?)(?:\?[^/]*)?$/i;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key !== SHELL_CACHE && key !== MEDIA_CACHE)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // Медиа: отдаём из кэша, догружаем при промахе и кладём свежую копию.
  if (MEDIA_RE.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        if (fresh.ok) await cache.put(req, fresh.clone());
        return fresh;
      } catch {
        return Response.error();
      }
    })());
    return;
  }

  // Страница, JS, CSS, JSON: всегда спрашиваем сервер. Режим no-cache заставляет
  // браузер слать условный запрос (ETag/Last-Modified): GitHub Pages отвечает
  // 304 на неизменившиеся файлы, так что трафик минимальный, а версия свежая.
  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });
      if (fresh.ok && fresh.type === 'basic') await cache.put(req, fresh.clone());
      return fresh;
    } catch {
      const hit = await cache.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const index = await cache.match(new URL('index.html', self.location).href);
        if (index) return index;
      }
      return Response.error();
    }
  })());
});