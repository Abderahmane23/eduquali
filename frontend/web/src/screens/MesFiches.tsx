import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { fiches as fichesApi } from '../api/server'
import { useSession } from '../app/session'
import { MotDeChouette } from '../components/Chouette'
import { EnteteQuizEleve } from '../components/EnteteEleve'
import { PageHead } from '../components/kit'
import { FiltreMatiere, Sections, useMatiereChoisie, useMatieres } from '../components/Rangement'
import { AppBar, Banner, Button, Skeleton } from '../components/ui'
import { FichesDuCours } from '../fiches/FichesDuCours'
import { fichesDuFichier } from '../fiches/envoi'
import { relative } from '../lib/format'
import { ranger } from '../lib/rangement'
import { useAsync } from '../lib/useAsync'
import { differer, useEnAttente } from '../lib/annuler'

/**
 * « Mes fiches » (21/12, lot 3) : une photo de cahier, un PDF ou un texte
 * collé devient une carte mentale, des fiches, un QCM et un résumé, rangés
 * dans « Examens blancs ». Le document n'est pas gardé : seul ce qui en est
 * tiré.
 */
export function MesFiches() {
  const { session } = useSession()
  const navigate = useNavigate()
  const liste = useAsync(() => fichesApi.liste(), [])
  const { matieres, charge } = useMatieres()
  // Des fiches qu'on vient de supprimer n'apparaissent plus, même pendant « Annuler » (lot 6).
  const enAttente = useEnAttente()
  const restantes = (liste.data?.fiches ?? []).filter((f) => !enAttente(`fiche:${f.id}`))
  // Rangées par matière (23/12), les plus récentes d'abord dans chacune.
  const groupes = ranger(
    restantes,
    (f) => ({ titre: f.titre, matiere: f.matiere, etat: 'afaire' }),
    matieres,
    (a, b) => Date.parse(b.creeLe) - Date.parse(a.creeLe),
  )
  const { matiere, choisir, visibles } = useMatiereChoisie(groupes)
  const [texte, setTexte] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const fichier = useRef<HTMLInputElement>(null)

  const preparer = async (travail: () => Promise<string>) => {
    setErreur(undefined)
    setEnCours(true)
    try {
      navigate(`/fiches/${await travail()}`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Les fiches n’ont pas pu être préparées. Réessayez.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="screen stack stack--loose">
      {/* Dans la rubrique « Examens blancs » de l'élève (21/12). */}
      {session?.role === 'STUDENT' ? <EnteteQuizEleve /> : <PageHead title="Mes fiches" />}

      <section className="card stack">
        <h2 className="carte-titre">De votre cours à vos fiches</h2>
        {enCours ? (
          <MotDeChouette pose="reflechit">
            L’assistant lit votre cours et prépare la carte, les fiches et le QCM. Comptez une minute.
          </MotDeChouette>
        ) : (
          <>
            <p className="muted">Une photo de cahier, un PDF ou un texte : vous recevez une carte mentale, des fiches, un QCM et un résumé.</p>
            <input
              ref={fichier}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void preparer(() => fichesDuFichier(f))
              }}
            />
            <Button onClick={() => fichier.current?.click()}>Envoyer une photo ou un PDF</Button>
            <label className="field">
              <span className="field__label">Ou collez le texte de votre cours</span>
              <textarea
                className="field__input"
                rows={5}
                maxLength={20000}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
              />
            </label>
            <Button
              variant="ghost"
              disabled={texte.trim().length < 200}
              onClick={() => void preparer(async () => (await fichesApi.creer({ texte: texte.trim() })).id)}
            >
              Préparer les fiches de ce texte
            </Button>
          </>
        )}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      </section>

      {liste.loading || charge ? <Skeleton height={64} count={2} /> : null}
      {!charge && liste.data && restantes.length > 0 ? (
        <section className="stack">
          <h2 className="carte-titre">Vos fiches</h2>
          <FiltreMatiere groupes={groupes} matiere={matiere} onChoisir={choisir} />
          <Sections
            groupes={visibles}
            compte={(g) => `${g.elements.length} ${g.elements.length > 1 ? 'fiches' : 'fiche'}`}
            className="quiz-cartes"
            niveau={3}
          >
            {(f) => (
              <Link key={f.id} className="card card-link quiz-carte" to={`/fiches/${f.id}`}>
                <strong className="quiz-carte__titre">{f.titre}</strong>
                {/* La matière est le titre de la section : la carte dit quand. */}
                <span className="faint micro">{relative(f.creeLe)}</span>
              </Link>
            )}
          </Sections>
        </section>
      ) : null}
    </div>
  )
}

/** Les fiches d'un cours, à réviser. */
export function FichesRangees() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const lecture = useAsync(() => fichesApi.lire(id), [id])
  return (
    <>
      <AppBar title="Mes fiches" onBack />
      <div className="screen screen--narrow stack">
        {lecture.loading ? <Skeleton height={320} /> : null}
        {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
        {lecture.data ? (
          <>
            <FichesDuCours contenu={lecture.data.contenu} />
            <div>
              {/* Supprimer : retour à « Mes fiches » tout de suite, et « Annuler »
                  cinq secondes avant que la suppression parte (lot 6). */}
              <Button
                variant="quiet"
                onClick={() => {
                  differer({
                    cle: `fiche:${id}`,
                    texte: 'Fiches supprimées.',
                    faire: () => fichesApi.supprimer(id),
                  })
                  navigate('/fiches')
                }}
              >
                Supprimer ces fiches
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </>
  )
}
