/*
 * FitLog service worker: makes the app installable, keeps static files and public
 * pages in cache, and keeps the app (/app) opening without signal.
 *
 * Pages under /app carry the person's data (the HTML holds the initial data), so
 * they live in their own cache, APP_CACHE: network first, the cached copy only
 * when the network fails, never a redirect (signed out) or an error, and the page
 * erases it when the person signs out or deletes the account (`clearAppCache` in
 * components/account-section.tsx). API calls, Server Actions (POST), the ?_rsc
 * payloads and the e-mail links with ?token= are never cached.
 */
const CACHE = "fitlog-v8";
const APP_CACHE = "fitlog-app-v1";
const APP_HOME = "/app";
const SHELL = ["/", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png"];

const assetsIn = (html) => new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? []);

/** Caches the hashed JS/CSS files that a page references (best effort). */
async function cacheAssets(html) {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [...assetsIn(html)].map((url) =>
      cache.match(url).then((hit) => hit || cache.add(url).catch(() => undefined)),
    ),
  );
}

/**
 * Keeps an /app page for offline use, with the files it needs. Only a real page of
 * the signed-in app: a redirect (to /entrar, session over) or an error is not kept,
 * and a redirect erases what was kept, since the session that saw it is gone.
 */
async function keepAppPage(key, response) {
  if (response.redirected) {
    await caches.delete(APP_CACHE);
    return;
  }
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.includes("text/html")) return;
  const cache = await caches.open(APP_CACHE);
  await cache.put(key, response.clone());
  await cacheAssets(await response.text()).catch(() => undefined);
}

/**
 * Caches the shell and the files the landing references, plus the app home when
 * the person is signed in (the worker is registered from inside /app).
 */
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  try {
    await cacheAssets(await (await cache.match("/")).text());
  } catch {
    /* precaching assets is best effort: they are also cached when first used */
  }
  try {
    await keepAppPage(APP_HOME, await fetch(APP_HOME, { credentials: "same-origin" }));
  } catch {
    /* offline or signed out: the app home is kept on the next visit */
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

// Also drops the older caches, which mixed /app pages with the public ones (v6 and
// older) and held e-mail links with ?token= (v6).
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE && k !== APP_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// The e-mail links carry a ?token= (one-time, but it would stay readable on a shared
// device), and ?_rsc are the app's payloads: neither goes to the cache.
const isPrivate = (url) =>
  url.pathname.startsWith("/api/") ||
  url.searchParams.has("token") ||
  url.searchParams.has("_rsc");

const isApp = (url) => url.pathname === APP_HOME || url.pathname.startsWith(`${APP_HOME}/`);

const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") ||
  /\.(?:png|svg|ico|webp|webmanifest|woff2?)$/.test(url.pathname);

const keep = (request, response) => {
  if (response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isPrivate(url)) return;

  // The app: network first, so the data is always the server's when there is signal.
  // Without signal, the kept copy of the same screen, or else the app home.
  // Pages with a query string are neither kept nor served.
  if (isApp(url)) {
    if (request.mode !== "navigate" || url.search !== "") return;
    event.respondWith(
      fetch(request)
        .then((response) => {
          event.waitUntil(keepAppPage(url.pathname, response.clone()).catch(() => undefined));
          return response;
        })
        .catch(() =>
          caches
            .open(APP_CACHE)
            .then((cache) =>
              cache.match(url.pathname).then((hit) => hit || cache.match(APP_HOME)),
            )
            .then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  // Public pages: network first so deploys show up, cache as the offline fallback.
  // A page with a query string is left to the network: a ?token= under another name,
  // or a ?next= with a path, would stay on the device.
  if (request.mode === "navigate") {
    if (url.search !== "") return;
    event.respondWith(
      fetch(request)
        .then((response) => keep(request, response))
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match("/")),
        ),
    );
    return;
  }

  // Hashed assets never change: serve from cache, fetch once.
  if (isStatic(url)) {
    event.respondWith(
      caches
        .match(request)
        .then((cached) => cached || fetch(request).then((r) => keep(request, r))),
    );
  }
});
