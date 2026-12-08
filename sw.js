// LUFS-Ampel – Offline-Speicher (Service Worker)
// Liegt im selben Ordner wie LUFS-Ampel.html. Speichert die App beim ersten Öffnen,
// danach startet sie auch ohne Internet. Mit Internet wird automatisch die neueste Version geladen.
const CACHE = 'lufs-ampel-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Die Seite schickt nach dem Start ihre eigene Adresse, damit sie sofort gespeichert wird.
self.addEventListener('message', e => {
  const urls = (e.data && e.data.cache) || [];
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(urls.map(u =>
    fetch(u, { mode: u.startsWith(self.location.origin) ? 'same-origin' : 'no-cors' })
      .then(r => { if (r.ok || r.type === 'opaque') return c.put(u, r); })
      .catch(() => {})
  ))));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const isPage = req.mode === 'navigate' || req.destination === 'document';

  if (isPage) {
    // Seite: erst Internet versuchen (max. 3 s), sonst gespeicherte Version
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const net = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))
        ]);
        if (net.ok) c.put(req.url.split('#')[0], net.clone());
        return net;
      } catch (err) {
        return (await c.match(req.url.split('#')[0], { ignoreSearch: true })) ||
               (await c.match(req, { ignoreSearch: true })) ||
               new Response('<h1>Offline</h1><p>Die LUFS-Ampel wurde noch nicht gespeichert. Einmal mit Internet öffnen.</p>',
                            { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Schriften und sonstige Dateien: gespeicherte Version, im Hintergrund aktualisieren
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || new Response('', { status: 504 });
  })());
});
