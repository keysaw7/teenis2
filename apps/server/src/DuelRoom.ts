import { randomInt } from "node:crypto";
import { Room } from "@colyseus/core";
import type { Client } from "@colyseus/core";
import {
  CODE_LENGTH, DEFAULT_MAP, DEFAULT_SKIN, DUEL_ROOM, MSG, SNAPSHOT_EVERY, TICK_RATE, createGame, otherSide,
  parseInputs, parseMap, parseSkin, step,
} from "@teenis2/shared";
import type {
  GameState, RoomPhase, Side, SkinNames, SnapshotMessage, StatusMessage, TimedEvent, WelcomeMessage,
} from "@teenis2/shared";
import { InputQueue } from "./InputQueue.ts";

const COUNTDOWN = 3;
/** Secondes laissées pour revenir : longues avant le match, le temps d'envoyer l'invitation. */
const RETURN_BEFORE_MATCH = 15 * 60;
const RETURN_DURING_MATCH = 60;

/** Codes des matchs ouverts. */
const codes = new Set<string>();

function newCode(): string {
  const total = 10 ** CODE_LENGTH;
  if (codes.size >= total / 2) throw new Error("Trop de matchs en cours");
  let code: string;
  do code = String(randomInt(total)).padStart(CODE_LENGTH, "0");
  while (codes.has(code));
  codes.add(code);
  return code;
}

/** Un match 1v1. Le serveur calcule tout ; les clients n'envoient que leurs commandes. */
export class DuelRoom extends Room {
  static readonly roomName = DUEL_ROOM;

  override maxClients = 2;
  // Au-delà, le client est déconnecté. La marge couvre un réseau qui se débloque d'un coup.
  override maxMessagesPerSecond = TICK_RATE * 4;

  private phase: RoomPhase = "waiting";
  private game: GameState = createGame();
  private gameNumber = 0;
  private countdownTicks = 0;
  private rematch: [boolean, boolean] = [false, false];
  private readonly skins: SkinNames = [DEFAULT_SKIN, DEFAULT_SKIN];
  private map: string = DEFAULT_MAP;
  private readonly sides = new Map<string, Side>();
  private readonly online: [boolean, boolean] = [false, false];
  private readonly queues = [new InputQueue(), new InputQueue()] as const;
  private events: TimedEvent[] = [];

  override async onCreate(options: unknown): Promise<void> {
    this.map = parseMap(options);
    this.roomId = newCode();
    // Un message envoyé dès la connexion pourrait arriver avant que le joueur écoute.
    this.onMessage(MSG.ready, (client: Client, raw: unknown) => {
      const side = this.sides.get(client.sessionId);
      if (side === undefined) return;
      this.skins[side] = parseSkin(raw);
      this.enter(client, side);
    });
    this.onMessage(MSG.inputs, (client: Client, raw: unknown) => {
      const side = this.sides.get(client.sessionId);
      if (side !== undefined && this.phase === "playing") this.queues[side].push(parseInputs(raw));
    });
    this.onMessage(MSG.rematch, (client: Client) => {
      const side = this.sides.get(client.sessionId);
      if (side === undefined || this.phase !== "finished") return;
      this.rematch[side] = true;
      if (this.rematch[0] && this.rematch[1]) this.startGame(otherSide(this.game.firstServer));
      else this.sendStatus();
    });
    this.setFixedTimestep(() => this.tick(), TICK_RATE);
    // On ne rejoint qu'avec le code ou le lien : le salon n'apparaît pas dans le matchmaking public.
    await this.setPrivate(true);
  }

  override onJoin(client: Client): void {
    const side: Side = [...this.sides.values()].includes(0) ? 1 : 0;
    this.sides.set(client.sessionId, side);
  }

  override onDrop(client: Client): void {
    const side = this.sides.get(client.sessionId);
    if (side === undefined) return;
    this.online[side] = false;
    if (this.phase === "playing" || this.phase === "countdown") this.phase = "paused";
    this.sendStatus();
    const delay = this.phase === "waiting" ? RETURN_BEFORE_MATCH : RETURN_DURING_MATCH;
    // S'il ne revient pas à temps, Colyseus appelle onLeave.
    this.allowReconnection(client, delay).catch(() => {});
  }

  override async onLeave(client: Client): Promise<void> {
    const side = this.sides.get(client.sessionId);
    if (side === undefined) return;
    this.online[side] = false;
    this.phase = "left";
    this.sendStatus();
    await this.lock();
  }

  override onDispose(): void {
    codes.delete(this.roomId);
  }

  private enter(client: Client, side: Side): void {
    this.online[side] = true;
    client.send(MSG.welcome, { side } satisfies WelcomeMessage);
    const isFull = this.online[0] && this.online[1];
    if (isFull && this.phase === "waiting") {
      this.startGame(0);
    } else if (isFull && this.phase === "paused") {
      this.startCountdown();
    } else {
      this.sendStatus();
      if (this.gameNumber > 0) this.sendSnapshot();
    }
  }

  private startGame(firstServer: Side): void {
    this.game = createGame(firstServer);
    this.gameNumber++;
    this.rematch = [false, false];
    this.events = [];
    this.startCountdown();
  }

  private startCountdown(): void {
    this.phase = "countdown";
    this.countdownTicks = COUNTDOWN * TICK_RATE;
    for (const queue of this.queues) queue.clear();
    this.sendStatus();
    this.sendSnapshot();
  }

  private tick(): void {
    if (this.phase === "countdown") {
      this.countdownTicks--;
      if (this.countdownTicks === 0) {
        this.phase = "playing";
      }
      if (this.countdownTicks % TICK_RATE === 0) this.sendStatus();
      return;
    }
    if (this.phase !== "playing") return;

    const events = step(this.game, [this.queues[0].next(), this.queues[1].next()]);
    this.events.push(...events.map((event) => ({ tick: this.game.tick, event })));
    const isOver = this.game.phase === "finished";
    if (isOver || this.game.tick % SNAPSHOT_EVERY === 0) this.sendSnapshot();
    if (isOver) {
      this.phase = "finished";
      this.sendStatus();
    }
  }

  private sendStatus(): void {
    this.broadcast(MSG.status, {
      phase: this.phase,
      game: this.gameNumber,
      countdown: Math.ceil(this.countdownTicks / TICK_RATE),
      rematch: this.rematch,
      skins: this.skins,
      map: this.map,
    } satisfies StatusMessage);
  }

  private sendSnapshot(): void {
    const [a, b] = this.queues;
    this.broadcast(MSG.snapshot, {
      state: this.game,
      events: this.events,
      acks: [a.ack, b.ack],
      inputs: [a.last, b.last],
      buffered: [a.size, b.size],
    } satisfies SnapshotMessage);
    this.events = [];
  }
}
