# À faire — par lots

Liste tenue depuis le 19/12/2026. Un lot se termine par les tests, le build, un commit, un push et le déploiement (`wrangler pages deploy` pour le site, branches `main` et `admin` ; `npm run deploy` pour l'API ; `npm run db:push -- --poser` pour les migrations). Les cases cochées sont livrées. **Ce qui reste est en tête de [documentation/ROADMAP.md](documentation/ROADMAP.md).**

## Série du 30/12 — performance et sécurité *(en cours)*

Tirée des deux revues de code du 29/12 et des mesures réelles (dépôt de deux vidéos, lecture sous EDGE, 3G et sans bride, vitesse des pages). Le constat critique (clés du dépôt via quiz et annonces) est corrigé et en ligne (`3983e35`).

**Lot A — Sécurité urgente**
- [x] 1. Plafond de requêtes : compter par `cf-connecting-ip` sans session vérifiée ; plafond par compte après l'authentification.
- [x] 2. Fichiers déposés : vérifier taille, type et premiers octets après le dépôt ; types forcés à la lecture.
- [x] 3. Effacer l'original R2 d'une vidéo une fois encodée par Stream.
- [x] 4. Un avis masqué le reste quand il est republié ; une décision de retrait ne s'efface pas.
- [x] 5. SMS : plafond par établissement et par jour, un SMS par numéro et par 24 h, envoi en arrière-plan.

**Lot B — Sécurité, le reste**
- [x] 6. Labo à soi : en-tête construit par nous (CSP toujours appliquée), `form-action 'none'`.
- [x] 7. Test des droits : exiger un vrai refus ; déclarer les cinq routes publiques oubliées.
- [x] 8. Base injoignable : abonnement d'école fermé, pas ouvert.
- [x] 9. Djomy : un paiement sans montant transmis n'ouvre rien tant que Djomy ne le confirme pas.
- [x] 10. Curseur du catalogue en date stricte (le préfixe des images de quiz reste vérifié par le Worker seul).

**Lot C — Serveur et base**
- [x] 11. Quatre index (points, établissements, élèves des classes, frais).
- [x] 12. Points de l'élève dans le panneau : colonne `owner_id`.
- [x] 13. Ouvrir une vidéo : étapes en parallèle, signature Stream en cache.
- [x] 14. Adresses signées stables une heure, images mises en cache.
- [x] 15. Un client de base par requête, lectures en parallèle avant l'IA *(les étapes de quiz en un appel restent à faire)*.

**Lot D — Site**
- [x] 16. Fiche de cours sans tout le catalogue ; catalogue et niveaux lus une fois pour tous les écrans *(les pages du catalogue, quand il dépassera une cinquantaine de cours)*.
- [x] 17. Images réduites avant l'envoi (photo 800 px, documents 2 200 px) ; photo de profil plafonnée à 1 Mo *(annonces et quiz gardent leur plafond : le mobile envoie encore sans réduire)*.
- [x] 18. Annuaire : la carte sans la présentation *(les pages, quand le classement passera au serveur)*.
- [x] 19. Pastille des quiz : un compteur gardé cinq minutes ; la cloche inutilisée retirée.
- [x] 20. Moyenne des notes calculée par la base (0133) ; l'avis du lecteur lu à part.
- [x] 21. Labo et animations de l'accueil chargés à l'approche.
- [x] 22. Couverture d'un cours gardée au bord du réseau dix minutes.

**Lot E — Chantiers plus lourds**
- [ ] 23. Accueils élève et professeur en une requête.
- [ ] 24. Feuille de style découpée par écran.
- [ ] 25. Session vérifiée localement *(à décider : un compte suspendu garde l'accès jusqu'à une heure)*.
- [x] 26. Envoi des vidéos : adresses des parties par lots de dix, confirmation pendant la partie suivante ; temps restant (32).

**Lot F — Tiré des mesures**
- [x] 27. Écrans connectés : Supabase réduit à la connexion et aux lectures, 279 → 177 Ko (74 → 46 Ko compressés).
- [x] 28. L'attente dessinée dans la page d'entrée, avant le JavaScript *(pas de blocs gris entre deux écrans : choix du propriétaire)*.
- [x] 29. Vidéo en basse qualité au départ : déjà le cas, le lecteur Stream démarre en 360p (mesuré) et n'a pas de réglage.
- [x] 30. Image de la vidéo au point de reprise, affichée pendant le chargement du lecteur.
- [ ] 31. Télécharger le MP4 sur le site *(à décider : sur le site, le fichier sort de l'app et se partage librement)*.
- [x] 32. Temps d'envoi restant annoncé au professeur, conseil 720p.
- [ ] 33. Compression avant l'envoi *(chantier long, à décider)*.

## Série des 28 et 29/12 *(livrée)*

| Lot | Commit | Contenu |
|---|---|---|
| C | `9f7be35` | L'espace du professeur : montant masqué, brouillons, cours en direct publiés et modifiables, lien de partage. |
| D | `717ad57` | La salle de cours : sa durée, l'alerte 20 minutes avant la fin, les bulles d'aide au premier passage. |
| 1 | `c1aa79c` | Le site parle aux élèves, aux formateurs et aux cabinets ; page Fonctionnalités ; onglet « Établissements et cabinets ». |
| 2 | `b4c316e`, `dedd43f` | Le Studio IA du professeur : 90 000 GNF / 30 jours, 15 créations (migration 0124). |
| 3 | `97fae85` | Labos à soi validés par l'équipe, labos dans les cours vidéo, clips courts (0125). |
| — | `70377d3` | Budget mensuel de l'IA : 100 $. |
| 4 | `de26750` | L'espace des établissements et cabinets ; Basic, Pro, Ultime (0126). |
| 5 | `a916878` | Attestations vérifiables, paiements des apprenants, annonces selon l'abonnement, Services (0127). |
| 6 | `7eec536` | La relecture des publications par l'équipe (0128). |
| 7 | `eabb0aa` | Les avis sur les cours ; la scène « carte mentale » de l'accueil (0129). |
| 8 | `52d6ef9` | L'accueil de l'élève : bande violette, tuiles teintées, filigrane. |
| 9 | `f834608` | Ce que l'élève paie sans limite, abonnements élèves retirés de la vente, photo publique (0130). |
| — | `bcd697e` | « Entreprises et services » retiré du site ; menu en ligne dès 840 px. |

## Décisions du 19/12

1. **L'abonnement de l'école comprend les séances en direct de ses propres professeurs.** Ses élèves ne paient pas leur place à ces séances (changement du serveur, lot 9).
2. Les chiffres 650 / 610 / 680 étaient une note : on n'en fait rien.
3. On ne remet pas la phrase sur les séances payées sous le premier bouton : le site reste court, on le parcourt vite.
4. **Le classement montre les vrais comptes élèves.** Points : création du compte 100, quiz terminé 80, participation à un cours en direct 100, achat d'un cours 200. Les prix restent à définir.

## Lot 2 — Connexion et disponibilités *(livré le 19/12)*

- [x] « Se souvenir de moi », coché par défaut : la session reste ouverte trois jours, puis on se reconnecte ; décoché, elle part avec l'onglet.
- [x] Le gestionnaire de mots de passe propose les identifiants enregistrés (champ `username`, `current-password`, enregistrement après connexion).
- [x] Disponibilités du professeur : une case par jour, puis deux heures (de… à…) ; plus de minimum de trois jours.
- [x] Tests, build, commit, push.

## Lot 3 — Espace professeur *(livré le 19/12)*

- [x] Tableau : retirer la carte « Mon espace » et la salutation « Bonjour… ».
- [x] En haut : le nombre de cours en ligne, avec un bouton pour en ajouter un.
- [x] Le nombre d'élèves ; au clic, la liste en fenêtre.
- [x] « Pour bien commencer » : ajouter « Créer un quiz » et « Voir les offres d'emploi ».
- [x] Un tableau de bord clair : les données qui le concernent, chacune avec son action.
- [x] Menu : fusionner « Direct » et « À domicile » en un onglet « Mes cours ».
- [x] Menu : « Catalogue » en deuxième place.
- [x] Assistant IA : un bouton flottant avec l'icône IA dans Messages, comme le bouton « + », qui ouvre une carte de discussion en bas ; retirer l'onglet « Assistant » du menu.
- [x] Formulaire de création de quiz : retirer ce qui ne sert pas (logo de repli, exemples dans les champs).

## Lot 4 — Espace élève *(livré le 19/12)*

- [x] Menu : fusionner « Mes séances » et « Direct » en un seul onglet.
- [x] Menu : fusionner « Quiz » et « Concours » en un seul onglet.
- [x] Menu : retirer « Professeurs », « Assistant » et « Concours ».
- [x] Menu : renommer « Cours » en « Biblio ».
- [x] Assistant IA dans Messages, en bouton flottant comme le « + ».
- [x] Accueil : les actions de la carte « Réviser et découvrir » passent dans un bouton « + » comme chez le professeur ; la carte disparaît.
- [x] « Pour bien commencer » : un bouton « Inviter un ami » qui ouvre WhatsApp avec le lien du site.
- [x] « Par quoi commencer » : commencer un quiz, rejoindre un cours, chaque bouton avec les points à gagner.
- [x] Le classement : les 20 premiers parmi les vrais comptes élèves, affichés à la manière des applications connues (nouvelle route serveur : classement général par points).
- [x] Les points : 100 à la création du compte, 80 par quiz terminé, 100 par participation à un cours en direct, 200 par cours acheté.
- [x] Un accueil ludique : des appels clairs, une récompense visible à chaque action.
- [x] Catalogue : un badge en haut à droite avec le nombre de cours ajoutés depuis la dernière visite.
- [x] Boutique : remplacer tous les objets par des forfaits internet (600 Mo, 1 Go, 2 Go) et des AirPods ; aucun téléphone.

## Lot 5 — Vidéos *(livré le 19/12)*

- [x] Une miniature pour chaque vidéo : extraite de la vidéo, ou une carte vidéo par défaut.
- [x] Des cartes vidéo inspirées de YouTube, partout où une vidéo s'affiche (catalogue, biblio, accueil, fiche professeur).

## Lot 6 — Site public : l'offre complète *(livré le 19/12)*

- [x] Accueil : mener par l'offre complète de l'école ; la présence devient un bénéfice parmi d'autres.
- [x] Accueil : nouveau haut de page — « Pour les écoles, centres et universités » ; « Tous vos cours et vos classes dans un espace pensé pour votre établissement. » ; le texte sur les comptes des élèves et des enseignants, le direct, les ressources, les exercices et l'assistant IA ; bouton « Créer l'espace de mon établissement » ; note : « 60 jours gratuits, sans carte bancaire. »
- [x] Accueil : dire clairement que l'école fournit des comptes à ses élèves et à ses enseignants.
- [x] Accueil : un visuel qui montre l'étendue du produit (tableau de l'école, espace de classe, fichiers et exercices partagés, assistant IA).
- [x] L'offre en clair : un paiement mensuel par élève donne accès à tout, séances en direct de ses professeurs comprises ; l'IA aide l'élève sur ses exercices ; le professeur a l'IA pour bâtir ses cours, crée des quiz, et a un espace pour échanger messages et fichiers avec ses élèves.
- [x] Une section « Cours » : le direct et la rediffusion ensemble.
- [x] Une section qui met en avant les quiz.
- [x] Une section sur les groupes de discussion professeurs-élèves : partager des exercices, envoyer des fichiers à corriger, préparer la suite.
- [x] Le positionnement : d'un outil de cours en ligne à une suite complète, avec l'IA pour bâtir les cours et résoudre les exercices.
- [x] Dire qu'un élève crée son compte gratuitement, regarde des cours sans être dans une école, et s'inscrit lui-même à un cours en direct depuis son catalogue.
- [x] Mettre en avant le classement : des points pour chaque action, un rang, des prix.
- [x] Dire aux écoles qu'elles peuvent promouvoir leur programme auprès de tous les élèves de l'application, du collège au lycée.
- [x] Page Élèves et parents : « Pour les élèves et leurs parents » ; « Apprenez à votre rythme, en ligne ou à domicile. » ; le texte proposé ; bouton « Trouver un cours », lien « Créer un compte ».
- [x] Page Enseignants : « Pour les enseignants » ; « Enseignez à votre façon. Développez votre activité. » ; le texte proposé ; bouton « Publier mon cours », lien « Découvrir l'espace enseignant ».

## Lot 7 — Croissance (tirée de la revue marketing)

- [x] Professeurs : un lien et un code de parrainage par professeur, pour partager son profil et ses cours (carte « Faites connaître vos cours » du tableau).
- [x] Partage en un geste vers WhatsApp et Facebook, plus « Copier le lien » (TikTok n'a pas de lien de partage) : profil d'un professeur, page d'un cours.
- [ ] Une section « Professeurs à la une », alimentée seulement avec leur accord. **Attend des professeurs vérifiés qui acceptent.**
- [x] Un guide dans l'application : « Publier votre premier cours », « Attirer vos premiers élèves » (page /guide).
- [x] Élèves : un code de parrainage qui rapporte 100 points quand l'ami s'inscrit. (Le cours terminé n'est pas branché.)
- [ ] Des collections de cours par moment (préparation d'examen, matières difficiles, rentrée), avec un lien à partager.
- [x] Mesurer d'où viennent les inscrits (WhatsApp, Facebook, TikTok) et lesquels deviennent actifs : onglet « Provenances » de l'exploitation.
- [x] Écoles : un essai pilote limité dans le temps — couvert par les 60 jours d'essai.
- [x] Écoles : un lien ou un code d'inscription propre à chaque école, qui se suit.
- [x] Écoles : un rapport simple — invités, comptes activés, activité des cours.
- [x] Écoles : une demande de témoignage (le texte reste celui de l'école, publié seulement avec son accord).
- [ ] Écoles : un parrainage d'école à école ou de centre de formation. **À décider : la récompense (un mois offert ?).**

## Lot 8 — Application mobile, version 1.4

- [~] Reporter les lots 3, 4 et 5 dans l'application : fait — miniatures des cours vidéo (lot 5), classement des élèves sur l'accueil (lot 4) ; reste — tableau de chiffres du professeur et « Mes cours » (lot 3), accueil en jeu et onglets fusionnés de l'élève (lot 4).
- [x] La carte « Parent » à l'inscription (déjà gérée par l'application).
- [x] Disponibilités du professeur : jours et heures libres, comme sur le site (plus de minimum de trois jours).
- [x] Retirer les faux chiffres de l'écran de présentation (« 200+ professeurs inscrits », « 3 établissements partenaires », et « 3 contrôles avant toute mise en relation », faux lui aussi).
- [x] La mention « Vérifié » : l'application affichait déjà « Identité vérifiée » et « Diplôme vérifié » séparément.
- [x] « Réserver sur le site » copie le lien de la page des directs ; « Réessayer » aussi quand le paiement n'a pas démarré ou que l'attente s'est terminée.
- [x] « Complet » donne le vrai nombre de places.
- [x] Construire et nommer l'APK 1.4 (19/12 : eduquali-1.4.apk sur le Bureau, 75 Mo, clé de publication).

## Lot 9 — Sécurité et restes de l'audit

- [x] L'abonnement de l'école couvre les places de ses élèves aux séances de ses professeurs (serveur et écrans de paiement) — fait avec le lot 6.
- [x] Migration 0092 : un compte ne peut plus créer un établissement directement ; `ajouter_eleves` ne rattache que des comptes élèves.
- [x] Paiement sur le site : un numéro d'aide pendant l'attente, l'état « échoué » et le suivi de l'inscription à un direct, « Choisir autrement » caché pendant un paiement en cours, les consignes Orange Money / MTN MoMo pour l'abonnement de l'école.
- [x] Des boutons dans les états vides (cours, direct, professeurs).
- [x] Le prix sur la carte d'un professeur (tarif des offres actives). Le filtre « à domicile » filtre bien côté serveur (15 → 7 en production, mesuré le 19/12).
- [x] Parcours : le CV et le diplôme de l'inscription sont déposés ; « Compléter mon profil » enregistre aussi types de cours, mobilité et heures (`PUT /teacher/preferences`) ; une entrée directe de l'inscription revient au choix du profil.
- [x] « Mettre en vente » un cours vidéo seulement après vérification de l'identité (serveur et écran).
- [x] Corriger son nom, supprimer son compte depuis le site (migration 0093 : compte suspendu, demande gardée, effacement sous 30 jours). Le téléphone : lot 8.
- [x] Une phrase rassurante dans le formulaire de paiement.
- [x] Mesurer les pages sur un réseau lent (19/12, 390 px, processeur ×4) : titre visible en 2 s environ en 3G rapide, 4 à 5 s en 3G lente ; 170 à 250 Ko par page, dont 78 Ko de JavaScript et 89 Ko de polices.
