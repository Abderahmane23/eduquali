import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Banner, Button, Field, TextInput } from '../components/ui'
import { numeroEnForme, numeroNational } from '../api/numero'
import { motDePasse } from '../api/server'
import { useSession } from '../app/session'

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

        <h1 className="auth__titre">Content de te revoir</h1>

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

      <Button type="submit" block occupe={busy}
        libelleOccupe="Connexion…">
        Me connecter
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
        occupe={envoiOubli}
        libelleOccupe="Envoi…"
        onClick={retrouver}
      >
        Mot de passe oublié ?
      </Button>

      {oubli ? <Banner tone="attente">{oubli}</Banner> : null}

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
