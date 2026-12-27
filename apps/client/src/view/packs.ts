import type * as Phaser from "phaser";
import { DEFAULT_MAP } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { Controls } from "../input/Controls.ts";
import { keepOffline } from "../offline.ts";
import { BallView } from "./BallView.ts";
import { Effects } from "./Effects.ts";
import { queueButtons } from "./button.ts";
import { loadInBackground } from "./loader.ts";
import { queueMap, queueMenuMap, queuePreviews } from "./maps.ts";
import { equippedSkin, isSkinReady, portraitTexture, queuePortrait, queueSkin, rivalSkin } from "./skins.ts";

/** Le strict nécessaire pour afficher le menu : c'est tout ce qu'on attend au lancement. */
export function queueMenu(scene: Phaser.Scene): void {
  queueMenuMap(scene);
  queueButtons(scene);
  BallView.queue(scene);
  queuePortrait(scene, equippedSkin(), 0);
  queuePortrait(scene, rivalSkin(), 1);
}

export const isMenuReady = (scene: Phaser.Scene): boolean =>
  ["map-stade-fond", "map-stade-objet", "audio", "son", "muet", "ballon"].every((key) => scene.textures.exists(key)) &&
  portraitTexture(scene, equippedSkin(), 0) !== null && portraitTexture(scene, rivalSkin(), 1) !== null;

/** Ce que tout match utilise, quels que soient la map et les joueurs. */
export function queueMatch(scene: Phaser.Scene): void {
  queueMap(scene, DEFAULT_MAP);
  Controls.queue(scene);
  Effects.queue(scene);
  BallView.queue(scene);
}

export const isMatchReady = (scene: Phaser.Scene): boolean =>
  ["map-stade-filet", "ballon", ...Controls.IMAGES, ...Effects.SHEETS].every((key) => scene.textures.exists(key));

export function queueBotSkins(scene: Phaser.Scene): void {
  queueSkin(scene, equippedSkin(), 0, "dos");
  queueSkin(scene, rivalSkin(), 1, "face");
}

export const areBotSkinsReady = (scene: Phaser.Scene): boolean =>
  isSkinReady(scene, equippedSkin(), 0, "dos") && isSkinReady(scene, rivalSkin(), 1, "face");

/** Prépare la suite pendant que le joueur est dans le menu, du plus urgent au plus lourd. */
export function prepareRest(scene: Phaser.Scene): void {
  const audio = GameAudio.forScene(scene);
  loadInBackground([
    () => queueMatch(scene),
    () => queueBotSkins(scene),
    () => audio.queueEffects(scene),
    () => queuePreviews(scene),
    () => audio.queueLoop(scene, "menu"),
    () => audio.queueLoop(scene, "match"),
    () => audio.queueLoop(scene, "stands"),
    keepOffline,
  ]);
}
