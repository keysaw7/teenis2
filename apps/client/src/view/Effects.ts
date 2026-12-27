import type * as Phaser from "phaser";
import { KICK } from "@teenis2/shared";
import type { GameState, Shot } from "@teenis2/shared";
import type { CourtCamera } from "./camera.ts";
import { queueSheet } from "./loader.ts";

/** Planche, ligne, taille et durée en ms. */
const IMPACTS: Record<Shot | "lift", readonly [string, number, number, number]> = {
  kick: ["fx", 0, 0.74, 175],
  head: ["fx-head", 0, 0.74, 175],
  smash: ["fx", 1, 1.15, 175],
  bicycle: ["fx-bicycle", 0, 1.4, 320],
  lift: ["fx", 0, 0.5, 150],
};

export class Effects {
  private readonly dustDelay = [0, 0] as [number, number];

  static readonly SHEETS = ["fx", "fx-head", "fx-bicycle"];

  static queue(scene: Phaser.Scene): void {
    for (const key of Effects.SHEETS) queueSheet(scene, key, `sprites/${key}.webp`, { width: 192, height: 192 });
  }

  constructor(private readonly scene: Phaser.Scene, private readonly camera: CourtCamera) {}

  shot(shot: Shot | "lift", x: number, y: number, z: number): void {
    const p = this.camera.project(x, y, z);
    const [sheet, row, scale, duration] = IMPACTS[shot];
    // Derrière le joueur pour la retournée : la jambe tendue doit rester visible.
    const depth = this.camera.depthOf(x) + (shot === "bicycle" ? -KICK.reach / 10 : 0.25);
    this.flash(row, p.x, p.y, p.scale * scale, depth, duration, sheet);
  }

  bounce(x: number, z: number): void {
    const p = this.camera.project(x, 0, z);
    this.flash(2, p.x, p.y - 7, p.scale * 0.63, 5, 170, "fx");
  }

  run(state: GameState, delta: number): void {
    for (const side of [0, 1] as const) {
      this.dustDelay[side] -= delta;
      const p = state.players[side];
      const speed = Math.hypot(p.vx, p.vz);
      if (p.y > 1 || speed < 250 || this.dustDelay[side] > 0) continue;
      const at = this.camera.project(p.x - 26 * p.vx / speed, 0, p.z - 26 * p.vz / speed);
      this.flash(3, at.x, at.y - 12, 0.47 * at.scale, 5, 195, "fx");
      this.dustDelay[side] = 0.16;
    }
  }

  private flash(
    row: number, x: number, y: number, scale: number, depth: number, duration: number, sheet: string,
  ): void {
    const start = row * 4;
    const sprite = this.scene.add.image(x, y, sheet, start).setScale(scale).setDepth(depth);
    this.scene.tweens.addCounter({
      from: 0,
      to: 4,
      duration,
      onUpdate: (tween) => sprite.setFrame(start + Math.min(3, Math.floor(tween.getValue() ?? 0))),
      onComplete: () => sprite.destroy(),
    });
  }
}
