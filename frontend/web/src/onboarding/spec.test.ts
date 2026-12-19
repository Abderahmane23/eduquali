import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { roleReel } from './Signup'
import {
  AUDIENCE_BY_ROLE,
  RENDERED_STEP_TYPES,
  canContinue,
  flatSteps,
  stepApplies,
  toggleCapped,
  visibleSteps,
  type FlowSpec,
  type Role,
  type Step,
  creneauValide,
} from './spec'

/**
 * Les deux pannes silencieuses de l'inscription web.
 *
 * Ni l'une ni l'autre ne levait d'erreur : elles faisaient disparaitre des
 * ecrans, ce qui ne se voit qu'en parcourant l'inscription jusqu'au bout. Un
 * test est le seul endroit ou elles se voient tout de suite.
 */

/** Lit un parcours dans `public/data/`, comme le navigateur le recevrait. */
function lireParcours(fichier: string): FlowSpec {
  return JSON.parse(
    readFileSync(`public/data/${fichier}.json`, 'utf-8'),
  ) as FlowSpec
}

const etape = (showIf: Step['showIf']): Step =>
  ({ id: 'x', type: 'statement', showIf }) as Step

describe('showIf et les reponses multiples', () => {
  it('une liste correspond des qu un de ses elements correspond', () => {
    // `['HOME','FULL_TIME']` devenait `"HOME,FULL_TIME"`, qui n'egale jamais
    // `"HOME"`. L'ecran disparaissait sans un mot.
    const condition = etape({ field: 'service_types', equals: ['HOME'] })

    expect(stepApplies(condition, { service_types: ['HOME'] })).toBe(true)
    expect(
      stepApplies(condition, { service_types: ['HOME', 'FULL_TIME'] }),
    ).toBe(true)
    expect(stepApplies(condition, { service_types: ['FULL_TIME'] })).toBe(false)
  })

  it('une reponse unique continue de fonctionner', () => {
    const condition = etape({ field: 'role', equals: ['TEACHER'] })
    expect(stepApplies(condition, { role: 'TEACHER' })).toBe(true)
    expect(stepApplies(condition, { role: 'PARENT' })).toBe(false)
  })

  it('une reponse absente ne fait pas apparaitre l ecran', () => {
    const condition = etape({ field: 'service_types', equals: ['HOME'] })
    expect(stepApplies(condition, {})).toBe(false)
  })

  it('une etape sans condition apparait toujours', () => {
    expect(stepApplies(etape(undefined), {})).toBe(true)
  })

  it('les deux ecrans de disponibilite du professeur reviennent', () => {
    // C'est le defaut tel qu'il se manifestait : depuis le retrait de « Vous
    // donnez des cours a domicile ? » le 26/09, `service_types` est une
    // reponse multiple, et aucune des deux disponibilites ne s'affichait plus.
    const parcours = lireParcours('teacher_onboarding')
    const ids = (reponses: Record<string, unknown>) =>
      visibleSteps(parcours, reponses).map((s) => s.id)

    const lesDeux = ids({ service_types: ['HOME', 'FULL_TIME'] })
    expect(lesDeux).toContain('home_availability')
    expect(lesDeux).toContain('availability')

    // Un professeur qui ne donne que des cours a domicile ne voit que la
    // disponibilite correspondante : la condition filtre encore.
    const domicileSeul = ids({ service_types: ['HOME'] })
    expect(domicileSeul).toContain('home_availability')
    expect(domicileSeul).not.toContain('availability')
  })
})

describe('les trois profils', () => {
  // `PARENT` est parti le 30/10, et son parcours avec lui.
  const roles: Role[] = ['TEACHER', 'INSTITUTION', 'STUDENT']

  it('chacun designe un parcours qui existe', () => {
    // `STUDENT` manquait : la requete partait sur
    // `/data/undefined_onboarding.json` et l'ecran affichait « Parcours
    // indisponible ». Un quatrieme profil choisissable qui ne menait nulle
    // part.
    for (const role of roles) {
      const audience = AUDIENCE_BY_ROLE[role]
      expect(audience, `aucun parcours pour ${role}`).toBeDefined()

      const parcours = lireParcours(`${audience}_onboarding`)
      expect(flatSteps(parcours).length).toBeGreaterThan(0)
    }
  })

  it('les profils proposes par intro.json sont tous couverts', () => {
    // La verite est dans le JSON partage, pas dans le code : un cinquieme
    // profil ajoute la-bas doit faire echouer ce test, pas disparaitre.
    const intro = lireParcours('intro')
    const choix = flatSteps(intro)
      .filter((s) => s.type === 'role_select')
      .flatMap((s) => s.options ?? [])
      .map((o) => o.value)

    expect(choix.length).toBeGreaterThan(0)
    for (const valeur of choix) {
      /*
       * Une carte peut ne pas etre un role.
       *
       * « Elève ou étudiant » vaut `FAMILY`, qui n'existe ni dans la base
       * ni dans les politiques RLS : c'est la question « Êtes-vous
       * parent ? », posée juste après, qui le traduit en `PARENT` ou
       * `STUDENT`. On passe donc par `roleReel`, exactement comme l'écran.
       *
       * Ce que ce contrôle garde est intact : aucune carte ne mène nulle
       * part. Si `FAMILY` cessait d'être traduit, `roleReel` le rendrait
       * tel quel et `AUDIENCE_BY_ROLE` n'en saurait rien — l'épreuve
       * tomberait, comme elle est tombée le jour où `STUDENT` était
       * proposé sans parcours.
       */
      const reel = roleReel({ role: valeur })
      expect(
        AUDIENCE_BY_ROLE[reel],
        `« ${valeur} » est proposé mais n’a pas de parcours`,
      ).toBeDefined()
    }

    // `FAMILY` menait a deux parcours jusqu'au 30/10, departages par
    // « Etes-vous parent ? ». Le role parent a disparu : la carte ouvre
    // le parcours eleve, et c'est tout ce qu'il reste a verifier.
    expect(roleReel({ role: 'FAMILY' })).toBe('STUDENT')
    expect(AUDIENCE_BY_ROLE[roleReel({ role: 'FAMILY' })]).toBeDefined()
    // La carte « Parent » (19/12) ouvre le meme compte eleve.
    expect(roleReel({ role: 'FAMILY_PARENT' })).toBe('STUDENT')
  })
})

describe('tous les types d etape du JSON sont rendus', () => {
  const parcours = ['intro', 'teacher', 'institution', 'student']

  it('aucun type n arrive sans rendu', () => {
    // `upload` et `day_hours` ont ete ajoutes au JSON le 24/09 sans rendu
    // cote web : l'ecran s'affichait vide, « Continuer » passait, et un
    // professeur inscrit sur le web ne deposait jamais son CV ni ne declarait
    // ses horaires. Rien ne le signalait.
    const manquants = new Set<string>()
    for (const nom of parcours) {
      const fichier = nom === 'intro' ? 'intro' : `${nom}_onboarding`
      for (const etape of flatSteps(lireParcours(fichier))) {
        if (!RENDERED_STEP_TYPES.includes(etape.type)) {
          manquants.add(`${etape.type} (${nom}/${etape.id})`)
        }
      }
    }
    expect([...manquants]).toEqual([])
  })
})

describe('le depot de documents', () => {
  const documents = flatSteps(lireParcours('teacher_onboarding')).find(
    (s) => s.type === 'upload',
  )!

  it('demande le CV et le diplome', () => {
    expect(documents).toBeDefined()
    expect((documents.uploads ?? []).map((u) => u.id)).toEqual([
      'cv_path',
      'diploma_path',
    ])
  })

  it('reste facultative : le bouton « Passer » doit exister', () => {
    // Un candidat n'a pas toujours son diplome sous la main. Demande le 02/10 :
    // laisser le bouton « Passer » sur cette page du parcours professeur.
    expect(documents.optional).toBe(true)
    expect(canContinue(documents, {})).toBe(true)
  })
})

describe('les disponibilites', () => {
  const domicile = flatSteps(lireParcours('teacher_onboarding')).find(
    (s) => s.id === 'home_availability',
  )!

  it('UN JOUR SUFFIT, avec ses heures (19/12)', () => {
    // Le minimum de trois jours est parti à la demande du propriétaire.
    expect(domicile.minSelected).toBeUndefined()
    expect(canContinue(domicile, {})).toBe(false)
    expect(
      canContinue(domicile, { home_availability: { SAT: ['09:00-12:30'] } }),
    ).toBe(true)
  })

  it('un jour coché sans heures, ou à l’envers, retient le parcours', () => {
    expect(
      canContinue(domicile, {
        home_availability: { MON: ['08:00-12:00'], TUE: ['-'] },
      }),
    ).toBe(false)
    expect(
      canContinue(domicile, { home_availability: { MON: ['14:00-10:00'] } }),
    ).toBe(false)
    expect(creneauValide('08:00-12:00')).toBe(true)
    expect(creneauValide('12:00-12:00')).toBe(false)
  })

  it('la forme d’avant, écrite par le téléphone, reste lisible', () => {
    expect(
      canContinue(domicile, { home_availability: { MON: ['MORNING'] } }),
    ).toBe(true)
  })

  it('un jour sans creneau ne compte pas', () => {
    // Il ne dit pas quand on est libre : le compter laisserait passer un
    // professeur que personne ne peut joindre.
    expect(
      canContinue(domicile, {
        home_availability: { MON: [], TUE: [], WED: [], THU: [] },
      }),
    ).toBe(false)
  })
})

describe('les series de lycee du professeur', () => {
  /*
   * L'eleve et le parent avaient l'ecran des series depuis le 11/10 ; le
   * professeur, non. Il declarait ses classes et ses matieres, et rien ne
   * disait s'il enseignait les maths en sciences mathematiques ou l'economie
   * en sciences sociales — alors que c'est la serie qui decide du programme.
   *
   * Les deux clients lisent le meme JSON : ces epreuves doublent celles de
   * `filieres_test.dart` cote mobile, et c'est voulu. Le fichier est copie
   * par `sync.mjs` dans les deux dossiers, et une copie qui ne part pas est
   * exactement le genre de panne que ce projet produit.
   */
  const prof = lireParcours('teacher_onboarding')
  const etapeSeries = () =>
    flatSteps(prof).find((s) => s.id === 'filieres') as Step

  it('la question est multiple, et plafonnee aux trois series', () => {
    const step = etapeSeries()
    expect(step, 'l’etape « filieres » manque au parcours professeur').toBeDefined()
    expect(step.type).toBe('multi_choice')
    expect(step.minSelected).toBe(1)
    expect(step.maxSelected).toBe(3)
    expect(step.optionsSource).toBe('filieres')
  })

  it('le plafond vaut le nombre de series du referentiel', () => {
    // Le plafond vit dans le parcours, les series dans le programme national.
    // Si une quatrieme serie arrive, c'est ici qu'on l'apprend — et non en se
    // demandant pourquoi elle ne se coche pas.
    const curriculum = JSON.parse(
      readFileSync('public/data/curriculum/guinea.json', 'utf-8'),
    ) as { filieres: unknown[] }
    expect(etapeSeries().maxSelected).toBe(curriculum.filieres.length)
  })

  it('la question suit les classes choisies, qui sont une liste', () => {
    const step = etapeSeries()
    expect(step.showIf?.field).toBe('level_ids')

    // Un professeur de 10eme ET de Terminale la voit : une reponse multiple
    // suffit des qu'un element correspond.
    expect(stepApplies(step, { level_ids: ['lvl_10', 'lvl_terminale'] })).toBe(true)
    expect(stepApplies(step, { level_ids: ['lvl_12'] })).toBe(true)

    // Un professeur de college, non.
    expect(stepApplies(step, { level_ids: ['lvl_7', 'lvl_8'] })).toBe(false)
    expect(stepApplies(step, {})).toBe(false)
  })

  it('l’ecran arrive apres les classes, jamais avant', () => {
    // La serie depend de la classe : l'ordre inverse demanderait un profil de
    // lycee a quelqu'un qui n'a pas encore dit qu'il enseignait au lycee.
    const visibles = visibleSteps(prof, {
      level_ids: ['lvl_terminale'],
    }).map((s) => s.id)
    expect(visibles).toContain('filieres')
    expect(visibles.indexOf('filieres')).toBeGreaterThan(
      visibles.indexOf('levels'),
    )
  })

  it('les deux clients recoivent le meme parcours', () => {
    // `sync.mjs` ecrit deux copies. Une copie qui ne part pas donne un site a
    // jour et un APK qui ignore l'ecran — sans que rien ne le signale.
    const mobile = readFileSync(
      '../mobile/assets/onboarding/teacher_onboarding.json',
      'utf-8',
    )
    expect(JSON.parse(mobile)).toEqual(
      JSON.parse(readFileSync('public/data/teacher_onboarding.json', 'utf-8')),
    )
  })
})

describe('le plafond d une liste multiple', () => {
  /*
   * Les epreuves plus haut verifient que le parcours *declare* un plafond de
   * trois. Celles-ci verifient qu'il *tient*.
   *
   * La difference compte : le plafond a ete lu de deux endroits — la nappe
   * d'etiquettes et le champ a taper — et les deux passent par
   * `toggleCapped`. Un plafond ecrit dans le JSON mais oublie dans l'appel
   * donnerait une etiquette grisee a l'ecran et une reponse a quatre
   * elements dans le profil : un refus qui ne refuse rien.
   */
  it('la quatrieme ne passe pas, les trois premieres restent', () => {
    let choisies: string[] = []
    for (const f of ['fil_math', 'fil_exp', 'fil_soc', 'fil_autre']) {
      choisies = toggleCapped(choisies, f, 3)
    }
    expect(choisies).toEqual(['fil_math', 'fil_exp', 'fil_soc'])
  })

  it('decocher reste possible au plafond', () => {
    // Sans cela, trois series cochees figent la reponse : il faudrait revenir
    // a l'ecran precedent pour corriger.
    let choisies = ['fil_math', 'fil_exp', 'fil_soc']

    choisies = toggleCapped(choisies, 'fil_exp', 3)
    expect(choisies).toEqual(['fil_math', 'fil_soc'])

    // Et la place liberee se reprend.
    choisies = toggleCapped(choisies, 'fil_exp', 3)
    expect(choisies).toHaveLength(3)
  })

  it('sans plafond, rien ne limite', () => {
    // C'est le cas des vingt-quatre matieres : un plafond applique par
    // megarde les couperait a trois sans rien dire.
    let choisies: string[] = []
    for (const s of ['a', 'b', 'c', 'd', 'e']) {
      choisies = toggleCapped(choisies, s)
    }
    expect(choisies).toHaveLength(5)
  })

  it('la liste donnee n est jamais modifiee', () => {
    // React compare les references : muter le tableau recu rendrait la mise a
    // jour invisible — l'etat changerait sans que l'ecran bouge.
    const avant = ['fil_math', 'fil_exp', 'fil_soc']
    const copie = [...avant]
    toggleCapped(avant, 'fil_autre', 3)
    toggleCapped(avant, 'fil_math', 3)
    expect(avant).toEqual(copie)
  })
})

describe('les jours de cours d un etablissement', () => {
  /*
   * La question se posait en deux temps : un motif de semaine
   * (`MON_FRI`, `MON_SAT`, `OTHER`) dans une deroulante, puis une seconde
   * page « Quels jours, exactement ? » qui ne s'ouvrait que sur « Autre ».
   *
   * Trois defauts tenaient ensemble, et aucun ne levait d'erreur :
   *
   *   1. la seconde page ne venait que sur « Autre », c'est-a-dire sur la
   *      reponse qu'un etablissement guineen donne le plus souvent ;
   *   2. `signup_completion` devait deplier les motifs, donc les connaitre a
   *      deux endroits — un motif ajoute au parcours et pas la-bas donnait
   *      une semaine VIDE dans l'offre d'emploi ;
   *   3. la deroulante ne portait que des options ecrites dans le parcours,
   *      et le site ne les lisait pas. Elle etait obligatoire et vide : un
   *      etablissement ne pouvait pas finir son inscription sur le site.
   */
  const ecole = lireParcours('institution_onboarding')
  const ecran = () =>
    flatSteps(ecole).find((s) => s.id === 'work_days') as Step
  const champJours = () =>
    (ecran().fields ?? []).find((f) => f.id === 'work_days')!

  it('les sept jours sont poses d emblee', () => {
    const champ = champJours()
    expect(champ.type).toBe('days')
    expect((champ.options ?? []).map((o) => o.value)).toEqual([
      'MON',
      'TUE',
      'WED',
      'THU',
      'FRI',
      'SAT',
      'SUN',
    ])
  })

  it('la seconde page n existe plus', () => {
    // Elle ne s'ouvrait que sur « Autre ». Si elle revient, c'est que le
    // motif de semaine est revenu avec elle.
    const ids = flatSteps(ecole).map((s) => s.id)
    expect(ids).not.toContain('work_days_custom')
    expect(JSON.stringify(ecole)).not.toContain('MON_FRI')
  })

  it('un jour au moins est exige, et une liste vide n en est pas un', () => {
    // Une liste vide n'est pas `null` : sans la regle propre aux champs
    // `days`, l'ecran se passerait sans qu'un seul jour soit designe, et
    // l'offre partirait avec une semaine vide.
    expect(champJours().minSelected).toBe(1)
    expect(canContinue(ecran(), { work_days: [], work_start: '08:00', work_end: '18:00' })).toBe(false)
    expect(canContinue(ecran(), { work_days: ['MON'], work_start: '08:00', work_end: '18:00' })).toBe(true)
  })

  it('les heures restent obligatoires', () => {
    expect(canContinue(ecran(), { work_days: ['MON'] })).toBe(false)
  })

  it('le raccourci remplit les deux heures, et elles existent', () => {
    const preset = (ecran().presets ?? [])[0]
    expect(preset, 'le raccourci « 8 h – 18 h » manque').toBeDefined()
    expect(preset.values).toEqual({ work_start: '08:00', work_end: '18:00' })

    // Un raccourci qui vise un champ absent ne se placerait nulle part : il
    // disparaitrait de l'ecran sans que rien ne le dise.
    const champs = (ecran().fields ?? []).map((f) => f.id)
    for (const id of Object.keys(preset.values)) {
      expect(champs, `le raccourci vise « ${id} », qui n’est pas sur l’écran`).toContain(id)
    }
  })

  it('les deux clients recoivent le meme parcours', () => {
    const mobile = readFileSync(
      '../mobile/assets/onboarding/institution_onboarding.json',
      'utf-8',
    )
    expect(JSON.parse(mobile)).toEqual(ecole)
  })
})

describe('les listes d un champ de formulaire', () => {
  /*
   * Decouvert le 22/10 en remplacant la deroulante des jours.
   *
   * `FormField` ne lisait que `resolveOptions(field.optionsSource)`, qui rend
   * `[]` pour une source absente. Un champ `form` qui ne portait que des
   * options ecrites dans le parcours rendait donc une liste **vide** sur le
   * site. C'etait le cas de « Rythme de la semaine » : obligatoire, sans
   * aucun choix, « Continuer » gris et pas un mot d'explication — un
   * etablissement ne pouvait pas finir son inscription sur le site. Le
   * client mobile, lui, lisait les options ecrites depuis le debut : les
   * deux clients ne proposaient pas le meme ecran.
   *
   * Deux epreuves, parce que le defaut avait deux moities : la donnee et le
   * rendu.
   */
  const PARCOURS = [
    'intro',
    'student_onboarding',
    'teacher_onboarding',
    'institution_onboarding',
  ]

  it('un champ qui attend une liste en declare une', () => {
    const aBesoin = new Set(['dropdown', 'combo', 'days'])
    for (const nom of PARCOURS) {
      for (const step of flatSteps(lireParcours(nom))) {
        for (const field of step.fields ?? []) {
          if (!aBesoin.has(field.type)) continue
          const ecrites = (field.options ?? []).length
          expect(
            ecrites > 0 || field.optionsSource != null,
            `${nom} / ${step.id} / ${field.id} : ni options ecrites ni source — ` +
              'la liste sera vide a l’ecran, sans erreur',
          ).toBe(true)
        }
      }
    }
  })

  it('le rendu lit les options ecrites, pas seulement la source', () => {
    /*
     * La moitie « rendu ». Sans elle, les parcours peuvent etre parfaits et
     * l'ecran rester vide.
     *
     * On cherche la forme **fautive** et non la bonne. La premiere version
     * de cette epreuve exigeait `field.options ??` quelque part dans le
     * fichier : la chaine existe aussi dans la branche `days`, donc
     * l'epreuve passait alors meme que la deroulante etait revenue a
     * `dynamic.data`. Une garde qui se satisfait d'une occurrence ailleurs
     * ne garde rien.
     */
    const rendu = readFileSync('src/onboarding/OnboardingFlow.tsx', 'utf-8')
    expect(
      rendu.includes('filterOptions(dynamic.data'),
      'les listes d’un champ `form` sont filtrées à partir de `dynamic.data` ' +
        'seul : un champ qui ne porte que des options écrites rendra une ' +
        'liste vide, obligatoire et sans recours. Filtrez les options ' +
        'fusionnées (`resolues`).',
    ).toBe(false)
    expect(rendu).toContain('const resolues =')
  })
})

describe('les mots de la bascule d accueil', () => {
  /*
   * Renommes le 22/10.
   *
   *   « Cours a domicile »      -> « Cours a domicile et video »
   *   « Embauche »              -> « Recruter »
   *   « Ajouter un professeur » -> « Recruter un professeur »
   *
   * Les deux premiers parce qu'ils disaient a cote : le meme professeur se
   * deplace ET vend ses cours enregistres, donc l'onglet n'annoncait que la
   * moitie de ce qu'on y trouve ; et « embauche » se subit la ou « recruter »
   * se fait — un onglet porte un geste, pas un nom de service.
   *
   * Cette bascule existe en double, une fois par client, avec les libelles
   * ecrits en dur des deux cotes. C'est exactement la forme que prend une
   * derive : renommer d'un cote laisse l'autre dire l'ancien mot, et rien
   * ne le signale.
   */
  /*
   * « À domicile et vidéo », et non « Cours à domicile et vidéo ».
   *
   * Le libellé long a tenu une journée. Rendu à 360 points — le plus étroit
   * des téléphones que l'APK rencontre — la bascule le coupait en « Cours à
   * domicile … », et ce qui disparaissait était « et vidéo » : tout l'objet
   * du renommage.
   *
   * Dans une bascule à deux onglets dont l'autre est « Recruter », le mot
   * « cours » est déjà dit par la page.
   */
  const MOTS = ['À domicile et vidéo', 'Recruter']

  /*
   * Les commentaires retires avant comparaison.
   *
   * La premiere version cherchait « Embauche » dans le fichier entier et
   * tombait sur la ligne qui **explique le renommage** — « Recruter et non
   * Embauche ». Une garde qui echoue sur sa propre justification apprend a
   * ne plus ecrire la justification : c'est le pire des deux resultats.
   */
  const sansCommentaires = (chemin: string) =>
    readFileSync(chemin, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ 	]*\/\/.*$/gm, '')

  const site = sansCommentaires('src/screens/Auth.tsx')
  const mobile = sansCommentaires(
    '../mobile/lib/presentation/screens/auth/landing_screen.dart',
  )

  /*
   * La bascule a quitte le telephone le 23/10.
   *
   * La porte de l'application se ferme : un compte est demande a l'arrivee,
   * et le gratuit remplace la flanerie. Le champ de recherche et sa bascule
   * partent avec la promesse qu'ils servaient.
   *
   * Le site, lui, la garde — et pour sa propre raison : c'est par lui qu'on
   * trouve le produit, et une page que personne ne peut lire n'est indexee
   * par personne.
   *
   * Cette epreuve comparait donc deux endroits, et il n'en reste qu'un. Ce
   * qu'elle garde encore vaut la peine : les mots du site, et l'interdit des
   * anciens **des deux cotes** — parce que c'est l'application qui disait
   * « Embauche », et qu'elle pourrait le redire ailleurs.
   */
  it('LE SITE N’A PLUS DE BASCULE NON PLUS', () => {
    /*
     * --- La bascule a quitte le site le 12/12 ---------------------------
     *
     * Elle a quitte le telephone le 23/10 ; le site l'a gardee trois
     * semaines de plus, pour une raison qui tenait : c'est par lui qu'on
     * trouve le produit, et une page que personne ne peut lire n'est
     * indexee par personne.
     *
     * Le proprietaire a tranche le 12/12 : « je veux juste la landing
     * page ». Ce qui remplace la bascule n'est pas rien — le pied de la
     * page d'accueil porte les memes destinations en liens de texte, donc
     * elles restent trouvables et indexables. Ce qui disparait, c'est un
     * champ de recherche propose a quelqu'un qui n'a pas encore de compte,
     * avant le seul geste que la page prepare.
     *
     * Les mots, eux, restent interdits par l'epreuve suivante : s'ils
     * reviennent quelque part, c'est une decision a ecrire.
     */
    expect(
      site.includes('SegmentedToggle'),
      'une bascule est revenue sur l’accueil du site : si la porte se ' +
        'rouvre, c’est une decision a ecrire',
    ).toBe(false)

    for (const mot of MOTS) {
      expect(site, `le site dit encore « ${mot} »`).not.toContain(mot)
    }
  })

  it('le telephone n’a plus de bascule a l’arrivee', () => {
    expect(
      mobile.includes('SegmentedToggle'),
      'une bascule est revenue sur l’arrivee du telephone : si la porte se ' +
        'rouvre, c’est une decision a ecrire, et les deux clients doivent ' +
        'alors redire les memes mots',
    ).toBe(false)
  })

  it('les anciens mots ont disparu des deux cotes', () => {
    // « Cours a domicile » reste une sous-chaine du nouveau libelle : on
    // cherche donc l'ancien **seul**, suivi d'un guillemet fermant ou d'une
    // apostrophe, et non n'importe ou.
    for (const [nom, source] of [
      ['le site', site],
      ['le mobile', mobile],
    ] as const) {
      expect(source, `${nom} dit encore « Embauche »`).not.toContain('Embauche')
      expect(
        /Cours à domicile['»"]/.test(source),
        `${nom} dit encore « Cours à domicile » tout court`,
      ).toBe(false)
      // Et pas le libellé long non plus : il se coupe à 360 points.
      expect(
        source.includes('Cours à domicile et vidéo'),
        `${nom} porte le libellé long, qui se coupe sur un téléphone étroit`,
      ).toBe(false)
    }
  })

  it('le service du professeur garde son nom', () => {
    /*
     * `HOME` reste « Cours a domicile », et c'est delibere.
     *
     * Ce n'est pas la bascule de l'accueil : c'est un **service** que le
     * professeur declare, decrit par « Vous vous deplacez chez l'eleve ». Un
     * cours video ne se deplace nulle part. Y coller « et video » ferait
     * cocher un deplacement a qui ne vend que des enregistrements — et la
     * description en dessous le contredirait dans la meme phrase.
     */
    const prof = lireParcours('teacher_onboarding')
    const services = flatSteps(prof).find((s) => s.id === 'services') as Step
    const home = (services.options ?? []).find((o) => o.value === 'HOME')!
    expect(home.label).toBe('Cours à domicile')
    expect(home.description).toContain('déplacez')
  })
})
