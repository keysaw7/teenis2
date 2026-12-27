# Audio de Teenis 2

Les 37 MP3 se trouvent dans `apps/client/public/audio/`. L’ensemble pèse 2.2 Mo.
Les sons se chargent une fois le menu affiché. Les cinq pistes `ambiance-*` sont chargées selon le terrain.
Tous les fichiers sont à 48 kHz. Les pistes `menu` et `match` sont en stéréo à 128 kbit/s.
Les 35 autres pistes sont en mono à 96 kbit/s.

## Origine et droits

Les prises sonores ont été générées pour Teenis 2 avec OpenAI Sound à partir de descriptions
textuelles. Les montages utilisent ces prises originales. Les versions issues d’une même prise ont
un traitement distinct. Les impacts sont recadrés sur l’attaque et égalisés pour un petit haut-parleur.

Selon les conditions d’utilisation pour l’Europe, l’utilisateur possède les sorties dans sa relation
avec OpenAI, dans la mesure permise par le droit applicable. Pour l’exploitation du jeu, se référer
aux conditions applicables au compte qui a produit les prises.
[Conditions d’utilisation pour l’Europe, section « Contenu »](https://openai.com/fr-FR/policies/eu-terms-of-use/)

| Fichier | Prise et montage |
|---|---|
| `lift-1.mp3` | Légère touche du pied, attaque fine et résonance courte |
| `lift-2.mp3` | Seconde levée, prise retimée et résonance plus claire |
| `kick-1.mp3` | Première frappe de chaussure dans le ballon, attaque sur le cuir |
| `kick-2.mp3` | Deuxième prise de frappe, égalisation plus brillante |
| `kick-3.mp3` | Première prise retimée et renforcée par une résonance courte |
| `head-1.mp3` | Contact du front, filtrage doux et queue courte |
| `head-2.mp3` | Seconde prise de tête, résonance légèrement plus basse |
| `head-3.mp3` | Première prise de tête retimée, avec une résonance distincte |
| `smash-1.mp3` | Claquement aérien, attaque renforcée et corps bref |
| `smash-2.mp3` | Claquement aérien retimé, accent plus aigu et résonance différente |
| `bicycle-1.mp3` | Gros impact avec un souffle construit à partir d’une queue de frappe, avant le contact |
| `bicycle-2.mp3` | Version retimée avec un souffle et une résonance distincts |
| `bounce-1.mp3` | Rebond neutre, résonance de ballon creux |
| `bounce-2.mp3` | Seconde prise de rebond, attaque légèrement différente |
| `bounce-3.mp3` | Troisième prise de rebond, retimée et légèrement plus ronde |
| `net.mp3` | Ballon dans le cordage, retour bref et amorti |
| `jump.mp3` | Impulsion montante, resserrée autour du départ |
| `land.mp3` | Réception, impact de chaussure légèrement ralenti |
| `step-1.mp3` | Appui de course court et discret |
| `step-2.mp3` | Deuxième appui, attaque de talon un peu plus ferme |
| `step-3.mp3` | Troisième appui, plus léger |
| `step-4.mp3` | Quatrième appui, légèrement ralenti |
| `point.mp3` | Signal ascendant du point gagné |
| `lost.mp3` | Signal descendant du point perdu |
| `win.mp3` | Fanfare de victoire aux timbres synthétiques, retimée |
| `lose.mp3` | Courte cadence descendante de défaite |
| `cheer.mp3` | Acclamation collective avec applaudissements |
| `ooh.mp3` | Réaction collective de surprise pendant un échange |
| `click.mp3` | Clic bref pour les boutons |
| `menu.mp3` | Boucle instrumentale d’accueil de 16 s, avec reprise d’une mesure au montage |
| `match.mp3` | Boucle instrumentale de 32 s, percussions et motifs discrets |
| `stands.mp3` | Tribunes en fond continu, boucle de 14 s |
| `ambiance-plage.mp3` | Ressac et mouettes lointaines, boucle de 17,2 s |
| `ambiance-toits.mp3` | Vent et circulation au loin, boucle de 18 s |
| `ambiance-jungle.mp3` | Canopée et petits appels d’oiseaux, boucle de 17,6 s |
| `ambiance-banquise.mp3` | Vent polaire et glace au loin, boucle de 15 s |
| `ambiance-espace.mp3` | Nappe douce et télémétrie lointaine, boucle de 16 s |

`ambiance-banquise` et `ambiance-espace` sont reprises par `tools/assets.py` à partir de `art/sons/` : raccord sans saut
de volume pour la première, octaves ajoutées à la seconde pour qu'elle s'entende sur un téléphone.

Les huit boucles ont un raccord en fondu croisé. Le montage conserve les durées décodées
des pistes précédentes et rapproche le niveau moyen de chaque fichier de son niveau d’origine.
Les MP3 contiennent les informations de délai et de remplissage de l’encodeur, utiles pour
la lecture en boucle.

## Lecture

`apps/client/src/audio/GameAudio.ts` charge les pistes pendant que le menu est affiché, attend le geste initial et
le déverrouillage audio, puis suit les scènes. La préférence locale utilise la clé `teenis2.sound`.
La perte de focus, le masquage de la page ou sa fermeture arrêtent les sons. Au retour, seules les
boucles adaptées à la scène reprennent si le son est activé.

`MatchScene.onEvent` transmet les contacts et les changements de score. La hauteur varie de ±4 %,
les variantes successives sont distinctes et la force du rebond pilote son volume. La réaction du public
intervient toutes les six frappes d’un échange. La hauteur et la vitesse des joueurs pilotent les sauts,
les réceptions et la cadence des appuis. Les jingles suivent le camp du joueur local.
