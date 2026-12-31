import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { aEnvoyer } from '../components/SaisieDesEleves'
import {
  devinerLesColonnes,
  enNotationScientifique,
  indexDeColonne,
  lignesDuTableur,
  lireClasseur,
  lireCsv,
  premiereLigneDeTitres,
  separateurDuCsv,
  texteDuCsv,
} from './tableur'

/**
 * L'import d'un fichier Excel d'élèves (31/12).
 *
 * Ce qui ne doit jamais arriver : un numéro mal lu qui envoie le SMS
 * d'invitation à quelqu'un d'autre, ou un élève perdu parce que son numéro
 * était écrit avec « +224 ».
 */

/** Un vrai classeur .xlsx, réduit à ce qu'Excel écrit pour une feuille. */
function classeur(feuille: string, partages: string[]): Record<string, Uint8Array> {
  const zip = zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="Élèves" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8(
      `<sst>${partages.map((s) => `<si><t>${s}</t></si>`).join('')}<si><r><t>Aïs</t></r><r><t>satou</t></r></si></sst>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${feuille}</sheetData></worksheet>`),
  })
  // Le test passe par la même décompression que le site.
  return Object.fromEntries(
    Object.entries(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('fflate') as typeof import('fflate')).unzipSync(zip),
    ),
  )
}

describe('le CSV', () => {
  it('lit le point-virgule d’Excel en français, les guillemets et la marque d’ordre', () => {
    expect(separateurDuCsv('Nom;Téléphone;Matricule')).toBe(';')
    expect(separateurDuCsv('Nom,Phone')).toBe(',')
    expect(lireCsv('\uFEFFNom;Téléphone\r\n"Diallo; Mamadou";622 12 34 56\r\n\r\nBah;+224 621000000\r\n')).toEqual([
      ['Nom', 'Téléphone'],
      ['Diallo; Mamadou', '622 12 34 56'],
      ['Bah', '+224 621000000'],
    ])
  })

  it('relit un CSV de Windows (« Aïssatou » n’y devient pas « A?ssatou »)', () => {
    const octets = new Uint8Array([0x41, 0xef, 0x73, 0x73, 0x61, 0x74, 0x6f, 0x75])
    expect(texteDuCsv(octets)).toBe('Aïssatou')
  })
})

describe('le fichier .xlsx', () => {
  it('lit les textes partagés, les textes en ligne, les nombres et les cases vides', () => {
    const feuille =
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>622123456</v></c><c r="D2" t="inlineStr"><is><t>2027&amp;014</t></is></c></row>'
      + '<row r="3"><c r="A3" t="s"><v>4</v></c><c r="B3" t="str"><v>+224 621 00 00 01</v></c></row>'
    const tableau = lireClasseur(classeur(feuille, ['Nom', 'Téléphone', 'Matricule', 'Mamadou Diallo']))
    expect(tableau).toEqual([
      ['Nom', 'Téléphone', '', 'Matricule'],
      ['Mamadou Diallo', '622123456', '', '2027&014'],
      ['Aïssatou', '+224 621 00 00 01'],
    ])
    expect(indexDeColonne('AB')).toBe(27)
  })

  it('refuse un fichier qui n’est pas un classeur', () => {
    expect(() => lireClasseur({})).toThrow(/classeur Excel/)
  })
})

describe('les colonnes devinées', () => {
  it('d’après les titres usuels des listes d’élèves', () => {
    expect(devinerLesColonnes(['N°', 'Nom', 'Prénoms', 'Téléphone', 'Matricule'])).toEqual({
      nom: 1,
      prenom: 2,
      telephone: 3,
      matricule: 4,
    })
    expect(devinerLesColonnes(['Nom complet', 'Contact', 'Code élève'])).toEqual({
      nom: 0,
      prenom: null,
      telephone: 1,
      matricule: 2,
    })
    expect(devinerLesColonnes(['Name', 'Phone'])).toMatchObject({ nom: 0, telephone: 1 })
  })

  it('reconnaît une première ligne de titres, ou une liste sans titres', () => {
    expect(premiereLigneDeTitres([['Nom', 'Téléphone'], ['Bah', '622123456']])).toBe(true)
    expect(premiereLigneDeTitres([['Bah', '622123456'], ['Sow', '621000000']])).toBe(false)
  })
})

describe('les numéros, avec ou sans +224', () => {
  const colonnes = { nom: 0, prenom: null, telephone: 1, matricule: 2 }

  it('toutes les formes donnent le même numéro à neuf chiffres', () => {
    const formes = ['+224 622 12 34 56', '00224622123457', '224622123458', '622-12-34-59', '0622123460', '622 12 34 61']
    const lignes = lignesDuTableur(formes.map((f, i) => [`Élève ${i}`, f, '']), colonnes, false)
    expect(lignes.map((l) => l.telephone)).toEqual([
      '622123456',
      '622123457',
      '622123458',
      '622123459',
      '622123460',
      '622123461',
    ])
    expect(lignes.every((l) => l.motif === null)).toBe(true)
  })

  it('un numéro en notation scientifique a perdu des chiffres : il est signalé, pas deviné', () => {
    expect(enNotationScientifique('2,24622E+11')).toBe(true)
    const [ligne] = lignesDuTableur([['Bah', '2,24622E+11', '']], colonnes, false)
    expect(ligne?.motif).toBe('numéro illisible')
  })

  it('un nom ou un numéro manquant, ou un doublon, est dit avec sa ligne', () => {
    const lignes = lignesDuTableur(
      [
        ['Nom', 'Tél', 'Matricule'],
        ['Bah', '622123456', 'A-1'],
        ['', '622123457', ''],
        ['Sow', '', ''],
        ['Camara', '+224622123456', ''],
      ],
      colonnes,
      true,
    )
    expect(lignes.map((l) => [l.ligne, l.motif])).toEqual([
      [2, null],
      [3, 'nom manquant'],
      [4, 'numéro manquant'],
      [5, 'doublon'],
    ])
    expect(lignes[0]?.matricule).toBe('A-1')
  })

  it('le matricule part avec l’élève', () => {
    expect(aEnvoyer([{ nom: 'Bah', prenom: 'Aïssatou', telephone: '622123456', matricule: ' 2027-014 ' }])).toEqual([
      { nom: 'Aïssatou Bah', numero: '622123456', matricule: '2027-014' },
    ])
  })
})

describe('l’écran et l’envoi', () => {
  const source = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

  it('« Importer un fichier Excel » à la création d’une classe et à l’ajout d’élèves', () => {
    const ajout = source('../components/AjoutDesEleves.tsx')
    expect(ajout).toContain('Importer un fichier Excel')
    expect(ajout).toContain('<ImportDuTableur')
    expect(source('../components/ImportDuTableur.tsx')).toContain('accept=".xlsx,.csv,')
  })

  it('une longue liste part par paquets de 200, la limite du serveur', () => {
    const client = source('../api/server.ts')
    expect(client).toMatch(/const PAQUET = 200/)
  })

  it('le décompresseur ne se charge qu’au choix d’un fichier .xlsx', () => {
    expect(source('./tableur.ts')).toContain("await import('fflate')")
  })
})
