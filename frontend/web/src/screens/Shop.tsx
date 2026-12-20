import { useState } from 'react'
import { boutique, serveurDisponible, type LotBoutique } from '../api/server'
import { PageHead, Tile } from '../components/kit'
import {
  Banner,
  Button,
  Chip,
  EmptyState,
  Icon,
  Progress,
  Skeleton,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { formatDate, money } from '../lib/format'
import { celebrer } from '../components/Reussite'
import { AllerA } from '../components/ActionVide'

/**
 * La boutique des points.
 *
 * --- Pourquoi des points, et d'où ils viennent -------------------------
 *
 * Une minute de présence en cours rapporte un point tous les cinq minutes ;
 * répondre à un point de contrôle en rapporte aussi. Aucun de ces événements
 * n'est déclaré par le client : la présence est comptée par le serveur de
 * visioconférence, et la réponse exige une place payée et un vote encore
 * ouvert. **On ne peut donc pas moissonner des points en cliquant** — c'est
 * la différence avec les plateformes où l'XP récompense le fait d'avoir
 * appuyé sur « continuer ».
 *
 * --- Ce que l'écran doit dire avant tout -------------------------------
 *
 * La distance au lot suivant. Un catalogue de lots sans savoir combien il
 * manque est un décor : la seule information utile est « il vous manque 40
 * points », parce qu'elle dit s'il faut suivre un cours de plus ou dix.
 */
export function Shop() {
  const catalogue = useAsync(() => boutique.lots(), [])
  const echanges = useAsync(() => boutique.echanges(), [])
  /*
   * D'ou viennent les points.
   *
   * L'ecran annonçait « un point toutes les cinq minutes de presence » et
   * montrait un solde ; entre les deux, rien. Un compteur sans historique ne
   * se verifie pas — il faut croire le chiffre — et c'est precisement ce que
   * le reste du produit refuse de demander.
   */
  const mouvements = useAsync(() => boutique.mouvements(), [])
  const [occupe, setOccupe] = useState<string>()
  const [souci, setSouci] = useState<string>()
  const [fait, setFait] = useState<string>()
  const [envies, setEnvies] = useState<Record<string, boolean>>({})

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Boutique</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  if (catalogue.loading) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  if (catalogue.error || !catalogue.data) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Boutique</h1>
        <Banner tone="ko">
          {catalogue.error ?? 'La boutique n’a pas pu être lue. Réessayez dans un instant.'}
        </Banner>
      </div>
    )
  }

  const { items, balance, nextId, missing } = catalogue.data
  const suivant = items.find((lot) => lot.id === nextId)

  const estFavori = (lot: LotBoutique) => envies[lot.id] ?? lot.favorite

  const echanger = async (lot: LotBoutique) => {
    setOccupe(lot.id)
    setSouci(undefined)
    setFait(undefined)
    try {
      await boutique.echanger(lot.id)
      void celebrer()
      setFait(
        lot.kind === 'DRAW'
          ? `Votre chance est enregistrée pour « ${lot.name} ».`
          : `« ${lot.name} » est réservé. Nous vous contactons pour la remise.`,
      )
      catalogue.reload()
      echanges.reload()
    } catch (cause) {
      setSouci(cause instanceof Error ? cause.message : 'L’échange n’a pas abouti. Réessayez.')
    } finally {
      setOccupe(undefined)
    }
  }

  /*
   * L'effet immédiat (20/12) : le lot passe « de côté » au toucher, puis le
   * serveur confirme. Refusé, il revient comme avant, sans bandeau : mettre
   * de côté est un confort.
   */
  const basculerFavori = async (lot: LotBoutique) => {
    const voulu = !estFavori(lot)
    setEnvies((e) => ({ ...e, [lot.id]: voulu }))
    try {
      await boutique.favori(lot.id, voulu)
    } catch {
      setEnvies((e) => ({ ...e, [lot.id]: !voulu }))
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Vos points"
        stats={[
          { value: balance, label: 'points' },
          { value: items.filter((lot) => lot.affordable).length, label: 'lots accessibles' },
          {
            value: echanges.data?.redemptions.length ?? 0,
            label: 'échanges faits',
          },
        ]}
      />

      {/* La distance au lot suivant, avant le catalogue. */}
      {suivant && missing > 0 ? (
        <div className="card card--accent">
          <div className="stack stack--tight">
            <strong>
              Il vous manque {missing} point{missing > 1 ? 's' : ''} pour «{' '}
              {suivant.name} »
            </strong>
            <Progress
              value={balance / Math.max(1, suivant.points_price)}
              label={`Points vers « ${suivant.name} »`}
            />
            <span className="small">
              Soit environ {Math.ceil(missing / 18)} séance
              {Math.ceil(missing / 18) > 1 ? 's' : ''} de 90 minutes.
            </span>
          </div>
        </div>
      ) : null}

      {fait ? <Banner>{fait}</Banner> : null}
      {souci ? <Banner tone="attente">{souci}</Banner> : null}

      {items.length === 0 ? (
        <EmptyState
          icon="gift"
          title="Aucun lot pour l’instant"
          description="Vos points sont gardés en attendant les prochains lots."
          action={<AllerA vers="/quiz">Gagner des points avec un quiz</AllerA>}
        />
      ) : (
        <section className="stack">
          <h2 className="section-title">Le catalogue</h2>
          <div className="shopgrid">
            {items.map((lot) => (
              <article className="shopitem" key={lot.id}>
                <div className="shopitem__visual">
                  {lot.image ? (
                    /* `loading="lazy"` : un catalogue de vingt lots sur une
                       connexion guinéenne ne doit pas télécharger vingt
                       images avant d'afficher la première ligne. */
                    <img src={lot.image} alt="" loading="lazy" />
                  ) : (
                    <Tile icon="gift" tone="neutre" />
                  )}
                </div>

                <span className="shopitem__name">{lot.name}</span>
                {lot.summary ? (
                  <span className="faint micro">{lot.summary}</span>
                ) : null}

                <div className="row row--between">
                  <span className="shopitem__cost">
                    {lot.points_price} pts
                  </span>
                  <button
                    type="button"
                    className="iconbtn"
                    onClick={() => basculerFavori(lot)}
                    aria-label={
                      estFavori(lot)
                        ? `Retirer ${lot.name} de mes envies`
                        : `Mettre ${lot.name} de côté`
                    }
                    aria-pressed={estFavori(lot)}
                    style={{
                      color: estFavori(lot)
                        ? 'var(--violette)'
                        : 'var(--crayon)',
                    }}
                  >
                    <Icon name={estFavori(lot) ? 'check' : 'plus'} size={18} />
                  </button>
                </div>

                {lot.value_gnf ? (
                  <span className="faint micro">
                    Valeur {money(lot.value_gnf)}
                  </span>
                ) : null}

                {/* Un tirage vend des chances, pas l'objet : le dire évite
                    qu'on croie avoir acheté le lot. */}
                {lot.kind === 'DRAW' ? (
                  <span className="faint micro">
                    Tirage
                    {lot.draws_at ? ` le ${formatDate(lot.draws_at)}` : ''}
                    {lot.entries > 0
                      ? ` · ${lot.entries} chance${lot.entries > 1 ? 's' : ''} déjà prise${lot.entries > 1 ? 's' : ''}`
                      : ''}
                  </span>
                ) : lot.stock !== null && lot.stock <= 3 ? (
                  <Chip tone="attente">
                    {lot.stock === 0
                      ? 'épuisé'
                      : `${lot.stock} restant${lot.stock > 1 ? 's' : ''}`}
                  </Chip>
                ) : null}

                <Button
                  block
                  variant={lot.affordable ? 'primary' : 'ghost'}
                  disabled={
                    !lot.affordable
                    || occupe === lot.id
                    || lot.stock === 0
                  }
                  onClick={() => echanger(lot)}
                >
                  {occupe === lot.id
                    ? 'Échange…'
                    : lot.stock === 0
                      ? 'Épuisé'
                      : lot.affordable
                        ? lot.kind === 'DRAW'
                          ? 'Prendre une chance'
                          : 'Échanger'
                        : `${lot.points_price - balance} pts de plus`}
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}

      {echanges.data && echanges.data.redemptions.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Mes échanges</h2>
          {echanges.data.redemptions.map((echange) => (
            <div className="rowitem" key={echange.id}>
              <Tile
                icon="gift"
                tone={echange.status === 'DELIVERED' ? 'ok' : 'neutre'}
              />
              <span className="rowitem__body">
                <span className="rowitem__title">
                  {items.find((lot) => lot.id === echange.item_id)?.name
                    ?? 'Un lot'}
                </span>
                <span className="rowitem__sub">
                  {echange.points_spent} points · demandé le{' '}
                  {formatDate(echange.requested_at)}
                  {echange.note ? ` — ${echange.note}` : ''}
                </span>
              </span>
              <span className="rowitem__end">
                <Chip
                  tone={echange.status === 'DELIVERED' ? 'ok' : undefined}
                >
                  {echange.status === 'DELIVERED'
                    ? 'remis'
                    : echange.status === 'PENDING'
                      ? 'à remettre'
                      : echange.status.toLowerCase()}
                </Chip>
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {mouvements.data && mouvements.data.entries.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Mes points, mouvement par mouvement</h2>
          <ul className="stack stack--tight liste-nue">
            {mouvements.data.entries.map((ligne) => (
              <li className="row row--between" key={ligne.id}>
                <span className="stack stack--tight">
                  <span>{ligne.reason}</span>
                  <span className="faint micro">
                    {formatDate(ligne.created_at)}
                  </span>
                </span>
                {/*
                  Le signe est ecrit, et la couleur ne le porte pas seule :
                  un gain et une depense se distinguent en noir et blanc, au
                  soleil, et pour qui ne voit pas le vert.
                */}
                <strong
                  style={{
                    color:
                      ligne.delta < 0 ? 'var(--crayon)' : 'var(--violette)',
                  }}
                >
                  {ligne.delta > 0 ? '+' : ''}
                  {ligne.delta} pts
                </strong>
              </li>
            ))}
          </ul>
          <p className="faint micro">
            Les cinquante derniers mouvements.
          </p>
        </section>
      ) : null}
    </div>
  )
}
