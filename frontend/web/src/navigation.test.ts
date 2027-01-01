import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * La navigation mène quelque part.
 *
 * --- Le défaut que ces tests empêchent de revenir -----------------------
 *
 * Deux fois dans ce projet, un lien a pointé vers une adresse qui n'existait
 * pas : une notification vers `/live/<id>` quand la route s'appelle
 * `/direct/<id>/salle`, et un onglet « Direct » qui amenait un professeur sur
 * une grille où ses propres cours n'apparaissaient pas.
 *
 * Aucun des deux ne lève d'erreur. Le premier affiche « cette page n'existe
 * pas », le second affiche une page vide — et une page vide se lit comme
 * « vous n'avez rien », pas comme « le lien est faux ».
 *
 * Ces tests lisent les deux listes et vérifient qu'elles se correspondent.
 */
const app = readFileSync('src/App.tsx', 'utf-8')

/** Les chemins déclarés par `<Route path="…">`. */
const routes = new Set(
  [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]),
)

/** Les destinations des onglets, tous rôles confondus. */
const onglets = [...app.matchAll(/\{ to: '([^']+)', label: '([^']+)'/g)].map(
  (m) => ({ to: m[1], label: m[2] }),
)

/**
 * Chaque `navigate('/…')` écrit en dur mène à une route déclarée.
 *
 * --- Le trou que ce fichier laissait ouvert ---------------------------
 *
 * Les tests ci-dessus ne lisaient que les **onglets**. Or les deux défauts
 * qu'ils racontent — un lien vers `/live/<id>` quand la route s'appelle
 * `/direct/<id>/salle` — n'étaient pas des onglets : c'étaient des appels
 * dans des écrans.
 *
 * Le dépôt mobile a cette épreuve depuis le 25/10 (`chemins_declares_test`).
 * Le site ne l'avait pas, et ses écrans poussent une trentaine de chemins en
 * clair.
 *
 * --- La chaîne de requête ne compte pas -------------------------------
 *
 * React Router apparie sur le chemin : `?etapes=3` n'en fait pas partie, et
 * `/quiz/42/lancer?etapes=3` atteint `/quiz/:quizId/lancer`.
 *
 * --- ⚠ CE QUE CETTE ÉPREUVE N'ATTRAPE PAS -----------------------------
 *
 * Un segment mal écrit qui tombe dans une route **dynamique** de la même
 * profondeur. `navigate('/quiz/categories')` correspond à `/quiz/:quizId`,
 * donc cette épreuve le laisse passer — et React Router aussi : l'écran
 * s'ouvre, demande un quiz nommé « categories », et affiche « introuvable ».
 *
 * Ce n'est pas un oubli, c'est la limite de la question posée. Cette épreuve
 * dit « ce chemin mène quelque part », pas « il mène là où vous croyez » — et
 * la seconde demanderait de connaître l'intention, ce qu'une lecture de
 * source ne donne pas.
 *
 * Vérifié en la cassant : `/quizz/types` et `/quiz/mes/quiz` la font parler,
 * `/quiz/categories` non.
 */
function normaliser(chemin: string): string {
  const coupe = chemin.indexOf('?')
  const sansRequete = coupe < 0 ? chemin : chemin.slice(0, coupe)
  return sansRequete.length > 1 && sansRequete.endsWith('/')
    ? sansRequete.slice(0, -1)
    : sansRequete
}

/** Vrai si `chemin` correspond à un motif déclaré, `:parametre` compris. */
function correspond(chemin: string): boolean {
  const morceaux = normaliser(chemin).split('/')
  for (const motif of routes) {
    if (motif === '*') continue
    const attendus = motif.split('/')
    // Un `*` final attrape la fin, mais pas n'importe quelle longueur ici :
    // aucune route du site n'en porte, donc on reste strict.
    if (attendus.length !== morceaux.length) continue
    let bon = true
    for (let i = 0; i < attendus.length; i++) {
      if (attendus[i].startsWith(':')) continue
      if (attendus[i] !== morceaux[i]) {
        bon = false
        break
      }
    }
    if (bon) return true
  }
  return false
}

describe('chaque navigate écrit en dur mène à une route', () => {
  const fautifs: string[] = []
  const vus: string[] = []

  for (const fichier of readdirSync('src/screens').filter((n) =>
    n.endsWith('.tsx'),
  )) {
    const source = readFileSync(`src/screens/${fichier}`, 'utf-8')
      // Un chemin cité dans un commentaire n'est pas un appel.
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')

    for (const m of source.matchAll(
      /navigate\(\s*`?'?(\/[^'`)]*)'?`?\s*\)/g,
    )) {
      // Les gabarits : `/quiz/${id}/lancer` devient `/quiz/:x/lancer`. Ce
      // qui compte est la FORME du chemin.
      const chemin = m[1].replace(/\$\{[^}]*\}/g, ':x')
      vus.push(chemin)
      if (!correspond(chemin)) fautifs.push(`${fichier} → ${chemin}`)
    }
  }

  it('il y en a, et le motif les trouve', () => {
    // Sans cela, une expression qui cesse de reconnaître les appels rendrait
    // une liste vide, et l'épreuve suivante passerait en ne lisant rien.
    expect(vus.length).toBeGreaterThan(15)
  })

  it('aucun ne mène nulle part', () => {
    expect(
      fautifs,
      'ces chemins ne correspondent à aucune route : React Router rend la '
        + 'page « introuvable », et un lien faux se lit comme une panne',
    ).toEqual([])
  })
})

describe('chaque onglet mène à une route déclarée', () => {
  it('il y en a, et ils sont nombreux', () => {
    // Un garde-fou sur le garde-fou : si l'expression cesse de reconnaître la
    // forme des onglets, elle rend une liste vide et le test suivant passe en
    // ne vérifiant rien.
    expect(onglets.length).toBeGreaterThan(15)
    expect(routes.size).toBeGreaterThan(20)
  })

  it('aucune destination n’est une adresse inexistante', () => {
    for (const onglet of onglets) {
      expect(
        routes.has(onglet.to),
        `l’onglet « ${onglet.label} » mène à ${onglet.to}, qui n’est pas une route`,
      ).toBe(true)
    }
  })
})

describe('les sept écrans ouverts le 11/10 sont atteignables', () => {
  /*
   * Chaque page de cette liste comblait un vide précis, et toutes ont en
   * commun d'avoir existé côté serveur avant d'exister à l'écran. Une route
   * déclarée sans onglet qui y mène est une page que personne ne trouvera.
   */
  const ATTENDUES: [string, string][] = [
    ['/tableau', 'le tableau de bord du professeur'],
    ['/messages', 'la messagerie, sans quoi un professeur est injoignable'],
    ['/domicile', 'les cours à domicile'],
    // La boutique est masquée de l'interface depuis le 20/12 : sa route
    // reste, sans onglet, jusqu'à son retour.
    // « /offres » a laissé son onglet au Labo le 21/12 : sa porte est
    // vérifiée plus bas, au tableau du professeur.
  ]

  // 21/12 : leurs onglets partent pour le Labo, leurs portes vont au tableau
  // de bord. 27/12, soir : la carte quitte le tableau, les portes passent au
  // menu du compte.
  it('/offres ET LE CATALOGUE ONT LEUR PORTE DANS LE MENU DU PROFESSEUR', () => {
    const menu = readFileSync('src/components/MenuDuCompte.tsx', 'utf-8')
    for (const chemin of ['/offres', '/cours']) {
      expect(routes.has(chemin), `route ${chemin} absente`).toBe(true)
      expect(menu, `plus aucune porte vers ${chemin}`).toContain(`vers: '${chemin}'`)
    }
  })

  for (const [chemin, role] of ATTENDUES) {
    it(`${chemin} — ${role}`, () => {
      expect(routes.has(chemin), `route ${chemin} absente`).toBe(true)
      expect(
        onglets.some((o) => o.to === chemin),
        `aucun onglet ne mène à ${chemin}`,
      ).toBe(true)
    })
  }

  it('/revenus A PERDU SON ONGLET, ET DEUX PORTES LE REMPLACENT', () => {
    /*
     * Le septième écran du 11/10 n'est plus dans la barre depuis le 28/10 :
     * les chiffres se lisent au tableau de bord, le geste part du profil, et
     * un onglet pour une page qu'on ouvre une fois par mois coûtait une
     * place dans une barre qui en a sept.
     *
     * **Il n'est pas retiré de cette épreuve, il y est déplacé.** La règle
     * que le fichier garde n'a jamais été « un onglet par écran » : c'est
     * « aucune route sans porte ». Une page que personne ne trouve est une
     * page qui n'existe pas, et c'est le défaut le plus silencieux des deux
     * que ce fichier raconte.
     *
     * Deux portes plutôt qu'une, et c'est voulu : le profil porte le geste
     * — avec la somme dans le bouton — et le tableau de bord mène à
     * l'historique. Si la première disparaît, la seconde reste.
     */
    expect(routes.has('/revenus'), 'la route /revenus a disparu').toBe(true)
    expect(
      onglets.some((o) => o.to === '/revenus'),
      'l’onglet Revenus est revenu : les chiffres sont au tableau de bord et '
        + 'le retrait au profil, un troisième chemin en ferait un de trop',
    ).toBe(false)

    const profil = readFileSync('src/screens/Profile.tsx', 'utf-8')
    expect(
      profil,
      'le profil ne mène plus à /revenus : le retrait devient introuvable',
    ).toContain('to="/revenus"')

    const tableau = readFileSync('src/screens/Dashboard.tsx', 'utf-8')
    expect(
      tableau,
      'le tableau de bord ne mène plus à /revenus : l’historique des '
        + 'retraits devient introuvable',
      // Une tuile en tête depuis le 27/12 (« Revenus disponibles »), et la carte des revenus.
    ).toMatch(/vers="\/revenus"|to="\/revenus"|navigate\('\/revenus'\)/)
  })

  it('et le profil annonce la somme dans son bouton', () => {
    /*
     * La règle maison pour tout ce qui déplace de l'argent. Un bouton
     * « Retirer des fonds » seul oblige à ouvrir la page pour savoir s'il y
     * a de quoi ; avec la somme, la question est répondue avant le clic.
     */
    const profil = readFileSync('src/screens/Profile.tsx', 'utf-8')
    expect(profil).toMatch(/Retirer \{gnf\(/)
  })

  it('les écrans de détail existent, même sans onglet', () => {
    // Ils s'atteignent depuis une liste, pas depuis la barre : un onglet
    // « Les inscrits » n'aurait aucun sens sans séance choisie.
    for (const chemin of [
      '/direct/:id/inscrits',
      '/profil/dossier',
      '/cours/nouveau',
      '/cours/:id/contenu',
      '/messages/:id',
    ]) {
      expect(routes.has(chemin), `route ${chemin} absente`).toBe(true)
    }
  })
})

describe('chaque rôle arrive sur son propre écran', () => {
  it('la racine délègue à `accueilDe`, et ne décide pas elle-même', () => {
    /*
     * C'était le défaut d'origine : `session ? <Navigate to="/offres" />`. Un
     * professeur qui se connectait atterrissait sur les annonces d'écoles,
     * sans aucun chemin vers ses propres cours — et `myLiveCourses`, qui
     * existait dans les deux backends, n'était appelée par aucun écran.
     *
     * La correction du 11/10 écrivait le rôle en ternaire dans la route ; une
     * seconde liste de rôles vivait dans la redirection d'après inscription,
     * et les deux divergeaient déjà le 17/10. Une seule fonction, désormais,
     * et ce test vérifie qu'on y passe.
     */
    const racine = app.slice(
      app.indexOf('path="/"'),
      app.indexOf('path="/recherche"'),
    )
    expect(racine).toContain('accueilDe(session.role)')
    expect(racine).not.toContain("role === 'TEACHER' ?")
  })

  it('et `accueilDe` envoie chaque rôle sur une route déclarée', () => {
    /*
     * Le corps de la fonction, lu dans le fichier : une famille envoyée sur
     * `/accueil` alors que la route s'appellerait `/famille` verrait « cette
     * page n'existe pas » à chaque connexion — et c'est le genre de défaut
     * qu'on ne découvre qu'en se connectant avec le bon rôle.
     */
    const corps = app.slice(
      app.indexOf('export function accueilDe'),
      app.indexOf('/** Squelette plutot que roue'),
    )
    const destinations = [...corps.matchAll(/return '([^']+)'/g)].map(
      (m) => m[1],
    )
    expect(destinations.length).toBeGreaterThanOrEqual(4)
    for (const destination of destinations) {
      expect(
        routes.has(destination),
        `accueilDe renvoie ${destination}, qui n’est pas une route`,
      ).toBe(true)
    }
    // Les deux qui comptent, nommément : ce sont les deux rôles qui paient.
    expect(corps).toContain("'/tableau'")
    expect(corps).toContain("'/accueil'")
  })

  it('le tableau de bord mène à la salle de sa propre séance', () => {
    /*
     * Le trou le plus coûteux : il n'existait aucun lien vers sa propre
     * salle. « Mes séances » lisait `mySessions()`, que le serveur remplit
     * depuis les places achetées par les familles — et son commentaire le
     * dit : « Un compte enseignant n'a pas de fiche famille : liste vide, pas
     * une erreur. » La section était donc vide, et il fallait taper
     * `/direct/<id>/salle` de mémoire.
     */
    const tableau = readFileSync('src/screens/Dashboard.tsx', 'utf-8')
    expect(tableau).toContain('/salle')
    expect(tableau, 'la route du professeur n’est pas appelée').toContain(
      'prof.seances()',
    )
    expect(tableau, 'la liste des inscrits n’est pas atteignable').toContain(
      '/inscrits',
    )
  })
})

describe('les écrans qui demandent le serveur le disent avant', () => {
  /*
   * Ces sept pages ne peuvent pas exister sans serveur : les revenus
   * traversent des tables dont les politiques appartiennent aux familles,
   * l'assistant tient l'unique clé du modèle, un dépôt est signé avec les
   * clés R2. Sans `VITE_API_BASE_URL`, l'appel lève.
   *
   * Le dire **avant** la première question plutôt qu'après la dernière : un
   * candidat pouvait répondre à soixante questions de test avant d'apprendre
   * que rien ne serait enregistré. C'est le même piège.
   */
  const ECRANS = [
    'Dashboard',
    'Messages',
    'Revenue',
    'Dossier',
    'Tutoring',
    'Assistant',
    'Shop',
    'Roster',
    'CourseStudio',
    'Quiz',
    // Depuis le 15/11 : la section « Quiz » de l’accueil lit le
    // catalogue du serveur EduQuali.
    'Famille',
  ]

  for (const ecran of ECRANS) {
    it(`${ecran} vérifie la présence du serveur`, () => {
      const source = readFileSync(`src/screens/${ecran}.tsx`, 'utf-8')
      expect(
        source,
        `${ecran} appelle le serveur sans vérifier qu’il existe`,
      ).toContain('serveurDisponible')
    })
  }
})

/**
 * Après connexion, personne ne nomme l'écran d'arrivée.
 *
 * --- Le défaut que ce test empêche de revenir ---------------------------
 *
 * `accueilDe` a été écrite le 11/10 parce qu'un professeur connecté
 * atterrissait sur `/offres` — les annonces d'écoles — sans aucun chemin
 * vers ses propres cours. Le test voisin vérifie que la **racine** y passe.
 *
 * La connexion, elle, gardait la ligne d'origine : `navigate('/offres')`
 * dans `Auth.tsx`, écrite avant `accueilDe` et jamais relue. Elle a donc
 * survécu un mois à la correction qui portait son nom, et le symptôme était
 * identique au défaut corrigé : on se connecte, on voit des annonces.
 *
 * Rien ne le signale. Les deux chemins mènent à une page qui s'affiche —
 * seulement ce n'est pas la bonne, et seul le rôle concerné le voit.
 *
 * Le test n'impose pas une destination : il interdit d'en **nommer** une.
 * `/` délègue à `accueilDe`, et c'est le seul endroit où la liste des rôles
 * a le droit de vivre.
 */
describe('l’arrivée après connexion', () => {
  const ecrans = readdirSync('src/screens').filter(
    (f) => f.endsWith('.tsx') && !f.includes('.test.'),
  )

  for (const fichier of ecrans) {
    const source = readFileSync(`src/screens/${fichier}`, 'utf-8')
    if (!source.includes('await login(')) continue

    it(`${fichier} délègue le choix de la page`, () => {
      /*
       * La fenêtre lue : de l'appel à `login` jusqu'à la fin du `try`. Un
       * `navigate` écrit ailleurs dans le fichier — le lien « mot de passe
       * oublié », par exemple — ne regarde pas la connexion.
       */
      const debut = source.indexOf('await login(')
      const fenetre = source.slice(debut, debut + 1200)
      const destinations = [...fenetre.matchAll(/navigate\('([^']+)'/g)].map(
        (m) => m[1],
      )
      /*
       * Depuis le 22/12, la connexion ramène à la page demandée avant elle
       * (`retour`, lue dans ce que la garde des pages a passé), et à la
       * racine quand il n'y en a pas. La racine reste le seul repli : aucune
       * destination n'est nommée, et la liste des rôles ne se double pas.
       */
      const parRetour = /navigate\(retour, \{ replace: true \}\)/.test(fenetre)
      if (parRetour) {
        expect(source, 'le repli de `retour` doit être la racine').toMatch(
          /const retour =[\s\S]{0,260}: '\/'\n/,
        )
      }

      expect(destinations.length + (parRetour ? 1 : 0)).toBeGreaterThan(0)
      for (const destination of destinations) {
        expect(
          destination === '/' || destination.includes('accueilDe'),
          `après connexion, ${fichier} envoie sur « ${destination} » : `
            + 'une destination nommée en dur, qui double la liste des rôles '
            + 'que `accueilDe` tient déjà',
        ).toBe(true)
      }
    })
  }
})

/**
 * Toute route a une porte.
 *
 * --- Le défaut que ces tests empêchent de revenir ----------------------
 *
 * Les gardes voisins lisent les onglets et vérifient que chaque destination
 * est une route déclarée. Ils tiennent un seul sens. L'autre manquait :
 * **une route déclarée sans aucun lien qui y mène.**
 *
 * `/cours/mes-cours` était dans ce cas le 15/11. L'écran existait, le
 * `CourseStudio` derrière était complet — et ni onglet, ni bouton, ni lien
 * n'y menait. Un professeur qui déposait une vidéo n'avait aucun chemin de
 * retour vers elle : il fallait connaître l'adresse. C'est exactement ce que
 * le commentaire qui ferme la barre du professeur annonce : « une route sans
 * aucune porte est une page que personne ne trouvera ».
 *
 * Rien ne le signale. La route répond, l'écran s'affiche, les tests passent.
 * Seule la personne qui cherche la page découvre qu'elle n'existe pas pour
 * elle.
 *
 * --- Pourquoi une liste d'exceptions, et pourquoi elle est bornée -------
 *
 * Quatre routes n'ont pas de porte **et ne doivent pas en avoir** : trois
 * entrées d'inscription directes — « le lien "Publier une offre" saute la
 * découverte et le choix du profil », dit App.tsx — et la supervision, où un
 * compte d'exploitation tape l'adresse.
 *
 * Chacune est nommée avec sa raison, et le nombre est tenu : une exception
 * qu'on ajoute sans la justifier transforme ce garde en commentaire.
 */
describe('les routes atteignables', () => {
  /** Route → la raison de n'avoir aucune porte. */
  const SANS_PORTE = new Map([
    [
      '/inscription/etablissement',
      'entrée directe : un lien « Publier une offre » saute le choix du profil',
    ],
    ['/inscription/enseignant', 'entrée directe, comme ci-dessus'],
    ['/inscription/eleve', 'entrée directe, comme ci-dessus'],
    [
      '/supervision',
      'une ancienne adresse (23/12) : la supervision vit sur le panneau de '
        + 'l’équipe, et celle-ci ne fait que mener à la page qui y conduit.',
    ],
    /*
     * L'onglet « Écoles » est parti le 06/11, à la demande du propriétaire,
     * et les deux routes sont restées **exprès** : elles sont publiques,
     * une promotion d'école y mène, et un lien déjà partagé ne doit pas
     * tomber sur un 404. App.tsx le dit en toutes lettres : « seule
     * l'entrée dans la barre disparaît ».
     *
     * Ce garde l’a trouvée dès que les commentaires ont cessé de compter
     * comme des portes : la route n’était nommée que dans les commentaires
     * qui expliquent son retrait.
     */
    [
      '/etablissements',
      'onglet retiré le 06/11 ; la route reste pour les liens déjà '
        + 'partagés et pour les promotions d’école (App.tsx).',
    ],
    [
      '/boutique',
      'masquée de l’interface le 20/12 à la demande du propriétaire, qui la '
        + 'remettra plus tard : la route et l’écran restent, sans porte.',
    ],
  ])

  /**
   * Tout le code qui pourrait porter un lien.
   *
   * Sans les déclarations de route — sinon `<Route path="/x">` serait sa
   * propre porte — et **sans les commentaires**.
   *
   * Sans les commentaires, parce que la première version de ce garde a été
   * trompée par le commentaire qui explique son propre défaut : celui qui
   * raconte pourquoi `/cours/mes-cours` avait besoin d’une porte contient
   * la route, et comptait donc comme la porte. Le test passait au vert sur
   * une page introuvable.
   *
   * Quatrième fois dans ce dépôt : `min-height`, `form-col`,
   * `classes-definies`, et maintenant celui-ci. Un contrôle qui lit ses
   * propres explications se félicite tout seul.
   */
  const portes = (() => {
    const sansCommentaires = (t: string) =>
      t
        // Les litteraux gardent leurs antislashs ; une chaine les mange.
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(?<!:)\/\/.*$/gm, '')

    let texte = sansCommentaires(
      app.replace(/<Route\s+path="[^"]+"/g, ''),
    )
    // `src/site` depuis le 14/12 : les pages publiques y ont leur gabarit, et
    // c'est leur pied qui porte les portes vers les listes publiques.
    for (const dossier of [
      'src/screens',
      'src/components',
      'src/onboarding',
      'src/site',
    ]) {
      for (const fichier of readdirSync(dossier)) {
        if (!fichier.endsWith('.tsx') || fichier.includes('.test.')) continue
        texte += sansCommentaires(
          readFileSync(`${dossier}/${fichier}`, 'utf-8'),
        )
      }
    }
    // Le texte du site porte ses propres liens : l'inscription de chaque
    // lecteur et les liens du sélecteur vivent dans `contenu.ts` (19/12).
    texte += sansCommentaires(readFileSync('src/site/contenu.ts', 'utf-8'))
    return texte
  })()

  /*
   * Une route qui ne fait que rediriger n'est pas une page : personne n'a à
   * y mener. `/enseigner` en est une depuis le 19/12 — l'ancienne adresse de
   * la page des professeurs, gardée pour les liens déjà partagés.
   */
  const redirections = new Set(
    [...app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{<Navigate /g)].map((m) => m[1]),
  )
  const statiques = [...routes].filter(
    (r) => !r.includes(':') && r !== '*' && !redirections.has(r),
  )

  it('il y en a, et le motif les trouve', () => {
    // Un garde qui ne lit rien passe toujours.
    expect(statiques.length).toBeGreaterThan(25)
  })

  for (const route of statiques) {
    if (SANS_PORTE.has(route)) continue

    it(`${route} a au moins une porte`, () => {
      /*
       * La route suivie d'un guillemet, d'un accent grave ou d'un `?` : les
       * liens portent souvent une requête (`/recherche?${params}`) ou vivent
       * dans un gabarit, et une égalité stricte les manquerait — on
       * signalerait alors des routes parfaitement atteignables.
       */
      /*
       * Une recherche de chaine, et non une expression reguliere.
       *
       * Les liens portent souvent une requete — `/recherche?` suivi de ses
       * parametres — ou vivent dans un gabarit. Une egalite stricte les
       * manquerait, et ce garde signalerait alors des routes parfaitement
       * atteignables : exactement le travers que `check-migrations` vient
       * de corriger cote serveur.
       *
       * On cherche donc la route suivie de ce qui peut la clore : un
       * guillemet simple ou double, un accent grave, ou le `?` d une
       * requete.
       */
      const clotures = ['"', "'", '`', '?']
      expect(
        clotures.some((cloture) => portes.includes(route + cloture)),
        `${route} est declaree et rien n y mene : ni onglet, ni lien, ni `
          + 'bouton. La page existe et personne ne la trouvera.',
      ).toBe(true)
    })
  }

  it('et la liste des exceptions ne grossit pas en silence', () => {
    // Six depuis le 20/12 : la boutique, masquée en attendant son retour.
    expect(SANS_PORTE.size).toBeLessThanOrEqual(6)
    for (const [, raison] of SANS_PORTE) {
      expect(raison.length, 'une exception sans raison écrite').toBeGreaterThan(20)
    }
  })
})

/**
 * Un professeur voit le catalogue, et retrouve ses propres cours.
 *
 * Deux pages, deux noms, et c'est voulu : « Catalogue » est la vitrine de
 * tous les professeurs, « Mes cours » est son atelier. Les appeler toutes
 * les deux « Cours » dans la même interface rendrait le mot inutile.
 */
describe('les cours, vus d’un compte professeur', () => {
  it('le catalogue a sa porte dans le menu du compte (27/12)', () => {
    // Il a quitté la barre pour le Labo ; on y va toujours en un geste.
    expect(
      readFileSync('src/components/MenuDuCompte.tsx', 'utf-8'),
      'un professeur ne peut pas voir ce que la plateforme propose, ni à '
        + 'quoi son cours est comparé quand quelqu’un choisit',
    ).toContain("vers: '/cours'")
  })

  it('et « Mes cours » est atteignable depuis le tableau de bord', () => {
    const bord = readFileSync('src/screens/Dashboard.tsx', 'utf-8')
    expect(
      bord,
      'plus aucun chemin vers ses cours déposés : il faut connaître l’adresse',
    ).toContain('to="/cours/mes-cours"')
  })
})

describe('chaque profil voit ce qui le concerne', () => {
  /*
   * La stratégie du 15/12, une question par profil :
   *
   *   école       mes classes tournent-elles ?   puis qui recruter
   *   professeur  quelle est ma prochaine séance ? puis ce que je gagne
   *   élève       quel est mon prochain cours ?    puis réviser
   */
  const lireSrc = (p: string) =>
    readFileSync(`src/${p}`, 'utf-8').replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
  const barre = (role: string) => {
    const texte = app.slice(app.indexOf(`  ${role}: [`))
    return [...texte.slice(0, texte.indexOf('\n  ],')).matchAll(/to: '([^']+)'/g)]
      .map((m) => m[1])
      .slice(0, 5)
  }

  it('LES CINQ PREMIERS ONGLETS, CEUX DU TÉLÉPHONE', () => {
    // Le recrutement ouvre sur les professeurs depuis le 19/12.
    // 28/12 : « Élèves » est retiré (les élèves se gèrent dans leurs
    // classes) ; le recrutement revient dans la barre.
    // 29/12 (lot 4) : Professeurs et Élèves entrent ; Présence et Recrutement passent au menu.
    expect(barre('INSTITUTION')).toEqual([
      '/tableau', '/configuration', '/etablissement/professeurs', '/etablissement/eleves', '/messages',
    ])
    // 19/12 : « Mes cours » réunit le direct, le domicile et les vidéos ;
    // le catalogue passe deuxième ; l'assistant s'ouvre depuis Messages.
    // 21/12 : le Labo entre ; le catalogue et les offres passent en portes
    // sur le tableau de bord.
    // « Mes cours vidéo » (28/12) ouvre les vidéos ; le direct en est un sous-onglet.
    // Le Studio IA (28/12, lot 2) entre deuxième ; le Labo passe au menu latéral.
    expect(barre('TEACHER')).toEqual([
      '/tableau', '/studio', '/cours/mes-cours', '/quiz/mes-quiz', '/messages',
    ])
    // Le groupe de la classe existe, l'élève en est membre, et aucun onglet
    // n'y menait sur le site avant le 15/12.
    // 19/12 : « Direct » réunit ses séances et la grille, « Quiz » les
    // concours ; « Biblio » remplace « Cours » ; l'assistant est dans Messages.
    expect(barre('STUDENT')).toEqual([
      // « Examens blancs » remplace « Quiz » dans la barre, en deuxième (20/12).
      // Le Labo prend la place de Messages, devenu une icône en haut ; les
      // fiches d'un cours sont dans « Examens blancs » (21/12).
      // « Cours » (28/12) : les cours de 10e à lire, et les vidéos à un toucher.
      '/accueil', '/examens', '/labo', '/direct', '/lecons',
    ])
  })

  it('CE QUI DÉPASSE LA BARRE A UNE PORTE SUR L’ACCUEIL', () => {
    // Les gestes de « Réviser et découvrir » sont dans le bouton (+) de
    // l'élève depuis le 19/12, posé sur son accueil.
    expect(lireSrc('screens/Famille.tsx')).toContain('<AjoutRapide role={session?.role} />')
    const plus = lireSrc('components/AjoutRapide.tsx')
    for (const page of ['/cours', '/quiz', '/professeurs', '/examens']) {
      expect(plus, page).toContain(`to: '${page}'`)
    }
    // L'assistant n'a plus d'onglet : son bouton flottant, dans Messages,
    // mène aussi à sa page entière.
    expect(lireSrc('components/AssistantFlottant.tsx')).toContain('to="/assistant"')
    // 27/12, soir : ses cours vidéo depuis leur carte, ses quiz par leur
    // onglet, son dossier par « Pour bien commencer » et le menu du compte.
    const prof = lireSrc('screens/Dashboard.tsx')
    expect(prof).toContain('to="/cours/mes-cours"')
    expect(prof).toContain("vers: '/profil/dossier'")
    expect(lireSrc('App.tsx')).toContain("{ to: '/quiz/mes-quiz', label: 'Quiz', icon: 'clipboard' as const }")
    expect(lireSrc('components/MenuDuCompte.tsx')).toContain("vers: '/profil/dossier'")
    // Les offres, par « Pour bien commencer » depuis le 19/12.
    expect(prof).toContain("vers: '/offres'")
    const ecole = lireSrc('screens/Ecole.tsx')
    for (const page of ['/mises-en-avant', '/offres']) {
      expect(ecole, page).toContain(`navigate('${page}')`)
    }
    // La présence : par les chiffres en tête depuis le 27/12.
    expect(ecole).toContain('vers="/presence"')
  })

  it('LE MENU DE L’ÉCOLE NE RÉPÈTE PAS LES ONGLETS DU RECRUTEMENT', () => {
    const texte = app.slice(app.indexOf('  INSTITUTION: ['))
    const menu = [...texte.slice(0, texte.indexOf('\n  ],')).matchAll(/to: '([^']+)'/g)]
      .map((m) => m[1])
    // 29/12 (lot 4) : ses professeurs, ses élèves, ses vidéos et son profil.
    // 29/12 (lot 5) : ses attestations et ses services.
    // 31/12 (lot D) : les cours écrits, à lire et à ajouter pour ses élèves.
    expect(menu).toEqual([
      '/tableau', '/configuration', '/etablissement/professeurs', '/etablissement/eleves', '/messages',
      '/presence', '/etablissement/videos', '/lecons', '/professeurs', '/mises-en-avant',
      '/etablissement/attestations', '/etablissement/services', '/profil',
    ])
  })

  it('une rubrique reste allumée sur ses pages sœurs, au menu comme en bas', () => {
    expect(app).toContain("aussi: ['/offres', '/candidatures']")
    for (const barreDe of ['function BarreBasse(', 'function TopBar(']) {
      const corps = app.slice(app.indexOf(barreDe))
      expect(corps.slice(0, corps.indexOf('\n}\n')), barreDe).toContain(
        'surUneSoeur(tab, pathname)',
      )
    }
    const entete = lireSrc('components/EnteteRecrutement.tsx')
    for (const page of ['/offres', '/candidatures', '/professeurs']) {
      expect(entete, page).toContain(`to: '${page}'`)
    }
  })

  it('le bandeau violet est parti, même des écrans d’arrivée (27/12)', () => {
    // Partout, il ne désignait plus rien : vingt pages ouvraient sur un aplat
    // qui ne portait qu'un titre. Le 27/12, le propriétaire l'a retiré aussi
    // des deux tableaux de bord : un en-tête fin, puis l'essentiel.
    const porteurs = readdirSync('src/screens').filter(
      (f) => f.endsWith('.tsx') && /<PageHead\s+marque/.test(lireSrc(`screens/${f}`)),
    )
    expect(porteurs).toEqual([])
    expect(lireSrc('screens/Ecole.tsx')).not.toContain('className="arrivee"')
    expect(lireSrc('screens/Dashboard.tsx')).toContain('<header className="tdb-tete">')
  })
})
