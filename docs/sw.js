// Bracket Lab service worker: offline copy of the app + Bracket Lab alerts.
const CACHE = "bl-v2";
const SHELL = ["./", "index.html", "data.json", "manifest.webmanifest", "pwa.js", "icon-192.png?v=2", "icon-180.png?v=2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fresh = url.origin === location.origin && (req.mode === "navigate" || /\/(index\.html|data\.json)?$/.test(url.pathname) || url.pathname.endsWith("data.json"));
  if (fresh) { // network first, fall back to the last copy when offline
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req.mode === "navigate" ? "index.html" : new Request(url.pathname.endsWith("data.json") ? "data.json" : req.url), cp)); } return r; })
      .catch(() => caches.match(req.mode === "navigate" ? "index.html" : (url.pathname.endsWith("data.json") ? "data.json" : req), { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === "opaque") { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
});
self.addEventListener("push", e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (_) { m = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || "Bracket Lab", { body: m.body || "", icon: "icon-192.png?v=2", badge: "icon-192.png?v=2", tag: m.tag || "bl", data: { url: m.url || "./" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const to = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => { for (const c of cs) { if ("focus" in c) { c.navigate(to); return c.focus(); } } return self.clients.openWindow(to); }));
});
