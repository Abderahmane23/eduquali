/**
 * Ouvrir dans un onglet une adresse qu'il faut d'abord demander.
 *
 * --- Pourquoi l'onglet s'ouvre vide, puis se remplit ---------------------
 *
 * L'adresse d'un document est signée et vit cinq minutes : on ne peut pas la
 * mettre d'avance dans un lien. Or un navigateur n'autorise une fenêtre que
 * PENDANT le geste. Ouverte après l'aller-retour au serveur, elle est prise
 * pour une fenêtre surgissante et ne s'ouvre pas — sans rien dire.
 *
 * L'onglet s'ouvre donc tout de suite, et reçoit l'adresse ensuite. Si le
 * navigateur l'a tout de même refusé, l'adresse est rendue : l'écran la
 * propose en lien, sur un second geste.
 *
 * --- Ce qu'on n'ouvre pas -------------------------------------------------
 *
 * Un lien vient d'un professeur. `javascript:` ou `data:` s'exécuteraient
 * dans notre page ; seules les adresses web passent.
 */
export class AdresseRefusee extends Error {}

export async function ouvrirDansUnOnglet(
  demander: () => Promise<string>,
  ouvrir: () => Window | null = () => window.open('', '_blank'),
): Promise<{ ouvert: true } | { ouvert: false; url: string }> {
  const onglet = ouvrir()
  try {
    const url = await demander()
    if (!/^https?:\/\//i.test(url)) {
      throw new AdresseRefusee('Ce lien n’est pas valable. Prévenez le professeur.')
    }
    if (!onglet) return { ouvert: false, url }
    // La page ouverte ne doit pas pouvoir piloter la nôtre.
    onglet.opener = null
    onglet.location.replace(url)
    return { ouvert: true }
  } catch (cause) {
    // Un onglet blanc qui reste est une panne de plus à fermer.
    onglet?.close()
    throw cause
  }
}
