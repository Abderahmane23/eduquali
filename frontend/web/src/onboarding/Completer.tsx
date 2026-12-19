import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'

import { useSession } from '../app/session'
import { useFenetreModale } from '../components/ui'
import { OnboardingFlow } from './OnboardingFlow'
import { AUDIENCE_BY_ROLE, type Role } from './spec'
import { enregistrerLeProfil, pourquoiCompleter } from './profil'

/**
 * Compléter son profil, après l'inscription à trois informations.
 *
 * --- Pourquoi le même moteur, et pas un écran par rôle -------------------
 *
 * « Simplifier les inscriptions : max 3 infos — nom, prénom, numéro »
 * (07/12). Les autres questions ne sont pas supprimées : les matières d'un
 * professeur, la classe d'un élève et les horaires d'une école font marcher
 * le rapprochement. Elles sont posées ici.
 *
 * L'alternative était un écran de complétion par rôle. Trois à écrire, trois
 * à tenir à jour — et un **élève n'en avait aucun** : sa classe, sa filière
 * et son école ne se déclaraient nulle part sur le site après l'inscription.
 * Le parcours décrit déjà ces questions ; les rendre autrement, c'est les
 * décrire deux fois, et deux descriptions finissent par ne plus se
 * ressembler.
 *
 * --- Ce qui n'est pas obligatoire ---------------------------------------
 *
 * Rien, ici. Le compte existe déjà. On peut fermer cet écran et revenir :
 * c'est la raison d'être du bouton « Plus tard » du pop-up qui y mène.
 * Enfermer quelqu'un dans un questionnaire après avoir annoncé que son
 * compte était prêt serait un procédé trompeur, et la charte les refuse
 * tous.
 *
 * --- Pourquoi `retour` est un parametre --------------------------------
 *
 * `accueilDe` vit dans `App.tsx`, qui importe cet ecran. L'importer de la
 * ferait un cycle. La destination est donc donnee par l’appelant, qui la
 * connait deja — c’est lui qui route.
 */
/**
 * Le role a-t-il un parcours ? Un administrateur n'en a pas.
 *
 * Une verification, et non un cast : `AUDIENCE_BY_ROLE` ne porte que trois
 * cles, et lire la quatrieme rendait `undefined`. Le parcours partait alors
 * sur `/data/undefined_onboarding.json` et l'ecran affichait « Parcours
 * indisponible » — un profil choisissable qui ne menait nulle part.
 */
const aUnParcours = (role: string): role is Role =>
  Object.prototype.hasOwnProperty.call(AUDIENCE_BY_ROLE, role)

export function Completer({ retour }: { retour: string }) {
  const { session } = useSession()
  const navigate = useNavigate()

  const role = session?.role
  if (!role || !aUnParcours(role)) return null

  return (
    <OnboardingFlow
      flow={AUDIENCE_BY_ROLE[role]}
      portion="profil"
      onDone={async (answers) => {
        const { depotsEchoues } = await enregistrerLeProfil(role, answers)
        // Un document qui n'est pas parti se reprend depuis le dossier, où
        // l'écran le dit, plutôt que de laisser croire qu'il est arrivé.
        if (depotsEchoues > 0) {
          navigate('/profil/dossier', { replace: true, state: { depotEchoue: true } })
          return
        }
        navigate(retour, { replace: true })
      }}
      // Revenir en arrière depuis le premier écran ramène à l'accueil, et non
      // à l'inscription : le compte est créé, il n'y a plus rien derrière.
      onBackOut={() => navigate(retour, { replace: true })}
    />
  )
}

/**
 * Les écrans essentiels, posés juste après la création du compte.
 *
 * --- Pourquoi ils ne sont pas à l'inscription ---------------------------
 *
 * Choix du propriétaire du 08/12 : « trois informations, puis ce qui décide
 * du premier écran, après la création du compte ».
 *
 * La différence est entière. Un quatrième champ à l'inscription se perd avec
 * tout le reste si la personne abandonne — il n'y a pas de compte. Posé ici,
 * le compte existe déjà : quelqu'un qui ferme la page le garde, et retrouvera
 * ces questions par le pop-up.
 *
 * --- Pourquoi il n'y a pas de bouton « Passer » -------------------------
 *
 * C'est tout l'objet du choix. Un professeur sans matières déclarées obtient
 * une liste d'offres vide et n'est trouvé par aucune recherche par matière :
 * inscrit, visible, introuvable. Lui laisser passer cet écran, c'est le
 * laisser arriver sur un produit qui ne fait rien.
 *
 * Il peut quitter la page — on ne retient personne — et il reviendra ici par
 * le même chemin.
 *
 * ⚠ **Ce que cet écran ne fait pas.** Il ne se réaffiche pas tout seul à la
 * prochaine ouverture : la session ne transporte ni `levelId` ni les
 * matières, donc le routeur ne sait pas que la réponse manque sans un appel
 * de plus à chaque lancement. Quelqu'un qui ferme la page ici retrouve ces
 * questions par le pop-up de son profil, pas par un barrage.
 */
export function Essentiel({ retour }: { retour: string }) {
  const { session } = useSession()
  const navigate = useNavigate()

  const role = session?.role
  if (!role || !aUnParcours(role)) return null

  return (
    <OnboardingFlow
      flow={AUDIENCE_BY_ROLE[role]}
      portion="essentiel"
      onDone={async (answers) => {
        await enregistrerLeProfil(role, answers)
        navigate(retour, { replace: true })
      }}
      // Pas de sortie vers l'arrière : derrière cet écran il y a
      // l'inscription, et le compte est déjà créé. Revenir n'y mènerait nulle
      // part — au mieux à « ce numéro a déjà un compte ».
      onBackOut={() => navigate(retour, { replace: true })}
    />
  )
}

/**
 * Le pop-up qui annonce que le compte est prêt, et ce qui reste.
 *
 * --- Les trois choses qu'il dit, dans cet ordre -------------------------
 *
 *   1. le compte existe — c'est la bonne nouvelle, et elle vient d'abord ;
 *   2. ce qui reste, **avec sa raison**. « Il reste 7 questions » ne dit pas
 *      à quoi elles servent, et une question dont on ne voit pas l'usage ne
 *      se répond pas. `pourquoiCompleter` donne le fait : sans matières
 *      déclarées, la recherche par matière ne trouve pas ce professeur ;
 *   3. deux sorties, toutes les deux aimables. « Plus tard » n'est pas
 *      « Non » : la charte veut deux réponses dont aucune n'accuse.
 */
export function PopUpCompte({
  role,
  restantes,
  onCompleter,
  onPlusTard,
}: {
  role: Role
  /** Combien de questions restent, écrans informatifs exclus. */
  restantes: number
  onCompleter: () => void
  onPlusTard: () => void
}) {
  const corps = useRef<HTMLDivElement>(null)
  // Au clavier : le focus reste dans la fenêtre, Échap vaut « Plus tard » (18/12).
  useFenetreModale(corps, onPlusTard)

  return (
    <div className="dialogue" role="dialog" aria-modal="true" aria-labelledby="compte-pret-titre">
      <div className="dialogue__corps stack stack--tight" ref={corps} tabIndex={-1}>
        <strong id="compte-pret-titre">Votre compte est prêt.</strong>

        {/*
          Le nombre, puis la raison. Au singulier quand il n'en reste qu'une :
          « 1 questions » se voit, et se lit comme une négligence.
        */}
        {restantes > 0 ? (
          <>
            <span className="small">
              Il reste {restantes} question{restantes === 1 ? '' : 's'}.
            </span>
            <span className="muted small">{pourquoiCompleter(role)}</span>
          </>
        ) : (
          <span className="muted small">Vous pouvez commencer.</span>
        )}

        <div className="row row--end">
          {/* « Plus tard », et jamais « Non » : les deux réponses sont
              aimables, et celle-ci ne reproche rien. */}
          <button type="button" className="btn btn--ghost" onClick={onPlusTard}>
            Plus tard
          </button>
          {restantes > 0 ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={onCompleter}
            >
              Compléter maintenant
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
