/**
 * Service worker de Brendly : volontairement minimal.
 *
 * - Les pages ne sont JAMAIS mises en cache : elles contiennent des données
 *   privées (agenda, clients) et doivent toujours être à jour.
 * - Seule la page « hors ligne » (autonome, sans données) est gardée : elle
 *   remplace l'erreur du navigateur quand une page ne peut pas être chargée.
 * - Changer VERSION pour forcer la mise à jour du cache chez tout le monde.
 */
const VERSION = "brendly-v1";
const HORS_LIGNE = "/hors-ligne.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.add(new Request(HORS_LIGNE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Uniquement les chargements de page : tout le reste suit le chemin normal du navigateur.
  if (request.mode !== "navigate" || request.method !== "GET") return;

  event.respondWith(
    fetch(request).catch(async () => (await caches.match(HORS_LIGNE)) ?? Response.error()),
  );
});
