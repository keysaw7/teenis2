import { expect, test } from "vitest";
import { createGame } from "@teenis2/shared";
import type { GameState } from "@teenis2/shared";
import { canStrike } from "../src/input/strike.ts";

/** Le bleu vient de frapper et le ballon est à portée de l'orange. */
function incoming(over: Partial<GameState> = {}, ball: Partial<GameState["ball"]> = {}): GameState {
  const game = createGame();
  Object.assign(game, { phase: "rally", hitter: 1, rally: 2 }, over);
  Object.assign(game.players[0], { x: -400, y: 0, z: 0 });
  Object.assign(game.ball, { x: -380, y: 80, z: 0, vx: 0, vy: -100, vz: 0 }, ball);
  return game;
}

test("l'appui frappe tout de suite quand le ballon est à portée", () => {
  expect(canStrike(incoming(), 0)).toBe(true);
  expect(canStrike(incoming({}, { y: 200 }), 0)).toBe(true);
});

test("sinon, l'appui sert à préparer la visée", () => {
  expect(canStrike(incoming({}, { x: 200 }), 0)).toBe(false);
  // Son propre tir qui s'éloigne, le service, et sa levée qui monte.
  expect(canStrike(incoming({ hitter: 0 }), 0)).toBe(false);
  expect(canStrike(incoming({ phase: "serve" }), 0)).toBe(false);
  expect(canStrike(incoming({ lifts: 1 }, { vy: 300 }), 0)).toBe(false);
  expect(canStrike(incoming({ lifts: 1 }), 0)).toBe(true);
});
