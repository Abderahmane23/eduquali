import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { sanitize } from './audit.ts'
import { gabaritConfirmerSecours, gabaritSecoursChange } from './courriel.ts'
import {
  adresseLisible,
  adresseMasquee,
  motDePasseRequis,
  rappelDu,
} from './secours.ts'

/**
 * L'adresse de secours : celle qui rend son compte à quelqu'un.
 *
 * « Mot de passe oublié » marchait et ne servait à personne : aucun des 85
 * comptes n'avait d'adresse. Cette adresse change le mot de passe ; ces
 * épreuves tiennent donc surtout ce qu'elle ne doit PAS permettre.
 */
const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const routes = brut
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(?<!:)\/\/[^\n]*/g, '')
const migration = readFileSync(
  new URL('../../supabase/migrations/0081_ladresse_de_secours.sql', import.meta.url),
  'utf-8',
).replace(/--[^\n]*/g, '')

function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

describe('l’adresse saisie', () => {
  it('se range en minuscules et sans espaces', () => {
    assert.equal(adresseLisible('  Mariama@Gmail.com '), 'mariama@gmail.com')
  })

  it('REFUSE CE QUI N’EST PAS UNE ADRESSE, ET L’IDENTITÉ SYNTHÉTIQUE', () => {
    for (const x of ['', 'mariama', 'a@b', 'a b@gmail.com', '<a@b.com>', 'a@b.com,c@d.com']) {
      assert.equal(adresseLisible(x), null, x)
    }
    // Ce domaine n'existe pas : rien n'y arrive jamais.
    assert.equal(adresseLisible('620121212@telephone.eduquali.gn'), null)
  })

  it('se montre masquée, jamais entière', () => {
    assert.equal(adresseMasquee('mariama@gmail.com'), 'm•••a@gmail.com')
    assert.equal(adresseMasquee('ab@x.gn'), 'a•••@x.gn')
    assert.match(route("app.get('/account/secours'"), /adresseMasquee\(etat\.adresse\)/)
  })
})

describe('quand le mot de passe actuel est demandé', () => {
  const creeLe = new Date('2026-12-15T10:00:00Z')
  const a = (iso: string) => new Date(iso)

  it('pas dans l’heure qui suit l’inscription', () => {
    assert.equal(
      motDePasseRequis({ aUneAdresse: false, creeLe, maintenant: a('2026-12-15T10:20:00Z') }),
      false,
    )
  })

  it('TOUJOURS APRÈS, ET TOUJOURS POUR REMPLACER', () => {
    /*
     * Sans lui, une minute sur un téléphone prêté suffirait : poser sa propre
     * adresse, demander un nouveau mot de passe, garder le compte.
     */
    assert.equal(
      motDePasseRequis({ aUneAdresse: false, creeLe, maintenant: a('2026-12-15T11:00:00Z') }),
      true,
    )
    assert.equal(
      motDePasseRequis({ aUneAdresse: true, creeLe, maintenant: a('2026-12-15T10:05:00Z') }),
      true,
    )
    // Une date de création dans le futur ne l'épargne pas.
    assert.equal(
      motDePasseRequis({ aUneAdresse: false, creeLe, maintenant: a('2026-12-15T09:00:00Z') }),
      true,
    )
  })

  it('la route le vérifie AVANT d’écrire ou d’envoyer quoi que ce soit', () => {
    const corps = route("app.post('/account/secours'")
    const preuve = corps.indexOf('motDePasseActuel(')
    assert.ok(preuve > 0)
    assert.ok(preuve < corps.indexOf(".from('courriels_a_confirmer')"))
    assert.ok(preuve < corps.indexOf('envoyerCourriel('))
    // Le même compteur que « changer » : deux compteurs doubleraient les essais.
    assert.match(corps, /p_empreinte: `changer:\$\{userId\}`/)
  })
})

describe('la carte sur l’accueil', () => {
  const maintenant = new Date('2026-12-15T12:00:00Z')
  const base = { confirmee: false, role: 'STUDENT', vuLe: null, possible: true, maintenant }

  it('se montre tant qu’il n’y a pas d’adresse, et se remet à trente jours', () => {
    assert.equal(rappelDu(base), true)
    assert.equal(rappelDu({ ...base, vuLe: '2026-12-01' }), false)
    assert.equal(rappelDu({ ...base, vuLe: '2026-11-15' }), true)
    assert.equal(rappelDu({ ...base, confirmee: true }), false)
  })

  it('UNE ÉCOLE NE LA REMET PAS À PLUS TARD', () => {
    assert.equal(rappelDu({ ...base, role: 'INSTITUTION', vuLe: '2026-12-15' }), true)
  })

  it('jamais quand le serveur ne peut rien envoyer', () => {
    assert.equal(rappelDu({ ...base, possible: false }), false)
    assert.equal(rappelDu({ ...base, role: 'INSTITUTION', possible: false }), false)
  })
})

describe('la preuve', () => {
  const confirmer = route("app.post('/account/secours/confirmer'")

  it('L’ADRESSE N’ENTRE DANS LE PROFIL QU’APRÈS LE BON CODE', () => {
    const ecriture = confirmer.indexOf(".update({ email: adresse, courriel_confirme_le")
    assert.ok(ecriture > confirmer.indexOf('memeEmpreinte('))
    // Et nulle part ailleurs dans le serveur.
    const ailleurs = routes.split('courriel_confirme_le: ').length - 1
    assert.equal(ailleurs, 1)
  })

  it('quinze minutes, cinq essais, un usage, la dernière demande seule', () => {
    assert.match(confirmer, /order\('created_at', \{ ascending: false \}\)\s*\.limit\(1\)/)
    assert.match(confirmer, /demande\.utilise_le\) return refus\(\)/)
    assert.match(confirmer, /expire_le as string\)\.getTime\(\) < Date\.now\(\)/)
    assert.match(confirmer, /essais as number\) >= 5/)
    assert.match(confirmer, /essais: \(demande\.essais as number\) \+ 1/)
  })

  it('un code de mot de passe parti chez l’ancienne adresse ne sert plus', () => {
    assert.match(confirmer, /\.from\('reinitialisations'\)\s*\.update\(\{ expire_le: maintenant \}\)/)
  })

  it('« MOT DE PASSE OUBLIÉ » N’ÉCRIT QU’À UNE ADRESSE PROUVÉE', () => {
    const oubli = route("app.post('/auth/mot-de-passe/oublie'")
    assert.match(oubli, /profil\?\.courriel_confirme_le\s*\?/)
  })
})

describe('ce que la base refuse à un client', () => {
  it('POSER SON ADRESSE SANS LA PROUVER', () => {
    assert.match(migration, /new\.email is distinct from old\.email/)
    assert.match(migration, /new\.courriel_confirme_le is distinct from old\.courriel_confirme_le/)
    assert.match(migration, /new\.email := null;\s*new\.courriel_confirme_le := null;/)
  })

  it('la garde garde tout ce que 0078 gardait', () => {
    for (const colonne of ['role', 'suspended', 'phone_verified', 'plan', 'plan_renews_at', 'created_at']) {
      assert.match(migration, new RegExp(`new\\.${colonne} is distinct from old\\.${colonne}`), colonne)
    }
  })

  it('la table des demandes est fermée aux clients', () => {
    assert.match(migration, /alter table courriels_a_confirmer enable row level security/)
    assert.doesNotMatch(migration, /create policy[^;]*courriels_a_confirmer/)
    assert.match(migration, /revoke all on courriels_a_confirmer from authenticated/)
  })
})

describe('le mot de passe provisoire, remis au téléphone', () => {
  const corps = route("app.post('/supervision/comptes/:id/mot-de-passe'")

  it('réservé à l’exploitation, avec un motif, jamais sur un de ses comptes', () => {
    assert.match(corps, /operateurOf\(c\.get\('userId'\)\)[\s\S]*?403/)
    assert.match(routes, /motif: z\.string\(\)\.trim\(\)\.min\(10\)\.max\(500\)/)
    const admin = corps.indexOf("compte.role === 'ADMIN'")
    assert.ok(admin > 0 && admin < corps.indexOf('updateUserById('))
  })
})

describe('le journal ne garde aucun secret', () => {
  it('LES CHAMPS D’UN MOT DE PASSE SONT MASQUÉS, QUEL QUE SOIT LEUR NOM', () => {
    /*
     * « Changer mon mot de passe » envoyait `actuel` et `nouveau`, absents de
     * la liste : le journal les aurait gardés en clair. On lit donc tous les
     * schémas du serveur, au lieu de se souvenir.
     */
    const noms = new Set<string>()
    for (const m of brut.matchAll(/^\s+(\w+): z\.string\(\)\.min\(\d+\)\.max\(128\)/gm)) {
      noms.add(m[1])
    }
    assert.ok(noms.has('actuel') && noms.has('nouveau') && noms.has('motDePasse'))
    for (const nom of [...noms, 'code', 'adresse']) {
      const sorti = sanitize({ [nom]: 'secret' }) as Record<string, unknown>
      assert.equal(sorti[nom], '[redacted]', nom)
    }
  })
})

describe('un professeur créé par son école', () => {
  it('SE CONNECTE AVEC SON NUMÉRO, MÊME SI L’ÉCOLE A DONNÉ UN COURRIEL', () => {
    // Créé sous son vrai courriel, il était introuvable : la connexion ne
    // cherche que le numéro.
    const corps = route("app.post('/institution/teachers',")
    assert.match(corps, /const adresse = `\$\{numero\}@telephone\.eduquali\.gn`/)
    assert.doesNotMatch(corps, /email \?\? `/)
  })
})

describe('les deux messages', () => {
  it('vouvoient, et disent quoi faire si l’on n’a rien demandé', () => {
    const code = gabaritConfirmerSecours({ prenom: 'Mariama', code: '042317', minutes: 15 })
    const change = gabaritSecoursChange({ prenom: 'Mariama' })
    const provisoire = gabaritSecoursChange({ prenom: 'Mariama', provisoire: true })
    assert.match(code.texte, /042317/)
    assert.match(code.texte, /Vous n’avez rien demandé/)
    for (const m of [change, provisoire]) {
      assert.match(m.texte, /Ce n’est pas vous/)
      // Un message d'alerte sans lien : sinon on apprend à cliquer les faux.
      assert.doesNotMatch(m.html, /<a |https?:/)
    }
    for (const m of [code, change, provisoire]) {
      assert.doesNotMatch(m.texte, /\b(tu|ton|ta|tes|toi)\b/i)
    }
  })

  it('un prénom ne peut pas injecter de HTML', () => {
    const m = gabaritConfirmerSecours({ prenom: '<b>x</b>', code: '1', minutes: 15 })
    assert.doesNotMatch(m.html, /<b>x/)
  })
})
