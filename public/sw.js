/*
 * FitLog service worker: makes the app installable, keeps static files and public
 * pages in cache, and keeps the app (/app) opening without signal.
 *
 * Pages under /app carry the person's data (the HTML holds the initial data), so
 * they live in their own cache, APP_CACHE: network first, the cached copy only
 * when the network fails, never a redirect or an error. It is erased when the session
 * ends and when an account signs in: here, on the way to /entrar and /confirmar-email,
 * and by the page (`clearAppCache` in hooks/use-app-cache.ts) on signing in, signing
 * out, deleting the account, erasing all data and withdrawing the health consent. API calls, Server Actions (POST), the ?_rsc payloads
 * and the e-mail links with ?token= are never cached.
 *
 * The page keeps the account's latest data in the same cache (KEPT_DATA_PATH in
 * lib/storage.ts), so it goes away with the screens. A kept screen is marked with
 * KEPT_PAGE, which tells the page to open with that data instead of its own, older one.
 */
const CACHE = "fitlog-v9";
const APP_CACHE = "fitlog-app-v3";
const KEPT_PAGE = "data-kept-page";
const APP_HOME = "/app";
const SIGN_IN = "/entrar";
const CONFIRM_EMAIL = "/confirmar-email";
const SHELL = ["/", "/favicon.svg", "/icon-192.png"];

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

/** Erases the kept /app pages (best effort). */
const eraseAppPages = () => caches.delete(APP_CACHE).catch(() => undefined);

/**
 * How Next redirects when the page had already started to stream: a 200 with this tag.
 * It is what a cookie whose session was ended elsewhere gets (components/signed-in-app.tsx).
 */
const SIGNED_OUT_TAG = new RegExp(`<meta id="__next-page-redirect"[^>]*url=${SIGN_IN}["?]`);

/**
 * Keeps an /app page for offline use, with the files it needs. Only a real page of the
 * signed-in app: an error or a redirect is not kept. A redirected navigation arrives as
 * an `opaqueredirect`, which hides the destination (it can also be a Wi-Fi login page),
 * so it erases nothing: the browser then asks for /entrar, and that erases the pages.
 */
async function keepAppPage(key, response) {
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.includes("text/html")) return;
  const html = await response.clone().text();
  if (SIGNED_OUT_TAG.test(html)) {
    await eraseAppPages();
    return;
  }
  const cache = await caches.open(APP_CACHE);
  const marked = html.replace("<html", `<html ${KEPT_PAGE}`);
  await cache.put(key, new Response(marked, { headers: response.headers }));
  await cacheAssets(html).catch(() => undefined);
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
    // signed out, this fetch follows the redirect and gets another page
    const home = await fetch(APP_HOME, { credentials: "same-origin" });
    if (!home.redirected) await keepAppPage(APP_HOME, home);
    else if (new URL(home.url).pathname === SIGN_IN) await eraseAppPages();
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

// The session ended (/entrar) or an account has just signed in through the e-mail link
// (/confirmar-email, without the ?error= of an expired link): the kept pages may be
// somebody else's.
const changesAccount = (url) =>
  url.pathname === SIGN_IN ||
  (url.pathname === CONFIRM_EMAIL && !url.searchParams.has("error"));

// The manifest is left to the network: a cached one would hide its changes from the installed app.
const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") ||
  /\.(?:png|svg|ico|webp|woff2?)$/.test(url.pathname);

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
  // or a ?next= with a path, would stay on the device. The pages that change the account
  // erase the kept /app pages, but only when the server answers: without signal, opening
  // /entrar says nothing about the session.
  if (request.mode === "navigate") {
    const erases = changesAccount(url);
    if (url.search !== "" && !erases) return;
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (erases && response.ok) await eraseAppPages();
          return url.search === "" ? keep(request, response) : response;
        })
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
