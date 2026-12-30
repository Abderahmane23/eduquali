import { useState } from 'react'

import { racineDeLAPI } from '../api/adresse'
import { AppBar, Banner, Button, Card, Field, Select, TextInput } from '../components/ui'
import {
  allerRetour,
  debitDescendant,
  debitLisible,
  debitMontant,
  lireTrace,
  millisecondes,
} from '../lib/mesure'

/**
 * La mesure du réseau (31/12), page publique `/mesure`.
 *
 * Une page qu'on envoie par lien à quelques élèves, chez Orange, MTN et
 * Cellcom. Elle mesure en une minute, avec moins de 1 Mo de données, puis
 * envoie un relevé sans rien de personnel : ni adresse IP, ni compte.
 * Les relevés décident du fournisseur du direct (voir
 * `documentation/ARCHITECTURE.md`).
 */

type Operateur = 'orange' | 'mtn' | 'cellcom' | 'wifi' | 'autre'

const OPERATEURS: Array<{ valeur: Operateur; libelle: string }> = [
  { valeur: 'orange', libelle: 'Orange' },
  { valeur: 'mtn', libelle: 'MTN' },
  { valeur: 'cellcom', libelle: 'Cellcom' },
  { valeur: 'wifi', libelle: 'Wi-Fi' },
  { valeur: 'autre', libelle: 'Autre' },
]

/** Les points de présence qu'on s'attend à voir, en clair. */
const VILLES: Record<string, string> = {
  CKY: 'Conakry',
  DKR: 'Dakar',
  ABJ: 'Abidjan',
  ASK: 'Yamoussoukro',
  ACC: 'Accra',
  LOS: 'Lagos',
  OUA: 'Ouagadougou',
  BKO: 'Bamako',
  FNA: 'Freetown',
  ROB: 'Monrovia',
  CDG: 'Paris',
  MRS: 'Marseille',
  LIS: 'Lisbonne',
  MAD: 'Madrid',
  LHR: 'Londres',
  FRA: 'Francfort',
  AMS: 'Amsterdam',
}

interface Releve {
  colo: string | null
  pays: string | null
  rtt: {
    site: number | null
    api: number | null
    base: number | null
    livekit: number | null
    realtime: number | null
    r2: number | null
  }
  descendantKbps: number | null
  montantKbps: number | null
}

const ETAPES = 8

export function Mesure() {
  const [operateur, setOperateur] = useState<Operateur | ''>('')
  const [ville, setVille] = useState('')
  const [etape, setEtape] = useState(0)
  const [releve, setReleve] = useState<Releve>()
  const [envoi, setEnvoi] = useState<'attente' | 'envoye' | 'echec'>()
  const [erreur, setErreur] = useState<string>()

  const api = racineDeLAPI()
  const enCours = etape > 0 && !releve

  const envoyer = async (mesure: Releve) => {
    if (!api || !operateur) return
    setEnvoi('attente')
    try {
      const reponse = await fetch(`${api}/mesures`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operateur,
          ville: ville.trim() || null,
          colo: mesure.colo,
          pays: mesure.pays,
          typeReseau:
            (navigator as Navigator & { connection?: { effectiveType?: string } }).connection
              ?.effectiveType ?? null,
          rtt: mesure.rtt,
          descendantKbps: mesure.descendantKbps,
          montantKbps: mesure.montantKbps,
          navigateur: navigator.userAgent.slice(0, 120),
        }),
      })
      setEnvoi(reponse.ok ? 'envoye' : 'echec')
    } catch {
      setEnvoi('echec')
    }
  }

  const lancer = async () => {
    if (!operateur) {
      setErreur('Choisissez votre opérateur avant de lancer la mesure.')
      return
    }
    if (!api) {
      setErreur('La mesure demande le serveur, indisponible sur cette version du site.')
      return
    }
    setErreur(undefined)
    setReleve(undefined)
    setEnvoi(undefined)

    setEtape(1)
    const trace = await fetch(`/cdn-cgi/trace?m=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => '')
    const { colo, pays } = lireTrace(trace)

    const cibles: Record<string, string | null> = await fetch(`${api}/mesures/cibles`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, string | null>>) : {}))
      .catch(() => ({}))

    setEtape(2)
    const site = await allerRetour('/cdn-cgi/trace')
    setEtape(3)
    const apiMs = await allerRetour(`${api}/health`)
    setEtape(4)
    const base = cibles.base ? await allerRetour(`${cibles.base}/rest/v1/`, { opaque: true }) : null
    setEtape(5)
    const livekit = cibles.livekit ? await allerRetour(cibles.livekit, { opaque: true }) : null
    setEtape(6)
    const realtime = cibles.realtime ? await allerRetour(cibles.realtime, { opaque: true }) : null
    const r2 = cibles.r2 ? await allerRetour(cibles.r2, { opaque: true }) : null
    setEtape(7)
    const descendantKbps = await debitDescendant('/mesure-echantillon.bin')
    setEtape(8)
    const montantKbps = await debitMontant(`${api}/mesures/envoi`)

    const mesure: Releve = {
      colo,
      pays,
      rtt: { site, api: apiMs, base, livekit, realtime, r2 },
      descendantKbps,
      montantKbps,
    }
    setReleve(mesure)
    await envoyer(mesure)
  }

  const lignes: Array<[string, string]> = releve
    ? [
        [
          'Point Cloudflare',
          releve.colo ? `${VILLES[releve.colo] ?? releve.colo} (${releve.colo})` : '—',
        ],
        ['Site', millisecondes(releve.rtt.site)],
        ['Serveur EduQuali', millisecondes(releve.rtt.api)],
        ['Base de données', millisecondes(releve.rtt.base)],
        ['Cours en direct (LiveKit)', millisecondes(releve.rtt.livekit)],
        ['Direct Cloudflare', millisecondes(releve.rtt.realtime)],
        ['Stockage des vidéos', millisecondes(releve.rtt.r2)],
        ['Débit reçu', debitLisible(releve.descendantKbps)],
        ['Débit envoyé', debitLisible(releve.montantKbps)],
      ]
    : []

  return (
    <>
      <AppBar title="Mesure du réseau" onBack />
      <div className="screen stack stack--loose">
        <p>
          La mesure prend une minute et utilise moins de 1 Mo de données. Elle
          n’envoie rien de personnel : ni votre numéro, ni votre adresse.
        </p>

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        <Card>
          <div className="stack">
            <Field label="Votre opérateur">
              <Select
                id="mesure-operateur"
                value={operateur}
                disabled={enCours}
                onChange={(e) => setOperateur(e.target.value as Operateur)}
              >
                <option value="">Choisir…</option>
                {OPERATEURS.map((o) => (
                  <option key={o.valeur} value={o.valeur}>
                    {o.libelle}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ville ou quartier" hint="Facultatif.">
              <TextInput
                id="mesure-ville"
                value={ville}
                maxLength={60}
                disabled={enCours}
                onChange={(e) => setVille(e.target.value)}
              />
            </Field>
            <Button block disabled={enCours} onClick={() => void lancer()}>
              {enCours ? `Mesure ${etape} sur ${ETAPES}…` : releve ? 'Mesurer à nouveau' : 'Lancer la mesure'}
            </Button>
          </div>
        </Card>

        {releve ? (
          <Card>
            <dl className="mesure">
              {lignes.map(([nom, valeur]) => (
                <div key={nom} className="mesure__ligne">
                  <dt>{nom}</dt>
                  <dd>{valeur}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ) : null}

        {envoi === 'envoye' ? (
          <Banner tone="violette">Merci, vos résultats sont envoyés.</Banner>
        ) : null}
        {envoi === 'echec' && releve ? (
          <Banner tone="attente" onReessayer={() => void envoyer(releve)}>
            Les résultats n’ont pas pu être envoyés.
          </Banner>
        ) : null}
      </div>
    </>
  )
}
