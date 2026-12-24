#!/usr/bin/env node
/**
 * Ouvrir un compte de l'équipe (23/12).
 *
 *   npm run equipe -- 620121212
 *
 * --- Pourquoi un script, et pas un bouton ------------------------------------
 *
 * Le panneau (admin.eduquali.com) crée des élèves, des professeurs et des
 * établissements, jamais un compte de l'équipe : un membre ne doit pas pouvoir
 * s'en fabriquer un second, ni en donner un à quelqu'un. Un compte de l'équipe
 * naît donc ici, avec la clé de service, sur le poste de qui la détient.
 *
 * --- Le mot de passe ---------------------------------------------------------
 *
 * Il se tape au clavier, sans s'afficher, et deux fois. Il n'est ni écrit à
 * l'écran, ni dans un fichier, ni dans un journal : personne d'autre que vous
 * ne le connaît, ce script compris une fois terminé.
 *
 * C'est aussi pourquoi il refuse de tourner ailleurs que dans un terminal :
 * lancé par un outil, il ne pourrait recevoir le mot de passe que par un
 * argument ou une variable, donc par un endroit qui le garde.
 *
 * --- Un numéro qui a déjà un compte -------------------------------------------
 *
 * Il peut passer dans l'équipe, après confirmation : son mot de passe ne
 * change pas, et il n'ouvre plus son ancien espace (élève, professeur ou
 * établissement), seulement le panneau.
 *
 * Lit SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans backend/.env, et ne les
 * affiche jamais.
 */

import { createInterface } from 'node:readline'

import { createClient } from '@supabase/supabase-js'

import { adresseDuCompte, numeroNational } from '../api/_lib/numero.ts'

const MOT_DE_PASSE_MIN = 12
const PANNEAU = 'https://admin.eduquali.com'
const PANNEAU_DE_SECOURS = 'https://admin.eduquali.pages.dev'

const ROLES = {
  STUDENT: 'élève',
  TEACHER: 'professeur',
  INSTITUTION: 'établissement',
  ADMIN: 'équipe',
}

function finir(message, code = 1) {
  console.error(message)
  process.exit(code)
}

const saisi = process.argv.slice(2).find((argument) => !argument.startsWith('--'))
if (!saisi || process.argv.includes('--aide')) {
  finir('Usage : npm run equipe -- 620121212   (le numéro du compte de l’équipe)', saisi ? 0 : 1)
}

const numero = numeroNational(saisi)
if (!/^[0-9]{9}$/.test(numero)) {
  finir(`« ${saisi} » n’est pas un numéro à neuf chiffres.`)
}

// Avant toute lecture de la base : sans terminal, rien ne se fait.
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  finir(
    'Lancez ce script vous-même, dans un terminal : le mot de passe se tape au clavier, '
      + 'et ne passe par aucun fichier ni aucun outil.',
  )
}

const url = process.env.SUPABASE_URL
const cle = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !cle) {
  finir('Il manque SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY dans backend/.env.')
}

const service = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } })

/** Une question dont la réponse s'affiche. */
function demander(question) {
  const lecteur = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    lecteur.question(question, (reponse) => {
      lecteur.close()
      resolve(reponse.trim())
    })
  })
}

/** Une question dont la réponse ne s'affiche pas : ni lettres, ni étoiles. */
function demanderEnSecret(question) {
  return new Promise((resolve) => {
    const entree = process.stdin
    process.stdout.write(question)
    entree.setRawMode(true)
    entree.resume()
    entree.setEncoding('utf8')
    let texte = ''
    const fermer = () => {
      entree.setRawMode(false)
      entree.pause()
      entree.off('data', lire)
      process.stdout.write('\n')
    }
    const lire = (touches) => {
      for (const touche of touches) {
        if (touche === '\r' || touche === '\n') {
          fermer()
          resolve(texte)
          return
        }
        // Ctrl+C : on sort sans rien créer.
        if (touche === '\u0003') {
          fermer()
          process.exit(130)
        }
        if (touche === '\u007f' || touche === '\b') texte = texte.slice(0, -1)
        else texte += touche
      }
    }
    entree.on('data', lire)
  })
}

/**
 * Un mot de passe tapé deux fois, sans écho. `rien` : ce qu'on dit quand la
 * saisie ne convient pas (« Rien n'a été créé. », « Rien n'a été changé. »).
 */
async function choisirUnMotDePasse(rien) {
  const motDePasse = await demanderEnSecret(`Mot de passe (${MOT_DE_PASSE_MIN} caractères au moins, il ne s’affiche pas) : `)
  if (motDePasse.length < MOT_DE_PASSE_MIN) {
    finir(`Le mot de passe doit faire au moins ${MOT_DE_PASSE_MIN} caractères. ${rien}`)
  }
  const encore = await demanderEnSecret('Le même, une seconde fois : ')
  if (encore !== motDePasse) finir(`Les deux saisies diffèrent. ${rien}`)
  return motDePasse
}

const ouSeConnecter = () =>
  console.log(
    `\nConnectez-vous sur ${PANNEAU} avec le numéro ${numero}.\n`
      + `Si cette adresse ne répond pas encore : ${PANNEAU_DE_SECOURS}`,
  )

const { data: existant, error: erreurLecture } = await service
  .from('profiles')
  .select('id, role, first_name, last_name')
  .eq('phone', numero)
  .maybeSingle()
if (erreurLecture) finir(`La base n’a pas pu être lue : ${erreurLecture.message}`)

if (existant) {
  if (existant.role === 'ADMIN') {
    console.log(`Le ${numero} est déjà un compte de l’équipe.`)
    ouSeConnecter()
    process.exit(0)
  }
  const nom = [existant.first_name, existant.last_name].filter(Boolean).join(' ') || 'sans nom'
  console.log(`Le ${numero} a déjà un compte : ${nom}, ${ROLES[existant.role] ?? existant.role}.`)
  console.log('Le passer dans l’équipe lui donne un nouveau mot de passe. Il n’ouvrira plus que le panneau.')
  const reponse = await demander('Tapez « oui » pour le passer dans l’équipe : ')
  if (reponse.toLowerCase() !== 'oui') finir('Rien n’a été changé.', 0)

  /*
   * Un nouveau mot de passe, AVANT le changement de rôle (24/12). Un compte
   * d'élève ou de professeur promu gardait le sien, choisi sans l'exigence
   * des douze caractères : qui le connaissait ouvrait le panneau.
   */
  const motDePasse = await choisirUnMotDePasse('Rien n’a été changé.')
  const { error: erreurMotDePasse } = await service.auth.admin.updateUserById(existant.id, { password: motDePasse })
  if (erreurMotDePasse) {
    finir(`Le mot de passe n’a pas pu être changé, et rien d’autre n’a été fait : ${erreurMotDePasse.message}`)
  }

  const { error } = await service
    .from('profiles')
    .update({ role: 'ADMIN', updated_at: new Date().toISOString() })
    .eq('id', existant.id)
  if (error) finir(`Le mot de passe est changé, mais le compte n’a pas pu être passé dans l’équipe : ${error.message}`)
  console.log(`\nFait : ${nom} est dans l’équipe, avec son nouveau mot de passe.`)
  // Ce script ne peut pas fermer les sessions d'un autre : on le dit.
  console.log('Une session déjà ouverte sur un autre appareil le reste jusqu’à son expiration : demandez-lui de se déconnecter partout.')
  ouSeConnecter()
  process.exit(0)
}

console.log(`Aucun compte au ${numero} : il va être créé, dans l’équipe.`)
const prenom = await demander('Prénom : ')
const nom = await demander('Nom : ')
if (!prenom || !nom) finir('Il faut un prénom et un nom. Rien n’a été créé.')

const motDePasse = await choisirUnMotDePasse('Rien n’a été créé.')

const { data: compte, error: erreurCompte } = await service.auth.admin.createUser({
  // L'identité du numéro : la connexion ne connaît que lui.
  email: adresseDuCompte(numero),
  password: motDePasse,
  email_confirm: true,
  user_metadata: { first_name: prenom, last_name: nom },
})
if (erreurCompte || !compte?.user) {
  finir(`Le compte n’a pas pu être créé : ${erreurCompte?.message ?? 'réponse vide'}`)
}

const { error: erreurProfil } = await service.from('profiles').insert({
  id: compte.user.id,
  role: 'ADMIN',
  phone: numero,
  first_name: prenom,
  last_name: nom,
})
if (erreurProfil) {
  // Sans profil, le numéro resterait pris par un compte qui n'ouvre rien.
  await service.auth.admin.deleteUser(compte.user.id)
  finir(`Le profil n’a pas pu être créé, le compte a été retiré : ${erreurProfil.message}`)
}

console.log(`\nFait : ${prenom} ${nom} est dans l’équipe.`)
ouSeConnecter()
