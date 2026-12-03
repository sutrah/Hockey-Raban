// Jamais de vieille version : chaque fichier du site (page, scripts, styles, données) est redemandé au serveur
// avant d'être utilisé (« no-cache » = revalidation systématique ; le serveur répond « inchangé » si rien n'a bougé).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const frais = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })      // la page elle-même
    : fetch(req, { cache: 'no-cache' });
  e.respondWith(frais.catch(() => fetch(req)));                               // hors ligne : comportement normal
});
