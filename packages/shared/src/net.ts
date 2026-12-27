import { clampMove } from "./simulation.ts";
import type { Aim, GameEvent, GameState, PlayerInput, Side } from "./types.ts";

export const DUEL_ROOM = "duel";
/** Un match se rejoint avec un code à 4 chiffres, facile à dicter. */
export const CODE_LENGTH = 4;
export const DEFAULT_SERVER_PORT = 2567;
/** Un état envoyé tous les 3 ticks, soit 20 fois par seconde. */
export const SNAPSHOT_EVERY = 3;

/** Commandes en attente visées côté serveur : elles absorbent les à-coups du réseau. */
export const TARGET_BUFFER = 2;
/** Commandes acceptées dans un seul message. */
const MAX_BATCH = 12;

/** Noms des messages. Client vers serveur : ready, inputs et rematch. Serveur vers client : les autres. */
export const MSG = {
  /** Le joueur écoute : le serveur peut lui envoyer l'état du match. */
  ready: "ready",
  inputs: "inputs",
  rematch: "rematch",
  welcome: "welcome",
  status: "status",
  snapshot: "snapshot",
} as const;

/** La commande d'un tick. */
export interface InputMessage extends PlayerInput {
  /** Numéro croissant, renvoyé dans `acks` une fois la commande jouée. */
  seq: number;
}

/** Tenue du joueur orange et du joueur bleu. Le serveur transmet les noms sans connaître le catalogue. */
export type SkinNames = [string, string];
export const DEFAULT_SKIN = "classic";

/** Envoyé avec `ready` : la tenue du joueur. Sa couleur dépend du camp, pas de la tenue. */
export interface ReadyMessage {
  skin: string;
}

/** Décor choisi par l'hôte. Il ne change rien au jeu, le serveur ne fait que le transmettre. */
export const DEFAULT_MAP = "stade";

/** Options envoyées à la création d'un match. */
export interface CreateOptions {
  map: string;
}

export interface WelcomeMessage {
  side: Side;
}

/** waiting : il manque un joueur. paused : un joueur a perdu la connexion. left : il est parti. */
export type RoomPhase = "waiting" | "countdown" | "playing" | "paused" | "finished" | "left";

export interface StatusMessage {
  phase: RoomPhase;
  /** Change à chaque revanche. */
  game: number;
  /** Secondes avant le début ou la reprise. */
  countdown: number;
  rematch: [boolean, boolean];
  skins: SkinNames;
  map: string;
}

export interface TimedEvent {
  tick: number;
  event: GameEvent;
}

export interface SnapshotMessage {
  state: GameState;
  events: TimedEvent[];
  /** Dernière commande jouée de chaque joueur. */
  acks: [number, number];
  inputs: [PlayerInput, PlayerInput];
  /** Commandes reçues mais pas encore jouées. */
  buffered: [number, number];
}

/** Ne fait jamais confiance au client : renvoie null si le message est invalide. */
export function parseInput(raw: unknown): InputMessage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { seq, moveX, moveZ, jump, kick, aim: rawAim } = raw as Record<string, unknown>;
  if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0) return null;
  if (typeof moveX !== "number" || !Number.isFinite(moveX)) return null;
  if (typeof moveZ !== "number" || !Number.isFinite(moveZ)) return null;
  if (typeof jump !== "boolean" || typeof kick !== "boolean") return null;
  const aim = rawAim === null ? null : parseAim(rawAim);
  if (aim === undefined) return null;
  const move = clampMove(moveX, moveZ);
  return { seq, moveX: move.x, moveZ: move.z, jump, kick, aim };
}

function parseAim(raw: unknown): Aim | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { depth, side } = raw as Record<string, unknown>;
  if (typeof depth !== "number" || !Number.isFinite(depth)) return undefined;
  if (typeof side !== "number" || !Number.isFinite(side)) return undefined;
  return { depth: Math.min(1, Math.max(0, depth)), side: Math.min(1, Math.max(-1, side)) };
}

/** La tenue demandée, ou la tenue classique si le message n'en contient pas. */
export function parseSkin(raw: unknown): string {
  const skin: unknown = (raw as Partial<ReadyMessage> | null | undefined)?.skin;
  return isName(skin) ? skin : DEFAULT_SKIN;
}

/** Le décor demandé, ou le stade si l'option est absente ou invalide. */
export function parseMap(raw: unknown): string {
  const map: unknown = (raw as Partial<CreateOptions> | null | undefined)?.map;
  return isName(map) ? map : DEFAULT_MAP;
}

const isName = (raw: unknown): raw is string => typeof raw === "string" && /^[a-z]{1,20}$/.test(raw);

/** Les commandes valides d'un message, dans l'ordre reçu. */
export function parseInputs(raw: unknown): InputMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_BATCH).map(parseInput).filter((input) => input !== null);
}
