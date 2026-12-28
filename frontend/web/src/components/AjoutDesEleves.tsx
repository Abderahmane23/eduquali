import { useState, type ChangeEvent } from 'react'

import { numeroEnForme, numeroNational } from '../api/numero'
import { lireListeCollee } from '../lib/liste-collee'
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
 * Deux boutons, et un seul des deux s'ouvre à la fois :
 *   * « Ajouter un élève » : une petite fiche (nom, prénom, téléphone) ; une
 *     fois ajouté, l'élève devient une carte et la fiche se referme ;
 *   * « Importer une liste » : un fichier .csv ou .txt, ou une liste collée,
 *     un nom et un numéro par ligne.
 * Les élèves ajoutés s'empilent en cartes, chacune avec « Retirer ».
 */
export function AjoutDesEleves({
  eleves,
  onChange,
}: {
  eleves: EleveSaisi[]
  onChange: (eleves: EleveSaisi[]) => void
}) {
  const [ouvert, setOuvert] = useState<'un' | 'liste' | null>(null)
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

  const fichierChoisi = (ev: ChangeEvent<HTMLInputElement>) => {
    const fichier = ev.target.files?.[0]
    ev.target.value = ''
    if (!fichier) return
    if (fichier.size > 512_000) {
      setErreur('Ce fichier est trop lourd : 500 Ko au plus.')
      return
    }
    const lecteur = new FileReader()
    lecteur.onload = () => lireLaListe(String(lecteur.result ?? ''))
    lecteur.onerror = () => setErreur('Ce fichier n’a pas pu être lu.')
    lecteur.readAsText(fichier)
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
                <span className="muted small">{numeroEnForme(e.telephone)}</span>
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

      {ouvert === 'liste' ? (
        <div className="ajout-eleves__fiche" role="group" aria-label="Importer une liste">
          <label className="btn btn--ghost ajout-eleves__fichier">
            <Icon name="upload" size={18} />
            Choisir un fichier .csv ou .txt
            <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={fichierChoisi} />
          </label>
          <span className="muted small">Ou collez la liste : un nom et un numéro par ligne.</span>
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
          <Button variant="ghost" onClick={() => setOuvert('liste')}>
            <Icon name="upload" size={18} />
            Importer une liste
          </Button>
        </div>
      ) : null}
    </div>
  )
}
