import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { PageHead } from '../components/kit'
import { VuesDuCours } from '../components/VuesDuCours'
import { Banner, Button, Chip, Skeleton } from '../components/ui'
import { COULEUR_DE_LA_MATIERE, chargerIndex, chargerMatiere, noter, progresDe } from '../lecons/chargement'
import type { Chapitre, Exercice } from '../lecons/types'
import { LABOS } from '../labo/defis'
import { useAsync } from '../lib/useAsync'

/**
 * L'onglet « Cours » (28/12) : tous les cours de 10e année, à lire.
 *
 * Demande du propriétaire : les sections classées par matière ; chaque cours
 * en chapitres, en lecture libre comme un blog ; tout en bas, les boutons pour
 * faire les exercices. Les cours vidéo (la « Biblio ») sont à un toucher, dans
 * le même onglet.
 */
export function Lecons() {
  const index = useAsync(() => chargerIndex(), [])
  const [matiere, setMatiere] = useState<string | null>(null)
  const matieres = index.data?.matieres ?? []
  const affichees = matiere ? matieres.filter((m) => m.id === matiere) : matieres

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Cours" sur="10e année" />
      <VuesDuCours actuelle="lire" />
      {index.error ? <Banner tone="ko">{index.error}</Banner> : null}
      {index.loading && !index.data ? <Skeleton height={72} count={4} /> : null}

      {matieres.length > 0 ? (
        <div className="lecons__filtres" role="group" aria-label="Matière">
          <button type="button" className="lecons__filtre" aria-pressed={matiere === null} onClick={() => setMatiere(null)}>
            Toutes
          </button>
          {matieres.map((m) => (
            <button
              key={m.id}
              type="button"
              className="lecons__filtre"
              aria-pressed={matiere === m.id}
              data-matiere={COULEUR_DE_LA_MATIERE[m.id] ?? 'autre'}
              onClick={() => setMatiere(m.id)}
            >
              {m.nom}
            </button>
          ))}
        </div>
      ) : null}

      {affichees.map((m) => (
        <section key={m.id} className="lecons__matiere" aria-labelledby={`matiere-${m.id}`}>
          <h2 id={`matiere-${m.id}`} className="section-title">
            {m.nom} · {m.chapitres.length} chapitre{m.chapitres.length > 1 ? 's' : ''}
          </h2>
          <ol className="lecons__liste">
            {m.chapitres.map((c, i) => {
              const p = progresDe(m.id, c.id)
              return (
                <li key={c.id}>
                  <Link
                    className="lecons__chapitre"
                    to={`/lecons/${m.id}/${c.id}`}
                    data-matiere={COULEUR_DE_LA_MATIERE[m.id] ?? 'autre'}
                  >
                    <span className="lecons__rang" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="lecons__texte">
                      <strong>{c.titre}</strong>
                      <span className="muted small">{c.resume}</span>
                    </span>
                    <span className="lecons__etat">
                      {p.sur ? <Chip tone="ok">{`${p.score ?? 0}/${p.sur}`}</Chip> : p.lu ? <Chip tone="violette">Lu</Chip> : null}
                      <span className="muted small">{c.duree} min</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

/** Le chapitre et sa place : le précédent et le suivant, dans la matière. */
function useChapitre() {
  const { matiere = '', chapitre = '' } = useParams()
  const cours = useAsync(() => chargerMatiere(matiere), [matiere])
  const liste = cours.data?.chapitres ?? []
  const rang = liste.findIndex((c) => c.id === chapitre)
  return {
    matiere,
    cours,
    chapitre: rang >= 0 ? liste[rang] : undefined,
    suivant: rang >= 0 ? liste[rang + 1] : undefined,
    introuvable: Boolean(cours.data) && rang < 0,
  }
}

/** Un chapitre, en lecture libre : les sections, l'essentiel, puis les exercices. */
export function LeconChapitre() {
  const { matiere, cours, chapitre, suivant, introuvable } = useChapitre()

  // Arrivé au bas de la page, le chapitre compte comme lu.
  useEffect(() => {
    if (!chapitre) return
    const fin = document.getElementById('fin-du-chapitre')
    if (!fin || typeof IntersectionObserver === 'undefined') return
    const vigie = new IntersectionObserver((entrees) => {
      if (entrees.some((e) => e.isIntersecting)) noter(matiere, chapitre.id, { lu: true })
    })
    vigie.observe(fin)
    return () => vigie.disconnect()
  }, [matiere, chapitre])

  if (cours.loading && !cours.data) return <div className="screen"><Skeleton height={320} count={1} /></div>
  if (cours.error) return <div className="screen"><Banner tone="ko">{cours.error}</Banner></div>
  if (introuvable || !chapitre) {
    return (
      <div className="screen stack">
        <Banner tone="attente">Ce chapitre n’existe pas, ou plus.</Banner>
        <Link className="btn btn--ghost" to="/lecons">Revenir aux cours</Link>
      </div>
    )
  }

  const labo = chapitre.labo ? LABOS.find((l) => l.id === chapitre.labo) : undefined
  return (
    <article className="screen lecon" data-matiere={COULEUR_DE_LA_MATIERE[matiere] ?? 'autre'}>
      <PageHead title={chapitre.titre} sur={`${cours.data?.nom ?? ''} · ${chapitre.duree} min de lecture`} onBack />
      <p className="lecon__resume">{chapitre.resume}</p>

      {chapitre.sections.map((s) => (
        <section key={s.titre} className="lecon__section">
          <h2 className="lecon__titre">{s.titre}</h2>
          {s.paragraphes.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {s.formule ? <p className="lecon__formule">{s.formule}</p> : null}
          {s.exemple ? <Exemple enonce={s.exemple.enonce} solution={s.exemple.solution} /> : null}
        </section>
      ))}

      <section className="lecon__a-retenir" aria-labelledby="a-retenir">
        <h2 id="a-retenir" className="lecon__titre">À retenir</h2>
        <ul>
          {chapitre.aRetenir.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      </section>

      <div id="fin-du-chapitre" className="lecon__actions">
        <Link className="btn btn--primary" to={`/lecons/${matiere}/${chapitre.id}/exercices`}>
          Faire les {chapitre.exercices.length} exercices
        </Link>
        {labo ? (
          <Link className="btn btn--ghost" to={`/labo?labo=${labo.id}`}>
            Ouvrir le labo · {labo.court}
          </Link>
        ) : null}
        <Link className="btn btn--ghost" to="/assistant">
          Poser une question à l’assistant
        </Link>
        {suivant ? (
          <Link className="lien-bouton" to={`/lecons/${matiere}/${suivant.id}`}>
            Chapitre suivant : {suivant.titre}
          </Link>
        ) : null}
      </div>
    </article>
  )
}

/** Un exemple résolu : l'énoncé, puis la solution à la demande. */
function Exemple({ enonce, solution }: { enonce: string; solution: string[] }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="lecon__exemple">
      <p>
        <strong>Exemple.</strong> {enonce}
      </p>
      {ouvert ? (
        <ol className="lecon__solution">
          {solution.map((etape, i) => (
            <li key={i}>{etape}</li>
          ))}
        </ol>
      ) : (
        <button type="button" className="lien-bouton" onClick={() => setOuvert(true)}>
          Voir la solution
        </button>
      )}
    </div>
  )
}

/** Les exercices d'un chapitre : une réponse, la correction tout de suite. */
export function LeconExercices() {
  const { matiere, cours, chapitre, suivant } = useChapitre()
  const [reponses, setReponses] = useState<Record<number, number>>({})
  const [tour, setTour] = useState(0)

  if (cours.loading && !cours.data) return <div className="screen"><Skeleton height={320} count={1} /></div>
  if (cours.error) return <div className="screen"><Banner tone="ko">{cours.error}</Banner></div>
  if (!chapitre) {
    return (
      <div className="screen stack">
        <Banner tone="attente">Ces exercices n’existent pas, ou plus.</Banner>
        <Link className="btn btn--ghost" to="/lecons">Revenir aux cours</Link>
      </div>
    )
  }

  const total = chapitre.exercices.length
  const faits = Object.keys(reponses).length
  const justes = chapitre.exercices.filter((e, i) => reponses[i] === e.bonne).length
  const fini = faits === total

  const repondre = (i: number, choix: number) => {
    if (reponses[i] !== undefined) return
    const suite = { ...reponses, [i]: choix }
    setReponses(suite)
    if (Object.keys(suite).length === total) {
      const score = chapitre.exercices.filter((e, k) => suite[k] === e.bonne).length
      noter(matiere, chapitre.id, { lu: true, score, sur: total })
    }
  }

  return (
    <div className="screen lecon stack stack--loose" data-matiere={COULEUR_DE_LA_MATIERE[matiere] ?? 'autre'}>
      <PageHead title="Exercices" sur={chapitre.titre} onBack />
      {chapitre.exercices.map((e, i) => (
        <ExerciceQcm key={`${tour}-${i}`} rang={i + 1} exercice={e} choisi={reponses[i]} onChoisir={(c) => repondre(i, c)} />
      ))}
      {fini ? (
        <section className="exercices__fin" aria-live="polite">
          <p className="exercices__score">
            {justes} sur {total}
          </p>
          <p className="muted">
            {justes === total
              ? 'Tout est juste. Le chapitre est acquis.'
              : 'Relisez la correction des réponses fausses, puis refaites les exercices.'}
          </p>
          <div className="gestes">
            <Button variant="ghost" onClick={() => { setReponses({}); setTour((t) => t + 1) }}>
              Refaire les exercices
            </Button>
            {suivant ? (
              <Link className="btn btn--primary" to={`/lecons/${matiere}/${suivant.id}`}>
                Chapitre suivant
              </Link>
            ) : (
              <Link className="btn btn--primary" to="/lecons">
                Revenir aux cours
              </Link>
            )}
          </div>
        </section>
      ) : (
        <p className="muted small">
          {faits} sur {total} répondus. La correction s’affiche à chaque réponse.
        </p>
      )}
    </div>
  )
}

function ExerciceQcm({
  rang,
  exercice,
  choisi,
  onChoisir,
}: {
  rang: number
  exercice: Exercice
  choisi: number | undefined
  onChoisir: (choix: number) => void
}) {
  const repondu = choisi !== undefined
  return (
    <section className="card exercice" aria-labelledby={`exercice-${rang}`}>
      <p id={`exercice-${rang}`} className="exercice__question">
        <span className="exercice__rang">{rang}.</span> {exercice.question}
      </p>
      <div className="exercice__choix" role="group" aria-label={`Réponses de l’exercice ${rang}`}>
        {exercice.choix.map((texte, k) => {
          const etat = !repondu ? undefined : k === exercice.bonne ? 'juste' : k === choisi ? 'faux' : undefined
          return (
            <button
              key={k}
              type="button"
              className={`exercice__reponse${etat ? ` exercice__reponse--${etat}` : ''}`}
              aria-pressed={choisi === k}
              disabled={repondu}
              onClick={() => onChoisir(k)}
            >
              {texte}
            </button>
          )
        })}
      </div>
      {repondu ? (
        <p className="exercice__correction" role="status">
          <strong>{choisi === exercice.bonne ? 'Juste.' : 'Pas tout à fait.'}</strong> {exercice.explication}
        </p>
      ) : null}
    </section>
  )
}

export type { Chapitre }
