import { otherSide, shotFor } from "@teenis2/shared";
import type { GameState, Side } from "@teenis2/shared";

/**
 * Un appui sur FRAPPE toucherait-il le ballon tout de suite ? Alors on frappe sans attendre que le doigt se lève.
 * Pendant que sa propre levée monte, l'appui sert encore à préparer la visée de la retournée.
 * Au service rien ne presse : on vise, puis on relâche.
 */
export function canStrike(state: GameState, side: Side): boolean {
  if (state.phase !== "rally" || state.hitter !== otherSide(side)) return false;
  if (state.players[side].kickCooldown > 0) return false;
  if (state.lifts > 0 && state.ball.vy > 0) return false;
  return shotFor(state, side) !== null;
}
