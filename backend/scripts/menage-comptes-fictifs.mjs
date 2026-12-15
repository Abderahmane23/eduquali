/**
 * Retire les comptes fictifs de la base, et n'en garde que de quoi montrer.
 *
 *   npm run menage              # repetition : tout est fait, puis annule
 *   npm run menage -- --poser   # copie de securite, puis suppression
 *
 * --- La demande (16/12) ----------------------------------------------------
 *
 * « Supprime carrement la majeure partie des comptes fictifs, ne laissant que
 * 12 professeurs, chacun avec une matiere differente, et 1 etablissement. »
 *
 * L'annuaire public montrait 53 professeurs inventes ou d'essai, dont 26
 * « verifies », et six etablissements, dont de VRAIES universites presentees
 * comme clientes.
 *
 * --- Ce que ce script ne touche pas ----------------------------------------
 *
 * Les eleves, l'exploitation, et les etablissements PRIVES crees par une
 * inscription : personne d'autre que leur compte ne les voit, et l'un d'eux
 * sert. Les supprimer demande une autre decision.
 *
 * --- Comment revenir en arriere --------------------------------------------
 *
 * `--poser` copie d'abord TOUTES les tables publiques, et les comptes, dans un
 * schema a part (`menage_20261216`), que l'API n'expose pas et que seuls les
 * administrateurs de la base lisent. La copie ne quitte jamais la base : elle
 * porte les empreintes des mots de passe. A effacer quand on est sur :
 *
 *   drop schema menage_20261216 cascade;
 *
 * Le script n'affiche que des comptes, jamais un numero ni un secret.
 */

const jeton = process.env.SUPABASE_ACCESS_TOKEN
const projet = process.env.SUPABASE_PROJECT_REF
if (!jeton || !projet) {
  console.error('Il manque SUPABASE_ACCESS_TOKEN ou SUPABASE_PROJECT_REF dans backend/.env.')
  process.exit(1)
}

const poser = process.argv.includes('--poser')
const COPIE = 'menage_20261216'

/** Les douze, et leur seule matiere. Noms et matieres avec leurs accents. */
const GARDES = [
  ['tch_mamadou', 'Mathématiques', 'Mamadou', 'Diallo'],
  ['tch_ibrahima', 'Physique', 'Ibrahima', 'Bah'],
  ['tch_fatoumata', 'Chimie', 'Fatoumata', 'Camara'],
  ['tch_aissatou', 'Informatique', 'Aïssatou', 'Barry'],
  ['tch_mariama', 'Français', 'Mariama', 'Condé'],
  ['tch_kadiatou', 'Anglais', 'Kadiatou', 'Sow'],
  ['tch_saran_soumah', 'Biologie', 'Saran', 'Soumah'],
  ['tch_facinet_sidibe', 'Géographie', 'Facinet', 'Sidibé'],
  ['tch_binta_doumbouya', 'Histoire', 'Binta', 'Doumbouya'],
  ['tch_fatoumata_bangoura', 'Philosophie', 'Fatoumata', 'Bangoura'],
  ['tch_mariama_traore', 'Comptabilité', 'Mariama', 'Traoré'],
  ['tch_lansana_yansane', 'Économie', 'Lansana', 'Yansané'],
]

/** Les six fiches publiques semees le 03/10. Une seule reste. */
const ETABLISSEMENT_GARDE = 'inst_excellence'
const ETABLISSEMENTS_RETIRES = ['inst_unc', 'inst_gamal', 'inst_kindia', 'inst_ismm', 'inst_cfp']

/** Pas d'`unaccent` sur la base : on compare sans accents, a la main. */
const sansAccent = (colonne) =>
  `lower(translate(${colonne}, 'éèêëàâäîïôöùûüçÉÈÊËÀÂÎÏÔÙÛÇ', 'eeeeaaaiioouuucEEEEAAIIOUUC'))`
const t = (texte) => `'${texte.replaceAll("'", "''")}'`
const ids = GARDES.map((g) => t(g[0])).join(', ')
const retires = ETABLISSEMENTS_RETIRES.map(t).join(', ')

async function interroger(query, lecture = false) {
  const reponse = await fetch(
    `https://api.supabase.com/v1/projects/${projet}/database/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query, read_only: lecture }),
    },
  )
  const corps = await reponse.json().catch(() => null)
  if (!reponse.ok || !Array.isArray(corps)) {
    throw new Error(String(corps?.message ?? `HTTP ${reponse.status}`))
  }
  return corps
}

const etat = async () =>
  (
    await interroger(
      `select (select count(*) from teachers)::int professeurs,
              (select count(*) from institutions)::int etablissements,
              (select count(*) from institutions where visibility = 'PUBLIC')::int publics,
              (select count(*) from students)::int eleves,
              (select count(*) from auth.users)::int comptes`,
      true,
    )
  )[0]

/**
 * Le geste entier, dans un bloc : il passe en entier, ou pas du tout.
 *
 * Les controles sont DANS le bloc. Un nombre inattendu leve, et la base
 * revient a ce qu'elle etait : on ne decouvre pas apres coup qu'un identifiant
 * avait change.
 */
const bloc = (fin) => `do $menage$
declare
  gardes int; partis int; ecoles int; matieres int; n int;
begin
  select count(*) into gardes from teachers where id in (${ids});
  if gardes <> ${GARDES.length} then raise exception 'ARRET : % professeurs a garder sur ${GARDES.length}', gardes; end if;
  perform 1 from institutions where id = '${ETABLISSEMENT_GARDE}';
  if not found then raise exception 'ARRET : etablissement a garder introuvable'; end if;

  -- De l'argent recu ne s'efface pas avec un compte.
  select count(*) into n from course_purchases c join video_courses v on v.id = c.course_id
    where v.teacher_id not in (${ids}) and c.status::text = 'PAID';
  if n > 0 then raise exception 'ARRET : % achats payes chez un professeur a retirer', n; end if;
  select count(*) into n from payout_requests where teacher_id not in (${ids});
  if n > 0 then raise exception 'ARRET : % retraits chez un professeur a retirer', n; end if;

  -- Le compte entraine la fiche, et tout ce qui en depend (ON DELETE CASCADE).
  delete from auth.users u using teachers t
    where t.user_id = u.id and t.id not in (${ids});
  get diagnostics partis = row_count;
  delete from institutions where id in (${retires});
  get diagnostics ecoles = row_count;

${GARDES.map(
  ([id, matiere, prenom, nom]) => `  delete from teacher_subjects x using subjects s
    where x.teacher_id = ${t(id)} and s.id = x.subject_id and ${sansAccent('s.name')} <> ${sansAccent(t(matiere))};
  update profiles p set first_name = ${t(prenom)}, last_name = ${t(nom)}
    from teachers t where t.user_id = p.id and t.id = ${t(id)};`,
).join('\n')}
  update institutions set name = 'Lycée Excellence' where id = '${ETABLISSEMENT_GARDE}';

  select count(*) into n from teachers;
  if n <> ${GARDES.length} then raise exception 'ARRET : il resterait % professeurs', n; end if;
  select count(distinct subject_id) into matieres from teacher_subjects;
  if matieres <> ${GARDES.length} or (select count(*) from teacher_subjects) <> ${GARDES.length} then
    raise exception 'ARRET : % matieres differentes pour % lignes', matieres, (select count(*) from teacher_subjects);
  end if;
  select count(*) into n from institutions where visibility = 'PUBLIC';
  if n <> 1 then raise exception 'ARRET : il resterait % etablissements publics', n; end if;
  ${fin}
end
$menage$;`

console.log('Avant :', JSON.stringify(await etat()))

// --- La repetition : tout est fait, puis une exception annule tout --------
try {
  await interroger(
    bloc(`raise exception 'REPETITION : % comptes de professeurs et % etablissements partiraient', partis, ecoles;`),
  )
  console.error('La repetition aurait du s’annuler : arret.')
  process.exit(1)
} catch (cause) {
  const message = cause instanceof Error ? cause.message : String(cause)
  const ligne = message.match(/(REPETITION|ARRET) : [^\n]*/)?.[0] ?? message.slice(0, 400)
  console.log(ligne)
  if (!ligne.startsWith('REPETITION')) process.exit(1)
}
console.log('Apres la repetition, rien n’a change :', JSON.stringify(await etat()))
if (!poser) {
  console.log('\nPour de vrai : npm run menage -- --poser')
  process.exit(0)
}

// --- La copie -------------------------------------------------------------
await interroger(`do $copie$
declare r record;
begin
  create schema ${COPIE};
  revoke all on schema ${COPIE} from public, anon, authenticated;
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create table ${COPIE}.%I as table public.%I', r.tablename, r.tablename);
  end loop;
  create table ${COPIE}.auth_users as table auth.users;
  create table ${COPIE}.auth_identities as table auth.identities;
end
$copie$;`)
const [copie] = await interroger(
  `select (select count(*) from ${COPIE}.teachers)::int professeurs,
          (select count(*) from ${COPIE}.institutions)::int etablissements,
          (select count(*) from ${COPIE}.auth_users)::int comptes,
          (select count(*) from pg_tables where schemaname = '${COPIE}')::int tables,
          has_schema_privilege('anon', '${COPIE}', 'usage') anon,
          has_schema_privilege('authenticated', '${COPIE}', 'usage') connectes`,
  true,
)
console.log('Copie :', JSON.stringify(copie))
const avant = await etat()
if (copie.professeurs !== avant.professeurs || copie.comptes !== avant.comptes || copie.anon || copie.connectes) {
  console.error('La copie ne correspond pas, ou elle est lisible : rien n’est supprime.')
  process.exit(1)
}

// --- La suppression --------------------------------------------------------
await interroger(bloc(''))
console.log('Apres :', JSON.stringify(await etat()))
