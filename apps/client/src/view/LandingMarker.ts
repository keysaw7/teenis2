import type * as Phaser from "phaser";
import { BALL, aimPoint, ballGravity, isInCourt, otherSide, timeToHeight } from "@teenis2/shared";
import type { Aim, GameState } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import type { CourtCamera } from "./camera.ts";

/** Cible au sol là où le ballon va rebondir. Rouge s'il sort du court. */
export class LandingMarker {
  private readonly ring: Phaser.GameObjects.Ellipse;

  constructor(scene: Phaser.Scene, private readonly camera: CourtCamera) {
    this.ring = scene.add.ellipse(0, 0, 78, 48).setDepth(4).setVisible(false);
  }

  hide(): void {
    this.ring.setVisible(false);
  }

  update(state: GameState): void {
    const { ball } = state;
    const time = timeToHeight(ball, BALL.radius, ballGravity(state.rally));
    const isShown = state.phase === "rally" && (state.lifts > 0 || !state.hasBounced) && time !== null;
    this.ring.setVisible(isShown);
    if (!isShown) return;
    const x = ball.x + ball.vx * time;
    const z = ball.z + ball.vz * time;
    const p = this.camera.project(x, 0, z);
    const color = isInCourt(x, z) ? COLORS.teams[otherSide(state.hitter)] : 0xff3b4e;
    this.ring
      .setPosition(p.x, p.y)
      .setScale(p.scale * (0.75 + Math.min(1, time) * 0.7))
      .setStrokeStyle(7, color, 0.95);
  }
}

/** Mire dans le camp adverse pendant qu'on vise. Seul le joueur qui vise la voit. */
export class AimMarker {
  private readonly target: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, private readonly camera: CourtCamera) {
    const color = COLORS.white;
    const ring = scene.add.ellipse(0, 0, 104, 66, COLORS.teams[camera.side], 0.45).setStrokeStyle(8, color);
    const dot = scene.add.ellipse(0, 0, 24, 16, color);
    this.target = scene.add.container(0, 0, [ring, dot]).setDepth(6).setVisible(false);
  }

  update(aim: Aim | null): void {
    this.target.setVisible(aim !== null);
    if (!aim) return;
    const { x, z } = aimPoint(this.camera.side, aim);
    const p = this.camera.project(x, 0, z);
    this.target.setPosition(p.x, p.y).setScale(p.scale);
  }
}
