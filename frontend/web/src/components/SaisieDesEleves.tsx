import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { numeroEnForme, numeroNational } from '../api/numero'
import { lireListeCollee } from '../lib/liste-collee'
import { Button, Icon } from './ui'

/**
 * Ajouter des élèves à une classe, un par rangée (25/12).
 *
 * Demande du propriétaire : « champs distincts (Nom, prénom, téléphone), plus
 * un bouton « Ajouter » pour le suivant ». La liste collée d'avant restait la
 * seule porte : un directeur qui n'avait pas de tableur tapait « nom, numéro »
 * à la main, ligne après ligne, sans savoir ce qui serait lu.
 *
 * Les champs se suivent au clavier : Entrée passe au champ suivant, et sur le
 * téléphone de la dernière rangée, ouvre la rangée suivante. Coller une liste
 * reste possible : elle remplit les rangées, qu'on relit avant d'ajouter.
 */
export interface EleveSaisi {
  nom: string
  prenom: string
  telephone: string
  /** Le matricule ou le code de l'élève dans l'établissement (31/12), s'il en a un. */
  matricule?: string
}

const vide = (): EleveSaisi => ({ nom: '', prenom: '', telephone: '' })
const estVide = (e: EleveSaisi) => !e.nom.trim() && !e.prenom.trim() && !e.telephone.trim()
const numeroJuste = (e: EleveSaisi) => numeroNational(e.telephone).length === 9

/** Une rangée prête : un nom ou un prénom, et un numéro guinéen de neuf chiffres. */
export const pret = (e: EleveSaisi) => Boolean(e.nom.trim() || e.prenom.trim()) && numeroJuste(e)

/** Ce que le serveur attend : le nom complet, prénom d'abord, le numéro, et le matricule s'il y en a un. */
export function aEnvoyer(eleves: EleveSaisi[]): { nom: string; numero: string; matricule?: string }[] {
  return eleves.filter(pret).map((e) => ({
    nom: `${e.prenom.trim()} ${e.nom.trim()}`.trim(),
    numero: numeroNational(e.telephone),
    ...(e.matricule?.trim() ? { matricule: e.matricule.trim().slice(0, 40) } : {}),
  }))
}

/** Une liste collée devient des rangées : le dernier mot du nom est le nom de famille. */
export function rangeesDeLaListe(texte: string): EleveSaisi[] {
  return lireListeCollee(texte).map((l) => {
    const mots = l.nom.trim().split(/\s+/)
    const nom = mots.length > 1 ? mots[mots.length - 1]! : (mots[0] ?? '')
    const prenom = mots.length > 1 ? mots.slice(0, -1).join(' ') : ''
    return { nom, prenom, telephone: numeroNational(l.numero) || l.numero }
  })
}

export function SaisieDesEleves({
  eleves,
  onChange,
}: {
  eleves: EleveSaisi[]
  onChange: (eleves: EleveSaisi[]) => void
}) {
  const racine = useRef<HTMLDivElement>(null)
  const [aFocaliser, setAFocaliser] = useState<number | null>(null)
  const [coller, setColler] = useState(false)
  const [colle, setColle] = useState('')
  const rangees = eleves.length > 0 ? eleves : [vide()]

  // Une rangée ouverte reçoit le curseur sur son premier champ.
  useEffect(() => {
    if (aFocaliser === null) return
    racine.current?.querySelector<HTMLInputElement>(`[data-rang="${aFocaliser}"][data-champ="0"]`)?.focus()
    setAFocaliser(null)
  }, [aFocaliser, eleves.length])

  const changer = (i: number, champ: keyof EleveSaisi, valeur: string) =>
    onChange(rangees.map((e, k) => (k === i ? { ...e, [champ]: valeur } : e)))

  const ajouter = () => {
    onChange([...rangees, vide()])
    setAFocaliser(rangees.length)
  }

  const retirer = (i: number) => {
    const suite = rangees.filter((_, k) => k !== i)
    onChange(suite.length > 0 ? suite : [vide()])
  }

  // Entrée : le champ suivant ; au bout de la dernière rangée, une rangée neuve.
  const suivant = (ev: KeyboardEvent<HTMLInputElement>, i: number, champ: number) => {
    if (ev.key !== 'Enter') return
    ev.preventDefault()
    if (champ < 2) {
      racine.current?.querySelector<HTMLInputElement>(`[data-rang="${i}"][data-champ="${champ + 1}"]`)?.focus()
    } else if (i === rangees.length - 1) {
      if (!estVide(rangees[i]!)) ajouter()
    } else {
      setAFocaliser(i + 1)
    }
  }

  const prets = rangees.filter(pret).length

  return (
    <div className="saisie-eleves" ref={racine}>
      <div className="saisie-eleves__tete" aria-hidden="true">
        <span>Nom</span>
        <span>Prénom</span>
        <span>Téléphone</span>
      </div>
      <ol className="saisie-eleves__liste">
        {rangees.map((e, i) => {
          const faux = e.telephone.trim() !== '' && !numeroJuste(e)
          return (
            <li key={i} className="saisie-eleves__rangee" role="group" aria-label={`Élève ${i + 1}`}>
              <input
                className="field__input"
                data-rang={i}
                data-champ={0}
                aria-label={`Nom de l’élève ${i + 1}`}
                placeholder="Nom"
                autoComplete="off"
                maxLength={60}
                value={e.nom}
                onChange={(ev) => changer(i, 'nom', ev.target.value)}
                onKeyDown={(ev) => suivant(ev, i, 0)}
              />
              <input
                className="field__input"
                data-rang={i}
                data-champ={1}
                aria-label={`Prénom de l’élève ${i + 1}`}
                placeholder="Prénom"
                autoComplete="off"
                maxLength={60}
                value={e.prenom}
                onChange={(ev) => changer(i, 'prenom', ev.target.value)}
                onKeyDown={(ev) => suivant(ev, i, 1)}
              />
              <input
                className="field__input"
                data-rang={i}
                data-champ={2}
                aria-label={`Téléphone de l’élève ${i + 1}`}
                aria-invalid={faux || undefined}
                placeholder="620 00 00 00"
                inputMode="tel"
                autoComplete="off"
                maxLength={20}
                value={numeroEnForme(e.telephone)}
                onChange={(ev) => changer(i, 'telephone', ev.target.value)}
                onKeyDown={(ev) => suivant(ev, i, 2)}
              />
              <button
                type="button"
                className="iconbtn saisie-eleves__retirer"
                aria-label={`Retirer l’élève ${i + 1}`}
                onClick={() => retirer(i)}
              >
                <Icon name="close" size={18} />
              </button>
              {faux ? <span className="field__error saisie-eleves__erreur">Neuf chiffres, comme 620 12 34 56.</span> : null}
            </li>
          )
        })}
      </ol>
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={ajouter}>
          <Icon name="plus" size={18} />
          Ajouter
        </Button>
        <Button variant="quiet" onClick={() => setColler(!coller)} aria-expanded={coller}>
          Coller une liste
        </Button>
        <span className="faint micro saisie-eleves__compte">
          {prets} élève{prets > 1 ? 's' : ''} prêt{prets > 1 ? 's' : ''}
        </span>
      </div>
      {coller ? (
        <div className="stack stack--tight">
          <textarea
            className="field__input"
            rows={4}
            aria-label="Liste des élèves à coller : un nom et un numéro par ligne"
            value={colle}
            onChange={(ev) => setColle(ev.target.value)}
            placeholder={'Mamadou Barry, 620 12 12 12\nAïssatou Diallo 621 00 00 00'}
          />
          <div>
            <Button
              variant="ghost"
              disabled={lireListeCollee(colle).length === 0}
              onClick={() => {
                onChange([...rangees.filter((r) => !estVide(r)), ...rangeesDeLaListe(colle)])
                setColle('')
                setColler(false)
              }}
            >
              Remplir les rangées
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
