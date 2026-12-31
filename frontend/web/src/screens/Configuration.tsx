import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { api } from '../api'
import {
  // Alias : `classe` est aussi le nom de la donnee passee a
  // `ClasseCard`, et deux sens pour un mot dans un meme fichier se lisent
  // mal — meme quand le compilateur s'y retrouve.
  classe as classeApi,
  ecole,
  marqueBlanche,
  serveurDisponible,
  type ReglagesDeMarque,
  type ProfesseurCree,
  type ClasseEcole,
  type FicheClasse,
  type CodeFormuleEcole,
  type FormuleEcoleLue,
} from '../api/server'
import { numeroEnForme, numeroNational } from '../api/numero'
import { PageHead, RowItem, SegmentedToggle, gnf } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  EmptyState,
  Field,
  Icon,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { aEnvoyer, type EleveSaisi } from '../components/SaisieDesEleves'
import { AjoutDesEleves } from '../components/AjoutDesEleves'
import { DemandesDeLaClasse } from './ClasseEcole'
import { useAsync } from '../lib/useAsync'
import { differer, useEnAttente } from '../lib/annuler'
import { celebrer } from '../components/Reussite'
import { MotDeChouette } from '../components/Chouette'
import { NUMEROS, lienTelephone, numeroAffiche } from '../lib/contact'
import { servicesDeLaFormule } from '../lib/formules'
import { couleurLisible, estLisible, lireCouleur } from '../lib/marque'
import { useMarque } from '../app/marque'
import { ApiError } from '../api/client'

/**
 * La page de configuration d'un établissement.
 *
 * --- Pourquoi sur le site, et pas dans l'APK ---------------------------
 *
 * Un directeur fait cette saisie en début d'année, assis devant un
 * ordinateur, avec une liste papier ou un tableur à côté. Lui demander de
 * taper trente noms et trente numéros sur un téléphone serait punitif — et
 * ce qu'il ferait, c'est renoncer et inscrire moins d'élèves.
 *
 * --- Les trois étapes, dans cet ordre ----------------------------------
 *
 * Les professeurs, puis les classes, puis les élèves. L'ordre n'est pas un
 * confort : une classe ne peut pas désigner un professeur qui n'est pas
 * encore dans l'établissement, et le serveur refuse — `institution_teachers`
 * doit porter un lien `ACTIVE`.
 *
 * --- Ce que l'écran ne fait pas ----------------------------------------
 *
 * Il ne crée pas de compte professeur. Cela existe déjà
 * (`POST /institution/teachers`), et la règle du 29/10 s'y applique : un
 * numéro déjà pris est **signalé**, jamais rattaché. Cette page sert à
 * inviter ceux qui ont déjà un compte, et à bâtir les classes.
 */
export function Configuration() {
  /*
   * Un seul dialogue à la fois : c'est ce que garantit une valeur unique, là
   * où quatre booléens finiraient par en ouvrir deux.
   */
  // Le rappel de fin d'essai, et la page « Mon établissement » (19/12),
  // mènent droit au dialogue d'abonnement ou de visibilité.
  const { state } = useLocation()
  const [ouvert, setOuvert] = useState<
    'classe' | 'professeur' | 'abonnement' | 'visibilite' | 'marque' | null
  >(() => {
    const demande = (state as { ouvrir?: string } | null)?.ouvrir
    // « Ajouter un professeur » s'ouvre aussi depuis l'onglet Professeurs (lot 4).
    // « Créer une classe » s'ouvre aussi depuis le tableau de bord (30/12).
    // « Votre logo et vos couleurs » s'ouvre depuis « Mon établissement » (31/12).
    return demande === 'abonnement' || demande === 'visibilite' || demande === 'professeur' || demande === 'classe' || demande === 'marque' ? demande : null
  })
  const [dejaInscrit, setDejaInscrit] = useState(false)
  // La classe qui vient d'être créée : la chouette la nomme (21/12). Le
  // dialogue se fermait sur des confettis, sans un mot.
  const [creee, setCreee] = useState<{ nom: string; eleves: number }>()
  const classes = useAsync(
    () => (serveurDisponible ? ecole.classes() : Promise.resolve(undefined)),
    [],
  )
  const facturation = useAsync(
    () => (serveurDisponible ? ecole.facturation() : Promise.resolve(undefined)),
    [],
  )

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Classes</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  // Le squelette seulement au premier chargement. Relire après un collage
  // démontait la carte de la classe : le dialogue se fermait, et la
  // directrice ne voyait ni les lignes refusées ni le montant (16/12).
  if (classes.loading && !classes.data) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const etat = classes.data
  const factures = facturation.data
  const fermer = () => setOuvert(null)

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Classes"
        stats={
          etat
            ? [
                { value: etat.classes.length, label: 'classes' },
                { value: etat.elevesFactures, label: 'élèves' },
              ]
            : undefined
        }
      />

      {/*
        Deux gestes, et les formulaires derrière (14/12).

        La page empilait cinq formulaires avant la première classe : le
        tarif, l'abonnement, la visibilité, deux façons d'ajouter un
        professeur et la création d'une classe. On venait y chercher sa
        10e année et il fallait faire défiler trois écrans.

        Chaque formulaire s'ouvre maintenant derrière son bouton, et la page
        montre ce qu'on vient y lire : les classes.
      */}
      <div className="gestes">
        <Button onClick={() => setOuvert('classe')}>Créer une classe</Button>
        <Button variant="ghost" onClick={() => setOuvert('professeur')}>
          Ajouter un professeur
        </Button>
      </div>

      {/* Dialogue fermé seulement : une vue ne montre qu'une chouette. Et
          une fois la classe dans la liste : pas à côté de « Aucune classe ». */}
      {creee && ouvert === null && etat && etat.classes.length > 0 ? (
        <MotDeChouette pose="bravo">
          {creee.eleves > 1
            ? `${creee.nom} est créée, avec ${creee.eleves} élèves.`
            : creee.eleves === 1
              ? `${creee.nom} est créée, avec 1 élève.`
              : `${creee.nom} est créée. Ajoutez maintenant ses élèves.`}
        </MotDeChouette>
      ) : null}

      {etat && etat.classes.length > 0 ? (
        <Card>
          <div className="lignes">
            {etat.classes.map((classe) => (
              <ClasseCard
                key={classe.id}
                classe={classe}
                onImport={() => {
                  // Des élèves viennent d'être ajoutés : « Ajoutez maintenant
                  // ses élèves » et le compte de la bulle ne sont plus vrais.
                  setCreee(undefined)
                  classes.reload()
                  facturation.reload()
                }}
              />
            ))}
          </div>
        </Card>
      ) : (
        <EmptyState
          icon="clipboard"
          title="Aucune classe pour l’instant"
          description="Créez une classe, puis collez-y la liste de vos élèves."
          action={<Button onClick={() => setOuvert('classe')}>Créer une classe</Button>}
        />
      )}

      {/*
        La carte « Établissement » est partie le 19/12, à la demande du
        propriétaire : cette page est celle des classes. L'abonnement et la
        visibilité s'ouvrent depuis « Mon établissement », qui mène ici avec
        `state.ouvrir` — les dialogues restent les mêmes.
      */}

      <VosProfesseurs />

      {ouvert === 'classe' ? (
        <Dialogue titre="Nouvelle classe" onFermer={fermer}>
          <NouvelleClasse
            onCree={(classeCreee) => {
              setCreee(classeCreee)
              classes.reload()
              fermer()
            }}
          />
        </Dialogue>
      ) : null}

      {ouvert === 'professeur' ? (
        <Dialogue titre="Ajouter un professeur" onFermer={fermer}>
          <SegmentedToggle
            label="Le professeur a-t-il déjà un compte ?"
            labels={['Sans compte EduQuali', 'Déjà inscrit']}
            selected={dejaInscrit ? 1 : 0}
            onSelect={(index) => setDejaInscrit(index === 1)}
          />
          {dejaInscrit ? <InviterProfesseur /> : <AjouterProfesseur />}
        </Dialogue>
      ) : null}

      {ouvert === 'abonnement' ? (
        <Dialogue titre="Abonnement" onFermer={fermer}>
          {etat ? (
            <p>
              {gnf(etat.prixParEleveGnf)} par élève et par mois. Vous en avez{' '}
              {etat.elevesFactures} aujourd’hui, soit{' '}
              {gnf(etat.elevesFactures * etat.prixParEleveGnf)} par mois.
              Ajouter des élèves en cours de mois ne bloque rien : la
              différence est facturée au même tarif.
            </p>
          ) : null}
          <Abonnement />
          {/* Les factures émises, lisibles (17/12). La réponse les portait,
              l'écran ne montrait que le total du mois. */}
          {factures && factures.lignes.length > 0 ? (
            <div className="stack stack--tight">
              <h3 className="etiquette">Factures émises</h3>
              <div className="lignes">
                {factures.lignes.slice(0, 12).map((ligne) => (
                  <RowItem
                    key={ligne.id}
                    icon="file"
                    title={`${gnf(ligne.montantGnf)} · ${ligne.eleves} élève${ligne.eleves > 1 ? 's' : ''}`}
                    sub={`${ligne.motif === 'INITIAL' ? 'Souscription' : 'Élèves ajoutés'} · ${new Date(ligne.emiseLe).toLocaleDateString('fr-FR')}`}
                  />
                ))}
              </div>
              <p className="faint micro">
                Total émis : {gnf(factures.totalGnf)}. Le règlement se fait à part.
              </p>
            </div>
          ) : null}
        </Dialogue>
      ) : null}

      {ouvert === 'visibilite' ? (
        <Dialogue titre="Visibilité de l’établissement" onFermer={fermer}>
          <Visibilite />
        </Dialogue>
      ) : null}

      {ouvert === 'marque' ? (
        <Dialogue titre="Votre logo et vos couleurs" onFermer={fermer}>
          <VotreMarque />
        </Dialogue>
      ) : null}
    </div>
  )
}

/**
 * La marque blanche (31/12) : le logo et la couleur de l'établissement.
 *
 * Ses élèves, ses professeurs et la page de son lien de classe s'affichent à
 * ses couleurs. L'aperçu montre un bouton dans la couleur choisie ; une
 * couleur trop claire pour un texte blanc est refusée, avec la couleur
 * voisine qui se lit proposée en un geste (`lib/marque.ts`, même calcul que
 * le serveur).
 */
function VotreMarque() {
  const { relire } = useMarque()
  const reglages = useAsync(() => marqueBlanche.reglages(), [])
  const [actuels, setActuels] = useState<ReglagesDeMarque>()
  const [couleur, setCouleur] = useState('#3a2fc9')
  const [envoi, setEnvoi] = useState<'logo' | 'couleur' | null>(null)
  const [erreur, setErreur] = useState<string>()
  const [enregistre, setEnregistre] = useState<string>()

  useEffect(() => {
    if (!reglages.data) return
    setActuels(reglages.data)
    if (reglages.data.couleur) setCouleur(reglages.data.couleur)
  }, [reglages.data])

  const lue = lireCouleur(couleur)
  const lisible = lue ? estLisible(lue) : false
  const proposee = lue && !lisible ? couleurLisible(lue) : null

  const appliquer = (suivants: ReglagesDeMarque, message: string) => {
    setActuels(suivants)
    setEnregistre(message)
    relire()
  }

  const enregistrer = async (corps: { couleur?: string | null; cle?: string; retirerLogo?: boolean }, message: string) => {
    setErreur(undefined)
    setEnregistre(undefined)
    try {
      appliquer(await marqueBlanche.enregistrer(corps), message)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Vos réglages n’ont pas été enregistrés.')
      const suggestion = cause instanceof ApiError ? lireCouleur(cause.details?.suggestion) : null
      if (suggestion) setCouleur(suggestion)
    }
  }

  const deposerLogo = async (fichier: File) => {
    setErreur(undefined)
    setEnregistre(undefined)
    if (fichier.size > 512 * 1024) {
      setErreur('Le logo doit peser moins de 512 Ko.')
      return
    }
    setEnvoi('logo')
    try {
      const { key, uploadUrl } = await marqueBlanche.depot(fichier.type, fichier.size)
      const reponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': fichier.type },
        body: fichier,
      })
      if (!reponse.ok) throw new Error('Le logo n’a pas pu être envoyé. Réessayez.')
      await enregistrer({ cle: key }, 'Votre logo est enregistré.')
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le logo n’a pas pu être envoyé. Réessayez.')
    } finally {
      setEnvoi(null)
    }
  }

  if (reglages.loading && !actuels) return <Skeleton height={180} count={1} />
  if (reglages.error && !actuels) {
    return <Banner tone="ko" onReessayer={reglages.reload}>{reglages.error}</Banner>
  }

  return (
    <div className="stack">
      <p className="muted small">
        Vos élèves et vos professeurs voient votre logo et votre couleur dans leur
        espace, et sur le lien de vos classes.
      </p>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {enregistre ? <Banner tone="violette">{enregistre}</Banner> : null}

      <Field label="Logo" hint="PNG, JPEG ou WebP, moins de 512 Ko. Un fond transparent rend mieux.">
        <div className="marque__logo">
          {actuels?.logo ? (
            <img src={actuels.logo} alt={`Logo de ${actuels.nom}`} className="marque__apercu-logo" />
          ) : (
            <span className="faint small">Aucun logo pour l’instant.</span>
          )}
        </div>
      </Field>
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <label className="btn btn--ghost">
          {envoi === 'logo' ? 'Envoi du logo…' : actuels?.logo ? 'Changer le logo' : 'Déposer votre logo'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            tabIndex={-1}
            aria-hidden
            disabled={envoi !== null}
            onChange={(e) => {
              const fichier = e.target.files?.[0]
              e.target.value = ''
              if (fichier) void deposerLogo(fichier)
            }}
          />
        </label>
        {actuels?.logo ? (
          <Button variant="ghost" onClick={() => void enregistrer({ retirerLogo: true }, 'Le logo est retiré.')}>
            Retirer le logo
          </Button>
        ) : null}
      </div>

      <Field label="Couleur principale">
        <div className="row" style={{ gap: 'var(--espace-2)', alignItems: 'center' }}>
          <input
            type="color"
            className="marque__nuancier"
            value={lue ?? '#3a2fc9'}
            aria-label="Choisir la couleur"
            onChange={(e) => setCouleur(e.target.value)}
          />
          <TextInput
            id="marque-couleur"
            value={couleur}
            maxLength={7}
            spellCheck={false}
            onChange={(e) => setCouleur(e.target.value)}
          />
        </div>
      </Field>

      {/* L'aperçu : un bouton dans la couleur, tel que les élèves le verront. */}
      <div className="marque__apercu">
        <span
          className="marque__bouton"
          style={{ background: lue ?? 'transparent', color: '#ffffff' }}
        >
          Rejoindre la séance
        </span>
        {!lue ? (
          <span className="small muted">Écrivez la couleur au format #1f7a4d.</span>
        ) : lisible ? (
          <span className="small">Lisible : le texte blanc s’y lit bien.</span>
        ) : (
          <span className="small">
            Trop claire pour un texte blanc.{' '}
            {proposee ? (
              <button type="button" className="lien-bouton" onClick={() => setCouleur(proposee)}>
                Utiliser {proposee}
              </button>
            ) : null}
          </span>
        )}
      </div>

      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button
          disabled={!lue || !lisible || envoi !== null || lue === actuels?.couleur}
          onClick={async () => {
            setEnvoi('couleur')
            await enregistrer({ couleur: lue }, 'Votre couleur est enregistrée.')
            setEnvoi(null)
          }}
        >
          {envoi === 'couleur' ? 'Enregistrement…' : 'Enregistrer la couleur'}
        </Button>
        {actuels?.couleur ? (
          <Button
            variant="ghost"
            onClick={() => void enregistrer({ couleur: null }, 'La couleur d’EduQuali est rétablie.')}
          >
            Rétablir le violet
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * L'abonnement : au mois, ou à l'année avec 5 % de remise.
 *
 * =========================================================================
 * Pourquoi cet écran manquait, et ce que ça donnait
 * =========================================================================
 *
 * `GET` et `POST /institution/abonnement` existaient depuis le 30/10, avec la
 * fonction `souscrire_ecole`, la table `institution_subscriptions`, le prorata
 * et la remise annuelle. **Aucun client ne les appelait.**
 *
 * Et les écritures de classe passent une porte d'abonnement : sans fenêtre
 * ouverte, `POST /institution/classes` rend `402`. Donc une école pouvait
 * arriver sur cette page, saisir ses professeurs, et être refusée à la
 * création de la première classe — **sans qu'aucun écran ne lui dise comment
 * payer.** Le message de refus existait ; le bouton pour y répondre, non.
 *
 * C'est la pire forme d'un défaut de produit : le chemin est bloqué, la
 * raison est correcte, et il n'y a pas de suite.
 *
 * --- Les deux montants viennent du serveur ---------------------------
 *
 * On n'en calcule aucun ici, même pas pour l'affichage. Un prix calculé dans
 * le navigateur est un prix qu'on peut choisir, et le serveur recalculerait
 * le sien de toute façon : deux calculs pour un montant finissent par en
 * donner deux, et c'est celui affiché qui aurait l'air juste.
 */
function Abonnement() {
  const etat = useAsync(() => ecole.abonnement())
  const [occupe, setOccupe] = useState<'MOIS' | 'ANNEE' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState<string | null>(null)

  async function souscrire(formule: 'MOIS' | 'ANNEE') {
    setOccupe(formule)
    setErreur(null)
    setFait(null)
    try {
      const r = await ecole.souscrire(formule)
      setFait(
        `Abonnement ouvert jusqu’au ${new Date(r.finitLe).toLocaleDateString('fr-FR')} — `
          + `${gnf(r.montantGnf)} pour ${r.eleves} ${r.eleves === 1 ? 'élève' : 'élèves'}.`,
      )
      etat.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'La souscription a échoué.',
      )
    } finally {
      setOccupe(null)
    }
  }

  if (etat.loading) return <Skeleton />

  const a = etat.data

  return (
    <>
      <div className="stack stack--tight">

        {a?.ouvert ? (
          <Banner>
            <strong>Actif</strong> — abonnement{' '}
            {a.formule === 'ANNEE' ? 'annuel' : 'mensuel'}, jusqu’au{' '}
            {a.finitLe
              ? new Date(a.finitLe).toLocaleDateString('fr-FR')
              : '—'}
            .
          </Banner>
        ) : a?.essai?.enCours ? (
          /*
            L'essai, dit tel qu'il est (16/12). Le dialogue affirmait
            « bloqué jusqu'au paiement » à une école en plein essai, alors
            que tout lui était ouvert.
          */
          <Banner tone="violette">
            <strong>Essai gratuit</strong> jusqu’au{' '}
            {a.essai.finitLe
              ? new Date(a.essai.finitLe).toLocaleDateString('fr-FR')
              : '—'}
            . Classes, élèves et présence sont ouverts. L’abonnement prend le
            relais à la fin de l’essai.
          </Banner>
        ) : (
          /*
            Ce qui est bloqué, dit avant qu'on s'y heurte.

            Sans fenêtre ouverte, créer une classe rend 402. Le dire ici évite
            de saisir trente élèves pour s'entendre refuser à la fin — et
            c'est aussi la seule raison honnête de payer : on dit ce qu'on
            achète, pas ce qu'on perd.
          */
          <Banner tone="attente">
            <strong>Aucun abonnement actif.</strong> Vous pouvez saisir vos
            professeurs, mais la création de classes et l’ajout d’élèves sont
            bloqués jusqu’au paiement. Vos données restent lisibles — rien
            n’est perdu.
          </Banner>
        )}

        {a ? (
          <>
            {/* Les trois formules (29/12, lot 4) : Basic, Pro, Ultime. */}
            <ChoixDeLaFormule offre={a.offre} offres={a.offres} onFait={etat.reload} />
            <p className="muted small measure">
              {gnf(a.prixParEleveGnf)} par élève en moyenne. Vous en avez {a.eleves}{' '}
              aujourd’hui.
            </p>

            <div className="rows">
              <RowItem
                icon="clock"
                title="Au mois"
                sub={`${a.mois.jours} jours · ${gnf(a.mois.montantGnf)}`}
                end={
                  <Button
                    // Pendant un abonnement, on prolonge : la nouvelle
                    // période part de la fin de l'actuelle (0087, 17/12).
                    disabled={occupe !== null}
                    onClick={() => souscrire('MOIS')}
                  >
                    {occupe === 'MOIS'
                      ? 'En cours…'
                      : a.ouvert
                        ? 'Prolonger d’un mois'
                        : 'Payer au mois'}
                  </Button>
                }
              />
              <RowItem
                icon="wallet"
                tone="ok"
                title="À l’année"
                /* La remise est annoncée en pourcentage ET en montant : un
                   pourcentage ne se compare pas, un montant si. */
                sub={`${a.annee.jours} jours · ${gnf(a.annee.montantGnf)} — `
                  + `${Math.round(a.annee.remise * 100)} % de remise, soit `
                  + `${gnf(a.mois.montantGnf * 12 - a.annee.montantGnf)} `
                  + 'économisés'}
                end={
                  <Button
                    disabled={occupe !== null}
                    onClick={() => souscrire('ANNEE')}
                  >
                    {occupe === 'ANNEE'
                      ? 'En cours…'
                      : a.ouvert
                        ? 'Prolonger d’un an'
                        : 'Payer à l’année'}
                  </Button>
                }
              />
            </div>

            {/*
              Dit franchement : rien n'est prélevé par cet écran.

              `souscrire_ecole` ouvre la fenêtre et **émet la facture** ; le
              règlement se fait à part. Laisser croire à un paiement immédiat
              serait une promesse qu'aucun code ne tient — et c'est le genre
              de malentendu qui se découvre à la relance.
            */}
            <p className="faint micro measure">
              Ce bouton ouvre votre accès et émet la facture correspondante ;
              rien n’est prélevé ici. Pour la régler par Orange Money ou MTN
              MoMo, appelez le{' '}
              <a className="contact-lien" href={lienTelephone(NUMEROS[0])}>
                {numeroAffiche(NUMEROS[0])}
              </a>
              .
            </p>
          </>
        ) : null}

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {fait ? <Banner>{fait}</Banner> : null}
      </div>
    </>
  )
}

/**
 * Privée, ou visible de tous.
 *
 * =========================================================================
 * Pourquoi la phrase sur les groupes est la moitié de cet écran
 * =========================================================================
 *
 * Un directeur d'école guinéenne à qui l'on propose de « rendre son
 * établissement public » entend : *mes élèves vont être exposés*. Il a
 * raison d'y penser, et il ne cochera pas — pas par prudence excessive, par
 * responsabilité.
 *
 * Alors on le dit. `PUBLIC` ouvre **une** politique : la fiche de
 * l'établissement devient lisible. Les groupes, eux, ne dépendent pas de ce
 * réglage et ne peuvent pas en dépendre : l'appartenance se déduit d'une
 * relation réelle — qui enseigne quoi, qui est dans quelle classe — par
 * `est_membre_groupe`, et `visibility` n'entre pas dans cette fonction.
 *
 * Ce n'est donc pas une promesse commerciale, c'est une propriété du modèle.
 * Et la garantie est tenue **du serveur** (`groupesPrives`) et non d'une
 * chaîne écrite ici : deux clients écriraient deux phrases pour une même
 * garantie, et c'est la garantie qui compte.
 *
 * --- Ce que « public » apporte vraiment, dit sans vendre ---------------
 *
 * La fiche apparaît dans « Écoles » et dans « Club de révision ». C'est
 * tout, et c'est déjà beaucoup pour une école qui recrute. Promettre plus
 * ferait découvrir moins.
 */
/**
 * Le choix de la formule (29/12, lot 4) : trois cartes, chacune avec son prix
 * par apprenant, son montant pour l'effectif réel et ses limites.
 */
function ChoixDeLaFormule({
  offre,
  offres,
  onFait,
}: {
  offre: CodeFormuleEcole
  offres: (FormuleEcoleLue & { montantMoisGnf: number })[]
  onFait: () => void
}) {
  const [envoi, setEnvoi] = useState<CodeFormuleEcole>()
  const [erreur, setErreur] = useState<string>()
  const choisir = async (code: CodeFormuleEcole) => {
    setEnvoi(code)
    setErreur(undefined)
    try {
      await ecole.changerFormule(code)
      onFait()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le changement n’a pas abouti.')
    } finally {
      setEnvoi(undefined)
    }
  }
  return (
    <div className="stack stack--tight">
      <div className="formules-ecole">
        {offres.map((f) => (
          <div key={f.code} className="formule-ecole" aria-current={f.code === offre ? 'true' : undefined}>
            <strong>{f.nom}</strong>
            <span className="formule-ecole__prix">{gnf(f.prixParEleveGnf)} par apprenant</span>
            <span className="muted small">{gnf(f.montantMoisGnf)} par mois pour vos apprenants</span>
            <ul className="formule-ecole__lignes">
              <li>{`${f.professeurs} professeurs, ${f.maximumEleves} apprenants au plus`}</li>
              <li>{`${f.assistantParJour} questions à l’assistant par apprenant et par jour`}</li>
              <li>{`${f.seancesParMois} séances en direct comprises par apprenant et par mois`}</li>
              {f.studioCreations > 0 ? <li>{`Studio IA commun : ${f.studioCreations} créations par mois`}</li> : null}
              {servicesDeLaFormule(f).map((ligne) => (
                <li key={ligne}>{ligne}</li>
              ))}
              {f.plafondGnf ? <li>{`Jamais plus de ${gnf(f.plafondGnf)} par mois`}</li> : null}
            </ul>
            {f.code === offre ? (
              <span className="formule-ecole__actuelle">Votre abonnement</span>
            ) : (
              <Button variant="ghost" occupe={envoi === f.code} disabled={envoi !== undefined} onClick={() => void choisir(f.code)}>
                {`Passer à ${f.nom}`}
              </Button>
            )}
          </div>
        ))}
      </div>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
    </div>
  )
}

function Visibilite() {
  const etat = useAsync(() => ecole.visibilite())
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const publique = etat.data?.visibility === 'PUBLIC'

  async function basculer() {
    setOccupe(true)
    setErreur(null)
    try {
      await ecole.basculerVisibilite(publique ? 'PRIVATE' : 'PUBLIC')
      etat.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'Le réglage n’a pas changé.',
      )
    } finally {
      setOccupe(false)
    }
  }

  if (etat.loading) return <Skeleton />

  return (
    <>
      <div className="stack stack--tight">

        <Chip>{publique ? 'Visible de tous' : 'Privé'}</Chip>

        <p className="muted small">
          {publique
            ? 'Votre fiche apparaît dans la liste des établissements. Les '
              + 'familles peuvent la trouver et vous contacter.'
            : 'Votre établissement n’apparaît nulle part publiquement. Seuls '
              + 'vos professeurs et vos familles vous voient.'}
        </p>

        {/*
          La phrase qui décide du clic. Elle est au présent et sans
          condition, parce que c'est ainsi qu'elle est vraie — pas « nous
          nous engageons à », mais « restent ».
        */}
        {etat.data?.groupesPrives ? (
          <Banner>
            <strong>Vos groupes restent privés dans les deux cas.</strong>{' '}
            Rendre l’établissement visible ne change rien aux discussions :
            on n’entre dans un groupe de classe ou de matière qu’en y
            appartenant — un professeur qui y enseigne, un élève qui y est
            inscrit. Ce n’est pas un réglage, c’est la façon dont
            l’appartenance est calculée, et aucune option ne peut l’ouvrir.
          </Banner>
        ) : null}

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        <Button onClick={basculer} disabled={occupe}>
          {publique ? 'Repasser en privé' : 'Rendre visible de tous'}
        </Button>
      </div>
    </>
  )
}

/**
 * L'école crée le compte d'un professeur.
 *
 * =========================================================================
 * Pourquoi le mot de passe s'affiche à l'écran
 * =========================================================================
 *
 * **Zéro des comptes mesurés porte une adresse courriel**, et aucun parcours
 * n'en collecte. Un écran qui dirait « identifiants envoyés » laisserait le
 * directeur devant quelqu'un qui ne recevra jamais rien — et il n'aurait
 * aucun moyen de le savoir : l'envoi « réussit », la personne n'a rien.
 *
 * Alors on le montre, et on dit de le recopier. C'est moins élégant, et c'est
 * la seule forme qui marche dans le pays où ce produit est utilisé.
 *
 * `motDePasse` est **nul** quand le compte existait déjà : on ne réinvente
 * pas le mot de passe de quelqu'un parce qu'une deuxième école l'embauche. Ce
 * cas-là doit se lire autrement à l'écran, sinon le directeur attend un code
 * qui ne viendra pas.
 *
 * --- Pourquoi cet écran existait déjà dans une phrase -----------------
 *
 * « Inviter un professeur » renvoyait à « Ajouter un professeur — vous lui
 * remettrez son mot de passe ». Ce bouton **n'existait nulle part**, sur le
 * site ni ailleurs. Le directeur lisait donc une consigne qui désignait un
 * écran absent, et le seul chemin visible — l'invitation — ne marche que pour
 * quelqu'un qui a déjà un compte.
 *
 * C'est-à-dire que le cas principal — une école qui inscrit ses professeurs,
 * ce qui est tout l'objet de cette page — n'avait pas d'écran.
 */
function AjouterProfesseur({
  onAjoute,
}: {
  /** Appelé avec le professeur inscrit : la création d'une classe le propose aussitôt (20/12). */
  onAjoute?: (teacherId: string) => void
} = {}) {
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [numero, setNumero] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [cree, setCree] = useState<ProfesseurCree | null>(null)
  // Son nom, gardé pour la chouette : les champs se vident après l'ajout.
  const [pour, setPour] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  const ajouter = async () => {
    if (prenom.trim() === '' || nom.trim() === '') {
      setErreur('Le prénom et le nom sont demandés.')
      return
    }
    if (numeroNational(numero).length !== 9) {
      setErreur('Écrivez un numéro de neuf chiffres.')
      return
    }

    setEnvoi(true)
    setErreur(null)
    try {
      const resultat = await classeApi.inscrireProfesseur({
        firstName: prenom.trim(),
        lastName: nom.trim(),
        phone: numeroNational(numero),
      })
      setCree(resultat)
      setPour(`${prenom.trim()} ${nom.trim()}`)
      onAjoute?.(resultat.teacherId)
      setPrenom('')
      setNom('')
      setNumero('')
    } catch (cause) {
      /*
       * Le message du serveur tel quel.
       *
       * « Ce numéro appartient déjà à un compte qui n'est pas professeur »
       * dit quoi faire ; « la demande n'a pas abouti » ne dit rien — et c'est
       * exactement le cas que vous avez demandé de signaler à l'école.
       */
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'L’inscription n’a pas abouti. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="stack stack--tight form-col">
      <p className="muted small measure">
        Son compte est créé pour lui. Son mot de passe s’affiche ici, une
        seule fois : recopiez-le et remettez-le-lui.
      </p>

      <div className="champs">
        <Field label="Prénom">
          <TextInput
            value={prenom}
            maxLength={60}
            onChange={(e) => setPrenom(e.target.value)}
          />
        </Field>
        <Field label="Nom">
          <TextInput
            value={nom}
            maxLength={60}
            onChange={(e) => setNom(e.target.value)}
          />
        </Field>
      </div>

      <div className="champs">
        <Field label="Numéro">
          <span className="field__phone">
            <span className="field__prefix" aria-hidden="true">
              +224
            </span>
            <TextInput
              type="tel"
              inputMode="tel"
              maxLength={12}
              value={numeroEnForme(numero)}
              onChange={(e) => setNumero(numeroNational(e.target.value))}
            />
          </span>
        </Field>
        <Button occupe={envoi}
        libelleOccupe="Inscription…" onClick={ajouter}>
          Ajouter
        </Button>
      </div>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {/*
        Dit une fois, et dit franchement : cet écran est le seul endroit où
        ce mot de passe apparaît. Laisser le directeur le découvrir en
        quittant la page serait un coup de téléphone à un professeur qui ne
        peut pas se connecter. C'est la chouette qui le dit (21/12), avec le
        même mot que sur la page « Recruter un professeur ».
      */}
      {cree?.motDePasse ? (
        <MotDeChouette pose="montre">
          Le compte de {pour} est créé, et son mot de passe ne s’affichera plus.
          Recopiez-le maintenant.
        </MotDeChouette>
      ) : null}

      {cree ? (
        <Banner>
          {cree.motDePasse ? (
            <span className="stack stack--tight">
              <span>
                Identifiant : <code>{cree.identifiant}</code>
              </span>
              <span>
                Mot de passe provisoire : <code>{cree.motDePasse}</code>
              </span>
              <span className="faint micro">
                Le professeur le changera à sa première connexion.
              </span>
            </span>
          ) : (
            <span>
              <strong>{cree.identifiant}</strong> avait déjà un compte
              EduQuali. Il est maintenant rattaché à votre établissement, et
              garde son mot de passe habituel — nous ne le remplaçons pas.
            </span>
          )}
        </Banner>
      ) : null}
    </section>
  )
}

function InviterProfesseur() {
  const [numero, setNumero] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [dit, setDit] = useState<string>()

  const inviter = async () => {
    if (numeroNational(numero).length !== 9) {
      setDit('Écrivez un numéro de neuf chiffres.')
      return
    }
    setEnvoi(true)
    try {
      const { message } = await ecole.inviter(numero)
      setDit(message)
      setNumero('')
    } catch (cause) {
      setDit(
        cause instanceof Error
          ? cause.message
          : 'L’invitation n’a pas abouti. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="stack stack--tight form-col">
      <p className="muted small measure">
        Il verra votre invitation dans son application et décidera
        lui-même de la rejoindre.
      </p>

      <div className="champs">
        <Field label="Numéro">
          <span className="field__phone">
            <span className="field__prefix" aria-hidden="true">
              +224
            </span>
            <TextInput
              type="tel"
              inputMode="tel"
              maxLength={12}
              value={numeroEnForme(numero)}
              onChange={(e) => setNumero(numeroNational(e.target.value))}
            />
          </span>
        </Field>
        <Button variant="ghost" occupe={envoi}
        libelleOccupe="Envoi…" onClick={inviter}>
          Inviter
        </Button>
      </div>

      {dit ? <Banner>{dit}</Banner> : null}
    </section>
  )
}

/**
 * Créer une classe, avec ses professeurs et ses élèves (20/12), en étapes
 * depuis le 28/12.
 *
 * Demande du propriétaire : « le nom, le niveau et le professeur, puis le
 * bouton Suivant ; ajouter les élèves là, facultatif ». Le formulaire d'avant
 * montrait tout d'un coup : nom, niveau, matières, nouveau professeur et une
 * rangée d'élèves vide.
 *
 *   1. le nom de la classe ou de la salle ;
 *   2. le niveau (facultatif) ;
 *   3. le professeur principal, et sa matière dans la classe (facultatifs) ;
 *   4. les élèves (facultatif) : un par un, ou une liste importée.
 *
 * La classe créée, la fenêtre montre son lien d'invitation : c'est ce que
 * l'établissement partage pour que ses élèves s'inscrivent.
 */
function NouvelleClasse({
  onCree,
}: {
  /** Avec la classe et ses élèves ajoutés, quand tout est passé sans refus. */
  onCree: (creee?: { nom: string; eleves: number }) => void
}) {
  const niveaux = useAsync(() => api.levels(), [])
  const matieres = useAsync(() => api.subjects(), [])
  /*
   * Les professeurs de l'école, par l'appel qui existe déjà.
   *
   * `classe.professeurs()` sert la page « Professeurs » depuis le 24/10 —
   * en écrire un second donnerait deux listes du même ensemble, qui
   * finiraient par ne plus montrer les mêmes personnes.
   */
  const profs = useAsync(
    () =>
      serveurDisponible
        ? classeApi.professeurs()
        : Promise.resolve({ teachers: [] }),
    [],
  )

  const [etape, setEtape] = useState(1)
  const [nom, setNom] = useState('')
  const [niveauId, setNiveauId] = useState('')
  const [principal, setPrincipal] = useState('')
  const [matierePrincipale, setMatierePrincipale] = useState('')
  const [lignes, setLignes] = useState<{ subjectId: string; teacherId: string }[]>([])
  const [nouveauProf, setNouveauProf] = useState(false)
  const [saisis, setSaisis] = useState<EleveSaisi[]>([])
  const eleves = aEnvoyer(saisis)
  const [bilan, setBilan] = useState<{
    ajoutes: number
    refuses: { nom: string; numero: string; motif: string }[]
  }>()
  const [lien, setLien] = useState<string | null>()
  const [ajoutes, setAjoutes] = useState(0)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const creer = async (avecEleves: boolean) => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      const toutes = [
        ...(principal && matierePrincipale ? [{ subjectId: matierePrincipale, teacherId: principal }] : []),
        ...lignes.filter((l) => l.subjectId && l.teacherId && l.subjectId !== matierePrincipale),
      ]
      const { classeId, lien: lienCree } = await ecole.creerClasse({
        nom: nom.trim(),
        niveauId: niveauId || undefined,
        matieres: toutes,
        professeurPrincipal: principal || undefined,
      })
      // Les élèves, dans le même geste. Une ligne refusée n'annule rien :
      // elle revient avec son motif, et la classe existe.
      let n = 0
      if (avecEleves && eleves.length > 0) {
        const resultat = await ecole.ajouterEleves(classeId, eleves)
        n = resultat.ajoutes
        if ((resultat.refuses ?? []).length > 0) {
          setBilan({ ajoutes: resultat.ajoutes, refuses: resultat.refuses })
        }
      }
      void celebrer({ leger: true })
      setAjoutes(n)
      setLien(lienCree)
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'La classe n’a pas été créée.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  // La classe est créée : son lien, et « Terminer ».
  if (lien !== undefined) {
    return (
      <section className="stack form-col">
        <Banner>{nom.trim()} est créée{ajoutes > 0 ? `, avec ${ajoutes} élève${ajoutes > 1 ? 's' : ''}` : ''}.</Banner>
        {bilan ? (
          <div className="stack stack--tight">
            <span className="small">Ces lignes n’ont pas pu être ajoutées :</span>
            {bilan.refuses.map((r, i) => (
              <span className="faint micro" key={i}>
                {r.nom || '(sans nom)'} {r.numero} — {r.motif}
              </span>
            ))}
          </div>
        ) : null}
        {lien ? <LienDInvitation lien={lien} /> : null}
        <Button block onClick={() => onCree({ nom: nom.trim(), eleves: ajoutes })}>
          Terminer
        </Button>
      </section>
    )
  }

  return (
    <section className="stack form-col">
      <p className="etapes-classe__rang" aria-live="polite">
        Étape {etape} sur 4
        <span className="etapes-classe__points" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <i key={n} className={n <= etape ? 'fait' : undefined} />
          ))}
        </span>
      </p>

      {etape === 1 ? (
        <Field label="Nom de la classe ou de la salle" hint="« Terminale A », « Salle 3 »">
          <TextInput
            value={nom}
            maxLength={60}
            autoFocus
            onChange={(e) => setNom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && nom.trim()) setEtape(2)
            }}
            placeholder="Terminale A"
          />
        </Field>
      ) : null}

      {etape === 2 ? (
        <Field label="Niveau" hint="Facultatif">
          <Select value={niveauId} onChange={(e) => setNiveauId(e.target.value)}>
            <option value="">Choisir…</option>
            {(niveaux.data ?? []).map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {etape === 3 ? (
        <div className="stack stack--tight">
          <Field label="Professeur principal" hint="Facultatif : il se change en fin d’année">
            <Select value={principal} onChange={(e) => setPrincipal(e.target.value)}>
              <option value="">Choisir…</option>
              {(profs.data?.teachers ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName}
                </option>
              ))}
            </Select>
          </Field>
          {principal ? (
            <Field label="Sa matière dans cette classe" hint="Facultatif">
              <Select value={matierePrincipale} onChange={(e) => setMatierePrincipale(e.target.value)}>
                <option value="">Choisir…</option>
                {(matieres.data ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {/*
            Les autres matières, chacune avec son professeur : chaque ligne
            crée un groupe sous celui de la classe. Aucune ligne n'est ouverte
            d'avance.
          */}
          {lignes.map((ligne, index) => (
            <div className="row ligne-matiere" key={index} style={{ gap: 'var(--espace-2)' }}>
              <Select
                aria-label="Matière"
                value={ligne.subjectId}
                onChange={(e) =>
                  setLignes((l) => l.map((x, i) => (i === index ? { ...x, subjectId: e.target.value } : x)))
                }
              >
                <option value="">Matière…</option>
                {(matieres.data ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Professeur"
                value={ligne.teacherId}
                onChange={(e) =>
                  setLignes((l) => l.map((x, i) => (i === index ? { ...x, teacherId: e.target.value } : x)))
                }
              >
                <option value="">Professeur…</option>
                {(profs.data?.teachers ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
              </Select>
              <Button variant="quiet" onClick={() => setLignes((l) => l.filter((_, i) => i !== index))}>
                Retirer
              </Button>
            </div>
          ))}

          {nouveauProf ? (
            <AjouterProfesseur
              onAjoute={(teacherId) => {
                profs.reload()
                setPrincipal((avant) => avant || teacherId)
                setNouveauProf(false)
              }}
            />
          ) : (
            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Button variant="quiet" onClick={() => setLignes((l) => [...l, { subjectId: '', teacherId: '' }])}>
                Ajouter une autre matière
              </Button>
              <Button variant="quiet" onClick={() => setNouveauProf(true)}>
                Inscrire un nouveau professeur
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {etape === 4 ? (
        <div className="stack stack--tight">
          <h3 className="etiquette">Les élèves (facultatif)</h3>
          <AjoutDesEleves eleves={saisis} onChange={setSaisis} />
          <p className="faint micro">
            Chaque élève sans compte reçoit un SMS avec le lien pour s’inscrire. Vous pourrez aussi partager le lien de la classe.
          </p>
        </div>
      ) : null}

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <div className="etapes-classe__gestes">
        {etape > 1 ? (
          <Button variant="quiet" onClick={() => setEtape(etape - 1)}>
            Retour
          </Button>
        ) : (
          <span />
        )}
        {etape < 4 ? (
          <Button disabled={etape === 1 && !nom.trim()} onClick={() => setEtape(etape + 1)}>
            {etape === 3 ? 'Suivant : les élèves' : 'Suivant'}
          </Button>
        ) : (
          <span className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {eleves.length > 0 ? null : (
              <Button variant="quiet" disabled={envoi} onClick={() => void creer(false)}>
                Créer sans élèves
              </Button>
            )}
            {eleves.length > 0 ? (
              <Button disabled={envoi} occupe={envoi} libelleOccupe="Création…" onClick={() => void creer(true)}>
                {`Créer la classe avec ${eleves.length} élève${eleves.length > 1 ? 's' : ''}`}
              </Button>
            ) : null}
          </span>
        )}
      </div>
    </section>
  )
}

/** Le lien d'invitation d'une classe : à copier, ou à envoyer. */
function LienDInvitation({ lien, onEnvoyer }: { lien: string; onEnvoyer?: () => void }) {
  const [copie, setCopie] = useState(false)
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Le presse-papiers refusé : le lien reste lisible, et se sélectionne.
    }
  }
  return (
    <section className="lien-classe" aria-labelledby="lien-classe">
      <h3 id="lien-classe" className="lien-classe__titre">Lien d’invitation</h3>
      <p className="muted small">Les élèves qui l’ouvrent envoient leur demande ; vous l’acceptez ici.</p>
      <input className="field__input" value={lien} readOnly aria-label="Lien d’invitation de la classe" onFocus={(e) => e.currentTarget.select()} />
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={() => void copier()}>
          {copie ? 'Lien copié' : 'Copier le lien'}
        </Button>
        {onEnvoyer ? (
          <Button onClick={onEnvoyer}>Envoyer le lien</Button>
        ) : (
          <a
            className="btn btn--ghost"
            href={`https://wa.me/?text=${encodeURIComponent(`Inscrivez-vous dans notre classe sur EduQuali : ${lien}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Partager sur WhatsApp
          </a>
        )}
      </div>
    </section>
  )
}

/**
 * Une classe, et sa fenêtre (28/12).
 *
 * Demande du propriétaire : « au clic, la fenêtre montre le détail de la
 * classe, sans formulaire d'ajout ; un bouton Ajouter des élèves en bas.
 * En haut, le lien d'invitation ; au clic, une fenêtre demande un ou
 * plusieurs numéros pour l'envoyer. » Quatre vues, une seule fenêtre à la
 * fois : la classe, l'envoi du lien, l'ajout d'élèves, la fin d'année.
 */
function ClasseCard({
  classe,
  onImport,
}: {
  classe: ClasseEcole
  onImport: () => void
}) {
  const [vue, setVue] = useState<'classe' | 'lien' | 'ajouter' | 'modifier' | null>(null)
  const fiche = useAsync(
    () => (vue !== null && serveurDisponible ? ecole.classe(classe.id) : Promise.resolve(undefined)),
    [vue !== null, classe.id],
  )
  const fermer = () => setVue(null)
  const recharger = () => {
    fiche.reload()
    onImport()
  }

  return (
    <>
      {/*
        Une ligne par classe (15/12) : son nom, son effectif, et les demandes
        qui attendent (28/12). Le détail s'ouvre en la touchant.
      */}
      <RowItem
        icon="users"
        title={classe.nom}
        sub={[
          classe.eleves === 0 ? 'Aucun élève pour l’instant' : `${classe.eleves} élève${classe.eleves > 1 ? 's' : ''}`,
          classe.demandes ? `${classe.demandes} demande${classe.demandes > 1 ? 's' : ''} en attente` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        onClick={() => setVue('classe')}
      />

      {vue === 'classe' ? (
        <Dialogue titre={classe.nom} onFermer={fermer}>
          {fiche.loading && !fiche.data ? (
            <Skeleton height={64} count={3} />
          ) : fiche.error || !fiche.data ? (
            <Banner tone="ko">{fiche.error ?? 'La classe n’a pas pu être lue.'}</Banner>
          ) : (
            <div className="stack">
              {fiche.data.lien ? <LienDInvitation lien={fiche.data.lien} onEnvoyer={() => setVue('lien')} /> : null}
              <div className="resume-classe resume-classe--deux">
                <span>
                  <span className="carte-classe__libelle">Élèves</span>
                  <b>{fiche.data.eleves.length}</b>
                </span>
                <span>
                  <span className="carte-classe__libelle">Professeur principal</span>
                  <b className="resume-classe__mot">{fiche.data.professeurPrincipal?.nom ?? '—'}</b>
                </span>
              </div>
              <DemandesDeLaClasse demandes={fiche.data.demandes ?? []} onRepondu={recharger} />
              {fiche.data.eleves.length === 0 ? (
                <p className="muted small">Aucun élève pour l’instant : partagez le lien, ou ajoutez-les.</p>
              ) : (
                <ul className="pile-eleves" aria-label="Les élèves de la classe">
                  {fiche.data.eleves.map((e) => (
                    <li key={e.id} className="pile-eleves__carte">
                      <span className="ajout-eleves__initiales" aria-hidden="true">
                        {e.nom
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((m) => m[0]?.toUpperCase())
                          .join('')}
                      </span>
                      <span className="ajout-eleves__qui">
                        <strong>{e.nom}</strong>
                        <span className="muted small">
                          {e.numero ? numeroEnForme(e.numero) : '—'}
                          {e.matricule ? ` · ${e.matricule}` : ''}
                        </span>
                      </span>
                      <Chip tone={e.inscrit ? 'ok' : 'attente'}>{e.inscrit ? 'Inscrit' : 'Invité'}</Chip>
                    </li>
                  ))}
                </ul>
              )}
              <div className="fenetre-classe__pied">
                <Button onClick={() => setVue('ajouter')}>
                  <Icon name="plus" size={18} />
                  Ajouter des élèves
                </Button>
                <Button variant="quiet" onClick={() => setVue('modifier')}>
                  Modifier la classe
                </Button>
                <Link className="small" to={`/classes/${classe.id}`}>
                  Séances et détails
                </Link>
              </div>
            </div>
          )}
        </Dialogue>
      ) : null}

      {vue === 'lien' && fiche.data?.lien ? (
        <Dialogue titre="Envoyer le lien d’invitation" onFermer={() => setVue('classe')}>
          <EnvoyerLeLien classeId={classe.id} lien={fiche.data.lien} onRetour={() => setVue('classe')} />
        </Dialogue>
      ) : null}

      {vue === 'ajouter' ? (
        <Dialogue titre={`Ajouter des élèves · ${classe.nom}`} onFermer={() => setVue('classe')}>
          <AjouterALaClasse classeId={classe.id} onAjoute={recharger} onRetour={() => setVue('classe')} />
        </Dialogue>
      ) : null}

      {vue === 'modifier' && fiche.data ? (
        <Dialogue titre="Modifier la classe" onFermer={() => setVue('classe')}>
          <ModifierLaClasse
            fiche={fiche.data}
            onFait={() => {
              recharger()
              setVue('classe')
            }}
          />
        </Dialogue>
      ) : null}
    </>
  )
}

/**
 * Envoyer le lien de la classe à un ou plusieurs numéros (28/12). Rien n'est
 * ajouté à la classe : l'élève s'inscrit par le lien, et l'établissement
 * accepte sa demande. Sans SMS, le lien part par WhatsApp.
 */
function EnvoyerLeLien({ classeId, lien, onRetour }: { classeId: string; lien: string; onRetour: () => void }) {
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [resultat, setResultat] = useState<{ envoyes: number; sansSms: number; refuses: string[] }>()
  const [erreur, setErreur] = useState<string>()
  const numeros = texte
    .split(/[\n,;]+/)
    .map((n) => n.trim())
    .filter(Boolean)
  const valides = numeros.filter((n) => numeroNational(n).length === 9)

  const envoyer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setResultat(await ecole.envoyerLeLien(classeId, numeros))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'L’envoi n’est pas parti. Réessayez dans un instant.')
    } finally {
      setEnvoi(false)
    }
  }

  if (resultat) {
    return (
      <div className="stack">
        {resultat.envoyes > 0 ? (
          <Banner>
            {resultat.envoyes} SMS envoyé{resultat.envoyes > 1 ? 's' : ''} avec le lien de la classe.
          </Banner>
        ) : null}
        {resultat.sansSms > 0 ? (
          <div className="stack stack--tight">
            <span className="small">
              {resultat.sansSms} numéro{resultat.sansSms > 1 ? 's' : ''} sans SMS : envoyez le lien par WhatsApp.
            </span>
            <a
              className="btn btn--ghost"
              href={`https://wa.me/?text=${encodeURIComponent(`Inscrivez-vous dans notre classe sur EduQuali : ${lien}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Envoyer par WhatsApp
            </a>
          </div>
        ) : null}
        {resultat.refuses.length > 0 ? (
          <span className="faint micro">Numéros illisibles : {resultat.refuses.join(', ')}</span>
        ) : null}
        <Button block onClick={onRetour}>
          Revenir à la classe
        </Button>
      </div>
    )
  }

  return (
    <div className="stack">
      <Field label="Numéros" hint="Un par ligne, ou séparés par des virgules">
        <textarea
          className="field__input"
          rows={5}
          value={texte}
          autoFocus
          inputMode="tel"
          onChange={(e) => setTexte(e.target.value)}
          placeholder={'620 12 34 56\n621 00 00 00'}
        />
      </Field>
      <span className="muted small">
        {valides.length} numéro{valides.length > 1 ? 's' : ''} valide{valides.length > 1 ? 's' : ''}
        {numeros.length > valides.length ? ` · ${numeros.length - valides.length} à corriger` : ''}
      </span>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <div className="etapes-classe__gestes">
        <Button variant="quiet" onClick={onRetour}>
          Retour
        </Button>
        <Button disabled={valides.length === 0 || envoi} occupe={envoi} libelleOccupe="Envoi…" onClick={() => void envoyer()}>
          {valides.length > 0 ? `Envoyer à ${valides.length} numéro${valides.length > 1 ? 's' : ''}` : 'Envoyer le lien'}
        </Button>
      </div>
    </div>
  )
}

/** Ajouter des élèves à une classe existante : un par un, ou une liste. */
function AjouterALaClasse({ classeId, onAjoute, onRetour }: { classeId: string; onAjoute: () => void; onRetour: () => void }) {
  const [saisis, setSaisis] = useState<EleveSaisi[]>([])
  const [envoi, setEnvoi] = useState(false)
  const [bilan, setBilan] = useState<{
    ajoutes: number
    refuses: { nom: string; numero: string; motif: string }[]
    montantGnf: number | null
    sms?: { envoyes: number; sansSms: number }
    lien?: string
  }>()
  const lignes = aEnvoyer(saisis)

  const importer = async () => {
    setEnvoi(true)
    try {
      const resultat = await ecole.ajouterEleves(classeId, lignes)
      setBilan({
        ajoutes: resultat.ajoutes,
        refuses: resultat.refuses ?? [],
        montantGnf: resultat.facture?.montantGnf ?? null,
        sms: resultat.sms,
        lien: resultat.lienDInscription,
      })
      setSaisis([])
      onAjoute()
    } catch (cause) {
      setBilan({
        ajoutes: 0,
        refuses: [{ nom: '', numero: '', motif: cause instanceof Error ? cause.message : 'L’ajout a échoué.' }],
        montantGnf: null,
      })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="stack">
      <AjoutDesEleves eleves={saisis} onChange={setSaisis} />
      {/*
        Le bilan dit les deux choses séparément : « 28 ajoutés » seul
        laisserait croire que les 30 lignes sont passées.
      */}
      {bilan ? (
        <div className="stack stack--tight">
          <Banner tone={bilan.refuses.length > 0 ? 'attente' : undefined}>
            {bilan.ajoutes} élève{bilan.ajoutes > 1 ? 's' : ''} ajouté{bilan.ajoutes > 1 ? 's' : ''}.
            {bilan.montantGnf ? ` ${gnf(bilan.montantGnf)} facturés pour ce mois.` : ''}
          </Banner>
          {bilan.refuses.map((r, i) => (
            <span className="faint micro" key={i}>
              {r.nom || '(sans nom)'} {r.numero} — {r.motif}
            </span>
          ))}
          {bilan.sms && bilan.sms.envoyes > 0 ? (
            <span className="small">
              {bilan.sms.envoyes} SMS d’inscription envoyé{bilan.sms.envoyes > 1 ? 's' : ''}.
            </span>
          ) : null}
          {/* Le SMS d'inscription (25/12) : parti, ou le lien à envoyer soi-même. */}
          {bilan.sms && bilan.sms.sansSms > 0 && bilan.lien ? (
            <div className="stack stack--tight">
              <span className="small">
                {bilan.sms.sansSms} élève{bilan.sms.sansSms > 1 ? 's' : ''} sans SMS : envoyez-leur le lien d’inscription.
              </span>
              <a
                className="btn btn--ghost"
                href={`https://wa.me/?text=${encodeURIComponent(`Créez votre compte EduQuali avec votre numéro : ${bilan.lien}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Envoyer le lien par WhatsApp
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="etapes-classe__gestes">
        <Button variant="quiet" onClick={onRetour}>
          Retour
        </Button>
        <Button disabled={lignes.length === 0 || envoi} occupe={envoi} libelleOccupe="Ajout…" onClick={() => void importer()}>
          {lignes.length === 0 ? 'Ajouter les élèves' : `Ajouter ${lignes.length} élève${lignes.length > 1 ? 's' : ''}`}
        </Button>
      </div>
    </div>
  )
}

/**
 * Fin d'année (28/12) : changer le nom, le niveau, le professeur principal,
 * et garder les élèves qui continuent. Les autres sont retirés : ils quittent
 * la classe et ses groupes, et ne sont plus facturés.
 */
function ModifierLaClasse({ fiche, onFait }: { fiche: FicheClasse; onFait: () => void }) {
  const niveaux = useAsync(() => api.levels(), [])
  const profs = useAsync(
    () => (serveurDisponible ? classeApi.professeurs() : Promise.resolve({ teachers: [] })),
    [],
  )
  const [nom, setNom] = useState(fiche.nom)
  const [niveauId, setNiveauId] = useState(fiche.niveauId ?? '')
  const [principal, setPrincipal] = useState(fiche.professeurPrincipal?.id ?? '')
  const [restent, setRestent] = useState<ReadonlySet<string>>(() => new Set(fiche.eleves.map((e) => e.id)))
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const partent = fiche.eleves.filter((e) => !restent.has(e.id))

  const enregistrer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.modifierClasse(fiche.id, {
        nom: nom.trim(),
        niveauId: niveauId || null,
        professeurPrincipal: principal || null,
      })
      for (const e of partent) await ecole.retirerEleve(fiche.id, e.id)
      onFait()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La classe n’a pas pu être modifiée.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="stack">
      <Field label="Nom de la classe ou de la salle">
        <TextInput value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
      </Field>
      <Field label="Niveau">
        <Select value={niveauId} onChange={(e) => setNiveauId(e.target.value)}>
          <option value="">Aucun</option>
          {(niveaux.data ?? []).map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Professeur principal">
        <Select value={principal} onChange={(e) => setPrincipal(e.target.value)}>
          <option value="">Aucun</option>
          {(profs.data?.teachers ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.firstName} {p.lastName}
            </option>
          ))}
        </Select>
      </Field>
      {fiche.eleves.length > 0 ? (
        <fieldset className="eleves-qui-restent">
          <legend className="etiquette">Les élèves qui continuent</legend>
          {fiche.eleves.map((e) => (
            <label key={e.id} className="eleves-qui-restent__ligne">
              <input
                type="checkbox"
                checked={restent.has(e.id)}
                onChange={(ev) =>
                  setRestent((avant) => {
                    const suite = new Set(avant)
                    if (ev.target.checked) suite.add(e.id)
                    else suite.delete(e.id)
                    return suite
                  })
                }
              />
              {e.nom}
            </label>
          ))}
        </fieldset>
      ) : null}
      {partent.length > 0 ? (
        <span className="muted small">
          {partent.length} élève{partent.length > 1 ? 's' : ''} quitte{partent.length > 1 ? 'nt' : ''} la classe et n’{partent.length > 1 ? 'est' : 'est'} plus facturé{partent.length > 1 ? 's' : ''}.
        </span>
      ) : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button block disabled={!nom.trim() || envoi} occupe={envoi} libelleOccupe="Enregistrement…" onClick={() => void enregistrer()}>
        Enregistrer
      </Button>
    </div>
  )
}

/**
 * Vos professeurs, et « Retirer » (17/12). La seule liste était le menu
 * déroulant de « Nouvelle classe ». Le serveur refuse de retirer un
 * professeur qui enseigne encore une matière, et dit laquelle.
 */
function VosProfesseurs() {
  const profs = useAsync(
    () => (serveurDisponible ? classeApi.professeurs() : Promise.resolve(undefined)),
    [],
  )
  const enAttente = useEnAttente()
  const liste = profs.data?.teachers ?? []
  if (liste.length === 0) return null

  // Retirer : « Annuler » cinq secondes avant que le retrait parte (lot 6).
  const retirer = (p: { id: string; firstName: string; lastName: string }) =>
    differer({
      cle: `professeur:${p.id}`,
      texte: `${`${p.firstName} ${p.lastName}`.trim() || 'Ce professeur'} ne fait plus partie de l’établissement.`,
      faire: () => ecole.retirerProfesseur(p.id),
      apres: () => profs.reload(),
    })

  return (
    <Card>
      <div className="stack stack--tight">
        <h2 className="etiquette">Vos professeurs</h2>
        {liste.filter((p) => !enAttente(`professeur:${p.id}`)).map((p) => (
          <div className="row row--between small" key={p.id}>
            <span>
              <strong>{`${p.firstName} ${p.lastName}`.trim() || 'Professeur'}</strong>
              {p.headline ? ` · ${p.headline}` : ''}
            </span>
            <Button variant="quiet" onClick={() => retirer(p)}>
              Retirer
            </Button>
          </div>
        ))}
      </div>
    </Card>
  )
}
