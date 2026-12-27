# Assets

Les persos, les terrains, les icônes de l’app et les sons de Teenis 2 sont définitifs.

Les originaux sont dans `art/`. Le jeu n'utilise pas ces fichiers directement : `tools/assets.py` en tire des
images plus légères, dans `apps/client/public/sprites/`. Après avoir changé un original, relancer cet outil
(mode d'emploi en tête du fichier) et ne pas retoucher ses sorties à la main.

| Original | Sorties dans le jeu |
|---|---|
| `art/persos/<tenue>-<couleur>-<dos\|face>.webp` | Planche sans vide et son plan `<tenue>-<dos\|face>.json` ; `-pose.webp`, grandes images des menus |
| `art/terrains/<map>-decor.webp` | `-fond.webp`, le panorama ; `-objet.webp`, l'objet posé autour du court |
| `art/sons/ambiance-….mp3` | Boucle corrigée |

Le court, ses lignes et le sol sont dessinés par `view/court.ts`, pour remplir tous les écrans. Leurs couleurs
sont dans `view/maps.ts`. Les autres images (filets, aperçus, boutons, effets) sont utilisées telles quelles.

Style : dessin animé net, contour épais bleu nuit `#0a0e1e`, orange `#ff7c0e` et bleu `#1a86ff`.
La caméra est derrière le joueur du bas et regarde le court d'en haut, inclinée.

## Persos : `art/persos/<tenue>-<orange|bleu>-<dos|face>.webp`

Tenues du jeu : `classic` et `retro`. `eclipse` et `volt` sont gardées dans `art/` mais masquées, car leur dessin
n'est pas au même niveau. Planches transparentes de 2560 × 1600.
Même perso et même dessin dans les deux couleurs, seule la couleur d'équipe change.

Classic et Retro reprennent les personnages de Teenis. Classic porte un bandeau et un maillot
à col en V. Retro porte une queue de cheval et un maillot à bandes. En position d’attente,
le joueur lointain regarde le bas de l’écran de face et le joueur proche regarde le haut du
court de dos. Les appuis et les frappes animent la silhouette autour de cet axe de jeu.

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

L'outil réduit les cases 8 et 12, dessinées trop grandes, et remplace quelques cases de course (`RUN`) pour que
les jambes et la coiffure s'enchaînent bien. Au contact, le jeu cale le pied ou la tête sur le ballon :
les points à respecter sont dans `CONTACTS` (`view/PlayerView.ts`). Il fait aussi tourner le corps pendant la retournée.

## Décors

Maps : `stade`, `plage`, `toits`, `jungle`, `banquise`, `espace`.

**`art/terrains/<map>-decor.webp`**, 1380 × 2592, opaque : tout le décor, sans le filet. Le jeu en garde le
panorama (y < 676) et un objet (`PROP` dans l'outil).

**`<map>-filet.webp`**, 760 × 240, transparent : filet et poteaux. Pied du filet à y = 210, centré sur x = 380,
92 px de haut, poteaux à x = 19 et 741. On doit bien voir le ballon et l'adversaire au travers.

**`<map>-apercu.webp`**, 490 × 350 : le court et le filet, pour l'écran de choix.

Les six panoramas originaux ont été créés avec OpenAI ImageGen. Les filets sont dessinés par-dessus le terrain dans le jeu.

## Icônes de l’app

Les PNG se trouvent dans `apps/client/public/`. L’icône représente une retournée du joueur
Classic et un ballon. La composition de la version maskable est recentrée et réduite pour
laisser une marge de recadrage.

| Fichier | Dimensions |
|---|---:|
| `favicon.png` | 96 × 96 |
| `apple-touch-icon.png` | 180 × 180 |
| `icon-192.png` | 192 × 192 |
| `icon-512.png` | 512 × 512 |
| `icon-maskable-512.png` | 512 × 512 |

## Sons et éléments d’interface

Les 37 sons définitifs, leurs formats et leur provenance sont décrits dans [AUDIO.md](AUDIO.md).
Le ballon, les effets (`fx*`), le joystick et les boutons sont les éléments d’origine.
