/* Static shell only: never API/Auth/Supabase responses or document bytes. */
const CACHE_PREFIX = "eylo-offline-shell-v2-";
const LEGACY_CACHE = "eylo-offline-shell-v1";
const META_CACHE = "eylo-offline-shell-meta-v1";
const ACTIVE_KEY = "/active-shell";
async function activeCacheName() {
  try {
    const meta = await caches.open(META_CACHE);
    const value = await meta.match(ACTIVE_KEY);
    const name = value ? (await value.json()).cacheName : "";
    return typeof name === "string" && name.startsWith(CACHE_PREFIX)
      ? name
      : LEGACY_CACHE;
  } catch {
    return LEGACY_CACHE;
  }
}
async function removeCache(name) {
  try {
    await caches.delete(name);
  } catch {
    // A failed cleanup must not make the active cache unavailable.
  }
}
let shellPreparationQueue = Promise.resolve();
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
const staticAsset = (raw) => {
  try {
    const url = new URL(raw, self.location.origin);
    return url.origin === self.location.origin &&
      /^\/assets\/[A-Za-z0-9_.-]+$/.test(url.pathname) &&
      !url.search &&
      !url.hash
      ? url
      : null;
  } catch {
    return null;
  }
};
self.addEventListener("message", (event) => {
  if (event.data?.type !== "EYLO_CACHE_SHELL") return;
  const preparation = shellPreparationQueue.catch(() => {}).then(async () => {
      const failures = [];
      const stageName = `${CACHE_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      let total = 0;
      try {
        const cache = await caches.open(stageName);
        const shell = await fetch("/");
        if (
          !shell.ok ||
          !shell.headers.get("content-type")?.includes("text/html")
        )
          throw new Error("Shell unavailable");
        const html = await shell.clone().text();
        if (html.length > 1048576) throw new Error("Shell budget exceeded");
        const urls = [
          ...(Array.isArray(event.data.urls) ? event.data.urls : []),
          ...Array.from(
            html.matchAll(/(?:src|href)="([^"<>]+)"/g),
            (match) => match[1],
          ),
        ];
        const assets = [
          ...new Set(
            urls
              .map(staticAsset)
              .filter(Boolean)
              .map((url) => url.href),
          ),
        ];
        if (!assets.length || assets.length > 100)
          throw new Error("Invalid static asset coverage");
        await cache.put("/offline-shell", shell);
        for (const asset of assets) {
          try {
            const response = await fetch(asset);
            if (
              !response.ok ||
              Number(response.headers.get("content-length")) > 5242880
            )
              throw new Error("Asset unavailable");
            const bytes = await response.clone().arrayBuffer();
            if (
              bytes.byteLength > 5242880 ||
              total + bytes.byteLength > 20971520
            )
              throw new Error("Cache budget exceeded");
            total += bytes.byteLength;
            await cache.put(asset, response);
          } catch {
            failures.push(asset);
          }
        }
        if (failures.length) throw new Error("Static asset coverage is incomplete");

        // Commit by switching one manifest entry only after the new shell and
        // every asset are cached. A failed refresh leaves the previous shell usable.
        const meta = await caches.open(META_CACHE);
        const previousName = await activeCacheName();
        await meta.put(ACTIVE_KEY, new Response(JSON.stringify({ cacheName: stageName }), {
          headers: { "content-type": "application/json" },
        }));
        for (const name of await caches.keys()) {
          if (name.startsWith(CACHE_PREFIX) && name !== stageName) await removeCache(name);
        }
        if (previousName !== LEGACY_CACHE && previousName !== stageName) {
          await removeCache(previousName);
        }
      } catch {
        if (!failures.length) failures.push("shell");
        await removeCache(stageName);
      }
      event.ports?.[0]?.postMessage({
        cached: failures.length === 0,
        failures: failures.length,
      });
  });
  shellPreparationQueue = preparation.catch(() => {});
  event.waitUntil(preparation);
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  if (event.request.mode === "navigate" && url.pathname === "/offline")
    event.respondWith(
      fetch(event.request).catch(
        async () => {
          const cacheName = await activeCacheName();
          return (await caches.match("/offline-shell", {
            cacheName,
            ignoreVary: true,
          })) ||
          new Response("Prepare Offline access while online first.", {
            status: 503,
          });
        },
      ),
    );
  else if (staticAsset(url.href))
    event.respondWith(
      fetch(event.request).catch(
        async () => {
          const cacheName = await activeCacheName();
          return (await caches.match(event.request, {
            cacheName,
            ignoreVary: true,
          })) || new Response("Asset unavailable offline.", { status: 503 });
        },
      ),
    );
});
