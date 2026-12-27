/*
 * Garde le jeu sur le téléphone. Modèle complété au build par vite.config.ts.
 * Chaque version a son propre cache, rempli en entier avant de servir : jamais de mélange entre deux versions.
 * Une nouvelle version prend la main quand le jeu a été fermé, sans couper une partie.
 */
const CACHE = `teenis2-${__VERSION__}`;
const URLS = __URLS__;
/** Au-delà, on ouvre la version gardée plutôt que d'attendre le réseau. */
const PATIENCE = 1500;

self.addEventListener("install", (event) => event.waitUntil(fill()));

async function fill() {
  const cache = await caches.open(CACHE);
  const waiting = [...URLS];
  const next = async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) {
      if (await cache.match(url)) continue;
      // Un fichier inchangé est repris de la version précédente, sans le retélécharger.
      const response = await caches.match(url) ?? await fetch(url);
      if (!response.ok) throw new Error(`${url} : ${response.status}`);
      await cache.put(url, response);
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  // La page en dernier : sa présence veut dire que tout le reste est là.
  await cache.add(new Request("/", { cache: "reload" }));
}

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith("teenis2-") && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === "navigate" ? page(request) : file(request));
});

async function file(request) {
  return await caches.match(request) ?? fetch(request);
}

/** La dernière version en ligne si elle répond vite, sinon celle du téléphone. */
async function page(request) {
  const kept = await (await caches.open(CACHE)).match("/");
  const online = fetch(request);
  if (!kept) return online;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE, null));
  const response = await Promise.race([online, late]).catch(() => null);
  return response?.ok ? response : kept;
}
