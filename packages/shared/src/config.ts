/**
 * Tous les réglages de gameplay, en unités du monde et en secondes.
 * Repère 3D centré au pied du filet : x = longueur du court, z = largeur, y = hauteur.
 * Il est le même pour les deux joueurs : c'est la caméra qui met chacun en bas de son écran.
 */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** Proportions d'un court de tennis : environ deux fois plus long que large. */
export const COURT = {
  halfLength: 700,
  halfWidth: 330,
  netHeight: 90,
  /** Espace pour courir derrière la ligne de fond et sur les côtés. */
  marginX: 120,
  marginZ: 25,
} as const;

export const PLAYER = {
  height: 190,
  /** Distance minimale au filet. */
  netGap: 45,
  runSpeed: 640,
  /** Presque instantanée : le joueur doit répondre au doigt, sans glisser. */
  groundAccel: 19200,
  /** Plus lent pendant un saut : on reste sous le ballon le temps de le frapper. */
  airSpeed: 260,
  airAccel: 4500,
  gravity: 2300,
  jumpSpeed: 800,
  /** Distance au filet au début du point. */
  spawnX: 560,
} as const;

export const BALL = {
  radius: 20,
  gravity: 1150,
  bounce: 0.72,
  /** Part de vitesse horizontale gardée au rebond. */
  grip: 0.6,
  /** Le ballon accélère à chaque frappe de l'échange, jusqu'à la limite. */
  rallyPace: 0.06,
  maxPace: 2.2,
} as const;

export const KICK = {
  /** Zone de frappe : un cylindre centré juste devant le joueur. */
  forward: 22,
  reach: 112,
  reachHeight: 215,
  /** Une frappe un peu en avance touche encore pendant ce temps. */
  activeTime: 0.22,
  cooldown: 0.36,
  /** Hauteur du sommet de la cloche au-dessus du ballon ou du filet. */
  loft: 150,
  smashSpeed: 1350,
  /** En l'air, un ballon au moins à cette hauteur part en smash. */
  smashHeight: 185,
  /** Frapper un ballon loin du corps dévie le tir d'autant : viser les lignes devient risqué. */
  stretch: 0.9,
} as const;

/** Où tombe le ballon dans le camp adverse, en part de la moitié de court. */
export const AIM = {
  short: 0.28,
  /** Frappe sans direction. */
  middle: 0.66,
  long: 0.92,
  side: 0.8,
  /** Une amortie monte moins haut : elle arrive plus tôt et reste près du filet. */
  shortLoft: 0.35,
} as const;

/** Coup de tête, au sol ou en sautant : renvoi plus rapide sur un ballon haut. */
export const HEAD = {
  /** Zone large, un peu en avant : un ballon qui vient de passer se rattrape encore. */
  forward: 28,
  reach: 128,
  /** Hauteurs du ballon au-dessus des pieds. Au-delà du front : le joueur s'étire vers le ballon. */
  minHeight: 140,
  maxHeight: 275,
  /** En l'air, plus bas que ça, c'est un smash du pied. */
  airHeight: 190,
  /** Cloche plus basse qu'au pied : le ballon arrive plus vite. */
  loft: 45,
  /** En sautant, la tête est piquée vers le sol. */
  airLoft: 0,
  /** Vitesse maximale : la tête reste moins puissante qu'un smash, et le smash qu'une retournée. */
  maxSpeed: 1150,
  stretch: 0.5,
} as const;

/** Levée : on se fait une passe à soi-même pour préparer une retournée. */
export const LIFT = {
  /** Levées d'affilée, comme des jongles, avant de devoir renvoyer. */
  max: 3,
  /** Au-dessus de cette hauteur, le bouton fait sauter. */
  maxHeight: 135,
  /** Sommet de la levée. */
  apex: 410,
  /** Hauteur à laquelle le ballon retombe sur le point visé. */
  catchHeight: 290,
  /** Décalage du point visé quand le stick est à fond. */
  drift: 170,
} as const;

/** Retournée : le coup le plus puissant. */
export const BICYCLE = {
  speed: 1750,
  stretch: 0.5,
} as const;

export const RULES = {
  pointsToWin: 7,
  lead: 2,
  /** À ce score, un seul point d'écart suffit. */
  hardCap: 10,
  serveDelay: 0.6,
  serveLimit: 8,
  pointPause: 1.7,
} as const;
