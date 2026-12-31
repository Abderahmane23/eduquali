import { useMemo, useState, type ChangeEvent } from 'react'

import { numeroEnForme } from '../api/numero'
import {
  ErreurDeTableur,
  LIGNES_AU_PLUS,
  devinerLesColonnes,
  indexDeColonne,
  lignesDuTableur,
  lireTableur,
  premiereLigneDeTitres,
  type Correspondance,
  type Tableau,
} from '../lib/tableur'
import type { EleveSaisi } from './SaisieDesEleves'
import { Button, Icon } from './ui'

/**
 * Importer un fichier Excel ou CSV d'élèves (31/12).
 *
 * Trois temps, sur la même fiche :
 *   1. choisir le fichier ;
 *   2. dire quelle colonne est le nom, le prénom, le téléphone et le
 *      matricule — devinées d'après les titres, modifiables ;
 *   3. lire le bilan (« 42 élèves prêts, 3 lignes à corriger ») et ajouter.
 *
 * Les numéros sont acceptés sous toutes leurs formes (+224, 00224, avec
 * espaces ou tirets) ; un numéro qu'Excel a mis en notation scientifique a
 * perdu des chiffres, et il est signalé plutôt que deviné.
 */

const lettre = (index: number) => {
  let n = index + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

const CHAMPS: { cle: keyof Correspondance; libelle: string; obligatoire: boolean }[] = [
  { cle: 'nom', libelle: 'Nom de l’élève', obligatoire: true },
  { cle: 'prenom', libelle: 'Prénom (si séparé)', obligatoire: false },
  { cle: 'telephone', libelle: 'Téléphone', obligatoire: true },
  { cle: 'matricule', libelle: 'Matricule ou code', obligatoire: false },
]

export function ImportDuTableur({
  dejaSaisis,
  onAjouter,
  onAnnuler,
}: {
  dejaSaisis: EleveSaisi[]
  onAjouter: (eleves: EleveSaisi[]) => void
  onAnnuler: () => void
}) {
  const [tableau, setTableau] = useState<Tableau>()
  const [nomDuFichier, setNomDuFichier] = useState('')
  const [colonnes, setColonnes] = useState<Correspondance>({ nom: null, prenom: null, telephone: null, matricule: null })
  const [avecTitres, setAvecTitres] = useState(true)
  const [lecture, setLecture] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const fichierChoisi = async (ev: ChangeEvent<HTMLInputElement>) => {
    const fichier = ev.target.files?.[0]
    ev.target.value = ''
    if (!fichier) return
    setErreur(undefined)
    setLecture(true)
    try {
      const lu = await lireTableur(fichier)
      if (lu.length === 0) throw new ErreurDeTableur('Ce fichier ne contient aucune ligne.')
      const titres = premiereLigneDeTitres(lu)
      setAvecTitres(titres)
      setColonnes(titres ? devinerLesColonnes(lu[0] ?? []) : { nom: null, prenom: null, telephone: null, matricule: null })
      setTableau(lu)
      setNomDuFichier(fichier.name)
    } catch (cause) {
      setErreur(cause instanceof ErreurDeTableur ? cause.message : 'Ce fichier n’a pas pu être lu.')
    } finally {
      setLecture(false)
    }
  }

  const largeur = useMemo(() => Math.max(0, ...(tableau ?? []).slice(0, 20).map((l) => l.length)), [tableau])
  const titres = (tableau?.[0] ?? []).map((t, i) => (avecTitres && t ? `${lettre(i)} · ${t}` : `Colonne ${lettre(i)}`))

  const lignes = useMemo(() => {
    if (!tableau || colonnes.telephone === null || (colonnes.nom === null && colonnes.prenom === null)) return []
    const deja = new Set(dejaSaisis.map((e) => e.telephone))
    return lignesDuTableur(tableau, colonnes, avecTitres).map((l) =>
      !l.motif && deja.has(l.telephone) ? { ...l, motif: 'doublon' as const } : l,
    )
  }, [tableau, colonnes, avecTitres, dejaSaisis])

  const pretes = lignes.filter((l) => !l.motif)
  const fautives = lignes.filter((l) => l.motif)
  const ignorees = tableau ? Math.max(0, tableau.length - (avecTitres ? 1 : 0) - LIGNES_AU_PLUS) : 0

  if (!tableau) {
    return (
      <div className="ajout-eleves__fiche" role="group" aria-label="Importer un fichier Excel">
        <label className="btn btn--ghost ajout-eleves__fichier">
          <Icon name="upload" size={18} />
          {lecture ? 'Lecture du fichier…' : 'Choisir un fichier Excel (.xlsx) ou .csv'}
          <input
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={lecture}
            onChange={(ev) => void fichierChoisi(ev)}
          />
        </label>
        <span className="muted small">
          Une ligne par élève : son nom, son téléphone et, si vous l’avez, son matricule. Le fichier reste sur votre appareil.
        </span>
        {erreur ? <p className="field__error">{erreur}</p> : null}
        <div className="ajout-eleves__gestes">
          <Button variant="quiet" onClick={onAnnuler}>
            Annuler
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="ajout-eleves__fiche import-tableur" role="group" aria-label="Choisir les colonnes du fichier">
      <p className="small">
        <strong>{nomDuFichier}</strong> · {tableau.length} ligne{tableau.length > 1 ? 's' : ''}. Dites ce que contient
        chaque colonne.
      </p>

      <label className="import-tableur__titres">
        <input type="checkbox" checked={avecTitres} onChange={(e) => setAvecTitres(e.target.checked)} />
        La première ligne contient les titres des colonnes
      </label>

      <div className="import-tableur__choix">
        {CHAMPS.map((champ) => (
          <label key={champ.cle} className="field">
            <span className="field__label">
              {champ.libelle}
              {champ.obligatoire ? '' : ' — facultatif'}
            </span>
            <select
              className="field__input"
              id={`import-${champ.cle}`}
              value={colonnes[champ.cle] ?? ''}
              onChange={(e) =>
                setColonnes({ ...colonnes, [champ.cle]: e.target.value === '' ? null : Number(e.target.value) })
              }
            >
              <option value="">{champ.obligatoire ? 'Choisir une colonne…' : 'Aucune'}</option>
              {Array.from({ length: largeur }, (_, i) => (
                <option key={i} value={i}>
                  {titres[i] ?? `Colonne ${lettre(i)}`}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {/* Les trois premières lignes, pour vérifier d'un coup d'œil. */}
      <div className="import-tableur__apercu">
        <table>
          <thead>
            <tr>
              {Array.from({ length: largeur }, (_, i) => (
                <th key={i} scope="col">
                  {lettre(i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableau.slice(avecTitres ? 1 : 0, (avecTitres ? 1 : 0) + 3).map((l, k) => (
              <tr key={k}>
                {Array.from({ length: largeur }, (_, i) => (
                  <td key={i}>{l[i] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {lignes.length > 0 ? (
        <div className="import-tableur__bilan" aria-live="polite">
          <p>
            <strong>
              {pretes.length} élève{pretes.length > 1 ? 's' : ''} prêt{pretes.length > 1 ? 's' : ''}
            </strong>
            {fautives.length > 0 ? ` · ${fautives.length} ligne${fautives.length > 1 ? 's' : ''} à corriger` : ''}
          </p>
          {fautives.length > 0 ? (
            <>
              <ul className="import-tableur__fautes">
                {fautives.slice(0, 8).map((l) => (
                  <li key={l.ligne}>
                    Ligne {l.ligne} · {`${l.prenom} ${l.nom}`.trim() || 'sans nom'} : {l.motif}
                    {l.motif === 'numéro illisible' && l.brut ? ` (${l.brut})` : ''}
                  </li>
                ))}
              </ul>
              <p className="muted small">
                Corrigez ces lignes dans votre fichier puis importez-le à nouveau, ou ajoutez ces élèves un par un.
                {fautives.some((l) => /e\+/i.test(l.brut))
                  ? ' Un numéro comme 2,24622E+11 a perdu des chiffres : mettez la colonne au format Texte dans Excel.'
                  : ''}
              </p>
            </>
          ) : null}
          {ignorees > 0 ? (
            <p className="muted small">
              {ignorees} ligne{ignorees > 1 ? 's' : ''} au-delà des {LIGNES_AU_PLUS} premières : importez-les dans un second fichier.
            </p>
          ) : null}
          {pretes.length > 0 ? (
            <ul className="import-tableur__exemples" aria-label="Premiers élèves lus">
              {pretes.slice(0, 3).map((l) => (
                <li key={l.ligne} className="muted small">
                  {`${l.prenom} ${l.nom}`.trim()} · {numeroEnForme(l.telephone)}
                  {l.matricule ? ` · ${l.matricule}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="muted small">Choisissez au moins la colonne du nom et celle du téléphone.</p>
      )}

      <div className="ajout-eleves__gestes">
        <Button variant="quiet" onClick={onAnnuler}>
          Annuler
        </Button>
        <Button
          variant="ghost"
          disabled={pretes.length === 0}
          onClick={() =>
            onAjouter(
              pretes.map((l) => ({ nom: l.nom, prenom: l.prenom, telephone: l.telephone, matricule: l.matricule || undefined })),
            )
          }
        >
          {pretes.length === 1 ? 'Ajouter cet élève' : pretes.length > 1 ? `Ajouter les ${pretes.length} élèves` : 'Ajouter les élèves'}
        </Button>
      </div>
    </div>
  )
}

// Utilisé par les épreuves : la lettre d'une colonne et son index se répondent.
export const lettreDeColonne = lettre
export const indexDeLettre = indexDeColonne
