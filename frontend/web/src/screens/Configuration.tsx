import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { api } from '../api'
import {
  // Alias : `classe` est aussi le nom de la donnee passee a
  // `ClasseCard`, et deux sens pour un mot dans un meme fichier se lisent
  // mal — meme quand le compilateur s'y retrouve.
  classe as classeApi,
  ecole,
  serveurDisponible,
  type ProfesseurCree,
  type ClasseEcole,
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
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { aEnvoyer, SaisieDesEleves, type EleveSaisi } from '../components/SaisieDesEleves'
import { useAsync } from '../lib/useAsync'
import { celebrer } from '../components/Reussite'
import { MotDeChouette } from '../components/Chouette'
import { NUMEROS, lienTelephone, numeroAffiche } from '../lib/contact'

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
    'classe' | 'professeur' | 'abonnement' | 'visibilite' | null
  >(() => {
    const demande = (state as { ouvrir?: string } | null)?.ouvrir
    return demande === 'abonnement' || demande === 'visibilite' ? demande : null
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
            <p className="muted small measure">
              {gnf(a.prixParEleveGnf)} par élève. Vous en avez {a.eleves}{' '}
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
 * Créer une classe, avec ses professeurs et ses élèves (20/12).
 *
 * Tout se fait dans ce formulaire : une matière et son professeur, un
 * professeur nouveau inscrit sans quitter la page, et la liste des élèves
 * collée. Il fallait créer la classe, puis la rouvrir pour ses élèves, et
 * passer par une autre page pour un professeur qui n'était pas encore là.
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

  const [nom, setNom] = useState('')
  const [niveauId, setNiveauId] = useState('')
  const [lignes, setLignes] = useState<{ subjectId: string; teacherId: string }[]>(
    [],
  )
  const [nouveauProf, setNouveauProf] = useState(false)
  // Un élève par rangée : Nom, Prénom, Téléphone (25/12).
  const [saisis, setSaisis] = useState<EleveSaisi[]>([])
  const eleves = aEnvoyer(saisis)
  const [bilan, setBilan] = useState<{
    ajoutes: number
    refuses: { nom: string; numero: string; motif: string }[]
  }>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const creer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      const { classeId } = await ecole.creerClasse({
        nom: nom.trim(),
        niveauId: niveauId || undefined,
        matieres: lignes.filter((l) => l.subjectId && l.teacherId),
      })
      // Les élèves, dans le même geste. Une ligne refusée n'annule rien :
      // elle revient avec son motif, et la classe existe.
      let ajoutes = 0
      if (eleves.length > 0) {
        const resultat = await ecole.ajouterEleves(classeId, eleves)
        if ((resultat.refuses ?? []).length > 0) {
          setBilan({ ajoutes: resultat.ajoutes, refuses: resultat.refuses })
          return
        }
        ajoutes = resultat.ajoutes
      }
      void celebrer({ leger: true })
      const creee = { nom: nom.trim(), eleves: ajoutes }
      setNom('')
      setLignes([])
      setSaisis([])
      onCree(creee)
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'La classe n’a pas été créée.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  const complet = nom.trim().length >= 1

  return (
    <section className="stack stack--tight form-col">

      <div className="champs">
        <Field label="Nom" hint="« Terminale A »">
          <TextInput
            value={nom}
            maxLength={60}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Terminale A"
          />
        </Field>
        <Field label="Niveau">
          <Select value={niveauId} onChange={(e) => setNiveauId(e.target.value)}>
            <option value="">Choisir…</option>
            {(niveaux.data ?? []).map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/*
        Une matière, un professeur.

        Chaque ligne crée un sous-groupe sous celui de la classe, et c'est ce
        professeur-là qui l'administre. Le serveur refuse quelqu'un qui n'a
        pas accepté de rejoindre l'établissement : sans ce refus, le mettre
        dans une classe lui donnerait accès au groupe sans son accord.
      */}
      {lignes.map((ligne, index) => (
        <div className="row ligne-matiere" key={index} style={{ gap: 'var(--espace-2)' }}>
          <Select
            value={ligne.subjectId}
            onChange={(e) =>
              setLignes((l) =>
                l.map((x, i) =>
                  i === index ? { ...x, subjectId: e.target.value } : x,
                ),
              )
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
            value={ligne.teacherId}
            onChange={(e) =>
              setLignes((l) =>
                l.map((x, i) =>
                  i === index ? { ...x, teacherId: e.target.value } : x,
                ),
              )
            }
          >
            <option value="">Professeur…</option>
            {(profs.data?.teachers ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName}
              </option>
            ))}
          </Select>
          <Button
            variant="quiet"
            onClick={() => setLignes((l) => l.filter((_, i) => i !== index))}
          >
            Retirer
          </Button>
        </div>
      ))}

      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button
          variant="ghost"
          onClick={() =>
            setLignes((l) => [...l, { subjectId: '', teacherId: '' }])
          }
        >
          Ajouter une matière
        </Button>
        {nouveauProf ? null : (
          <Button variant="quiet" onClick={() => setNouveauProf(true)}>
            Inscrire un nouveau professeur
          </Button>
        )}
      </div>

      {/* Un professeur pas encore dans l'établissement : inscrit ici, puis
          proposé sur une nouvelle ligne de matière (20/12). */}
      {nouveauProf ? <h3 className="etiquette">Nouveau professeur</h3> : null}
      {nouveauProf ? (
        <AjouterProfesseur
          onAjoute={(teacherId) => {
            profs.reload()
            setLignes((l) => [...l, { subjectId: '', teacherId }])
          }}
        />
      ) : null}

      <h3 className="etiquette">Les élèves (facultatif)</h3>
      <SaisieDesEleves eleves={saisis} onChange={setSaisis} />
      <p className="faint micro">Chaque élève sans compte reçoit un SMS avec le lien pour s’inscrire.</p>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {bilan ? (
        <div className="stack stack--tight">
          <Banner tone="attente">
            Classe créée. {bilan.ajoutes} élève{bilan.ajoutes > 1 ? 's' : ''} ajouté
            {bilan.ajoutes > 1 ? 's' : ''} ; ces lignes n’ont pas pu l’être :
          </Banner>
          {bilan.refuses.map((r, i) => (
            <span className="faint micro" key={i}>
              {r.nom || '(sans nom)'} {r.numero} — {r.motif}
            </span>
          ))}
          <Button block onClick={() => onCree()}>
            Terminer
          </Button>
        </div>
      ) : (
        <Button block disabled={!complet || envoi} onClick={creer}
          occupe={envoi}
          libelleOccupe="Création…"
        >
          {eleves.length > 0
            ? `Créer la classe avec ${eleves.length} élève${eleves.length > 1 ? 's' : ''}`
            : 'Créer la classe et ses groupes'}
        </Button>
      )}
    </section>
  )
}

/**
 * Une classe, et l'import de ses élèves.
 *
 * --- Pourquoi un champ libre, et pas un fichier ------------------------
 *
 * La liste existe sur papier ou dans un tableur. Coller trente lignes est le
 * geste le plus court ; demander un fichier CSV obligerait à l'exporter, à
 * le nommer, à le retrouver — trois occasions d'abandonner.
 */
function ClasseCard({
  classe,
  onImport,
}: {
  classe: ClasseEcole
  onImport: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [saisis, setSaisis] = useState<EleveSaisi[]>([])
  const [envoi, setEnvoi] = useState(false)
  const [bilan, setBilan] = useState<{
    ajoutes: number
    refuses: { nom: string; numero: string; motif: string }[]
    montantGnf: number | null
    sms?: { envoyes: number; sansSms: number }
    lien?: string
  }>()

  /*
   * La lecture vit dans `lib/liste-collee`, et pas ici.
   *
   * C'est le seul endroit de cette page qui **interprète** — tout le reste
   * affiche ou transmet. Une erreur d'interprétation ne lève rien : elle
   * met un numéro dans le nom, ou coupe un nom en deux, et le directeur
   * voit « 28 ajoutés » sans savoir que l'un s'appelle « Mamadou 620 ».
   *
   * Sortie du composant, elle est éprouvée sur les cinq séparateurs réels
   * et sur le cas qui décide de la règle : un chiffre dans le nom.
   */
  const lignes = aEnvoyer(saisis)

  const importer = async () => {
    setEnvoi(true)
    try {
      const resultat = await ecole.ajouterEleves(classe.id, lignes)
      setBilan({
        ajoutes: resultat.ajoutes,
        refuses: resultat.refuses ?? [],
        montantGnf: resultat.facture?.montantGnf ?? null,
        sms: resultat.sms,
        lien: resultat.lienDInscription,
      })
      setSaisis([])
      onImport()
    } catch (cause) {
      setBilan({
        ajoutes: 0,
        refuses: [
          {
            nom: '',
            numero: '',
            motif:
              cause instanceof Error ? cause.message : 'L’import a échoué.',
          },
        ],
        montantGnf: null,
      })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <>
      {/*
        Une ligne par classe (15/12) : son nom, son effectif. La saisie des
        élèves s'ouvre en la touchant.

        La carte portait le champ de saisie ouvert, puis un bouton répété
        sous chaque nom : dix classes, dix fois « Ajouter des élèves ».
      */}
      <RowItem
        icon="users"
        title={classe.nom}
        sub={
          classe.eleves === 0
            ? 'Aucun élève pour l’instant'
            : `${classe.eleves} élève${classe.eleves > 1 ? 's' : ''}`
        }
        onClick={() => setOuvert(true)}
      />

      {ouvert ? (
        <Dialogue titre={classe.nom} onFermer={() => setOuvert(false)}>
          {/* La fiche : matières, inscrits, invités, « Retirer » (17/12). */}
          <Link className="small" to={`/classes/${classe.id}`}>
            Voir la fiche de la classe
          </Link>
          <h3 className="etiquette">Ajouter des élèves</h3>
        <SaisieDesEleves eleves={saisis} onChange={setSaisis} />

        <Button
          variant="ghost"
          disabled={lignes.length === 0 || envoi}
          onClick={importer}
          occupe={envoi}
          libelleOccupe="Import…"
        >
          {lignes.length === 0
            ? 'Ajouter les élèves'
            : `Ajouter ${lignes.length} élève${lignes.length > 1 ? 's' : ''}`}
        </Button>

        {/*
          Le bilan dit les deux choses séparément.

          « 28 ajoutés » seul laisserait croire que les 30 lignes sont
          passées. Les deux refusées sont rendues avec leur motif, pour
          qu'on corrige celles-là — et seulement celles-là.
        */}
        {bilan ? (
          <div className="stack stack--tight">
            <Banner tone={bilan.refuses.length > 0 ? 'attente' : undefined}>
              {bilan.ajoutes} élève{bilan.ajoutes > 1 ? 's' : ''} ajouté
              {bilan.ajoutes > 1 ? 's' : ''}.
              {bilan.montantGnf
                ? ` ${gnf(bilan.montantGnf)} facturés pour ce mois.`
                : ''}
            </Banner>
            {bilan.refuses.map((r, i) => (
              <span className="faint micro" key={i}>
                {r.nom || '(sans nom)'} {r.numero} — {r.motif}
              </span>
            ))}
            {/* Le SMS d'inscription (25/12) : parti, ou le lien à envoyer soi-même. */}
            {bilan.sms && bilan.sms.envoyes > 0 ? (
              <span className="small">
                {bilan.sms.envoyes} SMS d’inscription envoyé{bilan.sms.envoyes > 1 ? 's' : ''}.
              </span>
            ) : null}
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
        </Dialogue>
      ) : null}
    </>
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
  const [aRetirer, setARetirer] = useState<string>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const liste = profs.data?.teachers ?? []
  if (liste.length === 0) return null

  const retirer = async (id: string) => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.retirerProfesseur(id)
      setARetirer(undefined)
      profs.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <h2 className="etiquette">Vos professeurs</h2>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {liste.map((p) => (
          <div className="row row--between small" key={p.id}>
            <span>
              <strong>{`${p.firstName} ${p.lastName}`.trim() || 'Professeur'}</strong>
              {p.headline ? ` · ${p.headline}` : ''}
            </span>
            {aRetirer === p.id ? (
              <span className="row" style={{ gap: 'var(--espace-2)' }}>
                <Button variant="ghost" occupe={envoi} libelleOccupe="Retrait…" onClick={() => retirer(p.id)}>
                  Confirmer
                </Button>
                <Button variant="quiet" onClick={() => setARetirer(undefined)}>
                  Garder
                </Button>
              </span>
            ) : (
              <Button variant="quiet" onClick={() => setARetirer(p.id)}>
                Retirer
              </Button>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}
