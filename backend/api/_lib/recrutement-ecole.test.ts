import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le recrutement d'une école : ses offres, et leurs candidats.
 *
 * Aucune école ne pouvait publier une offre : la table existait, la
 * synchronisation refusait l'entité « parce qu'elle se publie depuis l'espace
 * de l'établissement », et cet espace n'avait aucune route. Côté site, une
 * école lisait les annonces de ses concurrentes avec une invitation à
 * postuler. Ces épreuves tiennent ce qui ne se voit pas : de quelle école on
 * parle, et à quelles candidatures elle touche.
 */
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/[^\n]*/g, '')

function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `route introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

const ecrans = (chemin: string) =>
  readFileSync(
    new URL(`../../../frontend/web/src/${chemin}`, import.meta.url),
    'utf-8',
  )
    .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
    .replace(/\/\/[^\n]*/g, '')

describe('publier une offre', () => {
  const corps = route("app.post('/jobs'")
  const schema = routes.slice(
    routes.indexOf('const offreSchema'),
    routes.indexOf("app.get('/institution/jobs'"),
  )

  it('L’ÉCOLE VIENT DU JETON, JAMAIS DU CORPS', () => {
    /*
     * Une offre publiée au nom d'une autre école serait une usurpation
     * d'enseigne. Le schéma n'accepte donc aucun identifiant d'établissement.
     */
    assert.doesNotMatch(schema, /institution/i)
    assert.match(corps, /institutionIdOf\(userId\)/)
    assert.match(corps, /institution_id: institutionId/)
  })

  it('refusée à qui n’est pas une école, et à une école sans accès', () => {
    assert.match(corps, /if \(!userId\)[\s\S]*?401/)
    assert.match(corps, /if \(!institutionId\)[\s\S]*?403/)
    assert.match(corps, /ecoleAbonnee\(institutionId\)[\s\S]*?402/)
  })

  it('un salaire minimum ne dépasse pas le maximum', () => {
    assert.match(schema, /o\.salaryMin <= o\.salaryMax/)
  })

  it('le texte libre est borné', () => {
    // Un client ne dépose pas un roman dans une colonne.
    assert.match(schema, /title: z\.string\(\)\.trim\(\)\.min\(3\)\.max\(120\)/)
    assert.match(schema, /description: z\.string\(\)\.trim\(\)\.max\(2000\)/)
  })
})

describe('les offres et les candidatures d’une école', () => {
  for (const chemin of [
    "app.get('/institution/jobs'",
    "app.post('/jobs/:id/cloturer'",
    "app.get('/institution/candidatures'",
    "app.post('/institution/candidatures/:id'",
  ]) {
    it(`${chemin} : bornée à l’école de l’appelant`, () => {
      const corps = route(chemin)
      assert.match(corps, /institutionIdOf\(userId\)/)
      assert.match(corps, /institution_id', institutionId\)/)
    })
  }

  it('RÉPONDRE À UNE CANDIDATURE VÉRIFIE D’ABORD QU’ELLE EST À SOI', () => {
    /*
     * La lecture vient avant l'écriture, et elle filtre sur l'école. Sans
     * elle, on écarterait le candidat d'une autre école en devinant un
     * identifiant.
     */
    const corps = route("app.post('/institution/candidatures/:id'")
    const lecture = corps.indexOf(".eq('job.institution_id', institutionId)")
    const ecriture = corps.indexOf('.update(')
    assert.ok(lecture > 0 && ecriture > lecture)
    assert.match(corps, /if \(!candidature\)[\s\S]*?404/)
  })

  it('trois réponses possibles, pas davantage', () => {
    /*
     * « Vue » s'ajoute le 18/12 : le téléphone marque une candidature lue,
     * et sort un candidat de la présélection. L'école n'écrit toujours ni
     * « embauché » (c'est le salon qui le fait, contrat signé) ni « retirée »
     * (c'est le geste du professeur).
     */
    assert.match(routes, /statut: z\.enum\(\['VIEWED', 'SHORTLISTED', 'REJECTED'\]\)/)
  })

  it('LE LIEN VERS LE PROFIL DU PROFESSEUR EST NOMMÉ', () => {
    /*
     * `teachers` rejoint `profiles` par deux clés. Sans le nom du lien, la
     * base répond 300 et la page des candidatures échoue pour toutes les
     * écoles — trouvé le 15/12 en rejouant la requête sur la vraie base :
     * aucune épreuve de texte ne pouvait le voir.
     */
    const corps = route("app.get('/institution/candidatures'")
    assert.match(corps, /profiles!teachers_user_id_fkey \(/)
  })

  it('une candidature ne rend ni numéro ni courriel du professeur', () => {
    const corps = route("app.get('/institution/candidatures'")
    assert.doesNotMatch(corps, /phone|email/i)
  })
})

describe('chacun voit ce qui le concerne', () => {
  const offres = ecrans('screens/Offers.tsx')

  it('UNE ÉCOLE N’EST PLUS INVITÉE À POSTULER', () => {
    /*
     * La porte « Pour postuler, ouvre l'application » s'affichait à tout
     * compte sans fiche professeur — donc à l'école qui avait publié
     * l'offre. Elle ne s'affiche plus qu'à un visiteur.
     */
    assert.match(offres, /\) : !session \? \(\s*<AppGate action="postuler" \/>/)
    assert.match(offres, /session\.institutionId === job\.institution\.id/)
    assert.match(offres, /Voir les candidatures/)
  })

  it('l’onglet « Offres » d’une école lui montre SES offres', () => {
    assert.match(offres, /session\?\.role === 'INSTITUTION' \? \(\s*<RecrutementEcole \/>/)
    const recrutement = ecrans('screens/Recrutement.tsx')
    assert.match(recrutement, /ecole\.offres\(\)/)
    // Et le formulaire s'ouvre derrière son bouton.
    assert.match(recrutement, /<Dialogue titre="Publier une offre"/)
  })

  it('une école arrive sur son tableau de bord', () => {
    const app = ecrans('App.tsx')
    assert.match(app, /if \(role === 'INSTITUTION'\) return '\/tableau'/)
  })

  it('la barre du téléphone ne porte plus le compte', () => {
    const app = ecrans('App.tsx')
    const barre = app.slice(
      app.indexOf('function BarreBasse('),
      app.indexOf('function EnTetePublic('),
    )
    assert.ok(barre.length > 0)
    assert.doesNotMatch(barre, /to="\/profil"/)
    assert.match(barre, /tabs\.slice\(0, 5\)/)
  })
})
