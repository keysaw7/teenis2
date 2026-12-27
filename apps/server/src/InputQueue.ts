import { NO_INPUT, TARGET_BUFFER } from "@teenis2/shared";
import type { InputMessage, PlayerInput } from "@teenis2/shared";

const MAX_BUFFER = 8;
/** Sans nouvelle commande pendant ce nombre de ticks, le joueur s'arrête. */
const MAX_REPEAT = 15;

/** Commandes d'un joueur, jouées une par tick. */
export class InputQueue {
  /** Dernière commande jouée. */
  ack = 0;
  last: PlayerInput = { ...NO_INPUT };
  private received = 0;
  private repeats = 0;
  private waiting: InputMessage[] = [];

  get size(): number {
    return this.waiting.length;
  }

  push(inputs: InputMessage[]): void {
    for (const input of inputs) {
      if (input.seq <= this.received) continue;
      this.received = input.seq;
      this.waiting.push(input);
    }
    if (this.waiting.length > MAX_BUFFER) this.catchUp();
  }

  next(): PlayerInput {
    const input = this.waiting.shift();
    if (input) {
      const { seq, ...command } = input;
      this.ack = seq;
      this.last = command;
      this.repeats = 0;
    } else if (++this.repeats > MAX_REPEAT) {
      this.last = { ...NO_INPUT };
    }
    return this.last;
  }

  clear(): void {
    this.ack = this.received;
    this.last = { ...NO_INPUT };
    this.repeats = 0;
    this.waiting = [];
  }

  /** Après un blocage du réseau : saute le retard, sans perdre un appui. */
  private catchUp(): void {
    const skipped = this.waiting.splice(0, this.waiting.length - TARGET_BUFFER);
    const [first] = this.waiting;
    if (!first) return;
    first.jump ||= skipped.some((input) => input.jump);
    const kick = skipped.reverse().find((input) => input.kick);
    if (kick && !first.kick) {
      first.kick = true;
      first.aim = kick.aim;
    }
  }
}
