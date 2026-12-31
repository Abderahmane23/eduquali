import { useState } from 'react'

import { numeroEnForme, numeroNational } from '../api/numero'
import { lireListeCollee } from '../lib/liste-collee'
import { ImportDuTableur } from './ImportDuTableur'
import { pret, rangeesDeLaListe, type EleveSaisi } from './SaisieDesEleves'
import { Button, Icon } from './ui'

/**
 * Ajouter des élèves, sans formulaire avant qu'on le demande (28/12).
 *
 * Demande du propriétaire : « on peut importer une liste ou en ajouter un par
 * un, mais aucun autre formulaire ne doit apparaître tant qu'on n'a pas
 * cliqué sur ajouter ; éviter les doubles formulaires ». La saisie d'avant
 * ouvrait toujours une rangée vide, sous un formulaire déjà long.
 *
 * Trois boutons, et un seul s'ouvre à la fois :
 *   * « Ajouter un élève » : une petite fiche (nom, prénom, téléphone) ; une
 *     fois ajouté, l'élève devient une carte et la fiche se referme ;
 *   * « Importer un fichier Excel » (31/12) : un .xlsx ou un .csv, dont on
 *     choisit les colonnes — nom, prénom, téléphone, matricule ;
 *   * « Coller une liste » : un nom et un numéro par ligne.
 * Les élèves ajoutés s'empilent en cartes, chacune avec « Retirer ».
 */
export function AjoutDesEleves({
  eleves,
  onChange,
}: {
  eleves: EleveSaisi[]
  onChange: (eleves: EleveSaisi[]) => void
}) {
  const [ouvert, setOuvert] = useState<'un' | 'excel' | 'liste' | null>(null)
  const [fiche, setFiche] = useState<EleveSaisi>({ nom: '', prenom: '', telephone: '' })
  const [colle, setColle] = useState('')
  const [erreur, setErreur] = useState<string>()

  const numeroFaux = fiche.telephone.trim() !== '' && numeroNational(fiche.telephone).length !== 9

  const ajouterUn = () => {
    if (!pret(fiche)) {
      setErreur('Un nom et un numéro de neuf chiffres, comme 620 12 34 56.')
      return
    }
    onChange([...eleves, { ...fiche, telephone: numeroNational(fiche.telephone) }])
    setFiche({ nom: '', prenom: '', telephone: '' })
    setErreur(undefined)
    setOuvert(null)
  }

  const lireLaListe = (texte: string) => {
    const lues = rangeesDeLaListe(texte).filter(pret)
    if (lues.length === 0) {
      setErreur('Aucune ligne lue : un nom et un numéro par ligne.')
      return
    }
    onChange([...eleves, ...lues])
    setColle('')
    setErreur(undefined)
    setOuvert(null)
  }

  return (
    <div className="ajout-eleves">
      {eleves.length > 0 ? (
        <ul className="ajout-eleves__liste" aria-label="Élèves à ajouter">
          {eleves.map((e, i) => (
            <li key={`${e.telephone}-${i}`} className="ajout-eleves__carte">
              <span className="ajout-eleves__initiales" aria-hidden="true">
                {`${e.prenom[0] ?? ''}${e.nom[0] ?? ''}`.toUpperCase() || '?'}
              </span>
              <span className="ajout-eleves__qui">
                <strong>{`${e.prenom} ${e.nom}`.trim()}</strong>
                <span className="muted small">
                  {numeroEnForme(e.telephone)}
                  {e.matricule ? ` · ${e.matricule}` : ''}
                </span>
              </span>
              <button
                type="button"
                className="iconbtn"
                aria-label={`Retirer ${`${e.prenom} ${e.nom}`.trim()}`}
                onClick={() => onChange(eleves.filter((_, k) => k !== i))}
              >
                <Icon name="close" size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {ouvert === 'un' ? (
        <div className="ajout-eleves__fiche" role="group" aria-label="Un élève">
          <div className="ajout-eleves__champs">
            <input
              className="field__input"
              aria-label="Nom"
              placeholder="Nom"
              autoComplete="off"
              maxLength={60}
              value={fiche.nom}
              onChange={(ev) => setFiche({ ...fiche, nom: ev.target.value })}
              autoFocus
            />
            <input
              className="field__input"
              aria-label="Prénom"
              placeholder="Prénom"
              autoComplete="off"
              maxLength={60}
              value={fiche.prenom}
              onChange={(ev) => setFiche({ ...fiche, prenom: ev.target.value })}
            />
            <input
              className="field__input"
              aria-label="Téléphone"
              aria-invalid={numeroFaux || undefined}
              placeholder="620 00 00 00"
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              value={numeroEnForme(fiche.telephone)}
              onChange={(ev) => setFiche({ ...fiche, telephone: ev.target.value })}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault()
                  ajouterUn()
                }
              }}
            />
          </div>
          <div className="ajout-eleves__gestes">
            <Button variant="quiet" onClick={() => { setOuvert(null); setErreur(undefined) }}>
              Annuler
            </Button>
            <Button variant="ghost" onClick={ajouterUn}>
              Ajouter cet élève
            </Button>
          </div>
        </div>
      ) : null}

      {ouvert === 'excel' ? (
        <ImportDuTableur
          dejaSaisis={eleves}
          onAnnuler={() => setOuvert(null)}
          onAjouter={(lus) => {
            onChange([...eleves, ...lus])
            setErreur(undefined)
            setOuvert(null)
          }}
        />
      ) : null}

      {ouvert === 'liste' ? (
        <div className="ajout-eleves__fiche" role="group" aria-label="Coller une liste">
          <span className="muted small">Un nom et un numéro par ligne.</span>
          <textarea
            className="field__input"
            rows={4}
            aria-label="Liste des élèves : un nom et un numéro par ligne"
            value={colle}
            onChange={(ev) => setColle(ev.target.value)}
            placeholder={'Mamadou Barry, 620 12 12 12\nAïssatou Diallo 621 00 00 00'}
          />
          <div className="ajout-eleves__gestes">
            <Button variant="quiet" onClick={() => { setOuvert(null); setErreur(undefined) }}>
              Annuler
            </Button>
            <Button variant="ghost" disabled={lireListeCollee(colle).length === 0} onClick={() => lireLaListe(colle)}>
              Lire la liste
            </Button>
          </div>
        </div>
      ) : null}

      {erreur ? <p className="field__error">{erreur}</p> : null}

      {ouvert === null ? (
        <div className="ajout-eleves__gestes ajout-eleves__gestes--depart">
          <Button variant="ghost" onClick={() => setOuvert('un')}>
            <Icon name="plus" size={18} />
            Ajouter un élève
          </Button>
          <Button variant="ghost" onClick={() => setOuvert('excel')}>
            <Icon name="upload" size={18} />
            Importer un fichier Excel
          </Button>
          <Button variant="quiet" onClick={() => setOuvert('liste')}>
            Coller une liste
          </Button>
        </div>
      ) : null}
    </div>
  )
}
