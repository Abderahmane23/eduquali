import { useState } from 'react'

import { serveurDisponible, supervision } from '../api/server'
import {
  AppBar,
  Banner,
  Button,
  Card,
  EmptyState,
  Skeleton,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'

/**
 * La supervision : les totaux, et les listes derrière.
 *
 * --- Nombres ET listes, et ce que cela coûte ------------------------------
 *
 * La question a été posée : des nombres, ou des listes ? Les listes ont été
 * choisies, parce qu'un signalement ne se traite pas avec un total — il faut
 * pouvoir retrouver la personne dont on parle.
 *
 * Ce choix ouvre des données personnelles d'enfants à un écran de plus. Il
 * est donc tenu par trois choses, et pas par une : le rôle `ADMIN` vérifié à
 * chaque appel côté serveur, la **journalisation** de chaque liste ouverte —
 * qui, quand, laquelle — et une pagination à dix, parce qu'une liste qui
 * s'affiche d'un coup s'exporte d'un coup.
 *
 * Les totaux ne sont pas journalisés : compter n'est pas consulter, cet
 * écran se rafraîchit, et une trace qui se remplit à chaque coup d'œil noie
 * celles qui comptent.
 */
const LISTES: { clef: string; libelle: string }[] = [
  { clef: 'eleves', libelle: 'Élèves' },
  { clef: 'professeurs', libelle: 'Professeurs' },
  { clef: 'etablissements', libelle: 'Établissements' },
  { clef: 'groupes', libelle: 'Groupes' },
  { clef: 'cours', libelle: 'Cours vidéo' },
]

export function Supervision() {
  const totaux = useAsync(() => supervision.totaux(), [])
  const [ouverte, setOuverte] = useState<string>()
  const [page, setPage] = useState(1)

  const liste = useAsync(
    () => (ouverte ? supervision.liste(ouverte, page) : Promise.resolve(null)),
    [ouverte, page],
  )

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Supervision" />
        <div className="screen">
          <Banner tone="warning">
            Cet écran passe par le serveur EduQuali, qui n’est pas relié à ce
            site.
          </Banner>
        </div>
      </>
    )
  }

  const chiffres = Object.entries(totaux.data?.totaux ?? {})
  const corps = liste.data

  return (
    <>
      <AppBar title="Supervision" />
      <div className="screen stack stack--loose">
        {totaux.loading ? (
          <Skeleton height={64} count={3} />
        ) : totaux.error ? (
          <Banner tone="warning">
            Les totaux n’ont pas pu être lus. Réessayez dans un instant.
          </Banner>
        ) : (
          <div className="tags">
            {chiffres.map(([clef, t]) => (
              <Card key={clef}>
                <span className="stack stack--tight">
                  <strong style={{ fontSize: '1.4rem' }}>
                    {/* Un total manquant est dit, pas remplacé par zéro :
                        « 0 élève » ressemble à une plateforme vide. */}
                    {t.total < 0 ? '—' : t.total}
                  </strong>
                  <span className="muted small">{t.libelle}</span>
                </span>
              </Card>
            ))}
          </div>
        )}

        <div className="tags">
          {LISTES.map((l) => (
            <Button
              key={l.clef}
              variant={ouverte === l.clef ? 'primary' : 'ghost'}
              onClick={() => {
                setOuverte(ouverte === l.clef ? undefined : l.clef)
                setPage(1)
              }}
            >
              {l.libelle}
            </Button>
          ))}
        </div>

        {ouverte ? (
          <>
            <p className="muted small">
              {/* Dit à l'écran, et pas seulement écrit dans le journal :
                  savoir qu'on laisse une trace change ce qu'on ouvre. */}
              Cette consultation est enregistrée à votre nom.
            </p>

            {liste.loading ? (
              <Skeleton height={48} count={5} />
            ) : !corps || corps.lignes.length === 0 ? (
              <EmptyState
                title="Rien à afficher"
                message="Cette liste est vide."
              />
            ) : (
              <>
                {corps.lignes.map((ligne, rang) => (
                  <Card key={String(ligne.id ?? rang)}>
                    <span className="stack stack--tight">
                      {Object.entries(ligne)
                        .filter(([, v]) => v !== null && typeof v !== 'object')
                        .map(([clef, valeur]) => (
                          <span key={clef} className="row row--between">
                            <span className="muted small">{clef}</span>
                            <span className="small">{String(valeur)}</span>
                          </span>
                        ))}
                    </span>
                  </Card>
                ))}

                <div className="row" style={{ justifyContent: 'center' }}>
                  <Button
                    variant="ghost"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Précédent
                  </Button>
                  <span className="muted small">
                    {(page - 1) * corps.parPage + 1}–
                    {Math.min(page * corps.parPage, corps.total)} sur{' '}
                    {corps.total}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={page * corps.parPage >= corps.total}
                    onClick={() => setPage(page + 1)}
                  >
                    Suivant
                  </Button>
                </div>
              </>
            )}
          </>
        ) : null}
      </div>
    </>
  )
}
