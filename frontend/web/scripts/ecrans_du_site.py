"""Les écrans du site public : recadrés, réduits, en WebP.

    cd frontend/mobile && flutter test tool/captures/site_test.dart
    python frontend/web/scripts/ecrans_du_site.py [dossier des écrans web]

Dix écrans viennent de l'application mobile, dessinés par son propre moteur
(`frontend/mobile/tool/captures/site_test.dart`). Deux n'y ont pas leur pareil
et viennent de l'application web, à la taille d'un téléphone : le tableau de
bord de présence d'une école, et les candidatures avec « Écarter / Retenir ».

Une image se refait après tout changement de son écran : une capture périmée
montre un produit qui n'existe plus.
"""

import os
import sys

from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(ICI, "..", "..", "mobile", "build", "captures-site")
SORTIE = os.path.join(ICI, "..", "public", "ecrans")

# 390 points de large, rendus à trois fois. Le bas du téléphone est coupé par
# le panneau : on garde le haut, là où l'écran dit ce qu'il fait.
POINTS = 390
HAUTEUR = 604
LARGEUR_FINALE = 600  # deux fois les 290 px affichés

MOBILES = {
    "classe": "classe",
    "direct": "direct-prof",
    "seances": "direct-eleve",
    "preuve": "preuve",
    "annonce": "annonces",
    "cours": "cours",
    "depot": "cours-prof",
    "offres": "offres",
    "fiche": "fiche",
    "assistant": "assistant",
}
WEB = {"tableau": "tableau", "candidature": "candidatures"}


def poser(source: str, nom: str) -> None:
    image = Image.open(source).convert("RGB")
    echelle = image.size[0] / POINTS
    image = image.crop((0, 0, image.size[0], round(HAUTEUR * echelle)))
    haut = round(LARGEUR_FINALE * image.size[1] / image.size[0])
    image = image.resize((LARGEUR_FINALE, haut), Image.LANCZOS)
    cible = os.path.join(SORTIE, f"{nom}.webp")
    image.save(cible, "WEBP", quality=84, method=6)
    print(nom, image.size, f"{os.path.getsize(cible) / 1024:.0f} Ko")


os.makedirs(SORTIE, exist_ok=True)
for nom, fichier in MOBILES.items():
    poser(os.path.join(MOBILE, f"{fichier}.png"), nom)
if len(sys.argv) > 1:
    for nom, fichier in WEB.items():
        poser(os.path.join(sys.argv[1], f"{fichier}.png"), nom)
