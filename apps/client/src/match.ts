import { DT, botInput, createGame, step } from "@teenis2/shared";
import type { BotLevel, GameEvent, GameState, PlayerInput, Side } from "@teenis2/shared";

/**
 * Source d'un match, vue par l'affichage. LocalMatch joue contre le bot,
 * OnlineMatch contre un ami.
 */
export interface Match {
  readonly mySide: Side;
  /** États à interpoler pour un rendu fluide, quel que soit le taux de l'écran. */
  readonly previous: GameState;
  readonly current: GameState;
  /** Score et phase confirmés. En ligne, `current` a un peu d'avance sur le serveur. */
  readonly official: GameState;
  /** Position entre `previous` (0) et `current` (1). */
  readonly alpha: number;
  update(deltaSeconds: number, input: PlayerInput): GameEvent[];
}

export class LocalMatch implements Match {
  readonly mySide: Side = 0;
  previous: GameState;
  current: GameState;
  private accumulator = 0;

  constructor(private readonly level: BotLevel) {
    this.current = createGame();
    this.previous = structuredClone(this.current);
  }

  get official(): GameState {
    return this.current;
  }

  get alpha(): number {
    return this.accumulator / DT;
  }

  update(deltaSeconds: number, input: PlayerInput): GameEvent[] {
    const events: GameEvent[] = [];
    // Plafond : au retour d'un autre onglet, on ne rattrape pas tout le temps perdu.
    this.accumulator += Math.min(deltaSeconds, 0.1);
    while (this.accumulator >= DT) {
      this.accumulator -= DT;
      this.previous = structuredClone(this.current);
      events.push(...step(this.current, [input, botInput(this.current, 1, this.level)]));
    }
    return events;
  }
}
