# Assets

Les persos et les décors actuels sont **provisoires** : dessins simples, aux bons formats. Pour les remplacer,
garder le même nom, la même taille et les mêmes repères : aucun code à changer.
Tout est dans `apps/client/public/sprites/`, en WebP.

Style : dessin animé net, contour épais bleu nuit `#0a0e1e`, orange `#ff7c0e` et bleu `#1a86ff`.
La caméra est derrière le joueur du bas et regarde le court d'en haut, inclinée.

## Persos : `skins/<tenue>-<orange|bleu>-<dos|face>.webp`

Tenues : `classic`, `eclipse`, `retro`, `volt`, soit 16 planches transparentes de 2560 × 1600.
Même perso et même dessin dans les deux couleurs, seule la couleur d'équipe change.

- 8 colonnes × 5 lignes, cases de 320 × 320. Milieu des pieds au point (160, 290) de la case.
  Perso debout : 250 px de haut. Rien ne doit toucher le bord d'une case.
- `dos` : le joueur du bas, vu de dos, il joue vers le haut de l'écran.
- `face` : l'adversaire et les menus, vu de face, il joue vers le bas de l'écran.
- Les frappes se font du côté droit de l'image. Le jeu retourne l'image pour l'autre côté :
  pas de texte ni de numéro sur les maillots.

| Cases | Pose | Images |
|---|---|---|
| 0 à 3 | Attente | Boucle, genoux fléchis |
| 4 à 7 | Victoire | Boucle, bras levés |
| 8 à 15 | Course | Boucle de 8 : une foulée de chaque jambe |
| 16 à 19 | Frappe du pied | Armé, contact, accompagnement, retour |
| 20 à 23 | Smash (en l'air) | Armé, contact, accompagnement, retour |
| 24 à 27 | Tête | Armé, contact, accompagnement, retour |
| 28 à 31 | Levée | Armé, contact, accompagnement, retour |
| 32 à 35 | Retournée | Bascule, contact tête en bas, accompagnement, retour |
| 36 | Saut, montée | |
| 37 | Saut, descente | |
| 38 et 39 | Déception | Mains sur la tête, puis tête basse |

`skins/apercus.webp` : 1280 × 640, 4 colonnes (tenues dans l'ordre ci-dessus), 2 lignes (orange, bleu),
la case 0 de chaque planche de face.

## Décors : `maps/<map>-…`

Maps : `stade`, `plage`, `toits`, `jungle`, `banquise`, `espace`.

**`<map>-decor.webp`**, 1380 × 2592, opaque : tout le décor, le court et ses lignes, sans le filet.
Les bords sont coupés selon le téléphone : garder l'important entre x = 150 et 1230, y = 376 et 2216.
Le bas (y > 1880) passe sous les boutons : sol simple, sans détail.

Lignes du court dans l'image, à respecter au pixel près :

| Ligne | y | x gauche | x droite |
|---|---|---|---|
| Fond adverse | 706 | 413 | 967 |
| Service adverse | 867 | 389 | 991 |
| Pied du filet | 1098 | 353 | 1027 |
| Service proche | 1389 | 309 | 1071 |
| Fond proche | 1706 | 261 | 1119 |

Les côtés sont des droites. La ligne centrale (x = 690) relie les deux lignes de service.

**`<map>-filet.webp`**, 760 × 240, transparent : filet et poteaux. Pied du filet à y = 210, centré sur x = 380,
92 px de haut, poteaux à x = 19 et 741. On doit bien voir le ballon et l'adversaire au travers.

**`<map>-apercu.webp`**, 490 × 350 : le court et le filet, pour l'écran de choix.

## Repris de la version paysage

Ballon, effets (`fx*`), joystick, boutons, icônes et sons (`docs/AUDIO.md`) sont définitifs.
