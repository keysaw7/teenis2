import {
  DT, NO_INPUT, TARGET_BUFFER, attackDir, createGame, otherSide, step,
} from "@teenis2/shared";
import type {
  GameEvent, GameState, InputMessage, PlayerInput, Side, SnapshotMessage,
} from "@teenis2/shared";
import type { Match } from "../match.ts";

/** Sans réponse du serveur, on arrête de deviner la suite après ce nombre de ticks. */
const MAX_AHEAD = 45;
/** Un même événement deviné puis confirmé tombe à quelques ticks près. */
const SAME_EVENT_TICKS = 15;
/** Vitesse à laquelle une correction du serveur est absorbée à l'écran. */
const SMOOTHING = 12;
/** Au-delà de cet écart, on se replace d'un coup. */
const MAX_OFFSET = 420;

type Point = { x: number; y: number; z: number };
const bodies = (state: GameState) => [state.ball, state.players[0], state.players[1]] as const;

/**
 * Match arbitré par le serveur. Le téléphone joue ses propres commandes sans attendre,
 * puis repart de chaque état reçu en rejouant celles que le serveur n'a pas encore traitées.
 */
export class OnlineMatch implements Match {
  previous: GameState = createGame();
  current: GameState = createGame();
  official: GameState = createGame();
  /** Faux pendant le décompte et les pauses. */
  isRunning = false;

  private before: GameState = createGame();
  private state: GameState = createGame();
  private readonly offsets: [Point, Point, Point] = [
    { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 },
  ];
  private pending: InputMessage[] = [];
  private theirInput: PlayerInput = NO_INPUT;
  private accumulator = 0;
  private pace = 1;
  private events: GameEvent[] = [];
  private seen: { key: string; tick: number }[] = [];
  private hasState = false;

  constructor(
    readonly mySide: Side,
    private readonly nextSeq: () => number,
    private readonly send: (inputs: InputMessage[]) => void,
  ) {}

  get alpha(): number {
    return this.accumulator / DT;
  }

  stop(): void {
    this.isRunning = false;
    this.pending = [];
    this.accumulator = 0;
  }

  receive(snapshot: SnapshotMessage): void {
    const shown = this.state;
    this.official = snapshot.state;
    this.theirInput = snapshot.inputs[otherSide(this.mySide)];
    this.pending = this.pending.filter((input) => input.seq > snapshot.acks[this.mySide]);
    // Trop de commandes en attente au serveur : on ralentit un peu. Pas assez : on accélère.
    const surplus = snapshot.buffered[this.mySide] - TARGET_BUFFER;
    this.pace += (1 - Math.max(-0.05, Math.min(0.05, surplus * 0.02)) - this.pace) * 0.2;

    for (const { tick, event } of snapshot.events) this.report(event, tick, true);

    this.state = structuredClone(snapshot.state);
    this.before = structuredClone(snapshot.state);
    this.pending.forEach((input, i) => {
      if (i === this.pending.length - 1) this.before = structuredClone(this.state);
      this.advance(input);
    });
    this.absorb(shown);
    this.hasState = true;
    this.refresh();
  }

  update(deltaSeconds: number, input: PlayerInput): GameEvent[] {
    if (this.isRunning) this.play(Math.min(deltaSeconds, 0.1), input);
    const keep = Math.exp(-SMOOTHING * deltaSeconds);
    for (const offset of this.offsets) {
      offset.x *= keep;
      offset.y *= keep;
      offset.z *= keep;
    }
    this.refresh();
    const events = this.events;
    this.events = [];
    return events;
  }

  private play(delta: number, input: PlayerInput): void {
    const sent: InputMessage[] = [];
    this.accumulator += delta * this.pace;
    while (this.accumulator >= DT) {
      if (this.pending.length >= MAX_AHEAD) {
        this.accumulator = 0;
        break;
      }
      this.accumulator -= DT;
      const message = { ...input, seq: this.nextSeq() };
      sent.push(message);
      this.pending.push(message);
      this.before = structuredClone(this.state);
      this.advance(message);
    }
    if (sent.length > 0) this.send(sent);
  }

  private advance(input: PlayerInput): void {
    const inputs: [PlayerInput, PlayerInput] =
      this.mySide === 0 ? [input, this.theirInput] : [this.theirInput, input];
    for (const event of step(this.state, inputs)) this.report(event, this.state.tick, false);
  }

  /** Annonce un événement une seule fois, deviné ou confirmé. */
  private report(event: GameEvent, tick: number, isOfficial: boolean): void {
    // Tout ce qui dépend de l'adversaire attend le serveur : lui seul en est sûr.
    const isMine =
      ((event.type === "kick" || event.type === "lift") && event.side === this.mySide) ||
      (event.type === "bounce" && event.x * attackDir(this.mySide) < 0);
    if (!isOfficial && !isMine) return;
    const key = "side" in event ? `${event.type}${event.side}` : event.type;
    if (this.seen.some((e) => e.key === key && Math.abs(e.tick - tick) <= SAME_EVENT_TICKS)) return;
    this.seen = [...this.seen.slice(-20), { key, tick }];
    // Au retour d'un autre onglet, on ne rejoue pas tous les sons manqués.
    this.events = [...this.events.slice(-6), event];
  }

  /** Garde l'image où elle était : l'écart avec le nouvel état se résorbe ensuite. */
  private absorb(shown: GameState): void {
    const isNewServe = this.state.phase === "serve" && shown.phase !== "serve";
    const from = bodies(shown);
    const to = bodies(this.state);
    this.offsets.forEach((offset, i) => {
      const a = from[i]!;
      const b = to[i]!;
      offset.x += a.x - b.x;
      offset.y += a.y - b.y;
      offset.z += a.z - b.z;
      const isFar = Math.hypot(offset.x, offset.y, offset.z) > MAX_OFFSET;
      if (!this.hasState || isNewServe || isFar) offset.x = offset.y = offset.z = 0;
    });
  }

  private refresh(): void {
    this.previous = this.shifted(this.before);
    this.current = this.shifted(this.state);
  }

  private shifted(state: GameState): GameState {
    const copy = structuredClone(state);
    bodies(copy).forEach((body, i) => {
      const offset = this.offsets[i]!;
      body.x += offset.x;
      body.y = Math.max(0, body.y + offset.y);
      body.z += offset.z;
    });
    return copy;
  }
}
