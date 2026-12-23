'use strict';
// Only runs for someone who turned on "works offline". Pages come from the internet as normal; when there is no
// internet (or it is too slow), they come from the copy kept on this device. The page script (app.js) fills and
// refreshes that copy; this file only reads it.
var CACHE = 'marehmo-offline';
var WAIT = 6000;

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  // cache 'no-store' marks the page script's own refresh of the copy: it must get the real answer or an error, never the old copy.
  if (r.method !== 'GET' || r.cache === 'no-store' || u.origin !== location.origin || /^\/(admin(\/|$)|proof$|offline\.json$|sw\.js$)/.test(u.pathname)) return;
  e.respondWith(fromNet(r).catch(function () { return fromCopy(r, u); }));
});

function fromNet(r) {
  return new Promise(function (ok, no) {
    var t = setTimeout(no, WAIT);
    fetch(r).then(function (res) { clearTimeout(t); ok(res); }, function (err) { clearTimeout(t); no(err); });
  });
}

function fromCopy(r, u) {
  return caches.open(CACHE).then(function (c) {
    return c.match(u.pathname).then(function (hit) {
      if (hit) return hit;
      if (!/\/$|\.[a-z]+$/.test(u.pathname)) return c.match(u.pathname + '/').then(function (h) { return h || miss(c, r); });
      return miss(c, r);
    });
  });
}

function miss(c, r) {
  if (r.mode !== 'navigate') return Response.error();
  return c.match('/404.html').then(function (h) { return h || Response.error(); });
}
