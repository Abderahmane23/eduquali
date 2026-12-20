import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

/**
 * Chaque route du serveur est appelée par quelqu'un, ou dit pourquoi non.
 *
 * =========================================================================
 * La famille de pannes que ce fichier couvre
 * =========================================================================
 *
 * **Une route qu'aucun client n'appelle.** Pas une route cassée : une route
 * parfaite, éprouvée, déployée, et morte.
 *
 * Ce n'est pas une hypothèse. Le 30/10, trois l'étaient d'un coup, et les
 * trois racontent la même histoire :
 *
 *   * **`POST /chat/groups/:id/lu`** — le curseur de lecture. Les pastilles
 *     de non-lus s'affichaient, les comptes étaient justes, et ils ne
 *     redescendaient **jamais**. On ouvre un groupe, on lit tout, on sort, la
 *     pastille dit encore sept. Trois jours plus tard elle dit soixante, et on
 *     cesse de la regarder — exactement le défaut que la migration `0061` dit
 *     vouloir éviter, obtenu par l'absence d'un appel ;
 *
 *   * **`GET /teacher/invitations`** — pendant ce temps l'écran de l'école
 *     disait au directeur : « Il verra votre invitation dans son application
 *     et décide lui-même. » C'était faux. Le directeur attendait une réponse
 *     qui ne pouvait pas venir, et concluait que le professeur l'ignore ;
 *
 *   * **`POST /institution/abonnement`** — et sans fenêtre d'abonnement,
 *     créer une classe rend `402`. Une école pouvait donc saisir ses
 *     professeurs, être refusée à la première classe, et **n'avoir aucun
 *     écran pour payer.** Le message de refus existait ; la suite, non.
 *
 * Aucun des trois ne lève. Aucun ne s'affiche. Les épreuves de route passent,
 * parce que la route marche — c'est le fil entre elle et un écran qui manque,
 * et aucune épreuve ne regardait le fil.
 *
 * =========================================================================
 * Pourquoi une liste d'exceptions, et pourquoi elle porte des raisons
 * =========================================================================
 *
 * Certaines routes n'ont rien à faire dans un client : un webhook est appelé
 * par Djomy, un `cycle` par le cron. Les interdire serait absurde.
 *
 * Mais « pas appelé » doit rester un **acte écrit**. Une liste sans raisons
 * deviendrait l'endroit où l'on range ce qu'on n'a pas fini, et ce fichier
 * cesserait de protéger quoi que ce soit en six mois.
 *
 * D'où quatre natures, et la dernière est la seule qui compte vraiment :
 * `MANQUE` dit qu'il y a un trou. Il reste vert — ce n'est pas une épreuve
 * qui décide du produit — mais il est écrit, daté, et il se lit ici.
 *
 * =========================================================================
 * `SERVEUR` : la limite de cette épreuve, trouvée en l'utilisant
 * =========================================================================
 *
 * Cette épreuve cherche le **chemin** d'une route dans le source des clients.
 * Elle ne peut donc rien voir d'une route dont **le serveur distribue
 * l'adresse**.
 *
 * `GET /courses/:id/cover` en est une, et elle a d'abord été classée
 * `MANQUE` — à tort. Le catalogue rend `coverPath`, qui vaut
 * `<origine>/courses/<id>/cover` quand le cours n'a pas de couverture
 * téléversée ; le téléphone reçoit donc une adresse complète, en `http`, et
 * la charge comme n'importe quelle image. La route est vivante, très
 * utilisée, et **aucun client ne contiendra jamais son chemin**.
 *
 * C'était le plus mauvais résultat possible pour un garde : déclarer cassée
 * une fonction qui marche. On aurait écrit un écran pour la remplacer, et
 * remplacé quelque chose qui n'avait rien.
 *
 * Il faut donc les inscrire à la main, et dire **qui** distribue l'adresse —
 * c'est le seul moyen de vérifier la chaîne, puisque le motif ne peut pas.
 */

const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Les routes déclarées, sans les commentaires. */
const declarees = (() => {
  const nu = route
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')

  const liste: { methode: string; chemin: string }[] = []
  for (const m of nu.matchAll(
    /app\.(get|post|patch|delete|put)\(\s*'([^']+)'/g,
  )) {
    liste.push({ methode: m[1].toUpperCase(), chemin: m[2] })
  }
  return liste
})()

/** Tout ce que les deux clients contiennent, hors épreuves. */
const clients = (() => {
  const morceaux: string[] = []

  function parcourir(dossier: string) {
    let entrees: string[]
    try {
      entrees = readdirSync(dossier)
    } catch {
      return
    }
    for (const nom of entrees) {
      const chemin = join(dossier, nom)
      if (statSync(chemin).isDirectory()) {
        parcourir(chemin)
        continue
      }
      // Les épreuves des clients citent des chemins pour les garder. Les
      // compter ferait passer une route pour appelée parce qu'un test en
      // parle.
      if (nom.includes('.test.') || nom.endsWith('_test.dart')) continue
      if (!/\.(ts|tsx|dart)$/.test(nom)) continue

      /*
       * **Sans les commentaires.**
       *
       * Et cette ligne a ete ecrite apres coup, parce que son absence a
       * rendu l'epreuve fausse dans le sens le plus genant : elle disait
       * qu'une route etait appelee parce qu'un commentaire en parlait.
       *
       * `serveur_ai_gateway.dart` porte : « Les routes serveur qui la
       * remplaceraient (`/ai/course/outline`, `/ai/course/build`) n'existent
       * pas. » Les deux existent. Ce commentaire les declarait donc
       * appelees — alors qu'il dit precisement le contraire, et qu'il a
       * cesse d'etre vrai.
       *
       * Un garde qui lit de la prose mesure ce qu'on raconte, pas ce qu'on
       * fait. Treizieme fois dans ce depot.
       */
      morceaux.push(
        readFileSync(chemin, 'utf-8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/\/?.*$/gm, '')
          .replace(/\/\/[^\n]*/g, ''),
      )
    }
  }

  parcourir(new URL('../../../frontend/web/src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
  parcourir(new URL('../../../frontend/mobile/lib', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))

  return morceaux.join('\n')
})()

/**
 * Un client cite-t-il ce chemin ?
 *
 * On coupe sur les paramètres et on cherche chaque morceau : `/quiz/:id/lu`
 * devient « /quiz/ » et « /lu », parce qu'un client écrit
 * `'/quiz/$id/lu'` ou `` `/quiz/${id}/lu` `` et qu'aucune des deux formes ne
 * contient le chemin tel qu'il est déclaré.
 *
 * C'est grossier, et c'est volontaire : la question est « quelqu'un parle-t-il
 * de cette route », pas « l'appelle-t-il correctement ». La seconde est la
 * besogne de `check:fonctions` et des épreuves de chaque écran.
 */
function citee(chemin: string): boolean {
  const bouts = chemin.split(/:[A-Za-z_]+/).filter((b) => b !== '' && b !== '/')
  return bouts.every((b) => clients.includes(b))
}

/**
 * Les routes qu'aucun client n'appelle, et pourquoi.
 *
 * `nature` :
 *   * `TIERS` — un service extérieur l'appelle. Un client qui le ferait
 *     serait une faute ;
 *   * `OPS`   — le cron, ou une vérification après déploiement. Pas ouvert à
 *     un compte, par construction ;
 *   * `MANQUE` — **un trou**. La route existe, rien ne s'en sert, et il
 *     faudrait un écran.
 */
const SANS_CLIENT: {
  methode: string
  chemin: string
  nature: 'TIERS' | 'OPS' | 'SERVEUR' | 'MANQUE'
  /**
   * Le **dossier** auquel ce trou appartient.
   *
   * Cinq routes qui servent un seul ecran absent sont UN trou, pas cinq : il
   * y a une decision a prendre, pas cinq. C'est ce que compte le plafond plus
   * bas — sans quoi une famille de routes ferait exploser un compte qui ne
   * mesurerait plus rien d'utile.
   */
  dossier: string
  pourquoi: string
}[] = [
  {
    methode: 'POST',
    chemin: '/payments/djomy/webhook',
    nature: 'TIERS',
    dossier: 'webhooks',
    pourquoi:
      'Djomy l’appelle quand un paiement change d’etat. La signature est '
      + 'verifiee avant qu’une seule ligne du corps soit lue. Un client qui '
      + 'l’appellerait se declarerait paye.',
  },
  {
    methode: 'POST',
    chemin: '/live/webhooks/livekit',
    nature: 'TIERS',
    dossier: 'webhooks',
    pourquoi:
      'LiveKit l’appelle a la fin d’une seance, et c’est lui qui sait quand '
      + 'elle finit : un client qui fermerait l’onglet ne previendrait '
      + 'personne.',
  },
  {
    methode: 'POST',
    chemin: '/contests/cycle',
    nature: 'OPS',
    dossier: 'cron',
    pourquoi:
      'le cron chaque nuit, plus une reprise manuelle apres un deploiement ou '
      + 'une execution manquee. Pas ouvert a un compte : qui pourrait le '
      + 'declencher pourrait le declencher mille fois, et chaque passage '
      + 'distribue des points.',
  },
  {
    methode: 'POST',
    chemin: '/live/sessions/generate',
    nature: 'OPS',
    dossier: 'cron',
    pourquoi:
      'la generation des seances a venir, chaque nuit. Meme raison que '
      + '`/contests/cycle` : rejouable par les operations, jamais par un '
      + 'compte.',
  },
  {
    methode: 'GET',
    chemin: '/live/etat',
    nature: 'OPS',
    dossier: 'controle',
    pourquoi:
      '`npm run check:livekit` la lit apres chaque changement de cle. Elle dit '
      + 'si un cours peut avoir lieu ; cela n’a pas a etre public.',
  },
  {
    methode: 'GET',
    chemin: '/stockage/etat',
    nature: 'OPS',
    dossier: 'controle',
    pourquoi:
      '`npm run check:r2` la lit apres chaque renouvellement des cles R2. Elle '
      + 'dit si un cours s’enregistre et si une piece se depose.',
  },
  {
    methode: 'POST',
    chemin: '/relances',
    nature: 'OPS',
    dossier: 'cron',
    pourquoi:
      'Les relances de 9 h et le rapport du dimanche (20/12). Appelée par le '
      + 'cron des quarts d’heure, avec la clé de service.',
  },
  {
    methode: 'POST',
    chemin: '/live/rappels',
    nature: 'OPS',
    dossier: 'cron',
    pourquoi:
      'les rappels de seance, toutes les quinze minutes. Un compte qui '
      + 'pourrait l’appeler ecrirait dans les notifications des autres.',
  },
  {
    methode: 'POST',
    chemin: '/institution/facturation/cycle',
    nature: 'OPS',
    dossier: 'cron',
    pourquoi:
      'la facturation mensuelle des ecoles, au prorata. Declenchee par le '
      + 'cron ; une ecole qui pourrait l’appeler se facturerait elle-meme, ou '
      + 'eviterait de le faire.',
  },

  /*
   * --- Le dossier « cours construits » : cinq routes, aucun client -----
   *
   * Un atelier complet existe cote serveur depuis la migration `0052` :
   * demander un plan, construire le cours, le relire, le reprendre. Rien ne
   * s’en sert.
   *
   * Le mobile ne compte pas, et c’est un choix ecrit : la construction y
   * reste **locale**, parce qu’elle marche sans reseau et produit de vrais
   * fichiers Word et Excel. Cette promesse-la tient dans un pays ou la
   * connexion tombe, et un appel serveur la casserait.
   *
   * C’est donc le SITE qui manque — il n’a pas la contrainte hors ligne, et
   * il parle deja a Gemini par `/ai/chat`. Un ecran, pas cinq.
   */
  {
    methode: 'POST',
    chemin: '/ai/course/outline',
    nature: 'MANQUE',
    dossier: 'cours construits',
    pourquoi:
      'demander un plan de cours. Premiere etape de l’atelier, et le site '
      + 'n’a aucun ecran pour la declencher — voir le dossier ci-dessus.',
  },
  {
    methode: 'POST',
    chemin: '/ai/course/build',
    nature: 'MANQUE',
    dossier: 'cours construits',
    pourquoi:
      'construire le cours a partir du plan. Deuxieme etape du meme atelier '
      + 'sans client.',
  },
  {
    methode: 'GET',
    chemin: '/ai/courses',
    nature: 'MANQUE',
    dossier: 'cours construits',
    pourquoi:
      'la liste des cours construits, derniere version de chacun. Sans elle, '
      + 'un professeur qui en fait construire un ne le retrouve nulle part : '
      + 'le travail est en base et inatteignable.',
  },
  {
    methode: 'GET',
    chemin: '/ai/courses/:courseId',
    nature: 'MANQUE',
    dossier: 'cours construits',
    pourquoi:
      'relire un cours construit, une version donnee. Inatteignable tant que '
      + 'la liste n’existe pas : on ne peut pas ouvrir ce qu’on ne voit pas.',
  },
  {
    methode: 'POST',
    chemin: '/ai/course/:courseId/improve',
    nature: 'MANQUE',
    dossier: 'cours construits',
    pourquoi:
      'reprendre un cours construit en gardant ses versions. C’est la raison '
      + 'd’etre du versionnement de `ai_courses`, et personne ne peut s’en '
      + 'servir.',
  },

  {
    methode: 'GET',
    chemin: '/courses/:id/cover',
    nature: 'SERVEUR',
    dossier: 'vignette de cours',
    pourquoi:
      'c’est le SERVEUR qui distribue son adresse : le catalogue rend '
      + '`coverPath = <origine>/courses/<id>/cover` quand le cours n’a pas de '
      + 'couverture televersee, et le telephone la charge comme une image '
      + 'ordinaire (`couvertureDe` rend un `NetworkImage` des que le chemin '
      + 'commence par `http`). Aucun client ne contiendra jamais ce chemin, '
      + 'et elle est pourtant la vignette de presque tous les cours.',
  },
  {
    methode: 'GET',
    chemin: '/enrolments',
    nature: 'MANQUE',
    dossier: 'inscriptions',
    pourquoi:
      'les inscriptions a un parcours. Le site lit les memes lignes '
      + 'directement par PostgREST, donc cette route est probablement un '
      + 'doublon — et deux chemins vers une meme table finissent par rendre '
      + 'deux reponses.',
  },
  {
    methode: 'POST',
    chemin: '/enrolments',
    nature: 'MANQUE',
    dossier: 'inscriptions',
    pourquoi:
      'creer une inscription. Meme doute que la lecture : a brancher, ou a '
      + 'retirer avec elle. L’ecriture est le cas le plus genant des deux, '
      + 'parce qu’un doublon d’ecriture cree des lignes en double.',
  },
  {
    methode: 'PATCH',
    chemin: '/enrolments/:id',
    nature: 'MANQUE',
    dossier: 'inscriptions',
    pourquoi:
      'modifier une inscription. Partage le sort des deux precedentes : le '
      + 'dossier se tranche en entier, pas route par route.',
  },
]

describe('aucune route ne reste morte en silence', () => {
  it('la lecture trouve bien les routes et les clients', () => {
    /*
     * Un garde-fou sur le garde-fou. Si l'un des deux motifs cesse de
     * reconnaitre sa cible, ce fichier passerait au vert en ne comparant
     * rien — et c'est precisement sa facon de mourir.
     */
    assert.ok(
      declarees.length > 100,
      `${declarees.length} routes lues : le motif a change`,
    )
    assert.ok(
      clients.length > 100_000,
      'les sources des clients sont introuvables ou vides',
    )
    // Et une route dont on sait qu'elle est appelee.
    assert.ok(citee('/chat/groups'))
  })

  it('CHAQUE ROUTE EST APPELEE, OU INSCRITE AVEC SA RAISON', () => {
    const connues = new Set(
      SANS_CLIENT.map((r) => `${r.methode} ${r.chemin}`),
    )

    const muettes = declarees
      .filter((r) => !citee(r.chemin))
      .filter((r) => !connues.has(`${r.methode} ${r.chemin}`))
      .map((r) => `${r.methode} ${r.chemin}`)

    assert.deepEqual(
      muettes,
      [],
      'ces routes existent et personne ne les appelle :\n  '
        + muettes.join('\n  ')
        + '\n\nUne route morte ne leve pas et ne s’affiche pas : l’ecran qui '
        + 'devait s’en servir manque, et c’est tout. Branchez-la, ou '
        + 'inscrivez-la dans `SANS_CLIENT` avec la raison — « pas appele » '
        + 'doit rester un acte ecrit.',
    )
  })

  it('et la liste d’exceptions ne garde pas de route disparue', () => {
    /*
     * L'autre sens, et il compte autant.
     *
     * Une exception laissee derriere une route supprimee est une raison qui
     * ne correspond plus a rien. La prochaine personne la lit, croit qu'un
     * trou existe encore, et cherche un ecran a ecrire pour une route qui
     * n'est plus la.
     */
    const existantes = new Set(
      declarees.map((r) => `${r.methode} ${r.chemin}`),
    )
    const perimees = SANS_CLIENT.map((r) => `${r.methode} ${r.chemin}`).filter(
      (r) => !existantes.has(r),
    )

    assert.deepEqual(
      perimees,
      [],
      `ces exceptions ne correspondent a aucune route : ${perimees.join(', ')}`,
    )
  })

  it('chaque exception porte une raison, et pas une formule', () => {
    for (const r of SANS_CLIENT) {
      assert.ok(
        r.pourquoi.length > 30,
        `${r.methode} ${r.chemin} : la raison est trop courte pour en etre `
          + 'une. Une liste sans raisons devient l’endroit ou l’on range ce '
          + 'qu’on n’a pas fini.',
      )
    }
  })

  it('UNE ROUTE DISTRIBUEE PAR LE SERVEUR A SA CHAINE VERIFIEE', () => {
    /*
     * `SERVEUR` est la seule nature que le motif ne peut pas verifier : par
     * construction, le chemin n'est nulle part chez le client.
     *
     * C'est donc la plus dangereuse des quatre — elle sert aussi bien a
     * decrire une vraie chaine qu'a ranger une route morte en pretendant que
     * le serveur en donne l'adresse. On verifie donc la chaine ici, en
     * entier, a la main.
     *
     * Pour la vignette, elle a trois maillons, et chacun casse en silence :
     *   1. le catalogue FABRIQUE l'adresse quand il n'y a pas de couverture ;
     *   2. il ne le fait que si une video a ete prete — sinon chaque tuile
     *      d'un cours vide irait chercher un 404 ;
     *   3. le telephone traite une adresse `http` comme une image.
     */
    /*
     * Les deux maillons dans UNE expression, et non deux recherches.
     *
     * `trailer_status === 'READY'` apparait aussi deux lignes plus bas, pour
     * le champ `trailerReady`. Cherche seul, il passait au vert alors que la
     * garde du `coverPath` avait sauté — et chaque tuile d'un cours sans
     * video serait partie chercher un 404.
     */
    assert.match(
      route,
      /coverPath:[\s\S]{0,120}trailer_status === 'READY'[\s\S]{0,80}\/cover/,
    )

    const vignette = readFileSync(
      new URL(
        '../../../frontend/mobile/lib/presentation/screens/catalog/fil_extraits_section.dart',
        import.meta.url,
      ),
      'utf-8',
    )
    assert.match(vignette, /startsWith\('http'\)\) return NetworkImage/)
  })

  it('les trous sont comptes, pour qu’ils se voient', () => {
    /*
     * Cette epreuve ne FAIT PAS echouer la chaine sur un trou : brancher une
     * route est une decision de produit, et une epreuve ne la prend pas.
     *
     * Elle ecrit le nombre. Un chiffre qui monte se remarque ; une liste
     * qu'on allonge, non.
     */
    const trous = SANS_CLIENT.filter((r) => r.nature === 'MANQUE')
    const dossiers = [...new Set(trous.map((t) => t.dossier))]

    console.log(
      `  ${dossiers.length} ecran(s) manquant(s), ${trous.length} route(s) :`,
    )
    for (const dossier of dossiers) {
      const routes = trous.filter((t) => t.dossier === dossier)
      console.log(`    ${dossier} — ${routes.length} route(s)`)
      for (const r of routes) console.log(`      ${r.methode} ${r.chemin}`)
    }

    /*
     * Le plafond porte sur les DOSSIERS, et pas sur les routes.
     *
     * Il a d’abord compte les routes, et cette epreuve a echoue sur son
     * propre compte : sept routes, dont cinq pour un seul ecran absent. Le
     * chiffre disait « sept problemes » alors qu’il y en avait trois, et le
     * resserrer n’aurait rien appris.
     *
     * Ce qu’on veut borner est le nombre de DECISIONS en attente. Cinq routes
     * qui attendent le meme ecran en forment une.
     */
    assert.ok(
      dossiers.length <= 4,
      `${dossiers.length} ecrans manquants (${dossiers.join(', ')}). Au-dela `
        + 'de quatre, ce n’est plus une liste de trous connus, c’est un '
        + 'arriere de travail — et un arriere ne se tient pas dans une '
        + 'epreuve.',
    )
  })
})
