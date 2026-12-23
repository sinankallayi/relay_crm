const CACHE_NAME = 'relay-shell-v4'
const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/relay.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('relay-') && key !== CACHE_NAME) {
          await caches.delete(key)
        }
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (!SHELL_ASSETS.includes(url.pathname)) return
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches
            .open(CACHE_NAME)
            .then((c) => c.put(request, copy))
            .catch(() => {})
          return res
        })
        .catch(() => caches.match(request)),
    )
    return
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)))
})
