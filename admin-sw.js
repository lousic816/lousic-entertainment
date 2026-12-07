
const CACHE_NAME = "lousic-admin-v1";

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.add("./admin.html")
    )
  );

  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (
    event.request.mode === "navigate" &&
    new URL(event.request.url).pathname.endsWith("/admin.html")
  ) {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match("./admin.html")
      )
    );
  }
});
