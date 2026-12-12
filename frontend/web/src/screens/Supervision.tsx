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
            Les totaux n’ont pas pu être lus. Réessaie dans un instant.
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
              Cette consultation est enregistrée à ton nom.
            </p>

            {liste.loading ? (
              <Skeleton height={48} count={5} />
            ) : !corps || corps.lignes.length === 0 ? (
              <EmptyState
                title="Rien à afficher"
              />
            ) : (
              <>
                <TableauDeLignes lignes={corps.lignes} />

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

/**
 * Les lignes d'une liste de supervision, en tableau.
 *
 * =========================================================================
 * Pourquoi un tableau, et pourquoi ici seulement
 * =========================================================================
 *
 * Chaque enregistrement etait une carte, et ses colonnes une pile de paires
 * « clef — valeur ». Sur un ecran large, cela donne une carte pleine largeur
 * par enregistrement : pour comparer deux lignes, il faut les lire l'une
 * apres l'autre et retenir la premiere.
 *
 * Or c'est la seule page du site dont la donnee est reellement tabulaire —
 * des enregistrements qui portent tous les memes clefs, lus pour etre
 * compares. Un tableau est la forme attendue de cela sur un bureau, et
 * c'est pour cette raison qu'il n'apparait pas ailleurs : les listes de
 * cours ou de professeurs sont des fiches qu'on choisit, pas des lignes
 * qu'on compare.
 *
 * --- Les colonnes viennent de la donnee -------------------------------
 *
 * Les clefs ne sont pas connues d'avance : le serveur rend ce qu'il veut
 * selon la liste ouverte. On prend donc l'union des clefs, dans l'ordre ou
 * elles apparaissent, et une clef compte des qu'**une** ligne en porte une
 * valeur affichable — sinon une valeur absente sur la premiere ligne
 * supprimerait la colonne pour toutes les autres.
 *
 * Les objets et les tableaux sont ecartes : `[object Object]` dans une
 * cellule n'apprend rien, et cette page sert a lire.
 */
function TableauDeLignes({ lignes }: { lignes: Record<string, unknown>[] }) {
  const affichable = (v: unknown) => v !== null && typeof v !== 'object'

  const colonnes: string[] = []
  for (const ligne of lignes) {
    for (const [clef, valeur] of Object.entries(ligne)) {
      if (affichable(valeur) && !colonnes.includes(clef)) colonnes.push(clef)
    }
  }

  return (
    /*
     * Le defilement horizontal vit sur l'enveloppe, et non sur la page : un
     * tableau de douze colonnes ne rentre pas dans un telephone, et c'est le
     * tableau qui doit glisser, pas tout l'ecran.
     *
     * Pas de requete de largeur pour cela — le depot n'en autorise que deux
     * (600 et 1024), et un debordement se gere sans en ajouter une.
     */
    <div className="tableau">
      <table>
        <thead>
          <tr>
            {colonnes.map((clef) => (
              <th key={clef} scope="col">
                {clef}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne, rang) => (
            <tr key={String(ligne.id ?? rang)}>
              {colonnes.map((clef) => (
                <td key={clef}>
                  {/* Une cellule vide se dit par un tiret : une case blanche
                      se lit comme un defaut d'affichage. */}
                  {affichable(ligne[clef]) ? String(ligne[clef]) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
