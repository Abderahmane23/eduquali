import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Le parcours complet des trois comptes (16/12) : ce qu'il a trouvé sur le
 * site, et qui ne doit pas revenir. Chaque épreuve nomme le geste cassé.
 */
const lire = (chemin: string) => readFileSync(chemin, 'utf-8').replace(/\r\n/g, '\n')

const serveur = lire('src/api/server.ts')
const supabase = lire('src/api/supabase.ts')

describe('l’école', () => {
  it('ses annonces sont les siennes, pas celles des autres écoles', () => {
    const mes = supabase.slice(supabase.indexOf('async mesPromotions'))
    expect(mes.slice(0, 1200)).toContain(".eq('institution_id', ecoleId)")
  })

  it('le collage des élèves ne ferme plus son dialogue', () => {
    expect(lire('src/screens/Configuration.tsx')).toContain(
      'if (classes.loading && !classes.data)',
    )
  })

  it('l’essai se dit dans le dialogue d’abonnement, et on ne paie pas deux fois', () => {
    const config = lire('src/screens/Configuration.tsx')
    expect(config).toContain('a?.essai?.enCours')
    // Prolonger part de la fin de la période en cours (0087) : plus de jours
    // payés deux fois, donc le bouton reste ouvert et dit « Prolonger ».
    expect(config).toContain('Prolonger d’un mois')
  })

  it('la fin d’essai mène une école à son abonnement, pas aux formules individuelles', () => {
    expect(lire('src/components/RelanceEssai.tsx')).toContain(
      "session?.role === 'INSTITUTION'",
    )
  })

  it('on ne lui pose plus de questions dont la réponse se perd', () => {
    expect(lire('src/App.tsx')).toContain("role === 'INSTITUTION' || !parcours.data")
  })
})

describe('le professeur', () => {
  it('voit sa pièce la plus récente, pas la plus ancienne', () => {
    const dossier = lire('src/screens/Dossier.tsx')
    expect(dossier).not.toContain('.at(-1)')
    expect(dossier).toContain('toutes.find((p) => p.type === type)')
  })

  it('ne rouvre pas une séance terminée', () => {
    expect(lire('src/screens/Dashboard.tsx')).toContain("seance.status === 'DONE'")
  })

  it('reste dans la salle si la fermeture échoue, et le lit', () => {
    const salle = lire('src/screens/Room.tsx')
    const fermer = salle.slice(salle.indexOf('await api.closeRoom(id)'))
    expect(fermer.slice(0, 120)).toContain('await room.disconnect()')
    expect(salle).toContain('La séance n’est pas terminée : réessayez.')
    // Le bandeau d'erreur existe aussi dans la salle, pas seulement au sas.
    // Au sas, dans la salle, et sur l'écran de coupure (17/12).
    expect(salle.match(/\{erreur \? <Banner tone="ko">\{erreur\}<\/Banner> : null\}/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it('n’ouvre pas un cinquième point de contrôle', () => {
    expect(lire('src/screens/Room.tsx')).toContain('Les quatre modules sont faits.')
  })

  it('relit ses vraies paires matière → niveaux', () => {
    expect(lire('src/screens/Competences.tsx')).toContain('competences.lire()')
    expect(serveur).toContain("'/teacher/competences',\n    ),")
  })

  it('sait que l’envoi de son test a échoué, et peut le renvoyer', () => {
    expect(lire('src/screens/Tests.tsx')).toContain('Renvoyer mes réponses')
  })

  it('n’a plus de bouton vers une discussion qui n’existe pas', () => {
    const domicile = lire('src/screens/Tutoring.tsx')
    expect(domicile).not.toContain('Ouvrir la discussion\n')
    expect(domicile).toContain('demande.studentName ?? demande.childName')
  })

  it('ouvre une salle instantanée au prix d’un direct', () => {
    expect(lire('src/screens/CourseStudio.tsx')).toContain(
      'prixHorsBornes(montant(), PRIX_SEANCE_DIRECT)',
    )
  })
})

describe('l’élève', () => {
  it('sa classe est enregistrée, et l’accueil classe les cours selon elle', () => {
    expect(lire('src/onboarding/profil.ts')).toContain('eleveFiche.classe(classe)')
    const accueil = lire('src/screens/Famille.tsx')
    expect(accueil).toContain('eleveFiche.lire()')
    expect(accueil).not.toContain('api.children()')
  })

  it('la carte d’un direct mène à une page qui existe', () => {
    expect(lire('src/screens/Famille.tsx')).not.toContain('to={`/direct/${seance.id}`}')
  })

  it('une erreur de lecture ne se dit pas « aucune séance »', () => {
    // Un seul accueil depuis le 20/12 : la carte « Aucune séance réservée »
    // et le graphique vide se taisent quand la lecture a échoué.
    const accueil = lire('src/screens/Famille.tsx')
    // Le titre porte les points de la séance depuis le 20/12 : il peut passer
    // à la ligne après sa balise.
    // 27/12, soir : la carte « Maintenant » et l'agenda se taisent quand la
    // lecture a échoué ; le bandeau d'erreur parle seul.
    expect(accueil).toMatch(/\{etat\.error \? null : \(\s*<Maintenant/)
    expect(accueil).toMatch(/\{etat\.error \? null : \(\s*<AgendaEleve/)
    // Depuis le 30/12, le bandeau propose aussi de relire.
    expect(accueil).toContain('{etat.error ? <Banner tone="ko" onReessayer={etat.reload}>{etat.error}</Banner> : null}')
  })

  it('« Mettre de côté » envoie un PUT, comme la route', () => {
    expect(serveur).toContain("{ method: oui ? 'PUT' : 'DELETE' }")
  })

  it('la rediffusion reprend au module demandé', () => {
    const replay = lire('src/screens/Replay.tsx')
    expect(replay).toContain('startTime=')
    expect(replay).not.toContain('&t=${depart}')
  })

  it('les concours ont quitté l’app de l’élève : leurs adresses mènent aux examens blancs (20/12)', () => {
    expect(lire('src/App.tsx')).toContain('<Route path="/concours" element={<Navigate to="/examens" replace />} />')
    expect(lire('src/App.tsx')).toContain('<Route path="/concours/:id/passer" element={<Navigate to="/examens" replace />} />')
  })

  it('un cours acheté qui ne se charge pas n’est pas « pas à vous »', () => {
    expect(lire('src/screens/CoursePlayer.tsx')).toContain('if (sommaire.error)')
  })
})

describe('tout le monde', () => {
  it('une connexion qui ne répond pas finit par le dire', () => {
    expect(lire('src/screens/Auth.tsx')).toContain('La connexion ne répond pas.')
  })

  it('la vérification du numéro ne bloque pas l’inscription plus de huit secondes', () => {
    const libre = serveur.slice(serveur.indexOf('export const numero = {'))
    expect(libre.slice(0, 1200)).toContain('8_000')
  })

  it('un formulaire dont les listes n’ont pas chargé le dit', () => {
    expect(lire('src/screens/Live.tsx')).toContain('subjects.error || levels.error')
  })

  it('un refus « pièces non vérifiées » mène au dossier', () => {
    expect(lire('src/screens/Live.tsx')).toContain('Ouvrir mon dossier')
  })
})

describe('ce qui manquait sur le web (17/12)', () => {
  const app = lire('src/App.tsx')

  it('chaque nouvel écran a sa route', () => {
    for (const chemin of [
      'path="/direct/mes-seances"',
      'path="/classes/:id"',
      'path="/recrutement"',
      'path="/recrutement/:id"',
    ]) {
      expect(app, chemin).toContain(chemin)
    }
  })

  it('le professeur : ses séances, l’annulation, son dossier complet', () => {
    expect(lire('src/screens/MesSeancesProf.tsx')).toContain('prof.annuler(seance.id)')
    const dossier = lire('src/screens/Dossier.tsx')
    expect(dossier).toContain('dossierComplet.ajouterExperience')
    expect(dossier).toContain('dossierComplet.disponibilite')
    expect(dossier).toContain('dossierComplet.diplome')
  })

  it('l’élève : ses cours, payer sa place, sa classe, revenir, le domicile', () => {
    const accueil = lire('src/screens/Famille.tsx')
    expect(accueil).toContain('mesCours.achetes()')
    expect(accueil).toContain('<PayerLaPlace')
    expect(lire('src/screens/Live.tsx')).toContain('eleveFiche.lire()')
    expect(lire('src/screens/Room.tsx')).toContain('Revenir dans la salle')
    expect(lire('src/screens/Teachers.tsx')).toContain('domicile.demander(')
  })

  it('l’école : clôture, score, fiche de classe, professeurs, factures, profil', () => {
    expect(lire('src/screens/Offers.tsx')).toContain('ecole.cloturerOffre(job.id)')
    expect(lire('src/screens/Recrutement.tsx')).toContain('% de correspondance')
    // Le retrait part au bout des cinq secondes d'« Annuler » (lot 6).
    expect(lire('src/screens/ClasseEcole.tsx')).toContain('faire: () => ecole.retirerEleve(id, eleve.id)')
    const config = lire('src/screens/Configuration.tsx')
    expect(config).toContain('faire: () => ecole.retirerProfesseur(p.id)')
    expect(config).toContain('Factures émises')
    expect(lire('src/screens/Profile.tsx')).toContain('ecole.modifierProfil(valeurs)')
  })

  it('le recrutement après « Retenir » : contacter, entretien, proposition, contrat, embauche', () => {
    const salon = lire('src/screens/SalonRecrutement.tsx')
    for (const geste of ['proposerEntretien', 'proposer(', 'preparerContrat', 'signer(', 'embaucher(']) {
      expect(salon, geste).toContain(`recrutement.${geste}`)
    }
    expect(lire('src/screens/Recrutement.tsx')).toContain('recrutement.contacter(candidatureId)')
  })
})
