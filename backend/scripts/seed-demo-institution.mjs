/**
 * Seme un etablissement de demonstration, avec de quoi le montrer.
 *
 * Usage : node scripts/seed-demo-institution.mjs
 *
 * --- Pourquoi ce script existe -----------------------------------------
 *
 * `loginAsDemoInstitution()` du telephone cree son compte **dans la base
 * locale de l'appareil**, et tous les ecrans lisent le serveur. Le
 * commentaire du code le disait deja : « l'etablissement cree n'apparait
 * dans aucune liste, puisqu'elles lisent le serveur ».
 *
 * Resultat : on se connecte au compte de demonstration ecole, et on tombe
 * sur un produit vide. Pas une panne — il n'y a rien a lire, parce que rien
 * n'a jamais ete pose cote serveur.
 *
 * `seed-demo-accounts.mjs` seme bien, mais seulement des **professeurs** :
 * aucune ecole, aucune classe, aucun eleve affecte, aucune discussion.
 *
 * --- Ce qu'il pose, et pourquoi dans cet ordre -------------------------
 *
 *   1. le compte de l'ecole, pour s'y connecter ;
 *   2. deux classes, avec leur niveau ;
 *   3. trois professeurs rattaches a l'ecole, et affectes a une matiere
 *      dans une classe — une affectation sans professeur rattache serait
 *      une ligne que l'ecran de l'ecole ne sait pas expliquer ;
 *   4. huit eleves, avec leur compte, affectes aux classes ;
 *   5. un cours en direct passe, ses places, et donc **son groupe de
 *      discussion** avec ses messages ;
 *   6. trois documents partages.
 *
 * Le groupe de discussion ne se pose pas tout seul : `chat_groups` n'a pas
 * de table de membres, l'acces **suit la relation**. Un groupe n'existe
 * qu'autour d'un cours en direct, et ses membres sont les inscrits. Pour
 * voir une conversation, il faut donc un vrai cours avec de vraies places —
 * c'est pourquoi l'etape 5 fait les deux.
 *
 * --- Rejouable ---------------------------------------------------------
 *
 * Tout passe par `upsert` sur des identifiants fixes. Relancer ne duplique
 * rien et remet les donnees dans l'etat attendu : une demonstration ou l'on
 * a supprime une classe la veille se repare en relancant.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient } from '@supabase/supabase-js'

const here = dirname(fileURLToPath(import.meta.url))
const racine = join(here, '..', '..')

/** Lit `backend/.env` sans dependance, comme `seed-demo-accounts.mjs`. */
function lireEnv() {
  const valeurs = { ...process.env }
  try {
    const texte = readFileSync(join(here, '..', '.env'), 'utf8')
    for (const ligne of texte.split('\n')) {
      const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) valeurs[m[1]] ??= m[2].replace(/^["']|["']$/g, '')
    }
  } catch {
    // Pas de fichier : les variables d'environnement suffisent.
  }
  return valeurs
}

const env = lireEnv()
const url = env.SUPABASE_URL
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceKey) {
  console.error(
    'Il manque SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans backend/.env.',
  )
  process.exit(1)
}

const db = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

/**
 * Le mot de passe des comptes de demonstration.
 *
 * --- Pourquoi il ne vit plus dans ce fichier (12/12) --------------------
 *
 * Il y etait en clair, suivi par git, et le meme pour **tous** les comptes de
 * demonstration. Les identifiants correspondants sont deterministes -- ils se
 * deduisent de `shared/seed/catalog.json` et de
 * `<numero>@telephone.eduquali.gn` -- donc l'identifiant se devinait autant
 * que le mot de passe se lisait. Le commentaire assumait le choix « tant que
 * personne de reel n'a de compte » : c'est une condition qui expire sans que
 * rien ne la verifie.
 *
 * Il justifiait aussi la valeur par le client web, qui l'aurait portee sous
 * le nom `transitionalSecret`. Verifie le 12/12 : **plus rien cote web ne
 * l'emploie**. Ces deux scripts etaient ses seuls lecteurs.
 */
const MOT_DE_PASSE = process.env.DEMO_PASSWORD ?? ''
if (MOT_DE_PASSE.length < 16) {
  console.error(
    'DEMO_PASSWORD manque, ou fait moins de 16 caracteres.\n\n'
      + 'Posez-la dans backend/.env :\n\n'
      + '  DEMO_PASSWORD=<au moins 16 caracteres>\n\n'
      + 'Les comptes de demonstration partagent ce mot de passe : le changer\n'
      + 'demande de relancer les deux scripts de semence.',
  )
  process.exit(1)
}

const courrielDe = (tel) => `${tel.replace(/\D/g, '')}@telephone.eduquali.gn`

const catalogue = JSON.parse(
  readFileSync(join(racine, 'shared', 'seed', 'catalog.json'), 'utf8'),
)

let echecs = 0
const echec = (ou, e) => {
  echecs++
  console.error(`  ! ${ou} : ${e.message ?? e}`)
}

async function poser(table, lignes, conflit = 'id') {
  if (lignes.length === 0) return
  const { error } = await db.from(table).upsert(lignes, { onConflict: conflit })
  if (error) echec(table, error)
}

/**
 * Retrouve ou cree le compte d'authentification d'un numero.
 *
 * `createUser` echoue si le courriel existe deja ; on liste alors pour
 * retrouver l'identifiant plutot que de traiter l'echec comme une erreur.
 * Sans cela, un deuxieme passage s'arreterait au premier compte.
 */
async function compteDe(telephone) {
  const email = courrielDe(telephone)
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE,
    // Sans cela le compte reste « non confirme » et la connexion est
    // refusee. Il n'y a pas de boite derriere ce courriel : c'est un
    // identifiant deduit du numero.
    email_confirm: true,
  })
  if (!error && data?.user) return data.user.id

  const { data: liste, error: erreurListe } = await db.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  })
  if (erreurListe) throw erreurListe
  const existant = liste.users.find((u) => u.email === email)
  if (existant) return existant.id
  throw error ?? new Error(`compte introuvable pour ${email}`)
}

// =========================================================================
// Les donnees de la demonstration
// =========================================================================

const ECOLE = {
  id: 'inst_demo',
  telephone: '+224620000900',
  nom: 'Groupe scolaire Gamal Abdel Nasser',
  type: 'HIGH_SCHOOL',
  ville: 'Conakry',
  directeur: 'Mme Aminata Bah',
}

/** Deux classes, deux niveaux : c'est ce qu'on montre en trente secondes. */
const CLASSES = [
  { id: 'cls_demo_10a', nom: '10e annee A', levelId: 'lvl_10' },
  { id: 'cls_demo_11a', nom: '11e annee A', levelId: 'lvl_11' },
]

/**
 * Trois professeurs du catalogue, affectes a une matiere par classe.
 *
 * On reprend ceux que `seed-demo-accounts.mjs` cree deja : deux scripts qui
 * inventent chacun leurs professeurs donneraient deux annuaires, et la
 * recherche montrerait les uns sans les autres.
 */
const AFFECTATIONS = [
  { classeId: 'cls_demo_10a', subjectId: 'sub_math', teacherIndex: 0 },
  { classeId: 'cls_demo_10a', subjectId: 'sub_fran', teacherIndex: 1 },
  { classeId: 'cls_demo_11a', subjectId: 'sub_phys', teacherIndex: 2 },
]

const ELEVES = [
  { prenom: 'Mariama', nom: 'Diallo', tel: '+224620000911', classe: 0 },
  { prenom: 'Kadiatou', nom: 'Bah', tel: '+224620000912', classe: 0 },
  { prenom: 'Ousmane', nom: 'Camara', tel: '+224620000913', classe: 0 },
  { prenom: 'Aissatou', nom: 'Barry', tel: '+224620000914', classe: 0 },
  { prenom: 'Ibrahima', nom: 'Sylla', tel: '+224620000915', classe: 1 },
  { prenom: 'Fatoumata', nom: 'Toure', tel: '+224620000916', classe: 1 },
  { prenom: 'Alpha', nom: 'Conde', tel: '+224620000917', classe: 1 },
  { prenom: 'Hadja', nom: 'Soumah', tel: '+224620000918', classe: 1 },
]

/**
 * La conversation, telle qu'elle a vraiment lieu.
 *
 * Pas des phrases de remplissage : ce qu'on lit ici est ce qu'un visiteur
 * lira pendant la demonstration, et « message de test 3 » dit au prospect
 * que le produit n'a jamais servi.
 */
const DISCUSSION = [
  { qui: 'prof', quoi: 'Bonjour a tous. Seance de ce soir : le theoreme de Thales, avec trois exercices corriges.' },
  { qui: 0, quoi: 'Bonsoir monsieur. Est-ce qu on garde les memes groupes que la semaine derniere ?' },
  { qui: 'prof', quoi: 'Oui, memes groupes. J ai depose l enonce en piece jointe, imprimez-le si vous pouvez.' },
  { qui: 1, quoi: 'Je n arrive pas a ouvrir le fichier depuis le telephone.' },
  { qui: 'prof', quoi: 'Reessaie depuis l onglet Ressources de la seance, le lien du groupe expire au bout de quelques heures.' },
  { qui: 2, quoi: 'C est bon, je l ai. Merci monsieur.' },
]

/**
 * Trois documents partages.
 *
 * Des adresses publiques et stables : une demonstration ou le fichier ne
 * s ouvre pas est pire qu une demonstration sans fichier.
 */
const DOCUMENTS = [
  { id: 'itm_demo_doc1', titre: 'Enonce — Theoreme de Thales', url: 'https://www.africau.edu/images/default/sample.pdf' },
  { id: 'itm_demo_doc2', titre: 'Corrige — Exercices 1 a 3', url: 'https://www.africau.edu/images/default/sample.pdf' },
  { id: 'itm_demo_doc3', titre: 'Fiche de revision — Trigonometrie', url: 'https://www.africau.edu/images/default/sample.pdf' },
]

// =========================================================================
// La pose
// =========================================================================

console.log(`Projet : ${url}\n`)

// --- 1. L'ecole et son compte -------------------------------------------

const compteEcole = await compteDe(ECOLE.telephone)
await poser('profiles', [
  {
    id: compteEcole,
    role: 'INSTITUTION',
    phone: ECOLE.telephone.replace(/\D/g, '').slice(-9),
    first_name: ECOLE.nom,
    last_name: '',
    city: ECOLE.ville,
    phone_verified: true,
  },
])

await poser('institutions', [
  {
    id: ECOLE.id,
    owner_id: compteEcole,
    name: ECOLE.nom,
    type: ECOLE.type,
    city: ECOLE.ville,
    manager_name: ECOLE.directeur,
    description:
      'Etablissement de demonstration : deux classes, trois professeurs, '
      + 'huit eleves, une seance passee et ses ressources.',
    verification_status: 'VERIFIED',
  },
])
console.log(`Ecole  : ${ECOLE.nom} (${ECOLE.telephone})`)

// --- 2. Les classes ------------------------------------------------------

await poser(
  'institution_classes',
  CLASSES.map((c) => ({
    id: c.id,
    institution_id: ECOLE.id,
    name: c.nom,
    level_id: c.levelId,
  })),
)
console.log(`Classes: ${CLASSES.map((c) => c.nom).join(', ')}`)

// --- 3. Les professeurs, rattaches puis affectes -------------------------

const profs = []
for (const a of AFFECTATIONS) {
  const t = catalogue.demoTeachers[a.teacherIndex]
  const compte = await compteDe(t.phone)

  await poser('profiles', [
    {
      id: compte,
      role: 'TEACHER',
      phone: t.phone.replace(/\D/g, '').slice(-9),
      first_name: t.firstName,
      last_name: t.lastName,
      city: t.city,
      phone_verified: true,
    },
  ])
  await poser('teachers', [
    { id: t.id, user_id: compte, headline: t.headline, city: t.city },
  ])

  profs.push({ ...t, compte })
}

await poser(
  'institution_teachers',
  profs.map((p) => ({
    id: `itch_demo_${p.id}`,
    institution_id: ECOLE.id,
    teacher_id: p.id,
    added_by: compteEcole,
    status: 'ACTIVE',
  })),
)

await poser(
  'institution_class_subjects',
  AFFECTATIONS.map((a, i) => ({
    id: `ics_demo_${i}`,
    class_id: a.classeId,
    subject_id: a.subjectId,
    teacher_id: profs[i].id,
  })),
)
console.log(
  `Profs  : ${profs.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}`,
)

// --- 4. Les eleves, avec leur compte et leur classe ----------------------

const eleves = []
for (const e of ELEVES) {
  const compte = await compteDe(e.tel)
  const neuf = e.tel.replace(/\D/g, '').slice(-9)

  await poser('profiles', [
    {
      id: compte,
      // `STUDENT` et non `PARENT` : le code du role a suivi le renommage de
      // la table le 30/10, et la contrainte `profiles_role_check` ne connait
      // plus `PARENT`. Chaque eleve aurait ete refuse a l'insertion.
      role: 'STUDENT',
      phone: neuf,
      first_name: e.prenom,
      last_name: e.nom,
      city: ECOLE.ville,
      phone_verified: true,
    },
  ])

  const fiche = `std_demo_${neuf}`
  await poser('students', [
    {
      id: fiche,
      user_id: compte,
      level_id: CLASSES[e.classe].levelId,
      school_name: ECOLE.nom,
      city: ECOLE.ville,
    },
  ])

  eleves.push({ ...e, compte, fiche })
}

await poser(
  'institution_class_students',
  eleves.map((e) => ({
    id: `ics_std_${e.tel.replace(/\D/g, '').slice(-9)}`,
    class_id: CLASSES[e.classe].id,
    student_name: `${e.prenom} ${e.nom}`,
    student_phone: e.tel.replace(/\D/g, '').slice(-9),
    student_user_id: e.compte,
    added_by: compteEcole,
    status: 'ACTIVE',
  })),
)
console.log(`Eleves : ${eleves.length}, repartis sur les deux classes`)

// --- 5. Une seance passee, ses places, donc sa discussion ----------------

const COURS_ID = 'lc_demo_ecole'
const SEANCE_ID = 'ls_demo_ecole'
const hier = new Date(Date.now() - 86_400_000)

await poser('live_courses', [
  {
    id: COURS_ID,
    teacher_id: profs[0].id,
    subject_id: 'sub_math',
    level_id: CLASSES[0].levelId,
    title: 'Le theoreme de Thales',
    description:
      'Trois exercices corriges, puis les questions de la classe.',
    price: 25000,
    seats: 15,
    status: 'PUBLISHED',
  },
])

await poser('live_sessions', [
  {
    id: SEANCE_ID,
    live_course_id: COURS_ID,
    // `slot_id` est OBLIGATOIRE : il dit de quel creneau la seance est
    // l'occurrence, et c'est lui qui permet de dire « le cours du mardi
    // 18 h » sans recalculer. `WD_18` vient de `slots.json`, la source que
    // le serveur et les deux clients lisent.
    slot_id: 'WD_18',
    starts_at: hier.toISOString(),
    duration_minutes: 90,
    status: 'DONE',
    opened_at: hier.toISOString(),
    seats_taken: 4,
  },
])

// Les quatre eleves de la 10e A : c'est leur classe, et c'est ce qui leur
// ouvre le groupe de discussion.
const inscrits = eleves.filter((e) => e.classe === 0)
await poser(
  'session_enrolments',
  inscrits.map((e) => ({
    id: `enr_demo_${e.fiche}`,
    session_id: SEANCE_ID,
    student_id: e.fiche,
    status: 'CONFIRMED',
  })),
)

const GROUPE_ID = 'grp_demo_ecole'
await poser('chat_groups', [
  {
    id: GROUPE_ID,
    kind: 'COURSE',
    source_id: COURS_ID,
    name: 'Le theoreme de Thales — 10e A',
  },
])

/*
 * Les messages, espaces d'un quart d'heure et poses hier.
 *
 * Tous au meme instant, la liste s'afficherait dans un ordre quelconque et
 * la conversation n'aurait plus de sens — c'est le genre de detail qui fait
 * dire « ce sont des donnees de test » pendant une demonstration.
 */
await poser(
  'chat_messages',
  DISCUSSION.map((m, i) => ({
    id: `msg_demo_${i}`,
    group_id: GROUPE_ID,
    author_id: m.qui === 'prof' ? profs[0].compte : inscrits[m.qui].compte,
    body: m.quoi,
    created_at: new Date(hier.getTime() + i * 900_000).toISOString(),
  })),
)
console.log(`Seance : 1 passee, ${inscrits.length} places, ${DISCUSSION.length} messages`)

// --- 6. Les documents partages -------------------------------------------

/*
 * Poses sur la seance par `session_resources` (A4), et non dans un chapitre
 * de cours : ce sont les pieces d'une seance, pas un cours a vendre.
 */
await poser(
  'course_items',
  DOCUMENTS.map((d, i) => ({
    id: d.id,
    owner_teacher_id: profs[0].id,
    kind: 'DOCUMENT',
    title: d.titre,
    description: 'Partage pendant la seance du theoreme de Thales.',
    subject_id: 'sub_math',
    level_id: CLASSES[0].levelId,
    remote_url: d.url,
    position: i,
  })),
)

await poser(
  'session_resources',
  DOCUMENTS.map((d, i) => ({
    session_id: SEANCE_ID,
    item_id: d.id,
    position: i,
  })),
  'session_id,item_id',
)
console.log(`Fichiers: ${DOCUMENTS.length} documents partages`)

// =========================================================================

console.log('')
if (echecs > 0) {
  console.error(`${echecs} erreur(s). La demonstration est incomplete.`)
  process.exit(1)
}

console.log('Demonstration en place. Connexion :')
console.log(`  ecole        : ${ECOLE.telephone.slice(-9)}`)
console.log(`  un eleve     : ${ELEVES[0].tel.slice(-9)}`)
console.log(`  un professeur: ${profs[0].phone.slice(-9)}`)
console.log(`  mot de passe : ${MOT_DE_PASSE}`)
