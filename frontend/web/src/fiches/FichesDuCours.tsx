import { useState, type CSSProperties } from 'react'

import type { ContenuDesFiches } from '../api/server'
import { MotDeChouette } from '../components/Chouette'
import { celebrer, vibrer } from '../components/Reussite'

/**
 * Les fiches d'un cours, en quatre onglets (21/12, lot 3) : la carte
 * mentale, les fiches recto-verso, le QCM et le résumé.
 *
 * Le même lecteur sert la Biblio de l'élève et l'exemple du site public
 * (`exemple`), marqué comme tel : on y voit ce qu'on obtiendra.
 */
type Onglet = 'carte' | 'fiches' | 'qcm' | 'resume'

const ONGLETS: { id: Onglet; mot: string }[] = [
  { id: 'carte', mot: 'Carte mentale' },
  { id: 'fiches', mot: 'Fiches' },
  { id: 'qcm', mot: 'QCM' },
  { id: 'resume', mot: 'Résumé' },
]

export function FichesDuCours({ contenu, exemple = false }: { contenu: ContenuDesFiches; exemple?: boolean }) {
  const [onglet, setOnglet] = useState<Onglet>('carte')
  return (
    <section className="fiches-cours" aria-label={`Fiches : ${contenu.titre}`}>
      <header className="fiches-cours__tete">
        <div>
          <h2 className="fiches-cours__titre">{contenu.titre}</h2>
          {contenu.matiere ? <span className="small muted">{contenu.matiere}</span> : null}
        </div>
        {exemple ? <span className="fiches-cours__exemple">Exemple</span> : null}
      </header>
      <div className="fiches-cours__onglets" role="tablist" aria-label="Façons de réviser">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={o.id === onglet}
            className="fiches-cours__onglet"
            onClick={() => setOnglet(o.id)}
          >
            {o.mot}
          </button>
        ))}
      </div>
      <div className="fiches-cours__corps" role="tabpanel">
        {onglet === 'carte' && <CarteMentale carte={contenu.carte} />}
        {onglet === 'fiches' && <Fiches fiches={contenu.fiches} />}
        {onglet === 'qcm' && <Qcm qcm={contenu.qcm} />}
        {onglet === 'resume' && <Resume texte={contenu.resume} />}
      </div>
    </section>
  )
}

/* --- La carte mentale : la notion au centre, ses branches autour -------- */

const TEINTES = ['violette', 'vert', 'rouge', 'or', 'bronze', 'platine'] as const

function CarteMentale({ carte }: { carte: ContenuDesFiches['carte'] }) {
  const [choisie, setChoisie] = useState<number | null>(null)
  const n = carte.branches.length
  // Les branches sur une ellipse, la première en haut.
  const position = (i: number) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2
    return { x: 50 + 36 * Math.cos(angle), y: 50 + 38 * Math.sin(angle) }
  }
  const branche = choisie === null ? null : carte.branches[choisie]
  return (
    <div className="carte-mentale">
      <div className="carte-mentale__plan">
        <svg className="carte-mentale__liens" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {carte.branches.map((_, i) => {
            const p = position(i)
            return (
              <path
                key={i}
                className={`carte-mentale__lien carte-mentale__lien--${TEINTES[i % TEINTES.length]}`}
                d={`M50 50Q${(50 + p.x) / 2 + (p.y - 50) * 0.15} ${(50 + p.y) / 2 - (p.x - 50) * 0.15} ${p.x} ${p.y}`}
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>
        <span className="carte-mentale__centre">{carte.centre}</span>
        {carte.branches.map((b, i) => {
          const p = position(i)
          return (
            <button
              key={b.titre}
              type="button"
              className={`carte-mentale__bulle carte-mentale__bulle--${TEINTES[i % TEINTES.length]}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, '--rang': i } as CSSProperties}
              aria-pressed={choisie === i}
              onClick={() => setChoisie(choisie === i ? null : i)}
            >
              {b.titre}
            </button>
          )
        })}
      </div>
      {branche ? (
        <div className="carte-mentale__detail" aria-live="polite">
          <strong>{branche.titre}</strong>
          <ul>
            {branche.idees.map((idee) => (
              <li key={idee}>{idee}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="muted small carte-mentale__aide">Touchez une bulle pour la déplier.</p>
      )}
    </div>
  )
}

/* --- Les fiches recto-verso -------------------------------------------- */

function Fiches({ fiches }: { fiches: ContenuDesFiches['fiches'] }) {
  const [i, setI] = useState(0)
  const [verso, setVerso] = useState(false)
  const fiche = fiches[i]
  if (!fiche) return null
  const aller = (pas: number) => {
    setVerso(false)
    setI((i + pas + fiches.length) % fiches.length)
  }
  return (
    <div className="fiche-flip">
      <button
        type="button"
        className={`fiche-flip__carte${verso ? ' fiche-flip__carte--verso' : ''}`}
        onClick={() => setVerso(!verso)}
        aria-label={verso ? `Réponse : ${fiche.verso}. Retourner` : `Question : ${fiche.recto}. Retourner pour voir la réponse`}
      >
        <span className="fiche-flip__face fiche-flip__face--recto" aria-hidden={verso}>
          <span className="fiche-flip__etiquette">Question</span>
          {fiche.recto}
        </span>
        <span className="fiche-flip__face fiche-flip__face--verso" aria-hidden={!verso}>
          <span className="fiche-flip__etiquette">Réponse</span>
          {fiche.verso}
        </span>
      </button>
      <div className="fiche-flip__nav">
        <button type="button" className="btn btn--ghost" onClick={() => aller(-1)}>Précédente</button>
        <span className="fiche-flip__compte">{i + 1} sur {fiches.length}</span>
        <button type="button" className="btn btn--primary" onClick={() => aller(1)}>Suivante</button>
      </div>
    </div>
  )
}

/* --- Le QCM ------------------------------------------------------------- */

function Qcm({ qcm }: { qcm: ContenuDesFiches['qcm'] }) {
  const [i, setI] = useState(0)
  const [choix, setChoix] = useState<number | null>(null)
  const [justes, setJustes] = useState(0)
  const fini = i >= qcm.length
  if (fini) {
    const bien = justes * 2 >= qcm.length
    return (
      <div className="qcm-cours">
        <MotDeChouette
          pose={bien ? 'bravo' : 'courage'}
          action={
            <button type="button" className="btn btn--ghost" onClick={() => { setI(0); setChoix(null); setJustes(0) }}>
              Recommencer
            </button>
          }
        >
          {justes} sur {qcm.length}. {bien ? 'Bien joué.' : 'Relisez les fiches, puis retentez.'}
        </MotDeChouette>
      </div>
    )
  }
  const q = qcm[i]!
  const repondre = (k: number) => {
    if (choix !== null) return
    setChoix(k)
    if (k === q.juste) {
      setJustes(justes + 1)
      vibrer(30)
      if (i === qcm.length - 1 && (justes + 1) * 2 >= qcm.length) void celebrer({ leger: true })
    }
  }
  return (
    <div className="qcm-cours">
      <p className="qcm-cours__rang small muted">Question {i + 1} sur {qcm.length}</p>
      <p className="qcm-cours__question">{q.question}</p>
      <div className="qcm-cours__reponses">
        {q.reponses.map((r, k) => (
          <button
            key={r}
            type="button"
            className="question-du-jour__reponse"
            data-etat={choix === null ? 'libre' : k === q.juste ? 'vraie' : k === choix ? 'fausse' : 'neutre'}
            disabled={choix !== null}
            onClick={() => repondre(k)}
          >
            {r}
          </button>
        ))}
      </div>
      {choix !== null ? (
        <div className="qcm-cours__suite" role="status">
          <p className="qcm-cours__verdict">{choix === q.juste ? 'Juste.' : 'Ce n’est pas ça.'}</p>
          {q.explication ? <p className="small">{q.explication}</p> : null}
          <button type="button" className="btn btn--primary" onClick={() => { setI(i + 1); setChoix(null) }}>
            {i + 1 >= qcm.length ? 'Voir le score' : 'Question suivante'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/* --- Le résumé ---------------------------------------------------------- */

function Resume({ texte }: { texte: string }) {
  return (
    <div className="resume-cours">
      {texte.split(/\n+/).filter(Boolean).map((paragraphe, k) => (
        <p key={k}>{paragraphe}</p>
      ))}
    </div>
  )
}
