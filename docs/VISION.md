# Vision

Un tennis-ballon 1v1 nerveux, tenu droit dans les mains, compris en deux secondes et jouable avec un ami.

- Court de tennis vu de derrière son joueur, comme à la télé. On est toujours en bas de son écran, de dos,
  qu'on soit hôte ou invité. Seule la couleur change : orange pour l'hôte, bleu pour l'invité.
- On se déplace dans les deux sens, on saute et on frappe du pied ou de la tête.
- Persos adultes et élancés, style dessin animé des images de `docs/references/` (images d'un ancien
  concept en paysage : seul leur style compte).
- Lisibilité avant tout : ombre du ballon et cible au sol pour savoir où aller. Le ballon n'est jamais
  caché par son propre joueur.
- Téléphone couché, le jeu reste à la verticale et remplit l'écran.

## Commandes

- **Pouce gauche** : joystick, il apparaît sous le doigt. Haut de l'écran = vers le filet.
- **Pouce droit, bouton orange** : ballon à portée, la frappe part dès l'appui ; sinon, quand on relâche.
  - Simple appui : le tir part dans la direction du joystick.
  - Glisser : une mire apparaît dans le camp adverse. Haut = long, bas = amortie, côtés = vers les lignes.
    On relâche pour tirer. On peut viser en avance, puis attendre le bon moment. L'adversaire ne voit pas la mire.
- **Pouce droit, bouton bleu** : saute, ou lève le ballon s'il est bas et à portée.

## Règles

- Un seul rebond autorisé, une seule frappe par camp, précédée au plus de trois levées. La volée est permise.
- Point perdu : deux rebonds, ballon dehors ou dans le filet, levée qui touche le sol.
- Premier à 7 avec 2 points d'écart ; à 10, un seul point suffit.
- Le service change tous les deux points.
- Le jeu accélère à chaque frappe de l'échange.

## Frappe

- Un ballon frappé loin du corps en largeur dévie : viser la ligne en bout de course peut sortir.
- Une amortie monte moins haut et arrive plus tôt qu'un tir long.
- La frappe choisit le geste : pied, tête si le ballon est à hauteur de tête, smash en l'air. La tête
  renvoie plus vite et plus tendu. En sautant, elle prend les ballons trop hauts pour un smash.
- Une seule zone par geste : au sol, pied sous 140 unités puis tête ; en l'air, pied, smash puis tête ; après une levée,
  sauter mène à la retournée. Du plus lent au plus puissant : pied, tête, smash, retournée (vérifié par les tests).
- On ralentit pendant un saut, pour rester sous le ballon.
- Sauter puis frapper un ballon qu'on a levé fait une retournée, le coup le plus puissant.
- Jusqu'à trois levées d'affilée, comme des jongles : on relève quand le ballon retombe aux jambes.

## Bot

- Trois niveaux : facile, moyen et difficile, choisis avec le terrain. Réglages dans `packages/shared/src/bot.ts`.
- Il suit les mêmes règles que le joueur : le niveau change sa vitesse, ses réflexes, sa précision et ses coups.

## Tenues et maps

- On choisit une tenue, une seule fois. Elle devient orange ou bleue selon le camp, et l'ami la voit.
- L'hôte choisit le décor avant d'inviter, son ami joue dessus. Contre le bot, on choisit aussi.
- Une map ne change que l'habillage et le fond sonore : terrain, physique et règles sont identiques.
