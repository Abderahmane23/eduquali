import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { estLEspaceAdmin } from './hote'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Le panneau de l'équipe (22/12), sur `admin.eduquali.com`.
 *
 * Ce qui protège les données est le serveur (`operateurOf`, éprouvé côté
 * `backend`). Ces épreuves gardent ce que le navigateur doit tenir : la bonne
 * application sur la bonne adresse, une session qui ne traîne pas, une pièce
 * qu'on regarde avant de la trancher.
 */
describe('le panneau de l’équipe', () => {
  it('L’ADRESSE DÉCIDE : « admin. » EN TÊTE, ET RIEN D’AUTRE', () => {
    expect(estLEspaceAdmin('admin.eduquali.com')).toBe(true)
    // L'adresse de repli, et le développement.
    expect(estLEspaceAdmin('admin.eduquali.pages.dev')).toBe(true)
    expect(estLEspaceAdmin('admin.localhost')).toBe(true)
    expect(estLEspaceAdmin('eduquali.com')).toBe(false)
    expect(estLEspaceAdmin('www.eduquali.com')).toBe(false)
    // Un sous-domaine qui contient le mot sans commencer par lui.
    expect(estLEspaceAdmin('eduquali-admin.pages.dev')).toBe(false)
    expect(estLEspaceAdmin('')).toBe(false)
  })

  it('LE SITE NE CHARGE LE PANNEAU QUE SUR SON ADRESSE', () => {
    const entree = lire('main.tsx')
    expect(entree).toContain("const PanneauDeLEquipe = lazy(() => import('./admin/AdminApp'))")
    expect(entree).toContain('{admin ? (')
    // Personne ne s'inscrit sur le panneau : la provenance ne s'y note pas.
    expect(entree).toContain('if (!admin) noterLaProvenance()')
  })

  it('UN COMPTE QUI N’EST PAS DE L’ÉQUIPE EST DÉCONNECTÉ, ET LA SESSION SE FERME AVEC L’ONGLET', () => {
    const panneau = lire('admin/AdminApp.tsx')
    expect(panneau).toContain("const etranger = session !== null && session.role !== 'ADMIN'")
    expect(panneau).toMatch(/if \(!etranger\) return\s+setRefuse\(true\)\s+logout\(\)/)
    // Rien du panneau ne se rend sans un compte de l'équipe.
    expect(panneau.indexOf('if (!session || etranger) {')).toBeLessThan(panneau.indexOf('<div className="admin">'))
    // Pas de « se souvenir de moi ».
    expect(panneau).toContain('await login(numero, motDePasse, false)')
    // Une seule phrase pour un numéro inconnu et un mauvais mot de passe.
    expect(panneau).toContain("setErreur('Numéro ou mot de passe incorrect.')")
    // Ni inscription, ni mot de passe oublié sur cette porte.
    expect(panneau).not.toMatch(/inscription|oubli/i)
  })

  it('LE PANNEAU NE S’INDEXE PAS', () => {
    expect(lire('admin/AdminApp.tsx')).toContain("balise.content = 'noindex, nofollow'")
    const entetes = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf-8')
    expect(entetes).toContain('https://admin.eduquali.com/*\n  X-Robots-Tag: noindex, nofollow')
  })

  it('ON OUVRE UNE PIÈCE AVANT DE LA TRANCHER, ET UN REFUS SE MOTIVE', () => {
    const ecran = lire('admin/Dossiers.tsx')
    const liste = ecran.slice(ecran.indexOf('function CarteDossier'), ecran.indexOf('function FenetreDeLaPiece'))
    const fenetre = ecran.slice(ecran.indexOf('function FenetreDeLaPiece'))
    // La liste n'a que « Ouvrir » : les décisions sont dans la fenêtre de la pièce.
    expect(liste).not.toContain('decider(')
    expect(liste).not.toContain('Vérifier cette pièce')
    expect(fenetre).toContain("trancher('VERIFIED')")
    // Pas de vérification tant que la pièce n'est pas ouverte.
    expect(fenetre).toContain('disabled={occupe || !lien.data}')
    // Le motif : dix caractères au moins, et le professeur est prévenu.
    expect(fenetre).toContain('disabled={occupe || motifCourt}')
    expect(fenetre).toContain('Refuser et prévenir le professeur')
    // L'adresse de la pièce se demande à l'ouverture, pas dans la liste.
    expect(fenetre).toContain('dossiersAVerifier.lien(piece.id)')
    expect(liste).not.toContain('lien(')
  })

  it('DIX RUBRIQUES (29/12, les publications au lot 6), LE TABLEAU D’ABORD, ET UNE ADRESSE INCONNUE RAMÈNE AU TABLEAU', () => {
    const panneau = lire('admin/AdminApp.tsx')
    const rubriques = [...panneau.matchAll(/\{ to: '([^']+)', mot: '([^']+)'/g)].map((m) => `${m[1]} ${m[2]}`)
    expect(rubriques).toEqual([
      '/ Tableau',
      '/dossiers Professeurs',
      '/ecoles Établissements',
      '/eleves Élèves',
      '/videos Vidéos',
      '/annonces Annonces',
      '/labos Labos',
      '/publications Publications',
      '/comptes Comptes',
      '/exploitation Exploitation',
    ])
    for (const [chemin, ecran] of [
      ['/', 'TableauDeBord'],
      ['/dossiers', 'Dossiers'],
      ['/dossiers/:teacherId', 'FicheProfesseur'],
      ['/ecoles', 'Ecoles'],
      ['/ecoles/:id', 'FicheEcole'],
      ['/eleves', 'Eleves'],
      ['/eleves/:userId', 'FicheEleve'],
      ['/videos', 'Videos'],
      ['/videos/:id', 'FicheVideo'],
      ['/videos/directs/:id', 'FicheDirect'],
      ['/annonces', 'Annonces'],
      ['/annonces/factures/:id', 'FicheFactureDAnnonce'],
      ['/comptes', 'Supervision'],
      ['/exploitation', 'Exploitation'],
    ]) {
      expect(panneau, chemin).toContain(`<Route path="${chemin}" element={<${ecran} />} />`)
    }
    expect(panneau).toContain('<Route path="*" element={<Navigate to="/" replace />} />')
  })

  it('LE SITE PRINCIPAL NE PORTE PLUS NI L’EXPLOITATION NI LA SUPERVISION', () => {
    const site = lire('App.tsx')
    expect(site).not.toMatch(/import\('\.\/screens\/(Exploitation|Supervision)'\)/)
    // Un favori gardé, ou un compte de l'équipe connecté ici, trouve le chemin.
    expect(site).toContain('<Route path="/exploitation" element={<Navigate to="/equipe" replace />} />')
    expect(site).toContain('<Route path="/supervision" element={<Navigate to="/equipe" replace />} />')
    expect(site).toContain("if (role === 'ADMIN') return '/equipe'")
    expect(lire('admin/VersLePanneau.tsx')).toContain('href={ADRESSE_DU_PANNEAU}')
    expect(lire('admin/hote.ts')).toContain("ADRESSE_DU_PANNEAU = 'https://admin.eduquali.com'")
  })

  it('LE TABLEAU DE BORD : CE QUI ATTEND D’ABORD, ET UN CHIFFRE MANQUANT NE S’ÉCRIT PAS « 0 »', () => {
    const tableau = lire('admin/TableauDeBord.tsx')
    expect(tableau.indexOf('À traiter')).toBeLessThan(tableau.indexOf('La plateforme'))
    expect(tableau.indexOf('La plateforme')).toBeLessThan(tableau.indexOf('Sur trente jours'))
    expect(tableau).toContain("(n === null ? '—' : n.toLocaleString('fr-FR'))")
    // Chaque chiffre à traiter mène à l'écran où il se traite.
    for (const vers of ['vers="/dossiers"', 'vers="/ecoles"', 'vers="/exploitation"', 'vers="/comptes"']) {
      expect(tableau, vers).toContain(vers)
    }
    // Les inscriptions : le même graphique que la présence d'une école.
    expect(tableau).toContain('<ol className="colonnes">')
    expect(tableau).toContain('className="sr-only"')
  })

  it('UN ÉTABLISSEMENT SE VÉRIFIE OU SE REFUSE AVEC UN MOTIF, ET LA NOTE RESTE À L’ÉQUIPE', () => {
    const ecran = lire('admin/Ecoles.tsx')
    expect(ecran).toContain("const ONGLETS = ['À vérifier', 'Refusés', 'Vérifiés']")
    expect(ecran).toContain('disabled={occupe || motif.trim().length < MOTIF_MIN}')
    expect(ecran).toContain('Note de l’équipe : l’établissement ne la lit pas.')
    expect(ecran).toContain('Le responsable lira ce motif.')
    // Un établissement vérifié garde sa mention, et sa vérification se retire (23/12).
    expect(ecran).toMatch(
      /ecole\.etat === 'VERIFIED' \? \(\s*<div className="row-actions">\s*<Chip tone="ok">Vérifié<\/Chip>\s*<Button variant="ghost" onClick=\{\(\) => onDecider\('REJECTED'\)\}>\s*Retirer la vérification/,
    )
    // Le retrait a ses mots : « refusé » serait faux pour qui a été vérifié.
    expect(ecran).toContain("const retrait = !verifier && ecole.etat === 'VERIFIED'")
    expect(ecran).toContain('n’est plus vérifié. Son responsable est prévenu, avec votre motif.')
    expect(ecran).toContain('Retirer et prévenir le responsable')
    // Refuser ne se propose qu'à un établissement en attente.
    expect(ecran).toContain("{ecole.etat === 'PENDING' ? (")
    // « École privée », « Lycée privé » : la carte affichait « École privé ».
    expect(ecran).toContain("const FEMININS = new Set(['SCHOOL', 'UNIVERSITY'])")
    expect(ecran).toContain("(e ? 'publique' : 'public')")
    expect(ecran).toContain('institutionTypeLabel(')
  })

  it('UNE VÉRIFICATION DE PROFESSEUR SE RETIRE PAR GROUPE, AVEC UN MOTIF (23/12)', () => {
    const ecran = lire('admin/Dossiers.tsx')
    expect(ecran).toContain("const ONGLETS = ['À vérifier', 'Vérifiés']")
    // Le retrait n'est proposé que sur ce qui est vérifié, et seulement dans l'onglet « Vérifiés ».
    expect(ecran).toContain("{dossier.identite === 'VERIFIED' ? (")
    expect(ecran).toContain("{dossier.diplome === 'VERIFIED' ? (")
    expect(ecran).toContain('onRetirer={(groupe) => setRetrait({ dossier, groupe })}')
    expect(ecran).toContain('Retirer la vérification de l’identité')
    expect(ecran).toContain('Retirer la vérification du diplôme')
    // Il se motive, et dit ce qu'il ferme.
    expect(ecran).toContain('<Button onClick={() => void retirer()} disabled={occupe || motif.trim().length < MOTIF_MIN}>')
    expect(ecran).toContain('Ses cours en direct se ferment jusqu’à une nouvelle vérification.')
    expect(ecran).toContain('Retirer et prévenir le professeur')
    // Les deux vides de l'onglet ont leur action.
    expect(ecran).toContain('Aucun professeur vérifié ne correspond')
    expect(ecran).toContain('Effacer la recherche')
    const client = lire('api/server.ts')
    expect(client).toContain('/operations/dossiers?etat=VERIFIED')
    expect(client).toContain('/operations/dossiers/${encodeURIComponent(teacherId)}/retrait')
  })

  it('UN COMPTE SE CRÉE, SE MODIFIE ET SE SUPPRIME, AVEC SES GARDE-FOUS (23/12)', () => {
    const ecran = lire('screens/Supervision.tsx')
    // Créer : jamais un compte de l'équipe, et le mot de passe s'affiche une fois.
    expect(ecran).toContain("{ code: 'STUDENT', mot: 'Élève' }")
    expect(ecran).toContain("{ code: 'TEACHER', mot: 'Professeur' }")
    expect(ecran).toContain("{ code: 'INSTITUTION', mot: 'Établissement' }")
    expect(ecran).not.toMatch(/code: 'ADMIN'/)
    expect(ecran).toContain('le mot de passe ne s’affichera plus')
    // Modifier : le numéro est l'identifiant, et la modification se motive.
    expect(ecran).toContain('C’est son identifiant de connexion. Son mot de passe ne change pas.')
    expect(ecran).toContain('|| motif.trim().length < MOTIF_MIN')
    // Supprimer : aucun formulaire pour un compte qui porte de l'argent, ou dont on ne sait rien.
    expect(ecran).toContain('{compte.porteDeLArgent !== false ? (')
    expect(ecran).toContain('Suspendez-le depuis sa fiche.')
    // Le numéro se retape, et le motif est obligatoire.
    expect(ecran).toContain('disabled={!confirme || motif.trim().length < MOTIF_MIN}')
    expect(ecran).toContain('Supprimer définitivement ce compte')
    expect(ecran).toContain('Garder ce compte')
    // Un compte de l'équipe : ni l'un ni l'autre.
    expect(ecran).toContain("{vue.role === 'ADMIN' ? null : (")
    const client = lire('api/server.ts')
    expect(client).toContain("{ method: 'PUT', body: corps }")
    expect(client).toContain('/supervision/comptes/${encodeURIComponent(id)}/suppression')
    // Aucun formulaire dans un autre : imbriqués, « Enregistrer » rechargeait la
    // page sans rien envoyer. La recherche se ferme avant ses résultats.
    const recherche = ecran.slice(ecran.indexOf('function ChercherUnCompte'), ecran.indexOf('function Fiche'))
    expect(recherche.indexOf('</form>')).toBeGreaterThan(-1)
    expect(recherche.indexOf('</form>')).toBeLessThan(recherche.indexOf('<Fiche'))
    expect((recherche.match(/<form/g) ?? []).length).toBe(1)
    // Le bouton par défaut n'envoie pas un formulaire : « Garder ce compte » ne supprime rien.
    expect(lire('components/ui.tsx')).toContain("type = 'button',")
  })

  it('LE CLIENT APPELLE LES TROIS ROUTES DE L’ÉQUIPE', () => {
    const client = lire('api/server.ts')
    expect(client).toContain("'/operations/dossiers'")
    expect(client).toContain('/operations/dossiers/pieces/${encodeURIComponent(id)}/lien')
    expect(client).toContain('/operations/dossiers/pieces/${encodeURIComponent(id)}/decision')
    // Et celles du tableau de bord et des établissements.
    expect(client).toContain("'/operations/tableau'")
    expect(client).toContain('/operations/ecoles?etat=${encodeURIComponent(etat)}')
    expect(client).toContain('/operations/ecoles/${encodeURIComponent(id)}/decision')
  })

  it('LE PROFESSEUR LIT LE MOTIF D’UN REFUS À CÔTÉ DE SA PIÈCE', () => {
    const dossier = lire('screens/Dossier.tsx')
    expect(dossier).toContain("piece?.status === 'REJECTED' && piece.motif")
    expect(dossier).toContain('Refusée par l’équipe : {piece.motif}')
  })

  it('LE SERVEUR ACCEPTE L’ADRESSE DU PANNEAU', () => {
    const reglages = readFileSync(new URL('../../../../backend/wrangler.toml', import.meta.url), 'utf-8')
    const listes = reglages.split('\n').filter((ligne) => ligne.startsWith('ALLOWED_ORIGINS'))
    expect(listes.length).toBeGreaterThanOrEqual(2)
    for (const liste of listes) expect(liste).toContain('https://admin.eduquali.com')
  })
})
