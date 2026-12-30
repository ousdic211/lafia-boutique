const CACHE_NAME = "lafia-boutique-v11-24";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./IMG_7129.png"
];
const MEDIA_ASSETS = [
  "./video_1.mov"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)));
      await Promise.allSettled(
        MEDIA_ASSETS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((res) => (res && res.status === 200 ? cache.put(url, res) : null))
            .catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key.startsWith("lafia-boutique-"))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Ne jamais mettre en cache Firebase, Google Auth, SDK CDN ou API externes
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes("firestore.googleapis.com") ||
    url.hostname.includes("googleapis.com") ||
    url.hostname.includes("gstatic.com") ||
    url.pathname.endsWith("/firebase-config.json")
  ) {
    return;
  }

  // Navigation HTML : réseau d'abord, repli sur index.html en cache
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cachedIndex = await caches.match("./index.html", { ignoreSearch: true });
          return cachedIndex || caches.match("./", { ignoreSearch: true }) || Response.error();
        })
    );
    return;
  }

  // Code & manifest : réseau d'abord, repli cache
  const isCodeOrManifest = /\.(js|css|json)$/i.test(url.pathname);
  if (isCodeOrManifest) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Médias / images : cache d'abord, puis réseau + mise en cache (hors réponses partielles 206)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic" && !req.headers.has("range")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => Response.error());
    })
  );
});
