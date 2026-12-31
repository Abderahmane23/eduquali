import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Les décisions du 28/12 sur l'établissement : ses quatre chiffres, le détail
 * d'une classe, l'inscription par le lien, la classe en étapes, la fin
 * d'année, l'onglet « Élèves ».
 */
const lire = (p: string) => readFileSync(`src/${p}`, 'utf-8')

describe('l’établissement, le 28/12', () => {
  const ecole = lire('screens/Ecole.tsx')
  const config = lire('screens/Configuration.tsx')
  const classe = lire('screens/ClasseEcole.tsx')
  const migration = readFileSync('../../backend/supabase/migrations/0119_les_classes_et_leur_lien.sql', 'utf-8')

  it('QUATRE CHIFFRES : PROFESSEURS, CLASSES, ÉLÈVES, PRÉSENCE', () => {
    for (const libelle of ['libelle="Professeurs"', 'libelle="Classes"', 'libelle="Élèves"', 'libelle="Présence"']) {
      expect(ecole).toContain(libelle)
    }
    expect(ecole).toContain('avec classe · ')
    expect(ecole).toContain('semainesAffichees(tableau).map((s) => Math.round(part(s.presences, s.places) * 100))')
  })

  it('UNE CLASSE MONTRE SES SÉANCES TENUES', () => {
    expect(classe).toContain('Séances tenues')
    expect(migration).toContain('create or replace function seances_de_la_classe')
    expect(migration).toContain("revoke all on function seances_de_la_classe(text, text, integer) from authenticated")
  })

  it('LE LIEN D’UNE CLASSE : UNE PAGE, UNE DEMANDE, UNE RÉPONSE', () => {
    expect(lire('App.tsx')).toContain('<Route path="/rejoindre/:code" element={<Rejoindre />} />')
    expect(lire('screens/Rejoindre.tsx')).toContain('Envoyer ma demande')
    // Une table à part : une demande n'est ni comptée ni facturée avant d'être acceptée.
    expect(migration).toContain('create table if not exists class_join_requests')
    expect(classe).toContain('ecole.repondreALaDemande(id, accepte)')
  })

  it('« NOUVELLE CLASSE » EN ÉTAPES, LES ÉLÈVES FACULTATIFS ET SANS FORMULAIRE AVANT LE CLIC', () => {
    expect(config).toContain('Nom de la classe ou de la salle')
    expect(config).toContain('Créer sans élèves')
    const ajout = lire('components/AjoutDesEleves.tsx')
    // 31/12 : trois portes — un élève, un fichier Excel, une liste collée —,
    // toujours aucune fiche ouverte avant le clic.
    expect(ajout).toContain("useState<'un' | 'excel' | 'liste' | null>(null)")
    expect(ajout).toContain('Importer un fichier Excel')
    expect(ajout).toContain('Coller une liste')
  })

  it('LA FENÊTRE D’UNE CLASSE : LE LIEN EN HAUT, LES ÉLÈVES, « AJOUTER DES ÉLÈVES » EN BAS', () => {
    const carte = config.slice(config.indexOf('function ClasseCard('), config.indexOf('function EnvoyerLeLien('))
    expect(carte.indexOf('<LienDInvitation')).toBeLessThan(carte.indexOf('Professeur principal'))
    expect(carte.indexOf('Professeur principal')).toBeLessThan(carte.indexOf('Ajouter des élèves'))
    expect(carte).not.toContain('<AjoutDesEleves')
    expect(config).toContain('ecole.envoyerLeLien(classeId, numeros)')
  })

  it('FIN D’ANNÉE : NOM, NIVEAU, PROFESSEUR, ÉLÈVES QUI CONTINUENT', () => {
    expect(config).toContain('Les élèves qui continuent')
    expect(config).toContain('ecole.modifierClasse(fiche.id')
  })

  it('PAS D’ONGLET « ÉLÈVES » (28/12) : LES ÉLÈVES SE GÈRENT DANS LEURS CLASSES', () => {
    const app = lire('App.tsx')
    expect(app).not.toContain("{ to: '/eleves', label: 'Élèves'")
    expect(app).not.toContain('<ElevesEcole />')
    expect(lire('lib/notifications.ts')).toContain("'/institution': '/configuration',")
  })
})

describe('mon école, mon établissement, et les annonces, le 28/12', () => {
  it('« MON ÉCOLE » ET « MON ÉTABLISSEMENT » : UNE PAGE, UNE ENTRÉE DU (+), UNE LIGNE DU PROFIL', () => {
    const app = lire('App.tsx')
    expect(app).toContain('<Route path="/mon-ecole" element={<Guard><MonEcole /></Guard>} />')
    expect(app).toContain('<Route path="/mon-etablissement" element={<Guard><MonEtablissement /></Guard>} />')
    const plus = lire('components/AjoutRapide.tsx')
    expect(plus).toContain("to: '/mon-ecole'")
    expect(plus).toContain("to: '/mon-etablissement'")
    // Le compte en solo se dit : « Compte personnel ».
    expect(lire('screens/MonEcole.tsx')).toContain('Compte personnel')
    expect(lire('screens/Profile.tsx')).toContain("'Compte personnel'")
  })

  it('UNE ANNONCE : OÙ PUBLIER, PUIS LE MÉDIA, PUIS LE PRIX', () => {
    const annonces = lire('screens/Promotions.tsx')
    expect(annonces).toContain('Mon réseau')
    expect(annonces).toContain('Toute la communauté EduQuali')
    // Le lancement échouait : le média manquait.
    expect(annonces).toContain('mediaKeys: [depot.key]')
    expect(annonces).toContain('accept="image/jpeg,image/png,image/webp,video/mp4"')
    // Le simulateur : les jours fois le prix du jour, ou l'abonnement.
    expect(annonces).toContain('{jours} jour{jours > 1 ? \'s\' : \'\'} × {gnf(prixParJour)} = <strong>{gnf(total)}</strong>')
    expect(annonces).toContain('Prendre l’abonnement')
    // Un seul formulaire pour la page.
    expect(annonces.match(/<Publier /g)).toHaveLength(1)
  })
})

describe('les annonces payées, validées, facturées (0121)', () => {
  const ecran = lire('screens/Promotions.tsx')
  const paiement = lire('components/PaiementDeFacture.tsx')
  const facture = lire('components/FactureDAnnonce.tsx')
  const panneau = lire('admin/Annonces.tsx')
  const migration = readFileSync('../../backend/supabase/migrations/0121_les_annonces_payees_et_validees.sql', 'utf-8')

  it('POUR TOUTE LA COMMUNAUTÉ : LE PAIEMENT SUIT LA PUBLICATION, ET L’ÉQUIPE VALIDE', () => {
    expect(ecran).toContain('<PaiementDeFacture factureId={envoyee.facture.id}')
    expect(ecran).toContain('Payer plus tard')
    expect(ecran).toContain('L’équipe EduQuali regarde chaque annonce avant de la montrer à toute la communauté.')
    // Le montant est dans le bouton qui paie.
    expect(paiement).toContain('`Payer ${gnf(montantGnf)} par Orange Money`')
  })

  it('L’ABONNEMENT SE PAIE AVANT DE COUVRIR QUOI QUE CE SOIT', () => {
    expect(ecran).toContain('t.abonnement.enAttente')
    expect(ecran).toContain('setAboAPayer({ id: pris.id, montantGnf: pris.prixGnf })')
  })

  it('L’ÉCOLE VOIT SES FACTURES, LES IMPRIME, ET SIGNALE UN PROBLÈME', () => {
    expect(ecran).toContain('to={`/mises-en-avant/factures/${f.id}`}')
    expect(ecran).toContain('window.print()')
    expect(ecran).toContain('Signaler un problème')
    expect(facture).toContain('Le numéro est attribué au paiement')
  })

  it('LE PANNEAU : VALIDER, ENCAISSER, ANNULER, REMBOURSER, RÉPONDRE', () => {
    for (const mot of ['Valider', 'Refuser l’annonce', 'Encaisser', 'Annuler la facture', 'Rembourser', 'Envoyer la réponse']) {
      expect(panneau).toContain(mot)
    }
  })

  it('LA BASE FERME LA MISE EN LIGNE GRATUITE PAR LE CLIENT', () => {
    expect(migration).toContain("create trigger promotions_garde")
    expect(migration).toContain("if current_user not in ('authenticated', 'anon')")
    expect(migration).toContain("'EQ-A-'")
  })
})
