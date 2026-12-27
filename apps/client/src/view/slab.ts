import * as Phaser from "phaser";
import { COLORS } from "../theme.ts";

/** Décalage horizontal par unité de hauteur : l'inclinaison des lettres du logo. */
const SLANT = 0.21;

/** Bande inclinée avec une ombre nette, centrée sur (x, y). `width` compte l'inclinaison. */
export function drawSlab(
  graphics: Phaser.GameObjects.Graphics,
  x: number, y: number, width: number, height: number, color: number, shadow: number,
): void {
  const slant = height * SLANT;
  const [left, right, top, bottom] = [x - width / 2, x + width / 2, y - height / 2, y + height / 2];
  const fill = (tint: number, dy: number) => graphics.fillStyle(tint).fillPoints([
    new Phaser.Math.Vector2(left + slant, top + dy),
    new Phaser.Math.Vector2(right, top + dy),
    new Phaser.Math.Vector2(right - slant, bottom + dy),
    new Phaser.Math.Vector2(left, bottom + dy),
  ], true);
  fill(COLORS.ink, shadow);
  fill(color, 0);
}
