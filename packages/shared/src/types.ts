/** 0 = orange, côté des x négatifs. 1 = bleu, côté des x positifs. */
export type Side = 0 | 1;

/** Point visé dans le camp adverse. */
export interface Aim {
  /** 0 = amortie juste derrière le filet, 1 = au fond du court. */
  depth: number;
  /** De -1 à 1, dans le sens de z. */
  side: number;
}

export interface PlayerInput {
  /** Direction du stick, de -1 à 1. Une frappe sans visée part dans cette direction. */
  moveX: number;
  moveZ: number;
  /** Saute, ou lève le ballon s'il est bas et à portée. */
  jump: boolean;
  /** Frappe : la situation décide du geste. */
  kick: boolean;
  /** Visée de la frappe, ou null pour suivre le stick. */
  aim: Aim | null;
}

/** bicycle : retournée, réservée à un ballon qu'on a levé soi-même. */
export type Shot = "kick" | "head" | "smash" | "bicycle";

export interface PlayerState {
  /** Position des pieds. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Temps restant pendant lequel la frappe peut toucher. */
  kickActive: number;
  kickCooldown: number;
  jumpHeld: boolean;
  kickHeld: boolean;
  /** Dernier geste commencé, pour l'animation. */
  gesture: Shot | "lift";
  /** Visée de la frappe en cours : le contact peut arriver juste après l'appui. */
  aim: Aim | null;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export type Phase = "serve" | "rally" | "point" | "finished";

/** Pourquoi le point est terminé. */
export type PointReason = "doubleBounce" | "out" | "net" | "lift";

/** Données simples uniquement : l'état doit pouvoir être copié et envoyé sur le réseau. */
export interface GameState {
  tick: number;
  phase: Phase;
  /** Temps écoulé dans la phase. */
  phaseTime: number;
  score: [number, number];
  server: Side;
  firstServer: Side;
  winner: Side | null;
  lastPoint: { side: Side; reason: PointReason } | null;
  players: [PlayerState, PlayerState];
  ball: BallState;
  /** Dernier joueur à avoir frappé. */
  hitter: Side;
  /** Le ballon a déjà rebondi une fois dans le camp du receveur. */
  hasBounced: boolean;
  /** Levées du receveur depuis la dernière frappe. Dès la première, le ballon ne doit plus tomber. */
  lifts: number;
  /** Frappes depuis le service, celui-ci compris. */
  rally: number;
  sinceKick: number;
}

export type GameEvent =
  | { type: "kick"; side: Side; shot: Shot; x: number; y: number; z: number }
  | { type: "lift"; side: Side; x: number; y: number; z: number }
  | { type: "bounce"; x: number; z: number; speed: number }
  | { type: "net" }
  | { type: "point"; side: Side; reason: PointReason }
  | { type: "finished"; winner: Side };
