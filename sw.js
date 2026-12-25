const CACHE_VERSION = "lafia-cache-v11_22";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./IMG_7129.png"
];

const BYPASS_HOSTS = [
  "firestore.googleapis.com",
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com",
  "www.googleapis.com",
  "www.gstatic.com"
];

function buildTabUrl(tab = "vente", filter = "all") {
  const url = new URL("./index.html", self.registration.scope);
  if (tab) url.searchParams.set("tab", String(tab));
  if (filter && filter !== "all") url.searchParams.set("filter", String(filter));
  return url.toString();
}

function parseTabFromUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl, self.registration.scope);
    return {
      tab: parsed.searchParams.get("tab") || "vente",
      filter: parsed.searchParams.get("filter") || "all"
    };
  } catch (e) {
    return { tab: "vente", filter: "all" };
  }
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.allSettled(
      STATIC_ASSETS.map(async asset => {
        try {
          const resp = await fetch(asset, { cache: "no-cache" });
          if (resp && resp.ok) await cache.put(asset, resp);
        } catch (e) {}
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.startsWith("lafia-cache-") && k !== CACHE_VERSION)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS_HOSTS.some(h => url.hostname.includes(h))) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE_VERSION);
        if (fresh && fresh.ok) cache.put("./index.html", fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE_VERSION);
        return (await cache.match("./index.html")) || (await cache.match("./")) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(req);
    const networkFetch = fetch(req)
      .then(resp => {
        if (resp && resp.ok && resp.type === "basic") {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
      .catch(() => null);

    return cached || (await networkFetch) || Response.error();
  })());
});

self.addEventListener("push", event => {
  let payload = {
    title: "LAFIA BOUTIQUE",
    body: "Nouvelle notification boutique.",
    tab: "vente",
    filter: "all",
    tag: "lafia-push"
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...(parsed || {}) };
    } catch (e) {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  const targetUrl = payload.url || buildTabUrl(payload.tab, payload.filter);

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || "./IMG_7129.png",
      badge: payload.badge || "./IMG_7129.png",
      tag: payload.tag || "lafia-push",
      renotify: true,
      data: {
        url: targetUrl,
        tab: payload.tab || "vente",
        filter: payload.filter || "all"
      }
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const data = event.notification.data || {};
  const fallbackParsed = parseTabFromUrl(data.url || "");
  const tab = data.tab || fallbackParsed.tab || "vente";
  const filter = data.filter || fallbackParsed.filter || "all";
  const targetUrl = data.url || buildTabUrl(tab, filter);

  event.waitUntil((async () => {
    const windowClients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });

    for (const client of windowClients) {
      if (client.url.startsWith(self.registration.scope)) {
        try {
          if ("navigate" in client && client.url !== targetUrl) {
            await client.navigate(targetUrl);
          }
          if ("focus" in client) await client.focus();
          client.postMessage({ type: "LAFIA_OPEN_TAB", tab, filter });
          return;
        } catch (e) {}
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow(targetUrl);
    }
  })());
});
