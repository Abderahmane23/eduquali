# Le vocabulaire des concepteurs

> Charte v2 — décembre 2026. Source : design system EduQuali,
> `project/10-vocabulaire.md`.

Les mots qu'emploient les concepteurs d'interface expérimentés, avec le terme
anglais tel qu'on le lit dans les sources, et la règle qu'EduQuali en tire. À
utiliser dans les maquettes, les tickets et les revues : un mot juste évite
une réunion.

## Micro-interactions

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Déclencheur, règle, retour, boucles et modes (*trigger, rules, feedback, loops and modes*) | Les quatre parties d'une micro-interaction (Dan Saffer) | Dessiner les quatre, pas seulement le retour |
| « Apporter la donnée », « ne pas partir de zéro » (*bring the data forward, don't start from zero*) | Les principes de Saffer | Le nombre utile sur le déclencheur lui-même : « Il reste 3 places » sur le bouton, le dernier choix déjà rempli |
| Retour d'appui (*press feedback*) | L'élément réagit sous le doigt | `scale(0.97)` ou le bord de 4 px, en `duree-instant` |
| Test de la fréquence (*frequency test*) | Plaira-t-il encore après mille fois ? | Ce qui arrive cent fois par jour ne s'anime pas |
| Le caillou dans la chaussure (*pebble in the shoe*) | Le petit défaut qui gâche un bon produit | Retirer les gênes de 200 ms avant d'ajouter une fête |

## Animation

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Courbe de vitesse (*easing*) : sortie, entrée-sortie, linéaire | La vitesse le long du mouvement | Entrer et sortir en `courbe-sortie`, se déplacer en `courbe-deplacement`, le temps en `courbe-lineaire`, jamais d'*ease-in* |
| Jetons de durée (*duration tokens*) | Des durées nommées, pas des nombres au hasard | `duree-instant` 120, `duree-courte` 200, `duree-moyenne` 320, `duree-celebration` 600 |
| Dépassement, ressort, rebond, amortissement (*overshoot, spring, bounce, damping*) | Des courbes qui dépassent la cible puis se posent | Le seul dépassement : `courbe-celebration`, pour « + 10 » et la coche |
| Interruptible (*interruptible*) | On peut revenir en arrière au milieu | Transitions CSS pour ce qui se déclenche deux fois de suite |
| Origine de transformation (*transform-origin*) ; « jamais `scale(0)` » | Un menu grandit depuis son bouton | De 0,95 à 1, depuis le bouton |
| Propriétés du compositeur (*compositor-only properties*) | `transform` et `opacity` évitent la mise en page et le dessin | Rien d'autre ne s'anime |
| Saccade, images perdues, mise en page secouée (*jank, dropped frames, layout thrash*) | Le bégaiement visible | Mesurer : zéro image perdue à l'appui |
| `will-change` | Une indication au navigateur | Seulement quand un défaut est visible |
| Décalage, chorégraphie (*stagger, choreography*) | Les éléments entrent l'un après l'autre | `decalage-liste` 40 ms, huit éléments au plus |
| `prefers-reduced-motion` | Le réglage « réduire les animations » | Les fondus restent, les déplacements partent |
| « Ajouter du mouvement à dessein », « laisser annuler le mouvement » (Apple) | Les formules de l'HIG | Personne n'attend une animation deux fois |

## Chargement et vitesse ressentie

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| 0,1 s · 1 s · 10 s | Les trois limites de Nielsen | Rien sous 1 s ; au-delà de 10 s, une barre et « Annuler » |
| Seuil de Doherty (*Doherty threshold*), 400 ms | Sous 400 ms, personne n'attend personne | Budget de chaque appui |
| Vitesse ressentie (*perceived performance*) | Ce que l'on ressent, pas ce que l'on mesure | Tout ce chapitre |
| Squelette, miroitement (*skeleton screen, shimmer*) | Des formes grises à la place d'une page | De 1 à 10 s, page entière, vraie géométrie |
| Roue indéterminée, barre déterminée (*spinner, progress bar*) | Durée inconnue, durée connue | Roue pour un module ; barre et temps restant au-delà de 10 s |
| Indicateur différé, durée minimale (*delayed indicator, minimum display time*) | Ne pas faire clignoter | `delai-indicateur` 300 ms, `duree-minimale-indicateur` 500 ms |
| Expiration avec reprise (*timeout with retry*) | Tout chargement finit | `delai-expiration` 12 s, puis « Réessayer » |
| Interface optimiste (*optimistic UI*) | Montrer le résultat avant la confirmation | Binaire, 97 à 99 % de réussite, moins de 2 s ; jamais pour l'argent |
| Au-dessus du pli, LCP (*above the fold, Largest Contentful Paint*) | La plus grande image visible | Jamais différée |
| `loading="lazy"`, `rootMargin` | Chargement différé, marge avant le bord | `tampon-chargement` 256 px |
| Aperçu flou, rapport réservé, CLS (*LQIP, blur-up, reserved aspect ratio, Cumulative Layout Shift*) | Une vignette floue, une case fixe | Rien ne saute |
| Hors ligne d'abord (*offline first*) | Afficher ce que l'on a, mettre à jour ensuite | Séances, preuve et enregistrements lus depuis le téléphone |

## Feuilles, dialogues et messages

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Modal, non modal (*modal, nonmodal*) | Bloque le fond ou non | Modal seulement pour ce qu'il faut résoudre avant de continuer |
| Voile, superposition (*scrim, overlay*) | La couche sombre derrière | `voile`, fermé d'un geste et par Retour |
| Feuille, poignée (*bottom sheet, grab handle*) | La feuille qui monte du bas | Croix visible, Retour ferme, jamais empilée |
| Fermeture accidentelle (*accidental dismissal*) | Perdre une saisie sur un mauvais geste | Le brouillon reste |
| Interstitiel intrusif (*intrusive interstitial*) | Une fenêtre entre la personne et le contenu | Bandeaux sous 15 %, rien au premier lancement |
| Message éphémère, bandeau, validation en ligne (*toast, snackbar, banner, inline validation*) | Trois places pour trois besoins | Sous le champ, en bas, en haut |
| Amorce d'autorisation (*permission priming*) | Expliquer avant la demande du système | Micro au premier « Lever la main », alertes après la première preuve |
| Divulgation progressive (*progressive disclosure*) | Montrer la profondeur à la demande | Feuilles et « en savoir plus », pas de murs d'options |
| Procédés trompeurs (*deceptive patterns*, Brignull) | *Confirmshaming, roach motel, forced continuity*, cases pré-cochées, fausses croix | Aucun, jamais |
| État vide : statut, repère, chemin (*empty state: status, learning cue, direct pathway*) | Ce qu'un écran vide doit dire | Les trois, dans l'ordre |

## Formats et mise en page

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Classes de taille de fenêtre (*window size classes*) : compact, moyen, étendu | Les largeurs d'Android et d'Apple | `format-compact` 600, `format-moyen` 840, `format-large` 1 200 |
| Mises en page canoniques (*canonical layouts*) : liste et détail, volet d'appui, fil | Les trois façons d'occuper une grande fenêtre | Séances, salle, catalogue |
| Barre d'onglets, rail, barre latérale (*navigation bar, rail, drawer*) | La navigation selon la largeur | Cinq entrées, trois formes |
| Zone du pouce (*thumb zone*) | Ce que le pouce atteint d'une main | Les gestes dans la moitié basse |
| Occlusion | Le doigt cache ce qu'il touche | Le retour s'affiche à côté du doigt |
| Zones sûres (*safe areas*) | Les bords occupés par le système | Le bouton au-dessus de la barre de gestes |
| Type dynamique, taille de texte (*Dynamic Type, text scaling*) | Le texte agrandi par le système | Tout tient à 200 % |
| Reflux (*reflow*, WCAG 1.4.10) | La page à 320 px sans défilement horizontal | Le zoom à 200 % ramène à la version compacte |
| Taille de cible (*target size*, WCAG 2.5.8 et 2.5.5) | 24 px au minimum, 44 px recommandé | `cible-pointeur` 32, `cible` 48 |
| Longueur de ligne (*measure*) | 45 à 75 caractères | `largeur-lecture` 65 ch |
| Densité (*density*) : confortable, compacte | L'espace entre les lignes | 44 px par ligne de tableau sur ordinateur, 56 sur téléphone |

## Créer, modifier, supprimer

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Modification en place (*inline editing*) | Changer une valeur là où elle s'affiche | Un champ à la fois, Entrée garde, Échap annule |
| Enregistrement automatique (*autosave*) | Le brouillon se garde seul | « Brouillon gardé à 17 h 02 » |
| Suppression douce, corbeille (*soft delete, trash*) | Marquer supprimé sans effacer | 30 jours dans « Archives » |
| Annulation plutôt que confirmation (*undo over confirmation*) | Défaire vaut mieux que demander | Message éphémère avec « Annuler » |
| Garde en ligne (*inline guard*) | Le bouton change de libellé et demande un second appui | « Confirmer la suppression » |
| Zone de danger, saisie de confirmation (*danger zone, type to confirm*) | L'irréversible isolé et verrouillé | Supprimer le compte : taper « SUPPRIMER » |
| Glissement contextuel (*contextual swipe*) | Les actions derrière un glissement | Révèle un bouton, ne supprime jamais seul |
| Sélection multiple, actions de masse (*bulk actions*) | Agir sur plusieurs lignes | « 3 sélectionnés », confirmation avec le nombre |

## Lecteur vidéo

| Terme | Ce que c'est | Règle chez EduQuali |
| --- | --- | --- |
| Défilement, aperçu (*scrubbing, scrub preview, trick play*) | Glisser sur la barre, les vignettes au survol | Aperçu sur ordinateur, heure sous le doigt sur téléphone |
| Double appui pour avancer (*double-tap to seek*) | 10 secondes à gauche et à droite | Oui |
| Chapitres, repères (*chapters, markers*) | Les sections sur la barre | Chapitres du professeur et points de contrôle |
| Débit adaptatif (*adaptive bitrate*, HLS) | La qualité suit le réseau | « Auto · 240p sur 3G » |
| Image dans l'image (*picture in picture*) | La vidéo flotte au-dessus du reste | Ordinateur et Android |
| Session média (*Media Session*) | Les commandes de l'écran verrouillé | Titre, professeur, ± 10 s |
| Transcription interactive (*interactive transcript*) | Une ligne, un saut | Volet d'appui sur ordinateur |
| Lecture en ligne (*inline playback, `playsinline`*) | La vidéo joue dans la page, pas en plein écran forcé | Oui, plein écran à la rotation |
| Commandes de transport (*transport controls*) | Lecture, pause, avance, retour | La même rangée partout |
