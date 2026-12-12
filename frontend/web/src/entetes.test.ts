import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Les en-têtes servis par Cloudflare Pages.
 *
 * --- Pourquoi ce fichier mérite une épreuve -----------------------------
 *
 * `public/_headers` n'a aucun compilateur. Une faute d'indentation, une clé
 * mal écrite, et l'en-tête **n'arrive pas** — sans erreur, sans message, sans
 * que rien ne casse à l'écran.
 *
 * C'est déjà arrivé : la première version du fichier plaçait un commentaire
 * indenté au-dessus de chaque en-tête, et **trois des cinq** ne sont jamais
 * arrivés. Découvert en interrogeant le site déployé, pas en relisant le
 * fichier.
 *
 * --- Et le 28/10, le défaut inverse -------------------------------------
 *
 * Un en-tête parfaitement servi, qui **interdisait** ce dont le produit a
 * besoin : `microphone=(), camera=()`. Une liste vide n'est pas « par
 * défaut », c'est un refus — et un cours en direct était donc impossible
 * depuis le site.
 *
 * Le symptôme ne désignait pas la cause : il apparaissait dans la console du
 * fichier de la salle, ce qui envoie chercher dans React.
 */
describe('Les en-têtes de Cloudflare Pages', () => {
  const fichier = readFileSync('public/_headers', 'utf-8')

  /** Les en-têtes réellement posés : les lignes `  Clé: valeur` du bloc. */
  const poses = new Map(
    fichier
      .split('\n')
      .filter((l) => /^ {2}[A-Za-z-]+:/.test(l))
      .map((l) => {
        const coupe = l.indexOf(':')
        return [l.slice(2, coupe).trim(), l.slice(coupe + 1).trim()]
      }),
  )

  it('aucun commentaire n’est indenté dans le bloc', () => {
    /*
     * La faute qui a fait disparaître trois en-têtes. L'analyseur de Pages
     * n'attend que des lignes `Clé: valeur` sous un chemin ; une ligne
     * indentée commençant par `#` lui fait abandonner ce qui suit.
     */
    const fautives = fichier
      .split('\n')
      .filter((l) => /^\s+#/.test(l))
    expect(
      fautives,
      'un commentaire indenté fait abandonner les en-têtes qui suivent, '
        + 'sans aucun message',
    ).toEqual([])
  })

  it('LA CAMÉRA ET LE MICRO SONT PERMIS À LA PAGE', () => {
    /*
     * **L'épreuve qui compte.** Sans eux, un cours en direct est impossible
     * depuis le site — et l'erreur ne nomme pas cet en-tête.
     *
     * `(self)` et non `*` : la page peut demander, une iframe tierce non.
     * C'est la différence qui compte, puisque ce site intègre un lecteur
     * vidéo et un paiement par redirection.
     */
    const politique = poses.get('Permissions-Policy') ?? ''

    expect(politique).toContain('microphone=(self)')
    expect(politique).toContain('camera=(self)')
    expect(
      politique,
      'la liste est vide : le navigateur refuse **avant** de demander, et un '
        + 'cours en direct est impossible depuis le site',
    ).not.toMatch(/microphone=\(\)|camera=\(\)/)
  })

  it('et une iframe tierce n’y a pas droit', () => {
    // `*` ouvrirait la caméra à tout contenu encadré. Le site intègre un
    // lecteur vidéo : lui donner le micro n'a aucune raison d'être.
    const politique = poses.get('Permissions-Policy') ?? ''
    expect(politique).not.toContain('microphone=*')
    expect(politique).not.toContain('camera=*')
  })

  it('la géolocalisation reste fermée', () => {
    // Rien dans le code ne la demande. Une permission ouverte qui ne sert à
    // personne est une permission qu'un navigateur affichera un jour sans
    // raison — et une demande sans raison fait refuser les suivantes.
    expect(poses.get('Permissions-Policy') ?? '').toContain('geolocation=()')
  })

  it('les trois en-têtes de sécurité sont là', () => {
    expect(poses.get('X-Content-Type-Options')).toBe('nosniff')
    expect(poses.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(poses.get('Content-Security-Policy')).toContain(
      "frame-ancestors 'none'",
    )
  })

  it('et `Strict-Transport-Security` n’est PAS ici', () => {
    /*
     * Cloudflare le gère lui-même, et posé ici il est ignoré. L'écrire
     * donnerait l'impression qu'il est en place — ce qui est pire que son
     * absence, parce qu'on arrête de le chercher.
     */
    expect(poses.has('Strict-Transport-Security')).toBe(false)
  })
})
