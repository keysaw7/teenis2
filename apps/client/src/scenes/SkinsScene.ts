import * as Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio.ts";
import { COLORS, textStyle } from "../theme.ts";
import { addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { whenLoaded } from "../view/loader.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import { equipSkin, equippedSkin, portraitTexture, PORTRAIT, queuePortrait, SKINS } from "../view/skins.ts";

const CENTER = WORLD_VIEW.width / 2;
const CARD = { width: 506, height: 760, gap: 24, top: 500, columns: 2 };
/** Pieds des joueurs, par rapport au centre de la carte. */
const FEET = 170;

/** Choix de la tenue. Chaque carte la montre dans les deux couleurs : le camp décide, pas le joueur. */
export class SkinsScene extends Phaser.Scene {
  constructor() {
    super("Skins");
  }

  create(): void {
    addCourt(this);
    dimCourt(this, COLORS.ink, 0.6);
    const back = () => this.scene.start("Menu");
    addMenuButton(this, back);
    addSoundButton(this);
    this.input.keyboard?.once("keydown-ESC", back);

    this.add.text(CENTER, 226, "Vestiaire", textStyle(104)).setOrigin(0.5).setDepth(500);
    this.add.text(CENTER, 324, "Orange ou bleu selon ton camp", textStyle(46))
      .setOrigin(0.5).setDepth(500);
    for (const { id } of SKINS) {
      for (const side of [0, 1] as const) queuePortrait(this, id, side);
    }
    const isReady = () => SKINS.every(({ id }) => portraitTexture(this, id, 0) && portraitTexture(this, id, 1));
    whenLoaded(this, isReady, () => this.addCards());
  }

  private addCards(): void {
    const refreshers = SKINS.map((skin, index) => {
      const column = index % CARD.columns;
      const x = CENTER + (column - (CARD.columns - 1) / 2) * (CARD.width + CARD.gap);
      const y = CARD.top + CARD.height / 2 + Math.floor(index / CARD.columns) * (CARD.height + CARD.gap);
      const [left, top] = [-CARD.width / 2, -CARD.height / 2];
      const panel = this.add.graphics();
      const players = ([0, 1] as const).map((side) =>
        this.add.image(side === 0 ? -112 : 112, FEET, portraitTexture(this, skin.id, side) ?? "__DEFAULT", 0)
          .setOrigin(PORTRAIT.footX / PORTRAIT.width, PORTRAIT.footY / PORTRAIT.height).setScale(0.9));
      const name = this.add.text(0, 252, skin.name, textStyle(58)).setOrigin(0.5);
      const status = this.add.text(0, 322, "Équipé", textStyle(38)).setOrigin(0.5);
      const hit = this.add.zone(0, 0, CARD.width, CARD.height).setInteractive({ useHandCursor: true });
      this.add.container(x, y, [panel, ...players, name, status, hit]).setDepth(500);
      hit.on("pointerup", () => {
        equipSkin(skin.id);
        GameAudio.forScene(this).click();
        for (const refresh of refreshers) refresh();
      });
      return () => {
        const isActive = equippedSkin() === skin.id;
        panel.clear();
        panel.fillStyle(isActive ? 0x26375c : 0x141d3d).fillRoundedRect(left, top, CARD.width, CARD.height, 33);
        panel.fillStyle(COLORS.ink, 0.45).fillEllipse(-112, FEET, 200, 44).fillEllipse(112, FEET, 200, 44);
        panel.lineStyle(isActive ? 9 : 4, isActive ? skin.accent : 0x3f4e74);
        panel.strokeRoundedRect(left, top, CARD.width, CARD.height, 33);
        status.setVisible(isActive);
      };
    });
    for (const refresh of refreshers) refresh();
  }
}
