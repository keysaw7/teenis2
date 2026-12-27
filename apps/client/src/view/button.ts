import type * as Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio.ts";
import { COLORS, displayStyle } from "../theme.ts";
import { queueImage } from "./loader.ts";
import { onScreen } from "./screen.ts";
import { drawSlab } from "./slab.ts";

interface ButtonOptions {
  width?: number;
  height?: number;
  font?: number;
}

export function queueButtons(scene: Phaser.Scene): void {
  for (const key of ["audio", "son", "muet"]) {
    queueImage(scene, key, `sprites/${key}.webp`);
  }
}

export function addSoundButton(scene: Phaser.Scene): void {
  const audio = GameAudio.forScene(scene);
  const icon = () => audio.isEnabled ? "son" : "muet";
  const bg = scene.add.image(0, 0, "audio").setDisplaySize(124, 124).setDepth(510);
  const glyph = scene.add.image(0, 0, icon()).setDisplaySize(91, 63).setDepth(511);
  onScreen(scene, ({ right, top }) => {
    bg.setPosition(right - 92, top + 84);
    glyph.setPosition(right - 92, top + 84);
  });
  bg.setInteractive({ useHandCursor: true }).on("pointerup", () => {
    audio.toggle();
    glyph.setTexture(icon());
  });
}

/** Bouton du coin gauche, sous l'encoche. */
export function addMenuButton(scene: Phaser.Scene, onClick: () => void): void {
  const button = addButton(scene, 0, 0, "MENU", COLORS.neutral, onClick, {
    width: 214, height: 100, font: 46,
  });
  onScreen(scene, ({ left, top }) => button.setPosition(left + 137, top + 82));
}

export function addButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  color: number,
  onClick: () => void,
  { width = 760, height = 176, font = 84 }: ButtonOptions = {},
): Phaser.GameObjects.Container {
  const shadow = Math.round(height * 0.07);
  const bg = scene.add.graphics();
  drawSlab(bg, 0, 0, width, height, color, shadow);
  const word = (dy: number, tint: string) =>
    scene.add.text(0, dy, label, displayStyle(font, tint)).setOrigin(0.5);
  const texts = [word(Math.max(3, font * 0.06), "#0a0e1e"), word(0, "#ffffff")];
  // Un libellé trop long rétrécit pour garder une marge de chaque côté.
  const fit = Math.min(1, (width - height * 0.6) / texts[0]!.width);
  for (const text of texts) text.setScale(fit);
  const button = scene.add.container(x, y, [bg, ...texts]).setDepth(500);
  const hit = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });
  button.add(hit);
  hit.on("pointerdown", () => button.setScale(0.95));
  hit.on("pointerout", () => button.setScale(1));
  hit.on("pointerup", () => {
    button.setScale(1);
    GameAudio.forScene(scene).click();
    onClick();
  });
  return button;
}
