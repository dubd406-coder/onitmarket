/* ONIT Market service worker — basic offline shell only.
   Never cache auth, payment, API, or personalized responses. */
const CACHE = "onit-shell-v1";
const SHELL = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Same-origin only; never intercept cross-origin (Stripe, Supabase, etc.).
  if (url.origin !== self.location.origin) return;
  // Never cache API/auth/payment/checkout/dashboard/messages/orders.
  if (/^\/(api|auth|checkout|dashboard|messages|orders|notifications)(\/|$)/.test(url.pathname)) return;

  // Page navigations: network first, offline page as fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/offline.html"))
    );
    return;
  }

  // Static shell assets: cache first.
  if (SHELL.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request))
    );
  }
  // Everything else: default network, no caching.
});
