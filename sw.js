// Comprendre Facilement — mode hors ligne.
// - La page (index.html, modele-perso.json) : réseau d'abord, copie gardée pour quand il n'y a pas Internet.
// - Les programmes sur cdn.jsdelivr.net (WebLLM, lecteur d'images Tesseract et le français) : leurs adresses
//   contiennent un numéro de version, donc la copie gardée suffit.
// - Le modèle (poids et bibliothèque WebGPU) n'est PAS géré ici : WebLLM le garde déjà lui-même.
var VERSION = "cf-v1-2";
var PAGE = ["./", "index.html"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(PAGE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k.indexOf("cf-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function garder(requete, reponse) {
  if (reponse && (reponse.ok || reponse.type === "opaque")) {
    var copie = reponse.clone();
    caches.open(VERSION).then(function (c) { c.put(requete, copie); });
  }
  return reponse;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    // Les gros fichiers d'un modèle hébergé sur ce site restent gérés par WebLLM.
    if (/\/resolve\//.test(url.pathname) || /\.(wasm|bin)$/.test(url.pathname)) return;
    e.respondWith(fetch(req).then(function (r) { return garder(req, r); }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        return r || (req.mode === "navigate" ? caches.match("index.html") : Response.error());
      });
    }));
    return;
  }

  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.match(req).then(function (r) {
      return r || fetch(req).then(function (rep) { return garder(req, rep); });
    }));
  }
});
