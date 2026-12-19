# À faire — par lots

Liste tenue depuis le 19/12/2026. Un lot se termine par les tests, le build, un commit, un push et le déploiement (le `dist` du site est à téléverser à la main sur Pages). Les cases cochées sont livrées.

## À trancher avant les lots concernés

1. **Les séances en direct : comprises ou payées à part ?** La revue dit qu'un paiement mensuel par élève donne accès à tout, y compris les cours en direct des professeurs de l'école. Aujourd'hui, le serveur fait payer chaque place à la réservation. Faut-il inclure dans l'abonnement de l'école les séances de ses propres professeurs (changement du serveur) ? *(lots 6 et 9)*
2. **650 professeurs, 610 écoles, 680 élèves.** Sont-ce des chiffres réels à afficher sur le site ? La base de production compte aujourd'hui 12 professeurs de démonstration. Où les montrer ? *(lot 6)*
3. **La phrase « Les séances en direct sont réservées et payées séparément »** sous le premier bouton de l'accueil : vous l'avez retirée le 19/12, et la nouvelle revue la remet. On la remet ? *(lot 6)*
4. **Le classement et ses prix** : quels prix, et combien de points par action (cours suivi, quiz réussi, ami invité) ? Les points existent déjà sur le serveur ; un classement général n'existe pas encore. *(lot 4)*

## Lot 2 — Connexion et disponibilités *(livré le 19/12)*

- [x] « Se souvenir de moi », coché par défaut : la session reste ouverte trois jours, puis on se reconnecte ; décoché, elle part avec l'onglet.
- [x] Le gestionnaire de mots de passe propose les identifiants enregistrés (champ `username`, `current-password`, enregistrement après connexion).
- [x] Disponibilités du professeur : une case par jour, puis deux heures (de… à…) ; plus de minimum de trois jours.
- [x] Tests, build, commit, push.

## Lot 3 — Espace professeur

- [ ] Tableau : retirer la carte « Mon espace » et la salutation « Bonjour… ».
- [ ] En haut : le nombre de cours en ligne, avec un bouton pour en ajouter un.
- [ ] Le nombre d'élèves ; au clic, la liste en fenêtre.
- [ ] « Pour bien commencer » : ajouter « Créer un quiz » et « Voir les offres d'emploi ».
- [ ] Un tableau de bord clair : les données qui le concernent, chacune avec son action.
- [ ] Menu : fusionner « Direct » et « À domicile » en un onglet « Mes cours ».
- [ ] Menu : « Catalogue » en deuxième place.
- [ ] Assistant IA : un bouton flottant avec l'icône IA dans Messages, comme le bouton « + », qui ouvre une carte de discussion en bas ; retirer l'onglet « Assistant » du menu.
- [ ] Formulaire de création de quiz : retirer ce qui ne sert pas (logo de repli, exemples dans les champs).

## Lot 4 — Espace élève

- [ ] Menu : fusionner « Mes séances » et « Direct » en un seul onglet.
- [ ] Menu : fusionner « Quiz » et « Concours » en un seul onglet.
- [ ] Menu : retirer « Professeurs », « Assistant » et « Concours ».
- [ ] Menu : renommer « Cours » en « Biblio ».
- [ ] Assistant IA dans Messages, en bouton flottant comme le « + ».
- [ ] Accueil : les actions de la carte « Réviser et découvrir » passent dans un bouton « + » comme chez le professeur ; la carte disparaît.
- [ ] « Pour bien commencer » : un bouton « Inviter un ami » qui ouvre WhatsApp avec le lien du site.
- [ ] « Par quoi commencer » : commencer un quiz, rejoindre un cours, chaque bouton avec les points à gagner.
- [ ] Le classement : les 20 premiers, affichés à la manière des applications connues (nouvelle route serveur : classement général par points).
- [ ] Un accueil ludique : des appels clairs, une récompense visible à chaque action.
- [ ] Catalogue : un badge en haut à droite avec le nombre de cours ajoutés depuis la dernière visite.
- [ ] Boutique : remplacer tous les objets par des forfaits internet (600 Mo, 1 Go, 2 Go) et des AirPods ; aucun téléphone.

## Lot 5 — Vidéos

- [ ] Une miniature pour chaque vidéo : extraite de la vidéo, ou une carte vidéo par défaut.
- [ ] Des cartes vidéo inspirées de YouTube, partout où une vidéo s'affiche (catalogue, biblio, accueil, fiche professeur).

## Lot 6 — Site public : l'offre complète

- [ ] Accueil : mener par l'offre complète de l'école ; la présence devient un bénéfice parmi d'autres.
- [ ] Accueil : nouveau haut de page — « Pour les écoles, centres et universités » ; « Tous vos cours et vos classes dans un espace pensé pour votre établissement. » ; le texte sur les comptes des élèves et des enseignants, le direct, les ressources, les exercices et l'assistant IA ; bouton « Créer l'espace de mon établissement » ; note sur l'essai (voir question 3).
- [ ] Accueil : dire clairement que l'école fournit des comptes à ses élèves et à ses enseignants.
- [ ] Accueil : un visuel qui montre l'étendue du produit (tableau de l'école, espace de classe, fichiers et exercices partagés, assistant IA).
- [ ] L'offre en clair : un paiement mensuel par élève donne accès à tout (voir question 1) ; l'IA aide l'élève sur ses exercices ; le professeur a l'IA pour bâtir ses cours, crée des quiz, et a un espace pour échanger messages et fichiers avec ses élèves.
- [ ] Une section « Cours » : le direct et la rediffusion ensemble.
- [ ] Une section qui met en avant les quiz.
- [ ] Une section sur les groupes de discussion professeurs-élèves : partager des exercices, envoyer des fichiers à corriger, préparer la suite.
- [ ] Le positionnement : d'un outil de cours en ligne à une suite complète, avec l'IA pour bâtir les cours et résoudre les exercices.
- [ ] Dire qu'un élève crée son compte gratuitement, regarde des cours sans être dans une école, et s'inscrit lui-même à un cours en direct depuis son catalogue.
- [ ] Mettre en avant le classement : des points pour chaque action, un rang, des prix.
- [ ] Dire aux écoles qu'elles peuvent promouvoir leur programme auprès de tous les élèves de l'application, du collège au lycée.
- [ ] Page Élèves et parents : « Pour les élèves et leurs parents » ; « Apprenez à votre rythme, en ligne ou à domicile. » ; le texte proposé ; bouton « Trouver un cours », lien « Créer un compte ».
- [ ] Page Enseignants : « Pour les enseignants » ; « Enseignez à votre façon. Développez votre activité. » ; le texte proposé ; bouton « Publier mon cours », lien « Découvrir l'espace enseignant ».
- [ ] Les chiffres 650 / 610 / 680 (voir question 2).

## Lot 7 — Croissance (tirée de la revue marketing)

- [ ] Professeurs : un lien et un code de parrainage par professeur, pour partager son profil et ses cours.
- [ ] Partage en un geste vers WhatsApp, Facebook et TikTok : profil d'un professeur, page d'un cours.
- [ ] Une section « Professeurs à la une », alimentée seulement avec leur accord.
- [ ] Un guide dans l'application : « Publier votre premier cours », « Attirer vos premiers élèves ».
- [ ] Élèves : un code de parrainage qui rapporte des points quand l'ami s'inscrit, ou quand un cours est terminé.
- [ ] Des collections de cours par moment (préparation d'examen, matières difficiles, rentrée), avec un lien à partager.
- [ ] Mesurer d'où viennent les inscrits (WhatsApp, Facebook, TikTok) et lesquels deviennent actifs, pas seulement les clics.
- [ ] Écoles : un essai pilote limité dans le temps, pour une classe ou une matière.
- [ ] Écoles : un lien ou un code d'inscription propre à chaque école, qui se suit.
- [ ] Écoles : un rapport simple — invités, comptes activés, activité des cours.
- [ ] Écoles : une demande de témoignage une fois un résultat obtenu (le texte reste celui de l'école, rien d'inventé).
- [ ] Écoles : un parrainage d'école à école ou de centre de formation.

## Lot 8 — Application mobile, version 1.4

- [ ] Reporter les lots 3, 4 et 5 dans l'application.
- [ ] La carte « Parent » à l'inscription (déjà dans le fichier partagé).
- [ ] Disponibilités du professeur : jours et heures libres, comme sur le site.
- [ ] Retirer les faux chiffres de l'écran de présentation (« 200+ professeurs inscrits », « 3 établissements partenaires »).
- [ ] La mention « Vérifié » : « Identité et diplôme vérifiés » seulement si les deux contrôles ont eu lieu.
- [ ] « Réservation sur le site » doit être un lien ; un bouton « Réessayer » après un paiement échoué.
- [ ] « Complet » ne dit pas toujours 15 places.
- [ ] Construire et nommer l'APK 1.4.

## Lot 9 — Sécurité et restes de l'audit

- [ ] Migration 0089 : un compte ne peut plus créer un établissement directement ; `ajouter_eleves` ne rattache que des comptes élèves.
- [ ] Paiement sur le site : un numéro d'aide pendant l'attente, l'état « échoué » et le suivi de l'inscription à un direct, « Choisir autrement » caché pendant un paiement en cours, les consignes Orange Money / MTN MoMo pour l'abonnement de l'école.
- [ ] Des boutons dans les états vides (cours, direct, professeurs).
- [ ] Le prix sur la carte d'un professeur ; le filtre « à domicile » qui ne filtre pas.
- [ ] Parcours : le dépôt des documents du professeur, l'enregistrement de « Compléter mon profil », le retour au choix du profil.
- [ ] Le bouton « Publier » du professeur seulement après vérification.
- [ ] Supprimer ou corriger son compte depuis l'application.
- [ ] Une phrase rassurante dans le formulaire de paiement.
- [ ] Mesurer les pages sur un réseau lent.
