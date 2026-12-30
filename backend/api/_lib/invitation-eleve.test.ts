import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Un élève saisi par son école peut enfin rejoindre sa classe.
 *
 * `ajouter_eleves` laissait une ligne `INVITED` qui « se rattachera le jour où
 * l'élève s'inscrit », et rien ne la rattachait : aucun écran n'appelait la
 * politique de 0073. L'élève restait « Invité » pour toujours, absent du
 * groupe de sa classe et du tableau de bord de l'école.
 */
const lire = (chemin: string) =>
  readFileSync(new URL(chemin, import.meta.url), 'utf-8')
    .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
    .replace(/(?<!:)\/\/[^\n]*/g, '')

const routes = lire('../[[...route]].ts')

function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

describe('les invitations d’un élève', () => {
  const numero = routes.slice(
    routes.indexOf('async function numeroDeLEleve('),
    routes.indexOf("app.get('/eleve/invitations'"),
  )
  const lecture = route("app.get('/eleve/invitations'")
  const reponse = route("app.post('/eleve/invitations/:id'")

  it('LE NUMÉRO VIENT DU PROFIL, JAMAIS DU CLIENT', () => {
    // Le demander au client laisserait réclamer la place d'un autre.
    assert.match(numero, /\.from\('profiles'\)[\s\S]*?\.eq\('id', userId\)/)
    for (const corps of [lecture, reponse]) {
      assert.match(corps, /numeroDeLEleve\(userId\)/)
      assert.doesNotMatch(corps, /req\.query\(|corps\.data\.(phone|numero)/)
    }
  })

  it('pour un élève, et un compte qui n’est pas suspendu', () => {
    assert.match(numero, /data\.role !== 'STUDENT' \|\| data\.suspended/)
    assert.match(reponse, /if \(!numero\)[\s\S]*?403/)
  })

  it('LES TROIS CONDITIONS SONT DANS L’ÉCRITURE ELLE-MÊME', () => {
    /*
     * Une invitation qui n'est pas la sienne, ou déjà prise par un autre
     * compte, ne correspond à aucune ligne. Lire puis écrire laisserait
     * passer deux appels simultanés.
     */
    const ecriture = reponse.slice(reponse.indexOf('.update('))
    assert.match(ecriture, /\.eq\('student_phone', numero\)/)
    assert.match(ecriture, /\.eq\('status', 'INVITED'\)/)
    assert.match(ecriture, /\.is\('student_user_id', null\)/)
    assert.match(ecriture, /data\.length === 0[\s\S]*?404/)
  })

  it('accepter rattache son compte, refuser ne rattache rien', () => {
    assert.match(
      reponse,
      /accepte\s*\?\s*\{ status: 'ACTIVE', student_user_id: userId \}\s*:\s*\{ status: 'ENDED' \}/,
    )
  })

  it('l’élève ne lit ni le numéro ni le nom des autres', () => {
    assert.doesNotMatch(lecture, /student_name/)
    assert.match(lecture, /\.eq\('student_phone', numero\)/)
  })
})

describe('à l’écran', () => {
  const carte = lire('../../../frontend/web/src/components/Invitations.tsx')

  it('ce que l’école verra est dit AVANT d’accepter', () => {
    const phrase = carte.indexOf('votre école voit votre présence')
    assert.ok(phrase > 0)
    // Le bouton nomme la classe depuis le 30/12 : « Rejoindre la 10e année A ».
    assert.ok(phrase < carte.indexOf('Rejoindre la '))
  })

  it('elle est sur l’accueil de l’élève et du professeur', () => {
    const eleve = lire('../../../frontend/web/src/screens/Famille.tsx')
    const prof = lire('../../../frontend/web/src/screens/Dashboard.tsx')
    // Un seul accueil élève depuis le 20/12, avec ou sans séance.
    assert.equal(
      (eleve.match(/<InvitationsEcole role="STUDENT"[^>]*\/>/g) ?? []).length,
      1,
    )
    assert.match(prof, /<InvitationsEcole role="TEACHER" \/>/)
  })
})
