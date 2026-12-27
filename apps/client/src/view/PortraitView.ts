import type * as Phaser from "phaser";
import type { Side } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import { startLoading } from "./loader.ts";
import type { Reaction } from "./PlayerView.ts";
import { PORTRAIT, portraitTexture, queuePortrait } from "./skins.ts";

/** Joueur en grand, de face, dans un menu ou sur le podium. Il apparaît dès que son image est prête. */
export class PortraitView {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private time = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly side: Side, private skin: string) {
    this.shadow = scene.add.ellipse(0, 0, 230, 80, COLORS.ink, 0.4).setDepth(399).setVisible(false);
    this.sprite = scene.add.image(0, 0, "__DEFAULT").setDepth(400).setVisible(false);
    // Les deux joueurs ne respirent pas en même temps.
    this.time = side * 0.8;
    this.wear(skin);
  }

  wear(skin: string): void {
    this.skin = skin;
    queuePortrait(this.scene, skin, this.side);
    startLoading(this.scene);
  }

  /** Pieds en (x, y) à l'écran, joueur haut de `height`. */
  update(x: number, y: number, height: number, delta: number, reaction: Reaction = null): void {
    this.time += delta;
    const texture = portraitTexture(this.scene, this.skin, this.side);
    this.sprite.setVisible(texture !== null);
    this.shadow.setVisible(texture !== null);
    if (!texture) return;
    const scale = height / PORTRAIT.figure;
    const jump = reaction === "win" ? Math.abs(Math.sin(this.time * 6)) * 0.07 * height : 0;
    const breath = Math.sin(this.time * 3.2) * 0.008;
    this.sprite.setTexture(texture, reaction === "win" ? 1 : reaction === "lose" ? 2 : 0)
      .setOrigin(PORTRAIT.footX / PORTRAIT.width, PORTRAIT.footY / PORTRAIT.height)
      .setPosition(x, y - jump).setScale(scale * (1 - breath), scale * (1 + breath));
    this.shadow.setPosition(x, y).setScale(scale * (1 - jump / height * 3));
  }
}
