import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { prof, revenus, serveurDisponible } from '../api/server'
import { AjoutRapide } from '../components/AjoutRapide'
import { useSession } from '../app/session'
import {
  BigButton,
  Money,
  PageHead,
  RowItem,
  gnfCourt,
} from '../components/kit'
import { CarteSecours } from '../components/AdresseDeSecours'
import { InvitationsEcole } from '../components/Invitations'
import { Banner, Card, Chip, EmptyState, Icon, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { longDayLabel, loadSlots, timeLabel } from '../lib/slots'
import { Demarrage } from '../components/Demarrage'

/**
 * Le tableau de bord du professeur.
 *
 * --- Le vide que cette page remplit -------------------------------------
 *
 * Un professeur connecté était redirigé vers `/offres` — un tableau d'offres
 * d'emploi. Il n'avait aucun écran qui lui montre ses propres cours : la
 * méthode `myLiveCourses` existait dans le contrat et dans les deux backends,
 * et **aucun écran ne l'appelait**. Il publiait un cours et ne le revoyait
 * jamais.
 *
 * Pire : il n'existait aucun lien vers sa propre salle. « Mes séances » lit
 * `mySessions()`, que le serveur remplit depuis `session_enrolments` — les
 * places achetées par les familles. Son commentaire le dit : « Un compte
 * enseignant n'a pas de fiche famille : liste vide, pas une erreur. » La
 * section était donc vide pour un professeur, qui devait taper
 * `/direct/<id>/salle` de mémoire pour entrer dans son propre cours.
 *
 * --- L'ordre de la page -------------------------------------------------
 *
 * Ce qui est urgent d'abord : la séance du jour, avec le bouton pour entrer.
 * Puis ce qui se décide : publier, déposer un cours, répondre. Puis ce qui
 * s'observe : les chiffres. Un tableau de bord qui commence par des chiffres
 * se lit comme un rapport, et personne n'ouvre un rapport pour faire cours.
 */
export function Dashboard() {
  const { session } = useSession()
  const navigate = useNavigate()

  const seances = useAsync(() => prof.seances(), [])
  const argent = useAsync(() => revenus.lire(), [])
  const grille = useAsync(() => loadSlots(), [])
  const fiche = useAsync(
    () => (session?.teacherId ? api.teacher(session.teacherId) : Promise.resolve(null)),
    [session?.teacherId],
  )

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Tableau de bord</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const liste = seances.data?.sessions ?? []
  const maintenant = Date.now()

  /*
   * La séance qu'on peut ouvrir : la même fenêtre que celle du serveur, qui
   * refuse un jeton en dehors. Montrer un bouton qui échoue vaut moins que ne
   * pas le montrer.
   */
  const ouvrable = liste.find((seance) => {
    // Terminée, elle ne se rouvre pas : le serveur le refuse (16/12).
    if (seance.status === 'DONE' || seance.status === 'CANCELLED') return false
    const debut = Date.parse(seance.startsAt)
    const fin = debut + seance.durationMinutes * 60_000
    return maintenant >= debut - 15 * 60_000 && maintenant <= fin + 30 * 60_000
  })

  /*
   * La prochaine séance, et elle seule (15/12).
   *
   * La liste mêlait les séances à venir et celles d'avant-hier, chacune avec
   * son bouton. Un professeur ouvre cette page pour la suivante ; les autres
   * sont sur « Direct ».
   */
  const aVenir = liste
    .filter(
      (s) =>
        s.status !== 'CANCELLED'
        && s.status !== 'DONE'
        && Date.parse(s.startsAt) + s.durationMinutes * 60_000 > maintenant,
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const prochaine = aVenir[0]

  const places = liste.reduce((total, s) => total + s.seatsTaken, 0)

  // Le prenom seul : « Bonjour Mariama Camara » se lit comme un courrier
  // administratif. `displayName` porte les deux.
  const prenom = session?.displayName?.trim().split(' ')[0]

  return (
    <div className="screen stack stack--loose">
      <PageHead
        marque
        title={prenom ? `Bonjour ${prenom}` : 'Votre tableau de bord'}
        stats={
          argent.data
            ? [
                { value: places, label: 'places vendues' },
                {
                  // Abrege : la cellule fait un tiers du bandeau, soit
                  // environ 74 px sur un telephone.
                  value: gnfCourt(argent.data.earned.total),
                  label: 'gagnés (GNF)',
                },
                {
                  value: fiche.data ? `${fiche.data.completionRate} %` : '—',
                  label: 'profil complété',
                },
              ]
            : undefined
        }
      />

      {/*
        --- Pourquoi deux colonnes a partir de 1 024 px -------------------

        Les seances se parcourent ; les quatre actions et les revenus se
        decident. Sur une seule colonne de 1 120 px, une rangee « Deposer un
        cours video » portait son chevron a mille pixels de son libelle, et il
        fallait defiler sous six cartes de seance pour atteindre la premiere
        action.

        L'ordre du DOM reste celui du telephone : les seances d'abord. Un
        professeur ouvre cette page pour faire cours.
      */}
      <div className="pagegrid">
        <div className="pagegrid__main">
          <InvitationsEcole role="TEACHER" />
          <CarteSecours />
          {fiche.data && seances.data ? (
            <Demarrage
              etapes={[
                { titre: 'Créer votre compte', fait: true },
                {
                  titre: 'Faire vérifier votre identité et votre diplôme',
                  fait:
                    fiche.data.identityStatus === 'VERIFIED'
                    && fiche.data.diplomaStatus === 'VERIFIED',
                  vers: '/profil/dossier',
                  action: 'Ouvrir mon dossier',
                  precision: [fiche.data.identityStatus, fiche.data.diplomaStatus].every(
                    (s) => s === 'PENDING' || s === 'IN_REVIEW' || s === 'VERIFIED',
                  )
                    ? 'Vos pièces sont déposées : l’équipe les vérifie.'
                    : undefined,
                },
                {
                  titre: 'Publier votre premier cours en direct',
                  fait: liste.length > 0 || (argent.data?.earned.total ?? 0) > 0,
                  vers: '/direct/nouveau',
                  action: 'Publier un cours',
                },
              ]}
              bravo={(i) =>
                i === 2
                  ? 'Votre dossier est vérifié. Publiez maintenant votre premier cours en direct.'
                  : undefined
              }
            />
          ) : null}

          {/*
            Le gros bouton, en premier.

            C'est la forme du tableau de bord du téléphone : une action majeure et
            une seule, en haut, avant toute liste. Un professeur ouvre cette page
            pour faire cours ou pour en publier un — pas pour lire des chiffres.
          */}
          {ouvrable ? (
            <BigButton
              icon="play"
              onClick={() => navigate(`/direct/${ouvrable.id}/salle`)}
            >
              Entrer dans la salle
            </BigButton>
          ) : (
            <BigButton icon="plus" onClick={() => navigate('/direct/nouveau')}>
              Publier un cours en direct
            </BigButton>
          )}

      {seances.loading ? (
        <Skeleton height={88} count={2} />
      ) : seances.error ? (
        <Banner tone="ko">{seances.error}</Banner>
      ) : !prochaine ? (
        <EmptyState
          title="Aucune séance programmée"
          description="Les séances en direct s’affichent ici dès qu’elles sont ouvertes."
        />
      ) : (
        <section className="stack">
          <div className="row row--between">
            <h2 className="section-title">Prochaine séance</h2>
            {aVenir.length > 1 ? (
              <Link className="small" to="/direct/mes-seances">
                Les {aVenir.length} séances
              </Link>
            ) : null}
          </div>
          <div className="stack">
            {[prochaine].map((seance) => {
              const debut = new Date(seance.startsAt)
              const fin = debut.getTime() + seance.durationMinutes * 60_000
              const entrable =
                maintenant >= debut.getTime() - 15 * 60_000
                && maintenant <= fin + 30 * 60_000
              const complet = seance.seats > 0 && seance.seatsTaken >= seance.seats

              return (
                <Card key={seance.id}>
                  <div className="stack stack--tight">
                    <div className="row row--between">
                      <strong>{seance.subject ?? seance.title ?? 'Cours'}</strong>
                      {/*
                        * « Complet » s'ecrit.
                        *
                        * La pastille portait le ton favorable pour une salle
                        * pleine — le vert disait « tout va bien » la ou il
                        * faut lire « plus de place » — et le mot n'etait
                        * nulle part : qui ne distingue pas les deux teintes
                        * ne lisait que « 15 / 15 ».
                        */}
                      <Chip tone={complet ? 'ko' : undefined}>
                        {complet ? 'Complet · ' : ''}
                        {seance.seatsTaken} / {seance.seats}
                      </Chip>
                    </div>

                    <span className="muted small">
                      {grille.data
                        ? longDayLabel(debut, grille.data.weekdayLabels)
                        : debut.toLocaleDateString('fr-FR')}
                      {' · '}
                      {timeLabel(debut)}
                    </span>

                    {/*
                      Zéro inscrit n'est pas une erreur, et le dire évite
                      d'attendre dans une salle vide sans savoir pourquoi.
                    */}
                    {seance.seatsTaken === 0 ? (
                      <span className="faint micro">
                        Personne d’inscrit pour l’instant.
                      </span>
                    ) : null}

                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      {entrable ? (
                        <Link
                          className="btn btn--primary"
                          to={`/direct/${seance.id}/salle`}
                        >
                          Entrer dans la salle
                        </Link>
                      ) : null}
                      <Link
                        className="btn btn--ghost"
                        to={`/direct/${seance.id}/inscrits`}
                      >
                        <Icon name="user" size={18} />
                        Voir les inscrits
                      </Link>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </section>
      )}

        </div>

        <aside className="pagegrid__aside">
      {/*
        Ce qu'on retrouve, et non ce qu'on crée (15/12).

        Sept rangées, dont quatre répétaient une autre porte de la même page :
        déposer une vidéo et créer un quiz sont dans le bouton (+), les cours
        à domicile et l'assistant dans la barre. Restent les quatre pages qui
        n'ont pas d'autre porte sur un téléphone.

        « Mes cours » y est depuis le 15/11 : sans cette porte, un professeur
        qui déposait une vidéo n'avait aucun chemin de retour vers elle.
      */}
      <Card>
        <div className="stack stack--tight">
          <h2 className="etiquette">Mon espace</h2>
          <div className="lignes">
            <RowItem
              icon="play"
              title="Mes cours vidéo"
              onClick={() => navigate('/cours/mes-cours')}
            />
            <RowItem
              icon="clipboard"
              title="Mes quiz"
              onClick={() => navigate('/quiz/mes-quiz')}
            />
            <RowItem
              icon="briefcase"
              title="Offres des établissements"
              onClick={() => navigate('/offres')}
            />
            <RowItem
              icon="diploma"
              title="Mon dossier"
              sub={
                fiche.data
                  ? `Complété à ${fiche.data.completionRate} %`
                  : undefined
              }
              onClick={() => navigate('/profil/dossier')}
            />
          </div>
        </div>
      </Card>

      {/*
        Les revenus, en une carte : ce qui est disponible, puis d'où il vient.

        Le montant disponible est seul et en grand, parce que c'est le seul
        sur lequel on peut agir. Les trois sources s'additionnent ; elles
        tiennent sur une ligne. Le geste qui sort l'argent vit au profil, à
        côté du compte qui le reçoit.
      */}
      {argent.data ? (
        <Card>
          <div className="stack stack--tight">
            <h2 className="etiquette">Mes revenus disponibles</h2>
            <Money amount={argent.data.available} />
            <p className="muted small">
              {[
                ['direct', argent.data.earned.live],
                ['vidéo', argent.data.earned.videos],
                ['contrats', argent.data.earned.contracts],
              ]
                .filter(([, montant]) => Number(montant) > 0)
                .map(([mot, montant]) => `${mot} ${gnfCourt(Number(montant))}`)
                .join(' · ') || 'Aucune vente pour l’instant'}
            </p>
            <div className="lignes">
              <RowItem
                icon="wallet"
                title="Détail et retraits"
                onClick={() => navigate('/revenus')}
              />
            </div>
          </div>
        </Card>
      ) : null}
        </aside>
      </div>

      {/*
        Le bouton (+), demande du 07/12.

        Il ne remplace pas le gros bouton du haut : celui-la est l'action
        du moment — « entrer dans la salle », quand une seance est
        ouvrable — et il change selon l’heure. Le (+) est toujours le
        meme, et il cree.
      */}
      <AjoutRapide role={session?.role} />
    </div>
  )
}
