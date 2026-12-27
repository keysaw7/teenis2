import type * as Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio.ts";
import { COLORS, displayStyle } from "../theme.ts";
import { drawSlab } from "./slab.ts";

const TAB = { width: 310, height: 100, gap: 4 };

export interface Tab<T> {
  value: T;
  label: string;
  /** Couleur de l'onglet choisi. */
  color: number;
}

/** Rangée d'onglets centrée sur (x, y). `onSelect` reçoit l'onglet touché. */
export function addTabs<T>(
  scene: Phaser.Scene, x: number, y: number,
  tabs: readonly Tab<T>[], selected: T, onSelect: (value: T) => void,
): void {
  const panels = tabs.map(({ value, label }, index) => {
    const tabX = x + (index - (tabs.length - 1) / 2) * (TAB.width + TAB.gap);
    const panel = scene.add.graphics().setPosition(tabX, y).setDepth(500);
    scene.add.text(tabX, y, label, displayStyle(50)).setOrigin(0.5).setDepth(500);
    scene.add.zone(tabX, y, TAB.width, TAB.height).setInteractive({ useHandCursor: true })
      .on("pointerup", () => {
        GameAudio.forScene(scene).click();
        show(value);
        onSelect(value);
      });
    return panel;
  });
  const show = (active: T) => tabs.forEach(({ value, color }, index) => {
    const panel = panels[index]!.clear();
    drawSlab(panel, 0, 0, TAB.width, TAB.height, value === active ? color : COLORS.neutral, 6);
  });
  show(selected);
}
