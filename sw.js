const CACHE_NAME = 'logistics-toolbox-dt-v1.37';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// 1. Pasang Service Worker baharu, ambil fail teras segar & aktifkan serta-merta
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(
        CORE_ASSETS.map(asset =>
          fetch(asset, { cache: 'no-store' })
            .then(res => (res.ok ? cache.put(asset, res) : null))
        )
      ))
      .then(() => self.skipWaiting())
  );
});

// 2. Padam semua cache versi lama secara automatik & ambil alih tab aktif
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(oldKey => caches.delete(oldKey))
      ))
      .then(() => self.clients.claim())
  );
});

// 3. Strategi Network-First + laluan terus tanpa cache untuk API Google Sheet
self.addEventListener('fetch', event => {
  const req = event.request;

  // Abaikan permintaan selain GET (contoh: POST simpan rekod ke Sheet)
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan sesekali cache respons Google Apps Script (Live Sync sentiasa segar)
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  // Kendalikan hanya fail aplikasi sendiri & pustaka SheetJS (import Excel)
  const isSameOrigin = url.origin === self.location.origin;
  const isSheetJs = url.hostname === 'cdn.sheetjs.com';
  if (!isSameOrigin && !isSheetJs) return;

  event.respondWith(
    (async () => {
      try {
        const isNavOrHtml =
          req.mode === 'navigate' ||
          url.pathname.endsWith('/') ||
          url.pathname.endsWith('.html');

        // Pintas cache HTTP pelayar untuk fail HTML supaya versi baharu terus dimuat
        const networkResp = isNavOrHtml
          ? await fetch(req.url, { cache: 'no-store' })
          : await fetch(req);

        if (networkResp && (networkResp.ok || networkResp.type === 'opaque')) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, networkResp.clone()).catch(() => {});
        }
        return networkResp;
      } catch (err) {
        // Sandaran luar talian (Offline)
        const cached = await caches.match(req);
        if (cached) return cached;

        if (req.mode === 'navigate') {
          const fallbackIndex = await caches.match('./index.html');
          if (fallbackIndex) return fallbackIndex;
        }
        throw err;
      }
    })()
  );
});
