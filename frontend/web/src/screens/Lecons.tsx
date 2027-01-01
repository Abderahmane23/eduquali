import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { coursEcrits, serveurDisponible } from '../api/server'
import { useSession } from '../app/session'
import { CarteDeLecon } from '../components/CarteDeLecon'
import { PageHead } from '../components/kit'
import { VuesDuCours } from '../components/VuesDuCours'
import { Banner, Button, Skeleton } from '../components/ui'
import {
  COULEUR_DE_LA_MATIERE,
  NIVEAU_PAR_DEFAUT,
  chargerIndex,
  chargerMatiere,
  chargerNiveaux,
  niveauRetenu,
  nomDeLaMatiere,
  noter,
  progresDe,
  retenirNiveau,
  suiteDuNiveau,
} from '../lecons/chargement'
import type { Chapitre, Exercice } from '../lecons/types'
import { LABOS } from '../labo/defis'
import { useAsync } from '../lib/useAsync'

/**
 * L'onglet « Cours » (28/12) : les cours écrits, à lire.
 *
 * Demande du propriétaire : les sections classées par matière ; chaque cours
 * en chapitres, en lecture libre comme un blog ; tout en bas, les boutons pour
 * faire les exercices. Les cours vidéo (la « Biblio ») sont à un toucher, dans
 * le même onglet.
 *
 * Depuis le 31/12 :
 *   * tous les niveaux, de la 7e à la Terminale (ses trois séries), au choix ;
 *   * des cartes au style des cartes vidéo (`CarteDeLecon`) ;
 *   * chez le professeur et l'école, l'onglet « Cours écrits » : ils lisent
 *     tous les niveaux et ajoutent leurs propres cours pour leurs élèves ;
 *   * chez l'élève, « De vos professeurs » : les cours qu'ils ont ajoutés.
 */
export function Lecons() {
  const { session } = useSession()
  const eleve = session?.role === 'STUDENT'
  const [params, setParams] = useSearchParams()
  const niveau = params.get('niveau') ?? niveauRetenu()
  const niveaux = useAsync(() => chargerNiveaux().catch(() => ({ niveaux: [] })), [])
  const index = useAsync(() => chargerIndex(niveau), [niveau])
  const perso = useAsync(
    () => (serveurDisponible && session ? coursEcrits.liste(niveau).catch(() => null) : Promise.resolve(null)),
    [niveau, session?.userId],
  )
  const [matiere, setMatiere] = useState<string | null>(null)
  const matieres = index.data?.matieres ?? []
  const affichees = matiere ? matieres.filter((m) => m.id === matiere) : matieres
  const aRelire = matieres.some((m) => m.aRelire)
  const nomDuNiveauCourant = niveaux.data?.niveaux.find((n) => n.id === niveau)?.nom ?? index.data?.niveau ?? ''
  const suite = suiteDuNiveau(niveau)

  const choisirNiveau = (id: string) => {
    retenirNiveau(id)
    setMatiere(null)
    setParams(id === NIVEAU_PAR_DEFAUT ? {} : { niveau: id }, { replace: true })
  }

  const ajouts = perso.data?.cours ?? []
  const peutAjouter = Boolean(perso.data?.peutAjouter)

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title={eleve ? 'Cours' : 'Cours écrits'}
        sur={nomDuNiveauCourant}
        action={
          peutAjouter ? (
            <Link className="btn btn--primary" to={`/lecons/nouveau?niveau=${encodeURIComponent(niveau)}`}>
              Ajouter un cours écrit
            </Link>
          ) : undefined
        }
      />
      {eleve ? <VuesDuCours actuelle="lire" /> : null}

      {(niveaux.data?.niveaux.length ?? 0) > 1 ? (
        <div className="lecons__filtres lecons__niveaux" role="group" aria-label="Niveau">
          {niveaux.data?.niveaux.map((n) => (
            <button
              key={n.id}
              type="button"
              className="lecons__filtre"
              aria-pressed={niveau === n.id}
              title={n.serie}
              onClick={() => choisirNiveau(n.id)}
            >
              {n.nom}
            </button>
          ))}
        </div>
      ) : null}

      {index.error ? <Banner tone="ko">{index.error}</Banner> : null}
      {index.loading && !index.data ? <Skeleton height={72} count={4} /> : null}

      {/* Les cours ajoutés par les professeurs et les établissements. */}
      {ajouts.length > 0 ? (
        <section className="lecons__matiere" aria-labelledby="cours-ajoutes">
          <h2 id="cours-ajoutes" className="section-title">
            {eleve ? 'De vos professeurs' : 'Cours ajoutés pour vos élèves'}
          </h2>
          <div className="rangee__defilement">
            {ajouts.map((c) => (
              <CarteDeLecon
                key={c.id}
                vers={`/lecons/perso/${c.id}`}
                exercicesVers={`/lecons/perso/${c.id}/exercices`}
                modifierVers={c.estAuteur ? `/lecons/perso/${c.id}/modifier` : undefined}
                titre={c.titre}
                ligne={c.visibilite === 'PUBLIC' ? `${c.auteur} · public` : c.auteur}
                nomMatiere={nomDeLaMatiere(c.matiere)}
                duree={c.duree}
                {...progresDe('perso', c.id, 'perso')}
              />
            ))}
          </div>
        </section>
      ) : peutAjouter ? (
        <p className="muted small">
          Aucun cours ajouté pour ce niveau. Écrivez le vôtre, ou reprenez un cours du Studio IA : il paraît chez vos
          élèves.
        </p>
      ) : null}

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

      {aRelire ? (
        <p className="faint micro">Cours rédigés d’après le programme guinéen, pas encore relus par un professeur.</p>
      ) : null}

      {affichees.map((m) => (
        <section key={m.id} className="lecons__matiere" aria-labelledby={`matiere-${m.id}`}>
          <h2 id={`matiere-${m.id}`} className="section-title">
            {m.nom} · {m.chapitres.length} chapitre{m.chapitres.length > 1 ? 's' : ''}
          </h2>
          <div className="rangee__defilement">
            {m.chapitres.map((c, i) => (
              <CarteDeLecon
                key={c.id}
                vers={`/lecons/${m.id}/${c.id}${suite}`}
                exercicesVers={`/lecons/${m.id}/${c.id}/exercices${suite}`}
                titre={`${i + 1}. ${c.titre}`}
                ligne={c.resume}
                nomMatiere={m.nom}
                duree={c.duree}
                {...progresDe(m.id, c.id, niveau)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/**
 * Le chapitre et sa place : le précédent et le suivant, dans la matière.
 *
 * `perso` est la matière des cours ajoutés par un professeur ou une école
 * (31/12) : le chapitre est alors le cours lui-même, lu par le serveur, et il
 * n'a ni précédent ni suivant.
 */
function useChapitre() {
  const { matiere = '', chapitre = '' } = useParams()
  const [params] = useSearchParams()
  const niveau = matiere === 'perso' ? 'perso' : (params.get('niveau') ?? NIVEAU_PAR_DEFAUT)
  const cours = useAsync(async () => {
    if (matiere === 'perso') {
      const c = await coursEcrits.lire(chapitre)
      const unique: Chapitre = {
        id: c.id,
        titre: c.titre,
        resume: c.resume ?? '',
        duree: c.duree,
        sections: c.contenu.sections,
        aRetenir: c.contenu.aRetenir,
        exercices: c.contenu.exercices,
      }
      return { nom: nomDeLaMatiere(c.matiere), aRelire: false, chapitres: [unique], auteur: c.auteur, estAuteur: c.estAuteur }
    }
    const index = await chargerIndex(niveau)
    const dossier = index.matieres.find((m) => m.id === matiere)?.dossier
    const lu = await chargerMatiere(matiere, niveau, dossier)
    return { nom: lu.nom, aRelire: Boolean(lu.aRelire), chapitres: lu.chapitres, auteur: null, estAuteur: false }
  }, [matiere, chapitre, niveau])
  const liste = cours.data?.chapitres ?? []
  const rang = liste.findIndex((c) => c.id === chapitre)
  return {
    matiere,
    niveau,
    suite: suiteDuNiveau(niveau === 'perso' ? NIVEAU_PAR_DEFAUT : niveau),
    cours,
    chapitre: rang >= 0 ? liste[rang] : undefined,
    suivant: rang >= 0 ? liste[rang + 1] : undefined,
    introuvable: Boolean(cours.data) && rang < 0,
  }
}

/** Un chapitre, en lecture libre : les sections, l'essentiel, puis les exercices. */
export function LeconChapitre() {
  const { matiere, niveau, suite, cours, chapitre, suivant, introuvable } = useChapitre()

  // Arrivé au bas de la page, le chapitre compte comme lu.
  useEffect(() => {
    if (!chapitre) return
    const fin = document.getElementById('fin-du-chapitre')
    if (!fin || typeof IntersectionObserver === 'undefined') return
    const vigie = new IntersectionObserver((entrees) => {
      if (entrees.some((e) => e.isIntersecting)) noter(matiere, chapitre.id, { lu: true }, niveau)
    })
    vigie.observe(fin)
    return () => vigie.disconnect()
  }, [matiere, chapitre, niveau])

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
      <PageHead
        title={chapitre.titre}
        sur={`${cours.data?.nom ?? ''}${cours.data?.auteur ? ` · ${cours.data.auteur}` : ''} · ${chapitre.duree} min de lecture`}
        onBack
      />
      {chapitre.resume ? <p className="lecon__resume">{chapitre.resume}</p> : null}
      {cours.data?.aRelire ? (
        <p className="faint micro">Cours rédigé d’après le programme guinéen, pas encore relu par un professeur.</p>
      ) : null}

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
        {chapitre.exercices.length > 0 ? (
          <Link className="btn btn--primary" to={`/lecons/${matiere}/${chapitre.id}/exercices${suite}`}>
            {chapitre.exercices.length === 1 ? 'Faire l’exercice' : `Faire les ${chapitre.exercices.length} exercices`}
          </Link>
        ) : null}
        {cours.data?.estAuteur ? (
          <Link className="btn btn--ghost" to={`/lecons/perso/${chapitre.id}/modifier`}>
            Modifier ce cours
          </Link>
        ) : null}
        {labo ? (
          <Link className="btn btn--ghost" to={`/labo?labo=${labo.id}`}>
            Ouvrir le labo · {labo.court}
          </Link>
        ) : null}
        <Link className="btn btn--ghost" to="/assistant">
          Poser une question à l’assistant
        </Link>
        {suivant ? (
          <Link className="lien-bouton" to={`/lecons/${matiere}/${suivant.id}${suite}`}>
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
  const { matiere, niveau, suite, cours, chapitre, suivant } = useChapitre()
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
      noter(matiere, chapitre.id, { lu: true, score, sur: total }, niveau)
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
              <Link className="btn btn--primary" to={`/lecons/${matiere}/${suivant.id}${suite}`}>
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
