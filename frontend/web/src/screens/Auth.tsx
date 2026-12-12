import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Banner, Button, Field, TextInput } from '../components/ui'
import {
  Affiche,
  BigButton,
  SegmentedToggle,
} from '../components/kit'
import { numeroEnForme, numeroNational } from '../api/numero'
import { motDePasse } from '../api/server'
import { useSession } from '../app/session'

/**
 * Accueil non connecté (§55, écrans 1 à 3).
 *
 * --- Ce qui a changé le 11/10 --------------------------------------------
 *
 * La page était un bloc bleu posé dans une page blanche, suivi d'une boîte de
 * recherche, de deux portes et de trois liens. Trois défauts, dans l'ordre de
 * ce qu'ils coûtaient :
 *
 *   * **sur un téléphone**, le fond blanc reprenait sous le bloc bleu à une
 *     hauteur qui ne correspondait à rien, et la page se terminait sur un
 *     vide. L'écran du téléphone (`landing_screen.dart`) occupe tout l'écran
 *     d'un seul bleu, et c'est ce qui lui donne son assise ;
 *   * **sur un ordinateur**, la promesse et l'action étaient côte à côte mais
 *     le dégradé débordait d'un seul côté, ce qui faisait lire la page comme
 *     deux pages collées ;
 *   * **le premier geste n'était pas qualifié.** « Cherchez une matière »
 *     mélangeait deux besoins qui n'ont pas les mêmes résultats : une famille
 *     cherche quelqu'un qui se déplace le soir, une école cherche quelqu'un à
 *     recruter. La bascule du téléphone posait la question ; le site non.
 *
 * --- La promesse, et pourquoi elle est formulée ainsi --------------------
 *
 * Le titre s'arrête sur « pour » : la phrase se termine dans la boîte juste
 * en dessous, où l'on choisit entre « Cours à domicile et vidéo » et
 * « Recruter ». Le
 * premier geste devient la fin de la phrase, et il n'y a donc rien à lire
 * avant d'agir.
 *
 * La preuve porte sur le **mécanisme** — identité, diplôme et compétence
 * vérifiés un par un — et non sur une adjectivation (« les meilleurs
 * enseignants ») qu'un concurrent recopierait telle quelle. Les chiffres de
 * traction restent volontairement absents tant qu'ils ne sont pas mesurés :
 * une preuve inventée se retourne contre celui qui l'affiche.
 */
export function Landing() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  /** 0 = cours à domicile, 1 = embauche. Le même ordre que sur le téléphone. */
  const [mode, setMode] = useState(0)

  const search = (preset?: string) => {
    const q = (preset ?? query).trim()
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    params.set('mode', mode === 0 ? 'domicile' : 'embauche')
    navigate(`/recherche?${params.toString()}`)
  }

  return (
    <>
      {/* Le dégradé tient toute la page, téléphone comme ordinateur. */}
      <div className="hero-page">
        <div className="hero-page__inner">
          <div className="hero-page__top">
            <span className="hero-page__brand">EduQuali</span>
            {/*
              Une seule porte en haut, et c'est celle du professeur : la page
              entière parle à qui cherche un professeur, donc celui qui *est*
              professeur doit pouvoir sortir de ce discours tout de suite.

              Elle mène à la connexion, pas à l'inscription : un professeur
              qui clique ici a presque toujours déjà un compte, et celui qui
              n'en a pas trouve « Créer mon profil » sur l'écran d'arrivée.
            */}
            <Link className="pill-ghost" to="/connexion">
              Espace professeur
            </Link>
          </div>

          <div className="hero-page__middle">
            <div className="stack">
              {/*
                Le slogan, reécrit le 28/10.

                Il disait « Trouvez le **professeur** qu'il vous faut », et il
                promettait une **recherche**. Celui-ci promet un **résultat**,
                et il parle à l'élève plutôt qu'à celui qui cherche pour lui.
                C'est un choix de produit, pas de style : la moitié des comptes
                du catalogue sont des universitaires qui s'inscrivent seuls.

                Un seul mot surligné, et c'est « réussir » : des deux
                promesses, c'est celle qu'on achète. « Apprendre » est le
                moyen.

                ⚠ Le tutoiement est celui du texte fourni, et il **tranche**
                avec le reste du site, qui vouvoie partout ailleurs. Garder les
                deux registres se remarque — pas à la première lecture, mais à
                la deuxième page. À trancher dans un sens ou dans l'autre.
              */}
              <Affiche
                before="Tout pour apprendre. Tout pour "
                accented="réussir"
                after="."
              />
              <p
                className="small"
                style={{ color: 'rgba(255, 255, 255, 0.82)', maxWidth: '44ch' }}
              >
                Accède à des cours en ligne, des vidéos pédagogiques et des
                enseignants qualifiés pour préparer tes examens sereinement.
              </p>
            </div>

            {/* La boîte de première action : ce qu'on peut faire sans compte. */}
            <section className="sheet">
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault()
                  search()
                }}
              >
                <SegmentedToggle
                  label="Ce que tu cherches"
                  labels={['À domicile et vidéo', 'Recruter']}
                  selected={mode}
                  onSelect={setMode}
                />

                <Field
                  label={
                    mode === 0
                      // « pour ton enfant » jusqu'au 06/11 : l'application est
                        // pour l'élève lui-même depuis le 30/10, et cette
                        // question-ci parlait encore au parent.
                        ? 'Quelle matière cherches-tu ?'
                      : 'Quelle matière enseignes-tu… ou cherches-tu ?'
                  }
                >
                  <TextInput
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Maths, physique, anglais…"
                  />
                </Field>

                <div className="action-card__suggestions">
                  {['Mathématiques', 'Physique', 'Anglais', 'Français'].map(
                    (name) => (
                      <button
                        key={name}
                        type="button"
                        className="chip chip--action"
                        onClick={() => search(name)}
                      >
                        {name}
                      </button>
                    ),
                  )}
                </div>

                <BigButton type="submit" icon="search">
                  Chercher
                </BigButton>

                <p className="micro faint centered">
                  Aucun compte nécessaire pour regarder.
                </p>
              </form>
            </section>
          </div>

          {/* Les deux portes du compte, en bas, décollées du bord : sur le
              bleu elles se lisent comme des boutons, pas comme du texte posé
              sur le fond. */}
          <div className="hero-page__bottom pill-row">
            <Link className="pill-solid" to="/inscription">
              Créer mon compte
            </Link>
            <Link className="pill-outline" to="/connexion">
              Me connecter
            </Link>
          </div>
        </div>
      </div>

      {/*
        --- Deux sections retirées le 28/10 ------------------------------

        « Ce que « vérifié » veut dire ici » : trois cartes expliquant les
        contrôles d'identité, de diplôme et de compétence.

        « Vous venez pour autre chose ? » : trois lignes vers les trois
        inscriptions.

        **Rien ne se perd avec la seconde** : les trois profils se choisissent
        déjà dans `/inscription`, où mène « Créer mon compte » juste au-dessus.
        C'était une porte en double, et une page d'arrivée qui propose deux
        fois la même chose fait hésiter plutôt que choisir. Vérifié avant de
        supprimer.

        La première, en revanche, portait un argument qui n'est plus dit
        nulle part sur cette page : **ce que la vérification couvre**. C'est
        le seul avantage du produit qu'un concurrent ne peut pas recopier en
        une semaine, et le nouveau sous-titre ne le mentionne pas. Retiré sur
        demande, et noté ici parce que c'est une perte, pas un nettoyage.
      */}
      <div className="screen stack stack--loose">
        <nav
          className="row centered"
          style={{ gap: 'var(--espace-4)', flexWrap: 'wrap' }}
          aria-label="Listes publiques"
        >
          <Link to="/professeurs">Professeurs</Link>
          <Link to="/direct">Cours en direct</Link>
          <Link to="/cours">Cours vidéo</Link>
          {/* « Écoles » retiré le 06/11, comme l'onglet de la barre. */}
          <Link to="/tests">Tests de certification</Link>
        </nav>
      </div>
    </>
  )
}

export function Login() {
  const { login } = useSession()
  const navigate = useNavigate()
  // Aucun identifiant pre-rempli : les valeurs de demonstration partaient
  // jusqu'ici dans le bundle de production.
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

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

  const retrouver = async () => {
    if (numeroNational(phone).length !== 9) {
      setOubli('Écris d’abord ton numéro, puis touche ce lien.')
      return
    }

    setEnvoiOubli(true)
    setOubli(undefined)
    try {
      const { etat } = await motDePasse.oublie(phone)
      setOubli(
        etat === 'envoye'
          ? 'Un mot de passe provisoire vient de partir vers l’adresse de '
            + 'ton compte. Change-le dès que tu es entré.'
          : etat === 'aucun-courriel'
            ? 'Ce compte n’a pas d’adresse courriel enregistrée, donc rien ne '
              + 'peut y être envoyé. Écris-nous depuis la page Contact avec '
              + 'ton numéro.'
            : etat === 'non-configure'
              ? 'L’envoi de courriels n’est pas encore activé sur ce serveur. '
                + 'Ce n’est pas ton compte qui est en cause — écris-nous '
                + 'depuis la page Contact.'
              /*
               * Le pire état, et il doit se lire comme tel : le mot de passe
               * a été changé et le courriel n'est pas parti. L'ancien ne
               * marche plus, et le nouveau n'est arrivé nulle part.
               */
              : 'Ton mot de passe a été changé mais le courriel n’est pas '
                + 'parti. Contacte-nous : ton ancien mot de passe ne '
                + 'fonctionne plus.',
      )
    } catch (cause) {
      setOubli(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas abouti. Réessaie dans un instant.',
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
      await login(phone, password)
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
      navigate('/', { replace: true })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Numéro ou mot de passe incorrect. Réessaie.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="screen stack stack--loose" onSubmit={submit}>
      <h1 className="page-title">Connexion</h1>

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
          autoComplete="tel-national"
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
        <TextInput
          type="password"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>

      <Button type="submit" block disabled={busy}>
        {busy ? 'Connexion…' : 'Me connecter'}
      </Button>

      {/*
        Sous le bouton, et non à côté du champ.

        On ne cherche ce lien qu'**après** avoir essayé : placé au-dessus, il
        propose d'abandonner à quelqu'un qui n'a encore rien tenté.
      */}
      <Button
        type="button"
        variant="quiet"
        block
        disabled={envoiOubli}
        onClick={retrouver}
      >
        {envoiOubli ? 'Envoi…' : 'Mot de passe oublié ?'}
      </Button>

      {oubli ? <Banner tone="warning">{oubli}</Banner> : null}

      <p className="muted small centered">
        Pas encore de compte ?{' '}
        <Link to="/inscription">Créer mon profil vérifié</Link>
      </p>
    </form>
  )
}
