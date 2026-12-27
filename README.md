# Teenis 2

Tennis-ballon 1v1 pour téléphone, en portrait : on est toujours en bas de l'écran, face au filet.
Jouer : https://teenis2.vercel.app (chaque push sur `main` met le site à jour).

Vision, commandes et règles : [docs/VISION.md](docs/VISION.md). Images et sons :
[docs/ASSETS.md](docs/ASSETS.md), [docs/AUDIO.md](docs/AUDIO.md).

## Lancer

Il faut Node 22.12 ou plus.

```bash
npm install
npm run dev
```

Le jeu s'ouvre sur http://localhost:5173. Pour l'essayer sur un téléphone connecté au même Wi-Fi,
ouvre l'adresse « Network » affichée dans le terminal.

| Commande | Rôle |
|---|---|
| `npm run dev` | Jeu (contre un ami, lancer aussi `dev:server`) |
| `npm run dev:server` | Serveur de match (port 2567) |
| `npm test` | Tests de la simulation et du serveur |
| `npm run deploy:server` | Met en ligne le serveur de match (dernier commit) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run build` | Version de production dans `apps/client/dist` |

Dans « Réglages », le joueur déplace et redimensionne le joystick et les boutons ; son choix reste sur son téléphone
(places d'origine et limites dans `apps/client/src/input/layout.ts`).

Clavier : flèches ou ZQSD pour bouger et viser, espace pour sauter ou lever un ballon bas, X pour frapper.
À la souris, glisser sur le bouton de frappe place la mire.

## Structure

- `packages/shared` : règles et physique du match, bot, format des messages. Aucun affichage.
- `apps/client` : jeu Phaser (scènes, commandes tactiles, dessin).
- `apps/server` : serveur Colyseus qui fait tourner les matchs en ligne.

- `infra` : mise en ligne du serveur de match (Docker et nginx sur le VPS).

- `art`, `tools` : images et sons originaux, et l'outil qui prépare ceux du jeu.

## Chargement

Le menu n'attend que ses propres images (`view/packs.ts`). Le reste arrive ensuite en arrière-plan, et passe après
ce qu'un écran demande (`view/loader.ts`). Un fichier de `public/` doit être demandé par ce chargeur : son adresse
change avec son contenu.

`sw.js` garde ensuite le jeu entier sur le téléphone : il s'ouvre presque instantanément, et sans réseau contre le
bot. Avec du réseau, c'est toujours la dernière version en ligne qui s'ouvre. Il n'est actif que dans la version de production.

## Match en ligne

« Inviter » crée un match privé avec un code à 4 chiffres, à taper dans « Rejoindre ». Le lien
`?match=code` marche aussi, mais il s'ouvre dans le navigateur et pas dans l'app installée. Le serveur calcule tout.
Le téléphone joue ses propres commandes sans attendre, puis se recale sur chaque état reçu
(`apps/client/src/online/OnlineMatch.ts`). Après une coupure ou un rechargement de la page, le joueur
a 60 secondes pour reprendre sa place.

Le site se met à jour à chaque push, pas le serveur : si `packages/shared` ou `apps/server` change,
lancer aussi `npm run deploy:server`. Cela interrompt les matchs en cours.

Les réglages de gameplay sont tous dans `packages/shared/src/config.ts`, les couleurs dans
`apps/client/src/theme.ts`.
