// Bella Sara Vault works offline once opened, and opens instantly: its own files come from the copy kept here. A new
// version of the app is a new APP name below (the website's build puts one in): the browser sees this file changed, fetches every file of the new version
// together, and switches to it whole (never half old, half new). The card list is kept by version. The card pictures
// (js/pics.js) are only on the website locked (js/locked.js): opened on this device, they're handed out from here.
const APP = "bsv-app-1", DATA = "bsv-data", PICS = "bsv-pics";
const FILES = ["./", "index.html", "app.css", "manifest.webmanifest", "js/backup.js", "js/bulk.js", "js/data.js", "js/google.js", "js/locked.js", "js/looks.js", "js/main.js",
  "js/nav.js", "js/photos.js", "js/pics.js", "js/scan.js", "js/scroll.js", "js/shops.js", "js/store.js", "js/sync.js", "js/tracker.js",
  "js/ui.js", "js/screens/add.js", "js/screens/appearance.js", "js/screens/binder.js", "js/screens/card.js",
  "js/screens/cards.js", "js/screens/filters.js", "js/screens/hunt.js", "js/screens/insights.js",
  "js/screens/photo.js", "js/screens/placeholders.js", "js/screens/rules.js", "js/screens/sets.js",
  "js/screens/settings.js", "js/screens/shop.js", "js/screens/value.js", "vendor/hooks.js", "vendor/htm.js",
  "vendor/preact.js", "fonts/barlow-400.woff2", "fonts/barlow-500.woff2", "fonts/barlow-600.woff2",
  "fonts/barlow-condensed-700.woff2", "fonts/barlow-condensed-800.woff2", "fonts/barlow-semi-condensed-500.woff2",
  "fonts/barlow-semi-condensed-600.woff2", "fonts/berkshire-swash-400.woff2", "icons/icon-192.png"];

self.addEventListener("install", e => {
  // (every file fresh from the website, not from the browser's own copies; if one can't be fetched, this version
  // isn't installed and the last one carries on)
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("bsv-app-") && k !== APP).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                       // (eBay's listing pictures: the browser keeps those)
  const scope = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope)) return;
  const path = url.pathname.slice(scope.length);
  if (path === "data/version.json" || path === "oauth.html" || path.startsWith("locked/")) return;   // (always asked fresh)
  if (path.startsWith("pics/")) { e.respondWith(picture(req)); return; }
  if (path.startsWith("data/")) { e.respondWith(dataFile(req, url)); return; }
  e.respondWith(appFile(req));
});
// the app's own files: this version's copy (anything not in it, from the website)
async function appFile(req) {
  const c = await caches.open(APP);
  const hit = await c.match(req.mode === "navigate" ? "./" : req, {ignoreSearch: true});
  return hit || fetch(req);
}
// a card's picture, from the ones brought in on this device
async function picture(req) {
  const c = await caches.open(PICS), hit = await c.match(req, {ignoreSearch: true});
  return hit || new Response("", {status: 404});
}
// a version of the card list never changes: kept once; older versions of the same file are let go
async function dataFile(req, url) {
  const c = await caches.open(DATA);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok && url.searchParams.get("v")) {
    const name = url.pathname;
    for (const k of await c.keys()) if (new URL(k.url).pathname === name) await c.delete(k);
    await c.put(req, r.clone());
  }
  return r;
}
