self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(event.request.url);

  if (
    (requestUrl.protocol !== "http:" && requestUrl.protocol !== "https:") ||
    (event.request.cache === "only-if-cached" && event.request.mode !== "same-origin")
  ) {
    return;
  }

  event.respondWith(
    caches.open("fit-app-v1").then(async (cache) => {
      const cached = await cache.match(event.request);

      if (cached) {
        return cached;
      }

      const response = await fetch(event.request);

      if (
        response.ok &&
        requestUrl.origin === self.location.origin &&
        (event.request.destination === "document" ||
          event.request.destination === "script" ||
          event.request.destination === "style")
      ) {
        cache.put(event.request, response.clone());
      }

      return response;
    })
  );
});
