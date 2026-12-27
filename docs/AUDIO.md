# Audio de Teenis

Les 25 MP3 se trouvent dans `apps/client/public/audio/`. L’ensemble pèse 1 129 292 octets.
Les bruitages, le public et les jingles sont en mono à 96 kbit/s. Les deux musiques instrumentales
sont en stéréo à 128 kbit/s. La fréquence d’échantillonnage est de 48 kHz.

## Origine et droits

Tous les enregistrements du tableau sont des créations originales réalisées pour Teenis avec
OpenAI Sound, à partir de descriptions textuelles. Le montage utilise exclusivement ces prises.
La même attribution de droits s’applique à chaque fichier. Dans la relation entre OpenAI et
l’utilisateur, les conditions attribuent à l’utilisateur les droits sur les sorties dans la mesure
permise par le droit applicable. Pour l’exploitation du jeu, y compris commerciale, se référer au
contrat du compte ayant produit les fichiers.
[Conditions d’utilisation pour l’Europe, section « Contenu »](https://openai.com/fr-FR/policies/eu-terms-of-use/)

| Fichiers | Prises et montage |
|---|---|
| `kick-1.mp3`, `kick-2.mp3`, `kick-3.mp3` | Trois frappes de chaussure sur cuir, attaque recadrée et médiums renforcés |
| `smash-1.mp3`, `smash-2.mp3` | Deux impacts aériens associés à une frappe ralentie, avec saturation douce |
| `bounce-1.mp3`, `bounce-2.mp3`, `bounce-3.mp3` | Trois rebonds courts sur herbe |
| `net.mp3` | Impact dans un cordage tendu avec retour amorti |
| `jump.mp3`, `land.mp3` | Impulsion montante et réception sur gazon |
| `step-1.mp3`, `step-2.mp3`, `step-3.mp3`, `step-4.mp3` | Quatre appuis isolés d’une course en crampons |
| `point.mp3`, `lost.mp3` | Deux signaux mélodiques pour le point gagné et le point perdu |
| `win.mp3`, `lose.mp3` | Fanfare de victoire et conclusion descendante de défaite |
| `click.mp3` | Clic de validation |
| `stands.mp3` | Fond de tribunes en boucle de 14 s |
| `ooh.mp3` | Réaction collective, prolongée avec une queue inversée et étirée |
| `cheer.mp3` | Acclamations superposées à un extrait des tribunes |
| `menu.mp3` | Boucle de 16 s, cuivres synthétiques, marimba, basse et percussions |
| `match.mp3` | Boucle de 32 s, basse syncopée et percussion légère |

Les trois boucles ont un fondu croisé de fin vers le passage qui précède le début de la boucle.
Les deux musiques ont un tempo de 120 BPM. Le raccord des fichiers réencodés a été contrôlé à l’écoute.

## Lecture

`apps/client/src/audio/GameAudio.ts` charge les pistes dans le menu, attend le geste initial et
le déverrouillage audio, puis suit les scènes. La préférence locale utilise la clé `teenis2.sound`.
La perte de focus, le masquage de la page ou sa fermeture arrêtent les sons. Au retour, seules les
boucles adaptées à la scène reprennent si le son est activé.

`MatchScene.onEvent` transmet les contacts et les changements de score. La hauteur varie de ±4 %,
les variantes successives sont distinctes et la force du rebond pilote son volume. La réaction du public
intervient toutes les six frappes d’un échange. La hauteur et la vitesse des joueurs pilotent les sauts,
les réceptions et la cadence des appuis. Les jingles suivent le camp du joueur local.
