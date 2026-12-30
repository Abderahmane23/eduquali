import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'

import { api } from '../api'
import type { SessionReplay } from '../api/types'
import { AppBar, Banner, Button, Skeleton } from '../components/ui'
import { SegmentedToggle } from '../components/kit'
import { MotDeChouette } from '../components/Chouette'
import { connexionDuNavigateur, formatParDefaut, poidsLisible } from '../lib/donnees'

/**
 * La rediffusion d'une séance.
 *
 * --- Pourquoi cet écran compte ici ---------------------------------------
 *
 * Une coupure de courant pendant le cours est la première raison de rater une
 * séance en Guinée, et elle n'a rien à voir avec l'élève. Sans rediffusion, un
 * cours payé est un cours perdu — et c'est au deuxième incident que la famille
 * arrête de payer. La rediffusion n'est donc pas un bonus : c'est ce qui rend
 * l'abonnement tenable sur un réseau électrique qui ne l'est pas.
 *
 * --- Pourquoi un `iframe` et non notre lecteur ---------------------------
 *
 * La vidéo est servie en HLS. Safari le lit nativement, Chrome et Firefox non :
 * il leur faudrait `hls.js`, plus la gestion des niveaux de qualité, de la
 * reprise après coupure et des erreurs réseau. Pour 90 minutes de vidéo sur une
 * ligne instable, c'est exactement le code qu'on écrit mal.
 *
 * Le lecteur de Cloudflare Stream fait déjà tout cela, depuis le même réseau
 * que la vidéo. Il nous reste la seule chose que personne ne peut faire à notre
 * place : **vérifier le paiement avant de signer l'adresse**. C'est le serveur
 * qui s'en charge, et cet écran ne reçoit un lien que lorsque le droit est
 * établi.
 *
 * --- Depuis le 31/12 : un MP4 léger, sans lecteur -----------------------
 *
 * Les nouvelles séances restent dans R2, déjà au poids d'un téléphone :
 * 360p vers 300 kb/s, et une piste audio seule à 48 kb/s. Un `<video>` les
 * lit sans bibliothèque, et `preload="none"` ne télécharge rien avant
 * l'appui sur lecture. L'élève voit le poids de chaque format avant de
 * choisir : c'est son forfait qui paie. Les séances plus anciennes gardent
 * le lecteur de Stream.
 */
export function Replay() {
  const { id = '' } = useParams()

  const [etat, setEtat] = useState<SessionReplay>()
  const [erreur, setErreur] = useState<string>()
  const [relecture, setRelecture] = useState(0)

  /*
   * Le module où commencer.
   *
   * Un élève qui a manqué le module 3 ne veut pas faire défiler 90 minutes. Le
   * repère est un paramètre de l'adresse du lecteur, donc changer de module
   * recharge l'`iframe` à la bonne seconde — sans quatre vidéos à produire, à
   * stocker et à signer.
   */
  const [depart, setDepart] = useState(0)

  useEffect(() => {
    let vivant = true
    setErreur(undefined)
    api
      .sessionReplay(id)
      .then((reponse) => {
        if (vivant) setEtat(reponse)
      })
      .catch((cause: unknown) => {
        if (!vivant) return
        setErreur(
          cause instanceof Error
            ? cause.message
            : 'L’enregistrement n’a pas pu être lu.',
        )
      })
    return () => {
      vivant = false
    }
  }, [id, relecture])

  return (
    <>
      <AppBar title={etat?.title ?? 'Enregistrement'} onBack />
      <div className="screen stack stack--loose">
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        {!etat && !erreur ? <Skeleton height={200} count={1} /> : null}

        {etat?.available && etat.mp4 ? <LecteurLeger etat={etat} /> : null}

        {etat?.available && !etat.mp4 && etat.embed ? (
          <>
            <div className="replay">
              <iframe
                className="replay__cadre"
                // `key` sur le départ : changer `src` seul ne fait pas toujours
                // recharger un `iframe`, et le module resterait au premier.
                key={depart}
                // `startTime`, le paramètre du lecteur Stream, après un `?` :
                // `&t=` collé à `/iframe` donnait une adresse invalide, et
                // « Reprendre au module 2 » ne reprenait rien (16/12).
                src={
                  depart > 0
                    ? `${etat.embed}${etat.embed.includes('?') ? '&' : '?'}startTime=${depart}s`
                    : etat.embed
                }
                title={etat.title ?? 'Enregistrement de la séance'}
                loading="lazy"
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
            {/*
                Les quatre modules, quand la séance a eu ses points de contrôle.
                Sans eux, pas de repère : on ne coupe pas au hasard, et une
                rediffusion sans chapitres vaut mieux qu'une rediffusion dont les
                chapitres mentent.
             */}
            {etat.chapters && etat.chapters.length > 0 ? (
              <div className="stack stack--tight">
                <strong className="small">Reprendre à</strong>
                <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                  {etat.chapters.map((chapitre) => (
                    <Button
                      key={chapitre.index}
                      variant={
                        chapitre.startSeconds === depart ? 'primary' : 'ghost'
                      }
                      onClick={() => setDepart(chapitre.startSeconds)}
                    >
                      {chapitre.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {etat.startsAt ? (
              <p className="faint micro">
                Séance du {dateLisible(etat.startsAt)}.
              </p>
            ) : null}
            {/* Le lien est signé et temporaire : le dire évite qu'on le copie
                dans un groupe en croyant partager le cours. */}
            <p className="faint micro">
              Ce lien est personnel et expire au bout de quelques heures.
            </p>
          </>
        ) : null}

        {etat && !etat.available ? (
          <Attente etat={etat.status} onRelire={() => setRelecture((n) => n + 1)} />
        ) : null}
      </div>
    </>
  )
}

/**
 * La rediffusion d'une séance enregistrée dans R2 (31/12).
 *
 * Deux formats, et le poids de chacun dans son bouton : « Vidéo · 134 Mo »,
 * « Audio seul · 22 Mo ». L'audio est proposé d'abord quand le navigateur dit
 * que l'élève économise ses données ou qu'il est en 2G (`lib/donnees.ts`).
 */
function LecteurLeger({ etat }: { etat: SessionReplay }) {
  const audioDisponible = Boolean(etat.audio)
  const [format, setFormat] = useState<'video' | 'audio'>(() =>
    formatParDefaut({ audioDisponible, connexion: connexionDuNavigateur() }),
  )
  const media = useRef<HTMLMediaElement | null>(null)

  const poids = {
    video: etat.sizes?.video ? poidsLisible(etat.sizes.video) : null,
    audio: etat.sizes?.audio ? poidsLisible(etat.sizes.audio) : null,
  }
  const avecPoids = (mot: string, valeur: string | null) => (valeur ? `${mot} · ${valeur}` : mot)
  const telechargement = format === 'video' ? etat.downloads?.video : etat.downloads?.audio
  const poidsDuFormat = format === 'video' ? poids.video : poids.audio

  /*
   * Un repère de module déplace la lecture, sans recharger le fichier : le
   * navigateur demande seulement les octets à partir de là.
   */
  const allerA = (secondes: number) => {
    const element = media.current
    if (!element) return
    element.currentTime = secondes
    void element.play().catch(() => undefined)
  }

  return (
    <>
      {audioDisponible ? (
        <SegmentedToggle
          label="Format de l’enregistrement"
          labels={[avecPoids('Vidéo', poids.video), avecPoids('Audio seul', poids.audio)]}
          selected={format === 'video' ? 0 : 1}
          onSelect={(index) => setFormat(index === 0 ? 'video' : 'audio')}
        />
      ) : null}

      {format === 'video' ? (
        <div className="replay">
          <video
            key="video"
            ref={(element) => {
              media.current = element
            }}
            className="replay__cadre"
            src={etat.mp4}
            controls
            preload="none"
            playsInline
            title={etat.title ?? 'Enregistrement de la séance'}
          />
        </div>
      ) : (
        <audio
          key="audio"
          ref={(element) => {
            media.current = element
          }}
          className="replay__audio"
          src={etat.audio}
          controls
          preload="none"
          title={etat.title ?? 'Enregistrement de la séance'}
        />
      )}

      {!audioDisponible && poids.video ? (
        <p className="faint micro">Vidéo · {poids.video}</p>
      ) : null}

      {etat.chapters && etat.chapters.length > 0 ? (
        <div className="stack stack--tight">
          <strong className="small">Reprendre à</strong>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            {etat.chapters.map((chapitre) => (
              <Button
                key={chapitre.index}
                variant="ghost"
                onClick={() => allerA(chapitre.startSeconds)}
              >
                {chapitre.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {telechargement ? (
        <a className="lien-bouton" href={telechargement} download>
          {poidsDuFormat
            ? `Télécharger pour revoir sans connexion (${poidsDuFormat})`
            : 'Télécharger pour revoir sans connexion'}
        </a>
      ) : null}

      {etat.startsAt ? (
        <p className="faint micro">Séance du {dateLisible(etat.startsAt)}.</p>
      ) : null}
      <p className="faint micro">
        Ce lien est personnel et expire au bout de quelques heures.
      </p>
    </>
  )
}

/**
 * Ce qu'on affiche quand il n'y a pas encore de vidéo.
 *
 * Quatre états et quatre phrases différentes, parce que « indisponible » ne dit
 * pas s'il faut attendre deux minutes, revenir demain, ou prévenir quelqu'un.
 * Une seule phrase pour les quatre produirait exactement l'appel au support
 * qu'on essaie d'éviter.
 */
function Attente({
  etat,
  onRelire,
}: {
  etat: SessionReplay['status']
  onRelire: () => void
}) {
  if (etat === 'RECORDING') {
    return (
      <MotDeChouette pose="ecoute">
        La séance est en cours. L’enregistrement sera prêt peu après la fin.
      </MotDeChouette>
    )
  }

  if (etat === 'TRANSFERRING') {
    return (
      <MotDeChouette
        pose="chrono"
        action={
          <Button variant="ghost" onClick={onRelire}>
            Vérifier à nouveau
          </Button>
        }
      >
        L’enregistrement est en préparation. Comptez quelques minutes après la fin
        du cours.
      </MotDeChouette>
    )
  }

  if (etat === 'FAILED') {
    return (
      <Banner tone="attente">
        L’enregistrement de cette séance n’a pas abouti. Votre professeur peut
        reprendre les points manqués au prochain cours — signalez-le-lui.
      </Banner>
    )
  }

  return (
    <Banner tone="violette">
      Cette séance n’a pas d’enregistrement.
    </Banner>
  )
}

function dateLisible(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}
