import type * as Phaser from "phaser";
import { BALL } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import type { CourtCamera } from "./camera.ts";
import { queueImage } from "./loader.ts";

const KEY = "ballon";

/** Ballon avec son ombre au sol, indispensable pour lire sa position en 3D. */
export class BallView {
  private readonly ball: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly size: number;

  static queue(scene: Phaser.Scene): void {
    queueImage(scene, KEY, `sprites/${KEY}.webp`);
  }

  constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.ellipse(0, 0, 52, 30, COLORS.ink, 0.5).setDepth(5);
    this.ball = scene.add.image(0, 0, KEY);
    this.size = (BALL.radius * 2.5) / this.ball.width;
  }

  /** `minDepth` garde le ballon visible quand le joueur du bas le cacherait avec son corps. */
  update(camera: CourtCamera, x: number, y: number, z: number, angle: number, minDepth: number): void {
    const p = camera.project(x, y, z);
    const ground = camera.project(x, 0, z);
    // Un ballon haut est plus près de la caméra : le grossir aide à lire sa hauteur.
    const rise = 1 + Math.min(1, y / 600) * 0.35;
    this.ball.setPosition(p.x, p.y).setScale(p.scale * this.size * rise)
      .setRotation(angle).setDepth(Math.max(minDepth, camera.depthOf(x) + 0.5));
    const height = Math.min(1, y / 500);
    this.shadow.setPosition(ground.x, ground.y)
      .setScale(ground.scale * (1 - height * 0.4)).setAlpha(1 - height * 0.4);
  }

  /** Posé dans un menu, en (x, y) à l'écran. */
  pose(x: number, y: number, scale: number): void {
    this.ball.setPosition(x, y).setScale(this.size * scale).setRotation(0.2).setDepth(401);
    this.shadow.setPosition(x, y + BALL.radius * scale).setScale(scale).setAlpha(1).setDepth(399);
  }

  hide(): void {
    this.ball.setVisible(false);
    this.shadow.setVisible(false);
  }
}
