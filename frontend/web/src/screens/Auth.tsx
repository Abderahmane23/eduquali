import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Banner, Button, Field, TextInput } from '../components/ui'
import { MotDePasse } from '../components/MotDePasse'
import { numeroEnForme, numeroNational } from '../api/numero'
import { ApiError } from '../api/client'
import { compte, motDePasse } from '../api/server'
import { useSession } from '../app/session'
import { NUMEROS, lienTelephone, numeroAffiche } from '../lib/contact'
import { JOURS_DE_SESSION } from '../lib/souvenir'

/*
 * --- L'ancienne page d'accueil est partie le 12/12 ----------------------
 *
 * `Landing` vivait ici : un degrade plein ecran avec une boite de recherche.
 * Elle ne parlait qu'a une personne — celle qui cherche un professeur a
 * domicile — alors que le produit fait quatre choses pour quatre publics, et
 * elle ne menait pas a l'inscription : le premier geste etait une recherche.
 *
 * Elle est remplacee par `screens/Accueil.tsx`, en AIDA. Ce qui en a ete
 * garde, et qui valait d'etre garde : le slogan « Tout pour apprendre. Tout
 * pour reussir. », qui promet un resultat et non une recherche, et la regle
 * de n'afficher aucun chiffre qui ne soit mesure.
 *
 * La copie d'avant est dans le scratchpad de la session, pas dans git.
 */

/**
 * Donne le couple au gestionnaire de mots de passe, après une connexion
 * réussie (19/12).
 *
 * Une application d'une seule page ne recharge rien : le navigateur ne voit
 * pas toujours qu'un formulaire a abouti, et ne propose ni d'enregistrer ni,
 * la fois suivante, de remplir. `PasswordCredential` le lui dit. Chrome et
 * Edge le comprennent ; ailleurs, la fonction ne fait rien, et les attributs
 * `autocomplete` du formulaire suffisent.
 */
function proposerAuGestionnaire(numero: string, secret: string): void {
  const Construire = (window as unknown as {
    PasswordCredential?: new (donnees: { id: string; password: string }) => Credential
  }).PasswordCredential
  if (!Construire || !navigator.credentials?.store) return
  try {
    void navigator.credentials
      .store(new Construire({ id: numero.trim(), password: secret }))
      .catch(() => undefined)
  } catch {
    // Un navigateur qui refuse : rien à faire, la connexion a réussi.
  }
}

export function Login() {
  const { login } = useSession()
  const navigate = useNavigate()
  /*
   * Le retour après la connexion (22/12). La garde des pages envoie ici avec
   * la page demandée (`state.from`) et promettait d'y ramener ; cet écran ne
   * la lisait pas, et tout le monde arrivait sur son accueil. Une adresse de
   * ce site seulement : elle vient de notre propre routeur, et commence par
   * une seule barre.
   */
  const demandee = (useLocation().state as { from?: { pathname?: string; search?: string } } | null)?.from
  const retour =
    demandee?.pathname && /^\/(?!\/)/.test(demandee.pathname) && demandee.pathname !== '/connexion'
      ? `${demandee.pathname}${demandee.search ?? ''}`
      : '/'
  // L'API n'est plus dans le premier paquet (18/12) : on la charge pendant
  // que le numéro se tape, pour que « Me connecter » ne l'attende pas.
  useEffect(() => {
    void import('../api')
  }, [])
  // Aucun identifiant pre-rempli : les valeurs de demonstration partaient
  // jusqu'ici dans le bundle de production.
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  // « Se souvenir de moi », coché par défaut (19/12) : trois jours sans se
  // reconnecter. Décoché, la session part avec l'onglet.
  const [souvenir, setSouvenir] = useState(true)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  /*
   * --- Un compte sans profil entre quand même (14/12) ------------------
   *
   * Onze identités existent sans ligne `profiles` : des comptes créés depuis
   * le téléphone en octobre, avant que `POST /account` existe ou quand son
   * appel n'a pas abouti. Le mot de passe est bon, Supabase l'accepte — et
   * l'écran répondait « Ce compte n'a pas encore de profil », sans issue.
   *
   * Il manque une seule chose pour réparer : le rôle, que rien n'a gardé. On
   * le demande donc, une fois, et la route que le téléphone appelle déjà
   * écrit le reste. La personne entre, avec une question de plus.
   */
  const [sansProfil, setSansProfil] = useState(false)

  const reparer = async (role: 'TEACHER' | 'INSTITUTION' | 'STUDENT') => {
    setBusy(true)
    setError(undefined)
    try {
      await compte.declarer({ role, phone: numeroNational(phone) })
      // Le profil existe maintenant : la même connexion aboutit.
      await login(phone, password)
      navigate(retour, { replace: true })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Le compte n’a pas pu être complété. Réessayez dans un instant.',
      )
    } finally {
      setBusy(false)
    }
  }

  /*
   * --- « Mot de passe oublié » (28/10) --------------------------------
   *
   * Ce qu'on affiche n'est **pas** toujours « courriel envoyé », et c'est
   * tout l'intérêt : un compte de ce produit est un numéro, et
   * `profiles.email` est nullable. La majorité des comptes n'ont pas
   * d'adresse — « beaucoup de professeurs guinéens n'en ont pas, et ceux
   * qui en ont une la consultent rarement », c'est écrit dans la route
   * d'invitation d'école depuis le 24/10.
   *
   * Dire « envoyé » à tout le monde ferait attendre les deux tiers des gens
   * devant une boîte vide, en croyant que la faute est de leur côté.
   */
  const [oubli, setOubli] = useState<string>()
  const [envoiOubli, setEnvoiOubli] = useState(false)
  /** Sans code possible, la sortie est un appel : les numéros s'affichent. */
  const [appeler, setAppeler] = useState(false)

  /*
   * Le second temps de la récupération.
   *
   * La demande ne change plus rien : elle envoie un code. Tant qu'il n'est pas
   * présenté avec un nouveau mot de passe, l'ancien fonctionne toujours —
   * c'est tout le correctif du 12/12, et l'écran doit donc porter ce second
   * champ, sans quoi la route n'a aucun appelant.
   */
  const [codeRecu, setCodeRecu] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [attendCode, setAttendCode] = useState(false)
  const [envoiCode, setEnvoiCode] = useState(false)

  const changerLeMotDePasse = async () => {
    setEnvoiCode(true)
    setOubli(undefined)
    try {
      await motDePasse.reinitialiser(phone, codeRecu, nouveau)
      setAttendCode(false)
      setCodeRecu('')
      setNouveau('')
      setOubli(
        'Votre mot de passe est changé. Entrez avec le nouveau, juste au-dessus.',
      )
    } catch (cause) {
      setOubli(
        cause instanceof Error
          ? cause.message
          : 'Le code n’a pas été accepté. Réessayez.',
      )
    } finally {
      setEnvoiCode(false)
    }
  }

  const retrouver = async () => {
    if (numeroNational(phone).length !== 9) {
      setOubli('Écrivez d’abord votre numéro, puis touchez ce lien.')
      return
    }

    setEnvoiOubli(true)
    setOubli(undefined)
    try {
      const { etat } = await motDePasse.oublie(phone)
      setOubli(
        etat === 'envoye'
          ? 'Un code vient de partir vers l’adresse de votre compte. Recopiez-le '
            + 'ci-dessous avec votre nouveau mot de passe. Jusque-là, votre mot '
            + 'de passe actuel fonctionne toujours.'
          : etat === 'aucun-courriel'
            ? 'Ce numéro n’a pas d’adresse de secours. Appelez-nous : nous '
              + 'vérifions votre identité, puis nous vous donnons un mot de '
              + 'passe provisoire.'
            : etat === 'non-configure'
              ? 'L’envoi de codes est momentanément indisponible. Appelez-nous : '
                + 'nous vous donnons un mot de passe provisoire.'
              /*
               * L'envoi a échoué, et rien n'a changé : depuis 0075 la
               * demande n'écrit plus de mot de passe, elle pose un code.
               * L'ancien fonctionne toujours, et c'est ce que la phrase
               * doit dire — sans quoi on croit son compte perdu.
               */
              : 'Le code n’est pas parti. Votre mot de passe n’a pas changé — '
                + 'vous entrez toujours avec celui que vous connaissez. Réessayez '
                + 'dans un instant.',
      )
      if (etat === 'envoye') setAttendCode(true)
      setAppeler(etat !== 'envoye')
    } catch (cause) {
      setOubli(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas abouti. Réessayez dans un instant.',
      )
    } finally {
      setEnvoiOubli(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      // Vingt secondes au plus (16/12). Sur une ligne qui ne répond pas, le
      // bouton restait sur « Connexion… » sans fin, et rien ne disait que
      // c'était le réseau et non le mot de passe.
      let minuterie: number | undefined
      const delai = new Promise<never>((_, refuser) => {
        minuterie = window.setTimeout(
          () =>
            refuser(
              new Error(
                'La connexion ne répond pas. Vérifiez votre réseau, puis réessayez.',
              ),
            ),
          20_000,
        )
      })
      try {
        await Promise.race([login(phone, password, souvenir), delai])
      } finally {
        window.clearTimeout(minuterie)
      }
      /*
       * Vers la racine, et non vers un ecran nomme.
       *
       * Cette ligne disait `/offres` : le tableau des annonces d'ecoles. Un
       * professeur qui se connectait y atterrissait, sans aucun chemin vers
       * ses propres cours — exactement le defaut que `accueilDe` a ete ecrite
       * pour corriger le 11/10, et que la connexion continuait de reproduire.
       *
       * La racine sait ou va chaque role, parce qu'elle delegue a `accueilDe`
       * — un professeur sur son tableau de bord, une famille sur son accueil.
       * Repeter ce choix ici ferait une seconde liste de roles, et les deux
       * divergeraient : c'est deja arrive une fois, entre la racine et la
       * redirection d'apres inscription.
       *
       * `login` a pose la session avant de rendre la main, donc la racine la
       * lit et redirige sans passer par la page d'accueil publique.
       */
      proposerAuGestionnaire(phone, password)
      // Vers la page demandée avant la connexion, sinon vers la racine.
      navigate(retour, { replace: true })
    } catch (cause) {
      /*
       * 404 : le mot de passe est BON — Supabase vient de l'accepter — et
       * c'est le profil qui manque. Ce n'est pas une erreur à afficher, c'est
       * une question à poser.
       */
      if (cause instanceof ApiError && cause.status === 404) {
        setSansProfil(true)
        return
      }
      setError(
        cause instanceof Error
          ? cause.message
          : 'Numéro ou mot de passe incorrect. Réessayez.',
      )
    } finally {
      setBusy(false)
    }
  }

  /*
   * --- La forme attendue d'une page de connexion (12/12) ---------------
   *
   * C'etait un formulaire pose dans la colonne du site, avec le titre
   * « Connexion » au-dessus. Rien n'etait faux, et rien ne ressemblait a ce
   * qu'on reconnait : une carte centree, l'enseigne au-dessus, le formulaire
   * dedans, et la porte vers l'inscription en bas.
   *
   * Cette forme-la n'est pas une mode : elle dit « cette page ne fait qu'une
   * chose ». La barre de navigation reste au-dessus pour qui veut repartir,
   * mais rien d'autre ne tire l'oeil.
   */
  return (
    <div className="auth">
      <form className="auth__carte stack stack--loose" onSubmit={submit}>
        <div className="auth__enseigne">
          <img src="/favicon.svg" alt="" width={36} height={36} />
          <span>EduQuali</span>
        </div>

        <h1 className="auth__titre">Content de vous revoir</h1>

      {/*
        --- Le « +224 » est revenu le 28/10 --------------------------------
        Le parcours d'inscription l'affichait depuis toujours ; cet écran-ci
        ne le montrait pas, et se contentait de le dire dans son indication.
        Deux écrans qui demandent la même chose de deux façons : celui qui ne
        montre rien invite à coller un numéro complet, indicatif compris.

        Non modifiable, parce qu'il n'y a pas de choix à faire : la
        plateforme est guinéenne. Un champ éditable inviterait à saisir un
        indicatif étranger qu'il faudrait ensuite deviner et nettoyer.
      */}
      <Field
        label="Numéro de téléphone"
        hint="9 chiffres, sans l’indicatif. Exemple : 620 12 12 12"
      >
        <span className="field__phone">
          <span className="field__prefix" aria-hidden="true">
            +224
          </span>
        <TextInput
          type="tel"
          aria-label="Numéro de téléphone (indicatif +224)"
          inputMode="tel"
          /*
           * `username` et non plus `tel-national` (19/12) : c'est ce champ
           * que le gestionnaire de mots de passe remplit avec l'identifiant
           * enregistré. Avec `tel-national`, il proposait un numéro de
           * l'annuaire du navigateur, jamais le couple enregistré.
           */
          name="username"
          id="connexion-numero"
          autoComplete="username"
          /*
           * Douze, et non onze.
           *
           * Le groupage est 3+2+2+2, donc **trois** espaces : « 620 12 12
           * 12 » fait douze caractères. Le commentaire d'origine comptait
           * « neuf chiffres et deux espaces », et bornait le champ à onze.
           *
           * Ce que cela coûtait : le champ affiche la forme groupée, donc
           * le navigateur compare `maxLength` à la chaîne **habillée**. À
           * onze, la saisie se bloquait sur « 620 12 12 1 » — le neuvième
           * chiffre ne rentrait pas, et rien à l'écran ne disait pourquoi.
           * On appuie, il ne se passe rien, et on recommence.
           */
          maxLength={12}
          /*
           * Mis en forme a la frappe, depuis le 28/10 : `620 00 01 01`.
           *
           * Ce qui est **garde** reste la saisie brute ; c'est
           * `numeroNational` qui decide du compte, et il ignore les espaces.
           * La mise en forme n'habille donc que l'affichage, et elle ne peut
           * pas changer le compte trouve — une epreuve de `numero.test.ts` le
           * verifie sur les dix formes du fichier partage.
           */
          value={numeroEnForme(phone)}
          onChange={(e) => setPhone(e.target.value)}
        />
        </span>
      </Field>

      <Field label="Mot de passe" error={error}>
        <MotDePasse
          name="password"
          id="connexion-mot-de-passe"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>

      <label className="row souvenir">
        <input
          type="checkbox"
          name="souvenir"
          checked={souvenir}
          onChange={(e) => setSouvenir(e.target.checked)}
        />
        <span>Se souvenir de moi pendant {JOURS_DE_SESSION} jours</span>
      </label>

      <Button type="submit" block occupe={busy}
        libelleOccupe="Connexion…">
        Me connecter
      </Button>

      {/*
        --- Le compte existe, il lui manque une réponse (14/12) -----------

        Le mot de passe vient d'être accepté : la personne est bien qui elle
        dit être. Ce qui manque est le rôle, que rien n'a gardé pour les
        comptes créés depuis le téléphone avant le 6 octobre.

        Trois boutons et non un menu déroulant : c'est la seule question de
        l'écran, et la réponse décide de tout ce qu'on verra ensuite. Les
        mêmes trois choix, dans les mêmes mots, que le premier écran de
        l'inscription.
      */}
      {sansProfil ? (
        <div className="stack stack--tight" role="group" aria-label="Votre rôle">
          <Banner tone="violette">
            Votre compte est bien là. Une dernière question pour l’ouvrir :
            vous êtes…
          </Banner>
          <Button
            type="button"
            variant="ghost"
            block
            disabled={busy}
            onClick={() => reparer('STUDENT')}
          >
            Élève ou étudiant
          </Button>
          <Button
            type="button"
            variant="ghost"
            block
            disabled={busy}
            onClick={() => reparer('TEACHER')}
          >
            Enseignant
          </Button>
          <Button
            type="button"
            variant="ghost"
            block
            disabled={busy}
            onClick={() => reparer('INSTITUTION')}
          >
            Établissement
          </Button>
        </div>
      ) : null}

      {/*
        Sous le bouton, et non à côté du champ.

        On ne cherche ce lien qu'**après** avoir essayé : placé au-dessus, il
        propose d'abandonner à quelqu'un qui n'a encore rien tenté.
      */}
      <Button
        type="button"
        variant="quiet"
        block
        occupe={envoiOubli}
        libelleOccupe="Envoi…"
        onClick={retrouver}
      >
        Mot de passe oublié ?
      </Button>

      {oubli ? <Banner tone="attente">{oubli}</Banner> : null}

      {appeler ? (
        <ul className="contact-liste">
          {NUMEROS.map((numero) => (
            <li key={numero}>
              <a className="contact-lien" href={lienTelephone(numero)}>
                {numeroAffiche(numero)}
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {attendCode ? (
        <div className="stack stack--tight">
          <Field label="Le code reçu par courriel" hint="Six chiffres.">
            <TextInput
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codeRecu}
              onChange={(e) => setCodeRecu(e.target.value)}
            />
          </Field>
          <Field label="Votre nouveau mot de passe" hint="Huit caractères au moins.">
            <MotDePasse
              autoComplete="new-password"
              maxLength={128}
              value={nouveau}
              onChange={(e) => setNouveau(e.target.value)}
            />
          </Field>
          <Button
            type="button"
            block
            disabled={codeRecu.trim().length < 4 || nouveau.length < 8}
            occupe={envoiCode}
            libelleOccupe="Changement…"
            onClick={changerLeMotDePasse}
          >
            Changer mon mot de passe
          </Button>
        </div>
      ) : null}

        {/*
          La porte vers l'inscription, en bas et non en haut : on ne la
          cherche qu'apres avoir constate qu'on n'a pas de compte.
        */}
        <p className="auth__pied">
          Pas encore de compte&nbsp;?{' '}
          <Link to="/inscription">Créer un compte</Link>
        </p>
      </form>
    </div>
  )
}
