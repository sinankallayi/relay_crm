const version = 'relay-BUILD_ID'
const assets = new Set(ASSETS)

self.addEventListener('install', (event) => {
  // A single atomic write keeps the previous build usable if any download fails.
  const requests = Array.from(assets, (path) => new Request(path, { cache: 'reload' }))
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  // Let the old worker finish serving its clients before pruning its assets.
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (/^relay-[a-f0-9]{12,16}$/.test(key) && key !== version) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

function staticAsset(pathname) {
  // Normalize encoded segment names, and ignore only the query on known static assets.
  let key
  try {
    key = pathname
      .split('/')
      .map((part) => encodeURIComponent(decodeURIComponent(part)))
      .join('/')
  } catch {
    return
  }
  if (assets.has(key)) return key
  const route = key.replace(/\/index\.html$/, '/').replace(/\/?$/, '/')
  if (assets.has(route)) return route
  // Next may request a slashless flight payload, e.g. /leads.txt instead of /leads/index.txt.
  const flight = key.replace(/\.txt$/, '/index.txt')
  if (assets.has(flight)) return flight
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' && request.method !== 'HEAD') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const key = staticAsset(url.pathname)
  if (!key) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      const result = await cache.match(key)
      if (!result) return fetch(request)
      // Next checks the route with HEAD before prefetching static segments.
      if (request.method === 'HEAD') return new Response(null, { headers: result.headers })
      return result
    })(),
  )
})
