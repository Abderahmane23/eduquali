# Téléphone et ordinateur

> Charte v2 — décembre 2026. Source : design system EduQuali,
> `project/07-formats.md`.

Le téléphone est la salle de classe dans la poche : l'élève y suit le cours, le
parent y lit la preuve. L'ordinateur est le bureau du professeur et de l'école :
on y prépare, on y enseigne, on y compte.

La règle qui commande tout : **la mise en page suit la largeur disponible,
jamais le type d'appareil.**

## Les largeurs

| Jeton | Largeur | Ce qui change |
| --- | --- | --- |
| sous `format-compact` | < 600 px | Une colonne, barre d'onglets en bas, feuilles qui montent, bouton principal pleine largeur |
| `format-compact` → `format-moyen` | 600 à 840 px | Rail de navigation à gauche (`largeur-rail`, 80 px), deux volets à parts égales |
| `format-moyen` → `format-large` | 840 à 1 200 px | Barre latérale avec libellés (`largeur-barre-laterale`, 256 px), liste et détail côte à côte, salle 70/30 |
| au-delà de `format-large` | ≥ 1 200 px | Le contenu se centre dans `largeur-contenu` ; les marges grandissent, rien ne s'étire |
| sous `hauteur-compacte` | < 480 px de haut | Pas de deux volets ; les commandes passent par-dessus la vidéo et s'effacent après 3 s |

Seuils des classes de taille Android (600, 840, 1 200, 1 600). Tester à
360 × 640, 390 × 844, 768 × 1 024, 1 280 × 800, 1 440 × 900.

## Les trois mises en page

| Mise en page | Quand | Dans EduQuali | Sous `format-compact` |
| --- | --- | --- | --- |
| **Liste et détail** | Une liste dont chaque ligne a une fiche | Séances, élèves, reçus, chapitres | La liste seule ; la fiche la remplace ; Retour revient |
| **Volet d'appui** (70/30) | Un contenu principal et un complément | Salle en direct : vidéo 70 %, présences 30 % | Le complément passe sous la vidéo, ou dans une feuille |
| **Fil** | Beaucoup d'éléments équivalents | Catalogue, rattrapages, affiches | Une colonne ; dès `format-moyen`, grille de cartes ≥ 280 px |

## La navigation

| Largeur | Composant | Règles |
| --- | --- | --- |
| Compact | Barre d'onglets en bas, cinq entrées | Le pouce les atteint ; l'onglet actif garde son surlignage ; **jamais de menu hamburger** |
| Moyen | Rail vertical de 80 px | À gauche ; les mêmes cinq entrées |
| Large et au-delà | Barre latérale de 256 px avec libellés | Toujours visible, jamais repliée ; la recherche est un champ visible |

Les mêmes cinq entrées partout.

## Ce qui change d'un format à l'autre

| Élément | Téléphone | Ordinateur |
| --- | --- | --- |
| Bouton principal | `cible-principale` (56 px), pleine largeur, en bas | 48 px, `largeur-bouton-bureau` (360 px) au plus, à gauche du formulaire |
| Cibles | `cible` (48 px) | `cible-pointeur` (32 px) à la souris ; `cible` dès que tactile ; jamais sous 24 px |
| Détail, filtres, reçu | Feuille qui monte | Panneau de `largeur-panneau` ou dialogue de `largeur-dialogue` |
| Confirmation | Feuille avec les deux boutons | Dialogue centré, Échap ferme |
| Message éphémère | Bas de l'écran | Bas gauche |
| Séances, élèves, versements | Liste de cartes | Tableau : lignes 44 px, en-tête collant, nombres à droite en chiffres tabulaires, tri |
| Texte courant | 16 px, interligne 1,55, pleine largeur | 16 px, `largeur-lecture` (65 ch) |
| Titres de page | `titre-ecran` (26 px) | `titre-bureau` (32 px) |
| Gouttières | `espace-5` (20 px) | `espace-7` (32 px) |
| Survol | N'existe pas | `ombre-survol`, ligne en `violette-pale`, info-bulle après `delai-infobulle` |
| Retour | Geste du système | Bouton Précédent du navigateur ; chaque écran a son adresse |

## Ce qui n'existe que sur l'un

| Téléphone seulement | Ordinateur seulement |
| --- | --- |
| Barre d'onglets, feuilles | Barre latérale, panneaux, info-bulles, menus contextuels |
| « Lever la main », micro | Tableau partagé, partage d'écran, raccourcis de la salle |
| Paiement Orange Money | Création et modification des cours, versements, exports CSV et PDF |
| Enregistrements gardés dans le téléphone | File des mains levées, liste des quinze avec les minutes |
| Partage vers WhatsApp | Impression de la preuve et des reçus |

## Le téléphone, en détail

- **Une main.** Bouton principal, barre d'onglets et « Lever la main » dans la
  moitié basse ; rien d'important dans l'angle supérieur gauche.
- **Le doigt cache.** La place grandit et la phrase change **à côté**, hors du doigt.
- **Le clavier couvre.** Champ actif et bouton visibles au-dessus du clavier
  (`adjustResize`, `100dvh`) ; clavier numérique pour le téléphone et le code.
- **Les bords.** Le bouton principal au-dessus de la barre de gestes
  (`env(safe-area-inset-bottom)`).
- **Les gros caractères.** À 200 %, tout se replie en une colonne ; rien n'est coupé.
- **Le thème Tableau.** Les cours ont lieu le soir : les ombres disparaissent et
  `filet` prend leur place.

## L'ordinateur, en détail

- **La souris n'est pas un doigt** : info-bulles, survols et menus contextuels
  existent ici et nulle part ailleurs.
- **Le clavier commande.** Focus visible (`trait-fort` en `violette`), raccourcis
  à une touche inactifs dans un champ (WCAG 2.1.4), découverte par « ? ».
- **Zoom 200 %** ramène à la version compacte, sans défilement horizontal
  (WCAG 1.4.10, 320 px).
- **Imprimer** : feuille de style dédiée, noir sur blanc, logo `encre`, pas de
  barre latérale.
- **Au-delà de 1 600 px**, le contenu reste dans `largeur-contenu` et se centre.

## Les angles morts à vérifier

1. Téléphone en paysage dans la salle (`hauteur-compacte`).
2. Clavier qui couvre le bouton.
3. Taille de texte système à 200 %.
4. Thème sombre suivi automatiquement, ombres qui disparaissent.
5. Économiseur de données et mode économie d'énergie.
6. Retour d'un appel au milieu d'un cours.
7. Bouton Précédent du navigateur = Retour du téléphone.
8. Zoom navigateur 200 % et passage en une colonne.
9. Fenêtre réduite à 600 px sur ordinateur : format moyen, pas un bug.
10. Raccourcis clavier pendant la saisie d'un message.
11. Impression de la preuve et des reçus.
12. Téléphone partagé entre deux enfants.
13. Nom du professeur à 360 px de large.
