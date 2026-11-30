/* London Trip Planner — service worker.
 * App files are precached so the app opens offline. Map tiles, map fonts and
 * web fonts are cached as they're used (and by "Save map offline"). */
const VERSION = "v10-2026-11-30";
const APP_CACHE = `ltg-app-${VERSION}`;
const MAP_CACHE = "ltg-map-v1";     // kept across app updates
const FONT_CACHE = "ltg-fonts-v1";

const APP_FILES = [
  "./", "index.html", "manifest.webmanifest",
  "css/styles.css",
  "js/data.js", "js/basemap.js", "js/engine.js", "js/app.js", "js/stays-data.js", "js/stays.js", "data/stays.json",
  "vendor/leaflet.js", "vendor/leaflet.css",
  "vendor/maplibre-gl.js", "vendor/maplibre-gl.css", "vendor/leaflet-maplibre-gl.js", "vendor/qrcode.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ltg-app-") && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const cacheFirst = async (req, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
};

const networkFirst = async (req, cacheName) => {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
};

const staleWhileRevalidate = async (req, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // the app itself: fresh when online, cached when offline
  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      e.respondWith(networkFirst(req, APP_CACHE).catch(() => caches.match("index.html")));
    } else {
      e.respondWith(networkFirst(req, APP_CACHE));
    }
    return;
  }

  // OpenFreeMap: style and tile index change weekly, tiles/fonts/sprites are immutable per URL
  if (url.hostname === "tiles.openfreemap.org") {
    const meta = url.pathname.startsWith("/styles/") || /^\/planet\/?$/.test(url.pathname);
    e.respondWith(meta ? networkFirst(req, MAP_CACHE) : cacheFirst(req, MAP_CACHE));
    return;
  }
  if (url.hostname === "tile.openstreetmap.org") { e.respondWith(cacheFirst(req, MAP_CACHE)); return; }

  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(staleWhileRevalidate(req, FONT_CACHE));
  }
});
