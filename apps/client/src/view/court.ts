import type * as Phaser from "phaser";
import { DEFAULT_MAP } from "@teenis2/shared";
import { CourtCamera } from "./camera.ts";
import { mapTexture } from "./maps.ts";
import { WORLD_VIEW, onScreen } from "./screen.ts";

/** Place du coin de la zone de jeu dans l'image du décor, qui déborde pour couvrir tous les écrans. */
const DECOR_ORIGIN = { x: 150, y: 376 } as const;
/** Pied du filet, au milieu du court, dans son image. */
const NET_FOOT = { x: 380, y: 210 } as const;

/** Cadre la scène sur la zone de jeu et affiche le décor avec le court. */
export function addCourt(scene: Phaser.Scene, map: string = DEFAULT_MAP): Phaser.GameObjects.Image {
  onScreen(scene, (_safe, { left, top }) => scene.cameras.main.setScroll(left, top));
  return scene.add.image(-DECOR_ORIGIN.x, -DECOR_ORIGIN.y, mapTexture(scene, map, "decor")).setOrigin(0);
}

/** Le filet est identique vu des deux camps. */
export function addNet(scene: Phaser.Scene, map: string): Phaser.GameObjects.Image {
  const camera = new CourtCamera(0);
  const foot = camera.project(0, 0, 0);
  return scene.add.image(foot.x - NET_FOOT.x, foot.y - NET_FOOT.y, mapTexture(scene, map, "filet"))
    .setOrigin(0).setDepth(camera.depthOf(0));
}

/** Voile sombre : le décor passe en retrait derrière un menu. */
export function dimCourt(scene: Phaser.Scene, color: number, alpha: number, depth = 2): void {
  scene.add.rectangle(WORLD_VIEW.width / 2, WORLD_VIEW.height / 2, 3000, 4000, color, alpha).setDepth(depth);
}
