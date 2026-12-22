// Service worker de Flora2050 : l'application reste utilisable hors réseau
// pour les zones déjà consultées.
// À CHAQUE PUBLICATION DE NOUVELLES DONNÉES, changer VERSION : les téléphones
// effacent alors les anciennes données et rechargent les nouvelles.
const VERSION = '2026-12-22-nicchie-ampie';
const COQUILLE = `coquille-${VERSION}`;   // page, script, style, icônes, Leaflet
const DONNEES = `donnees-${VERSION}`;     // dati/ : base, zones, distributions
const TUILES = 'tuiles';                  // fonds de carte OpenStreetMap déjà vus
const PHOTOS = 'photos';                  // photos Wikimedia déjà vues
const MAX = { [TUILES]: 1500, [PHOTOS]: 600 };

const FICHIERS = [
  './', 'index.html', 'a-propos.html', 'villes.html', 'gemelle.html', 'coupe.html', 'lingua.js', 'app.js', 'style.css', 'manifest.webmanifest',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/apple-touch-icon.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(COQUILLE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  const garder = new Set([COQUILLE, DONNEES, TUILES, PHOTOS]);
  e.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => !garder.has(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// le réseau d'abord (version fraîche), le cache si hors ligne
async function reseauDabord(req, nom) {
  try {
    const r = await fetch(req);
    if (r.ok) (await caches.open(nom)).put(req, r.clone());
    return r;
  } catch {
    return (await caches.match(req, { ignoreSearch: true })) || Response.error();
  }
}

// le cache d'abord (rapide, hors ligne), le réseau sinon
async function cacheDabord(req, nom) {
  const enCache = await caches.match(req);
  if (enCache) return enCache;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    const c = await caches.open(nom);
    await c.put(req, r.clone());
    if (MAX[nom]) limite(c, MAX[nom]);
  }
  return r;
}

async function limite(c, max) {                 // efface les plus anciennes entrées
  const cles = await c.keys();
  for (const k of cles.slice(0, Math.max(0, cles.length - max))) await c.delete(k);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin && u.pathname.includes('/dati/')) e.respondWith(cacheDabord(req, DONNEES));
  else if (u.hostname.endsWith('tile.openstreetmap.org')) e.respondWith(cacheDabord(req, TUILES));
  else if (u.hostname.endsWith('wikimedia.org')) e.respondWith(cacheDabord(req, PHOTOS));
  else if (u.hostname === 'unpkg.com') e.respondWith(cacheDabord(req, COQUILLE));
  else if (u.origin === location.origin) e.respondWith(reseauDabord(req, COQUILLE));
});
