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
    expect(ajout).toContain("useState<'un' | 'liste' | null>(null)")
    expect(ajout).toContain('Importer une liste')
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

  it('UN ONGLET « ÉLÈVES », RANGÉ PAR CLASSES', () => {
    expect(lire('App.tsx')).toContain("{ to: '/eleves', label: 'Élèves', icon: 'user' as const }")
    expect(lire('screens/ElevesEcole.tsx')).toContain('<DemandesDeLaClasse')
  })
})
