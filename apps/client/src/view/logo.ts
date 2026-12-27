import type * as Phaser from "phaser";
import { COLORS, displayStyle } from "../theme.ts";
import { drawSlab } from "./slab.ts";

const SHADOW = 9;
const BAR = { y: 99, height: 15, gap: 8 } as const;

/** Nom du jeu souligné aux couleurs des deux équipes, centré sur (0, 0). */
export function addLogo(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const word = (y: number, color: string) =>
    scene.add.text(0, y, "TEENIS", displayStyle(226, color)).setOrigin(0.5);
  const shadow = word(SHADOW, "#0a0e1e");
  const front = word(0, "#ffffff");

  const bar = scene.add.graphics();
  const width = front.width / 2 - 40;
  for (const side of [0, 1] as const) {
    const x = (side === 0 ? -1 : 1) * (width + BAR.gap) / 2;
    drawSlab(bar, x, BAR.y, width, BAR.height, COLORS.teams[side], SHADOW);
  }
  return scene.add.container(0, 0, [bar, shadow, front]);
}
