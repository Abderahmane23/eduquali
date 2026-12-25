/*
 * La coquille du site, gardée pour un réseau qui tombe (lot 1, 25/12).
 *
 * Sans elle, rouvrir eduquali.com sans réseau montre la page d'erreur du
 * navigateur, alors que les écrans déjà vus sont gardés (`lib/garde.ts`).
 *
 * Trois règles, et rien d'autre :
 *
 *   * une page (navigation) : le réseau d'abord, toujours. Une mise en ligne
 *     est donc vue dès qu'il y a du réseau. Sans réseau, la dernière page
 *     reçue ;
 *   * un fichier de `/assets/` : son nom change à chaque version, il ne
 *     change jamais de contenu. Gardé au premier passage, servi ensuite sans
 *     réseau ;
 *   * tout le reste (le serveur, Supabase, les vidéos, les écritures) : le
 *     service ne s'en mêle pas.
 *
 * Il ne garde que ce domaine, et rien d'un autre site.
 */
const COQUILLE = 'eduquali-coquille-1'
const FICHIERS = 'eduquali-fichiers-1'
const FICHIERS_MAX = 250

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== COQUILLE && n !== FICHIERS).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

async function page(requete) {
  try {
    const reponse = await fetch(requete)
    if (reponse.ok) {
      const coffre = await caches.open(COQUILLE)
      await coffre.put('/', reponse.clone())
    }
    return reponse
  } catch (erreur) {
    const gardee = await caches.match('/', { cacheName: COQUILLE })
    if (gardee) return gardee
    throw erreur
  }
}

async function fichier(requete) {
  const gardee = await caches.match(requete, { cacheName: FICHIERS })
  if (gardee) return gardee
  const reponse = await fetch(requete)
  if (reponse.ok) {
    const coffre = await caches.open(FICHIERS)
    await coffre.put(requete, reponse.clone())
    // Les plus anciens s'en vont : chaque version en apporte de nouveaux.
    const cles = await coffre.keys()
    for (const cle of cles.slice(0, Math.max(0, cles.length - FICHIERS_MAX))) await coffre.delete(cle)
  }
  return reponse
}

self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request
  if (requete.method !== 'GET') return
  const url = new URL(requete.url)
  if (url.origin !== self.location.origin) return
  if (requete.mode === 'navigate') {
    evenement.respondWith(page(requete))
    return
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/polices/')) {
    evenement.respondWith(fichier(requete))
  }
})
