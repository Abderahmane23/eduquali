import { useState } from 'react'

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
import { PageHead, RowItem, gnf } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { lireListeCollee } from '../lib/liste-collee'
import { useAsync } from '../lib/useAsync'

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
        <h1 className="page-title">Configuration</h1>
        <Banner tone="attente">
          Cette page écrit sur le serveur EduQuali, qui n’est pas relié à ce
          site.
        </Banner>
      </div>
    )
  }

  if (classes.loading) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const etat = classes.data
  const factures = facturation.data

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Configuration"
        stats={
          etat
            ? [
                { value: etat.classes.length, label: 'classes' },
                { value: etat.elevesFactures, label: 'élèves' },
                {
                  value: gnf(etat.elevesFactures * etat.prixParEleveGnf),
                  label: 'par mois',
                },
              ]
            : undefined
        }
      />

      {/*
        Le coût est dit AVANT la saisie, pas après.

        Un prix découvert à la facture est la meilleure façon de perdre
        quelqu'un qui n'avait rien compris de travers. Et il décide de la
        taille de l'import : un directeur qui voit le total change parfois
        d'avis sur le nombre de classes qu'il configure ce mois-ci.
      */}
      {etat ? (
        <Card>
          <div className="stack stack--tight">
            <strong>
              {gnf(etat.prixParEleveGnf)} par élève et par mois.
            </strong>
            <span className="muted small">
              Tu en as {etat.elevesFactures} aujourd’hui, soit{' '}
              {gnf(etat.elevesFactures * etat.prixParEleveGnf)} par mois.
              Ajouter des élèves en cours de mois ne bloque rien : la
              différence est facturée au même tarif.
            </span>
            {factures && factures.moisEnCoursGnf > 0 ? (
              <span className="faint micro">
                {gnf(factures.moisEnCoursGnf)} déjà facturés ce mois-ci.
              </span>
            ) : null}
          </div>
        </Card>
      ) : null}

      <Abonnement />

      <Visibilite />

      <AjouterProfesseur />

      <InviterProfesseur />

      <NouvelleClasse onCree={() => classes.reload()} />

      {etat && etat.classes.length > 0 ? (
        <section className="stack">
          <h2 className="section-title">Tes classes</h2>
          {etat.classes.map((classe) => (
            <ClasseCard
              key={classe.id}
              classe={classe}
              onImport={() => {
                classes.reload()
                facturation.reload()
              }}
            />
          ))}
        </section>
      ) : (
        <EmptyState
          icon="clipboard"
          title="Aucune classe"
          description="Crée une classe pour y affecter tes professeurs et tes élèves."
        />
      )}
    </div>
  )
}

/**
 * Inviter un professeur qui a déjà un compte.
 *
 * --- L'écran ne doit rien déduire de la réponse ------------------------
 *
 * Le serveur répond **la même chose** dans les trois cas : compte
 * professeur, compte d'un autre rôle, numéro inconnu. Afficher « invitation
 * envoyée » referait de ce champ l'annuaire que le serveur vient de fermer —
 * on taperait des numéros et on lirait l'écran.
 *
 * Le message est donc conditionnel, comme la réponse.
 */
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
    <Card>
      <div className="stack stack--tight">
        <h2 className="section-title">Ton abonnement</h2>

        {a?.ouvert ? (
          <Banner>
            <strong>Actif</strong> — formule{' '}
            {a.formule === 'ANNEE' ? 'annuelle' : 'mensuelle'}, jusqu’au{' '}
            {a.finitLe
              ? new Date(a.finitLe).toLocaleDateString('fr-FR')
              : '—'}
            .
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
            <strong>Aucun abonnement actif.</strong> Tu peux saisir tes
            professeurs, mais la création de classes et l’ajout d’élèves sont
            bloqués jusqu’au paiement. Tes données restent lisibles — rien
            n’est perdu.
          </Banner>
        )}

        {a ? (
          <>
            <p className="muted small measure">
              {gnf(a.prixParEleveGnf)} par élève. Tu en as {a.eleves}{' '}
              aujourd’hui.
            </p>

            <div className="rows">
              <RowItem
                icon="clock"
                title="Au mois"
                sub={`${a.mois.jours} jours · ${gnf(a.mois.montantGnf)}`}
                end={
                  <Button
                    disabled={occupe !== null}
                    onClick={() => souscrire('MOIS')}
                  >
                    {occupe === 'MOIS' ? 'En cours…' : 'Payer au mois'}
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
                    {occupe === 'ANNEE' ? 'En cours…' : 'Payer à l’année'}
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
              Ce bouton ouvre ton accès et émet la facture correspondante. Le
              règlement se fait séparément — rien n’est prélevé ici.
            </p>
          </>
        ) : null}

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {fait ? <Banner>{fait}</Banner> : null}
      </div>
    </Card>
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
    <Card>
      <div className="stack stack--tight">
        <h2 className="section-title">Qui voit ton établissement</h2>

        <Chip>{publique ? 'Visible de tous' : 'Privé'}</Chip>

        <p className="muted small">
          {publique
            ? 'Ta fiche apparaît dans la section « Écoles » et dans '
              + '« Club de révision ». Les familles peuvent la trouver et '
              + 'te contacter.'
            : 'Ton établissement n’apparaît nulle part publiquement. Seuls '
              + 'tes professeurs et tes familles te voient.'}
        </p>

        {/*
          La phrase qui décide du clic. Elle est au présent et sans
          condition, parce que c'est ainsi qu'elle est vraie — pas « nous
          nous engageons à », mais « restent ».
        */}
        {etat.data?.groupesPrives ? (
          <Banner>
            <strong>Tes groupes restent privés dans les deux cas.</strong>{' '}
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
    </Card>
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
function AjouterProfesseur() {
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [numero, setNumero] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [cree, setCree] = useState<ProfesseurCree | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const ajouter = async () => {
    if (prenom.trim() === '' || nom.trim() === '') {
      setErreur('Le prénom et le nom sont demandés.')
      return
    }
    if (numeroNational(numero).length !== 9) {
      setErreur('Écris un numéro de neuf chiffres.')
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
          : 'L’inscription n’a pas abouti. Réessaie.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="stack stack--tight form-col">
      <h2 className="section-title">Ajouter un professeur</h2>
      <p className="muted small measure">
        Pour quelqu’un qui n’a pas encore de compte EduQuali. Tu recevras son
        mot de passe à l’écran — recopie-le et remets-le-lui.
      </p>

      <div className="row" style={{ gap: 'var(--espace-2)' }}>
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

      <div className="row" style={{ gap: 'var(--espace-2)' }}>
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

      {cree ? (
        <Banner>
          {cree.motDePasse ? (
            <span className="stack stack--tight">
              <strong>Compte créé.</strong>
              <span>
                Identifiant : <code>{cree.identifiant}</code>
              </span>
              <span>
                Mot de passe provisoire : <code>{cree.motDePasse}</code>
              </span>
              {/*
                Dit une fois, et dit franchement : cet écran est le seul
                endroit où ce mot de passe apparaît. Laisser le directeur le
                découvrir en quittant la page serait un coup de téléphone à
                un professeur qui ne peut pas se connecter.
              */}
              <span className="faint micro">
                Recopie-le maintenant : il ne sera plus affiché. Le
                professeur le changera à sa première connexion.
              </span>
            </span>
          ) : (
            <span>
              <strong>{cree.identifiant}</strong> avait déjà un compte
              EduQuali. Il est maintenant rattaché à ton établissement, et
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
      setDit('Écris un numéro de neuf chiffres.')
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
          : 'L’invitation n’a pas abouti. Réessaie.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="stack stack--tight form-col">
      <h2 className="section-title">Inviter un professeur</h2>
      <p className="muted small measure">
        Pour un professeur qui a déjà un compte EduQuali. Il verra ton invitation dans son application et décide lui-même. Pour quelqu’un qui
        n’a pas de compte, utilise « Ajouter un professeur » — tu lui
        remettras son mot de passe.
      </p>

      <div className="row" style={{ gap: 'var(--espace-2)' }}>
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

/** Créer une classe, et ses groupes de matière. */
function NouvelleClasse({ onCree }: { onCree: () => void }) {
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
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const creer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.creerClasse({
        nom: nom.trim(),
        niveauId: niveauId || undefined,
        matieres: lignes.filter((l) => l.subjectId && l.teacherId),
      })
      setNom('')
      setLignes([])
      onCree()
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
      <h2 className="section-title">Nouvelle classe</h2>

      <div className="row" style={{ gap: 'var(--espace-2)' }}>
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
        <div className="row" key={index} style={{ gap: 'var(--espace-2)' }}>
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

      <Button
        variant="ghost"
        onClick={() =>
          setLignes((l) => [...l, { subjectId: '', teacherId: '' }])
        }
      >
        Ajouter une matière
      </Button>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <Button block disabled={!complet || envoi} onClick={creer}
        occupe={envoi}
        libelleOccupe="Création…"
      >
        Créer la classe et ses groupes
      </Button>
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
  const [colle, setColle] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [bilan, setBilan] = useState<{
    ajoutes: number
    refuses: { nom: string; numero: string; motif: string }[]
    montantGnf: number | null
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
  const lignes = lireListeCollee(colle)

  const importer = async () => {
    setEnvoi(true)
    try {
      const resultat = await ecole.ajouterEleves(classe.id, lignes)
      setBilan({
        ajoutes: resultat.ajoutes,
        refuses: resultat.refuses ?? [],
        montantGnf: resultat.facture?.montantGnf ?? null,
      })
      setColle('')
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
    <Card>
      <div className="stack stack--tight form-col">
        <div className="row row--between">
          <strong>{classe.nom}</strong>
          <Chip>{classe.matieres} matières</Chip>
        </div>
        <span className="muted small">
          {classe.eleves === 0
            ? 'Aucun élève pour l’instant.'
            : `${classe.eleves} élève${classe.eleves > 1 ? 's' : ''}.`}
        </span>

        <Field
          label="Coller la liste des élèves"
          hint="Une ligne par élève : le nom, puis le numéro."
        >
          <textarea
            className="field__input"
            rows={4}
            value={colle}
            onChange={(e) => setColle(e.target.value)}
            placeholder={'Mamadou Barry, 620 12 12 12\nAïssatou Diallo 621 00 00 00'}
          />
        </Field>

        {lignes.length > 0 ? (
          <span className="faint micro">
            {lignes.length} ligne{lignes.length > 1 ? 's' : ''} lue
            {lignes.length > 1 ? 's' : ''}.
          </span>
        ) : null}

        <Button
          variant="ghost"
          disabled={lignes.length === 0 || envoi}
          onClick={importer}
          occupe={envoi}
          libelleOccupe="Import…"
        >
          {`Ajouter ${lignes.length} élèves`}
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
          </div>
        ) : null}
      </div>
    </Card>
  )
}
