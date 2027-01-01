/* Ortho Offline-First Service Worker (v5.3.1)
 * Strategy: Network-first with cache fallback & background cache refresh
 * so online sessions always get fresh builds while offline sessions run 100% locally via Blood Wasm.
 */
const CACHE_NAME = "ortho-v5.3.1-catalogue-2"
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/ortho.wasm",
  "/manifest.webmanifest",
  "/icon.svg",
]

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  )
})

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

self.addEventListener("fetch", event => {
  const req = event.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  event.respondWith(
    fetch(req)
      .then(resp => {
        if (resp && resp.ok) {
          const copy = resp.clone()
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {})
        }
        return resp
      })
      .catch(() => caches.match(req).then(cached => cached || caches.match("/index.html")))
  )
})
