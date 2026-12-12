# Mouvement et retours

> Charte v2 — décembre 2026. Source : design system EduQuali,
> `project/03-mouvement.md`.

Une micro-interaction a quatre parties, pas une : le **déclencheur**
(*trigger*), la **règle** (*rules*), le **retour** (*feedback*) et ce qui
change avec le temps (*loops and modes*). La plupart des équipes ne dessinent
que le retour. EduQuali dessine les quatre, pour les cinq gestes qui font le
produit.

## Les jetons

| Jeton | Valeur | Sert à |
| --- | --- | --- |
| `duree-instant` | 120 ms | Appui, survol, couleur d'un onglet |
| `duree-courte` | 200 ms | Info-bulle, interrupteur, place qui se remplit, menu |
| `duree-moyenne` | 320 ms | Feuille, dialogue, point de contrôle, changement d'écran, surlignage de la preuve |
| `duree-celebration` | 600 ms | « + 10 », coche du paiement. Rien ne dure plus |
| `courbe-sortie` | `cubic-bezier(0.23, 1, 0.32, 1)` | Tout ce qui entre ou sort |
| `courbe-deplacement` | `cubic-bezier(0.77, 0, 0.175, 1)` | Ce qui se déplace d'un point à un autre |
| `courbe-celebration` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Le seul dépassement : points et paiement |
| `courbe-lineaire` | `linear` | Ligne du temps, barre de progression, compte à rebours |
| `decalage-liste` | 40 ms | Entre deux cartes d'une liste, huit cartes au plus |

Repères des praticiens : appui 100 à 160 ms, info-bulle 125 à 200, menu 150 à
250, feuille et dialogue 200 à 500, « presque toujours moins de 300 ms »
(Kowalski) ; Material : 300 ms environ sur téléphone, 150 à 200 sur
ordinateur, au-delà de 400 ms « c'est lent ».

## Les cinq gestes d'EduQuali

| Geste | Déclencheur | Règle | Retour | Ce qui change |
| --- | --- | --- | --- | --- |
| **Réserver une place** | Appui sur une place libre | La place est tenue 10 minutes, le temps de payer | La place se remplit en `surligneur` en `duree-courte` ; « Il reste 2 places » change tout de suite, sans roue : l'action est binaire et réussit presque toujours (*optimistic UI*) | Un appui sur une place payée ouvre le reçu |
| **Lever la main** | Appui sur le bouton | Une main à la fois par élève ; le professeur voit l'ordre | `scale(0.97)`, l'icône monte, une vibration légère, le libellé devient « Main levée » | Le même appui l'abaisse |
| **Point de contrôle** | Toutes les 15 minutes | Ne bloque jamais la vidéo ; 10 points par réponse | La carte glisse depuis le bas en `duree-moyenne`, la réponse choisie se remplit, « + 10 » s'envole en `duree-celebration` avec `courbe-celebration` | Trois réponses sur trois, c'est écrit sur la preuve |
| **Preuve de présence** | Ouverture de la preuve | Une fois par ouverture | Le surlignage se trace de gauche à droite en `duree-moyenne` : le seul moment de fête de l'application | La séance suivante se réserve d'un geste |
| **Paiement** | « Payer 45 000 GNF » | Rien d'optimiste : la confirmation d'Orange Money décide | Une coche se trace une fois ; le reçu est visible dessous | Le reçu se partage |

## À faire

- Animer seulement `transform` et `opacity`. Jamais `height`, `width`, `top`,
  `left`, `padding`, `margin` : web.dev a mesuré 50 % d'images perdues avec
  `top/left` contre 1 % avec `transform`.
- Entrer et sortir en `courbe-sortie` ; se déplacer en `courbe-deplacement` ;
  avancer dans le temps en `courbe-lineaire`.
- Faire grandir un menu depuis son bouton (`transform-origin`), de 0,95 à 1,
  jamais depuis 0.
- Utiliser des transitions CSS, pas des images clés, pour ce que l'utilisateur
  peut déclencher deux fois de suite : il doit pouvoir revenir en arrière au
  milieu (*interruptible*).
- Appui partout en `duree-instant` : le bouton principal perd son bord de 4 px
  et descend ; les autres passent à `scale(0.97)`.
- Décaler l'apparition des cartes de `decalage-liste`, huit cartes au plus,
  puis tout d'un coup.
- Respecter « réduire les animations » : les déplacements disparaissent, les
  fondus et les couleurs restent. Moins et plus doux, pas rien.
- Réserver le survol aux pointeurs :
  `@media (hover: hover) and (pointer: fine)`.
- Passer le test de la fréquence : ce qui arrive cent fois par jour ne s'anime
  pas (changement d'onglet, défilement, saisie). La fête est pour ce qui
  arrive une fois par séance.

## À ne pas faire

- Pas de `ease-in` sur une interface : l'élément semble hésiter avant de
  partir.
- Pas de rebond sur un bouton, une feuille ou un dialogue. Le dépassement est
  réservé au « + 10 » et à la coche du paiement.
- Pas d'animation que l'utilisateur doit attendre deux fois. Si elle gêne le
  geste suivant, elle est trop longue.
- Pas de `will-change` par précaution : seulement quand un défaut est visible,
  posé juste avant et retiré juste après.
- Pas d'animation qui coûte des données : pas de vidéo décorative, pas de
  Lottie de 400 Ko sur l'écran d'accueil.
- Pas de confettis, pas de pluie d'étoiles. EduQuali fête avec un surlignage
  et un « + 10 ».

## Le caillou dans la chaussure

Saffer appelle ainsi le petit défaut qui gâche un bon produit. Avant d'ajouter
une fête, retirer les gênes de 200 ms : un bouton qui ne réagit pas sous le
doigt, une liste qui saute, un chargement qui clignote. La règle d'ordre :
d'abord les retours d'appui partout, puis les chargements, puis les cinq
gestes, et la fête en dernier.

---

## Où ces jetons vivent dans le dépôt

| | Fichier | Nom |
| --- | --- | --- |
| Site | `frontend/web/src/styles/tokens.css` | `--duree-*`, `--courbe-*`, `--decalage-liste` |
| Téléphone | `frontend/mobile/lib/presentation/theme/app_theme.dart` | `AppMouvement` |

Les deux clients sont tenus par une garde : `charte.test.ts` refuse une
`transition` dont la durée est écrite en clair, `charte_test.dart` refuse une
`Duration` littérale passée à `duration:`. Les boucles (pulsation d'un
squelette, respiration) sont hors champ dans les deux — elles tournent sans
fin, ce ne sont pas des transitions d'état, et la charte ne leur donne pas de
jeton.
