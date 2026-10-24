/**
 * Les fonctions `security definer` repondent-elles a la cle PUBLIQUE ?
 *
 *   node --env-file=.env scripts/check-fonctions-fermees.mjs
 *
 * --- Ce que ce script prouve, et que l'epreuve ne peut pas --------------
 *
 * `api/_lib/fonctions-fermees.test.ts` lit les migrations : elle prouve que le
 * `revoke` est **ecrit**. Elle ne prouve pas qu'il a ete **applique** — et
 * c'est tout l'ecart entre un depot et une base en service.
 *
 * Ici on appelle, avec la cle publique du bundle. Deux reponses possibles :
 *
 *   * « permission denied for function … »  -> fermee. L'appel n'a pas tourne.
 *   * autre chose                            -> OUVERTE. L'appel a tourne.
 *
 * --- Pourquoi on peut sonder meme celles qui ecrivent ------------------
 *
 * La migration 0037 refusait de sonder `crediter_points` : « une sonde qui
 * credite des points ou detruit une preuve n'est pas une sonde ». La regle est
 * juste, et elle laisse une sortie — choisir des arguments pour lesquels la
 * fonction ne fait **rien**, meme si elle tourne.
 *
 * Chacune ci-dessous a ete lue avant d'etre sondee :
 *
 *   claim_session_seat     `update … where id = ?` sur un identifiant inconnu
 *   release_session_seat   idem
 *   enregistrer_affichage  `if moi is null then return false` — anon n'a pas
 *                          d'`auth.uid()`
 *   refuser_lot            `if motif est vide then return MOTIF_MANQUANT`
 *   compter_partage        `update … where id = ?` sur un identifiant inconnu
 *   ai_cout_du_mois        lit
 *   revenus_enseignant     lit
 *
 * Les quatre declencheurs ne sont pas sondes : Postgres refuse un appel direct
 * de lui-meme, et son refus ressemble a une fermeture. On ne distinguerait
 * rien.
 */

import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const anon = process.env.SUPABASE_ANON_KEY

if (!url || !anon) {
  console.error('SUPABASE_URL et SUPABASE_ANON_KEY attendus dans backend/.env')
  process.exit(1)
}

const publique = createClient(url, anon, { auth: { persistSession: false } })

/** Nom, arguments inoffensifs, et la migration qui l'a fermee. */
const SONDES = [
  ['usage_compte', { qui: '00000000-0000-0000-0000-000000000000', quoi: 'direct', depuis: new Date(0).toISOString() }, '0037'],
  ['ai_messages_du_jour', { qui: '00000000-0000-0000-0000-000000000000' }, '0037'],
  ['compter_partage', { cours: '__inexistant__' }, '0044'],
  ['ai_cout_du_mois', {}, '0044'],
  ['revenus_enseignant', { prof: '__inexistant__' }, '0044'],
  ['refuser_lot', { demande: '__inexistant__', motif: '' }, '0044'],
  ['claim_session_seat', { session: '__inexistant__' }, '0044'],
  ['release_session_seat', { session: '__inexistant__' }, '0044'],
  ['enregistrer_affichage', { promo: '__inexistant__' }, '0044'],
]

let ouvertes = 0

for (const [nom, args, migration] of SONDES) {
  const { data, error } = await publique.rpc(nom, args)

  if (error && /permission denied/i.test(error.message)) {
    console.log(`  ok       ${nom.padEnd(24)} fermee   (${migration})`)
    continue
  }

  if (error) {
    /*
     * Une autre erreur ne dit pas que la fonction est fermee : elle dit que
     * l'appel a tourne et a echoue. Un argument mal nomme, par exemple — et
     * on ne saurait alors rien de la permission.
     */
    console.log(
      `  DOUTE    ${nom.padEnd(24)} a repondu autre chose : ${error.message.slice(0, 70)}`,
    )
    ouvertes += 1
    continue
  }

  ouvertes += 1
  console.log(
    `  OUVERTE  ${nom.padEnd(24)} repond ${JSON.stringify(data)} a la cle publique`,
  )
}

console.log(
  ouvertes === 0
    ? '\nLes neuf fonctions sondees sont fermees a la cle publique.'
    : `\n${ouvertes} fonction(s) a revoir.`,
)
process.exit(ouvertes === 0 ? 0 : 1)
