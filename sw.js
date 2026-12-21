'use strict';
// Service Worker: macht das Spiel installierbar und offline spielbar.
// Netz zuerst (immer die neueste Version), bei fehlender Verbindung die zuletzt geladene Fassung aus dem Zwischenspeicher.
// cache: 'no-cache' – der Browser fragt bei jeder Datei nach, ob sie sich geändert hat (sonst mischten sich nach einem Update
// alte und neue Skripte aus dem HTTP-Cache). Unverändert antwortet der Server knapp mit 304.
// Beim Installieren wird alles vorab geladen, was index.html einbindet – so ist das Spiel schon nach dem ersten Besuch
// vollständig offline spielbar (nicht erst, wenn jede Datei einmal abgerufen wurde).

const CACHE = 'roguecraft-v6';   // bei einer neuen Spielversion erhöhen (räumt alte Zwischenspeicher weg)

async function precache() {
  const c = await caches.open(CACHE);
  const html = await (await fetch('./index.html', { cache: 'no-cache' })).text();
  // Eingebundene eigene Dateien (src/href ohne Protokoll): Skripte, Stil, Manifest, Symbol
  const files = [...html.matchAll(/(?:src|href)="([^":#?]+)"/g)].map(m => m[1]);
  await c.addAll(['./', './index.html', ...new Set(files)].map(f => new Request(f, { cache: 'no-cache' })));
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(precache().catch(() => {})); });
// Alte Zwischenspeicher früherer Fassungen entfernen
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      // Ersatzseite nur für Seitenaufrufe – ein fehlendes Skript als HTML ausgeliefert ergäbe nur verwirrende Folgefehler
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
