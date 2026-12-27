# Teenis 2

Tennis-ballon 1v1 mobile, en portrait. Voir README.md (commandes, structure) et docs/VISION.md
(vision, règles, commandes). La version paysage est un autre dépôt, `teenis` : les deux évoluent séparément.

## Règles

- `packages/shared` reste déterministe et sans dépendance : pas de Phaser, DOM, `Math.random` ni horloge.
  Le client et le serveur exécutent la même fonction `step()`.
- `GameState` ne contient que des données simples (copiable et envoyable en JSON).
- Le serveur fait autorité : le client n'envoie que ses commandes, validées par `parseInput`.
- L'affichage lit l'état du match et ne le modifie jamais. Il passe par l'interface `Match`.
- Repère 3D de la simulation : x longueur, y hauteur, z largeur, origine au pied du filet. Il est le même
  pour les deux joueurs. Seul `view/camera.ts` convertit vers l'écran, et place chaque joueur en bas du sien :
  ne jamais écrire « gauche », « droite », « haut » ou « bas » dans la simulation.
- Une tenue a un seul nom. Sa couleur vient du camp, jamais d'un choix du joueur.
- Valeurs de gameplay dans `config.ts`, couleurs dans `theme.ts`.
- Textes du jeu en français.
- Avant de terminer : `npm run typecheck && npm test`.
