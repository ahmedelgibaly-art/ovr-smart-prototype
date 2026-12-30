/* OVR Smart demo service worker: app shell cache so pages, camera flow,
   reports and inspections open and work with NO internet after first visit.
   Queued submissions live in IndexedDB (see login.html) and flush online. */
var CACHE = "ovr-shell-v125";
var SHELL = ["./", "index.html", "login.html", "modules.html", "prototype.html", "account.html", "support.html", "central-test.html", "lib/central-mode.js?v=125", "lib/incidents/moh-dictionary.js?v=125", "lib/incidents/reporting-engine.js?v=125", "lib/incidents/demo-records.js?v=125"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var isPage = e.request.mode === "navigate" || /\.html($|\?)/.test(e.request.url) || /\/lib\/.*\.js($|\?)/.test(e.request.url); /* P0: shared engine/records network-first — never a stale indicator engine */
  if (isPage) {
    e.respondWith(fetch(e.request).then(function (res) {
      if (res && res.ok && new URL(e.request.url).origin === self.location.origin) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(e.request).then(function (res) {
        if (res && res.ok && new URL(e.request.url).origin === self.location.origin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
